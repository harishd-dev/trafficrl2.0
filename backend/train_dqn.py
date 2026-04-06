"""
train_dqn.py  –  Local DQN Training & ONNX Export
===================================================
Run this LOCALLY (not on Koyeb) – PyTorch is only needed here.

    pip install torch numpy onnx onnxruntime
    python train_dqn.py              # default: 40 000 steps
    python train_dqn.py --steps 80000 --lr 5e-4

After running, copy traffic_model.onnx into your backend/ folder
and rebuild your Koyeb Docker image to enable the DQN column.

Architecture
────────────
Network  : Linear(4→64) → ReLU → Linear(64→64) → ReLU → Linear(64→2)
Input    : float32[1,4] – normalised queue lengths ÷ 15 (range 0–1)
Output   : float32[1,2] – Q-values for [NS-green, EW-green]
Training : Double-DQN with Experience Replay + Target Network + ε-decay
"""

import argparse
import random
from collections import deque

import numpy as np
import torch
import torch.nn as nn
import torch.optim as optim


# ---------------------------------------------------------------------------
# Network definition
# ---------------------------------------------------------------------------
class DQN(nn.Module):
    """
    Tiny 3-layer MLP.
    Kept small intentionally: fast CPU training, tiny ONNX file (~30 KB).
    """
    def __init__(self, n_obs: int = 4, n_actions: int = 2, hidden: int = 64):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(n_obs, hidden), nn.ReLU(),
            nn.Linear(hidden, hidden), nn.ReLU(),
            nn.Linear(hidden, n_actions),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


# ---------------------------------------------------------------------------
# Experience replay buffer
# ---------------------------------------------------------------------------
class ReplayBuffer:
    def __init__(self, capacity: int = 20_000):
        self.buf = deque(maxlen=capacity)

    def push(self, obs, action, reward, next_obs, done):
        self.buf.append((obs, action, reward, next_obs, done))

    def sample(self, batch_size: int):
        batch = random.sample(self.buf, batch_size)
        obs, act, rew, nxt, don = zip(*batch)
        return (
            torch.tensor(np.array(obs), dtype=torch.float32),
            torch.tensor(act,           dtype=torch.long),
            torch.tensor(rew,           dtype=torch.float32),
            torch.tensor(np.array(nxt), dtype=torch.float32),
            torch.tensor(don,           dtype=torch.float32),
        )

    def __len__(self):
        return len(self.buf)


# ---------------------------------------------------------------------------
# Traffic intersection environment
# (matches the Intersection class in main.py so obs spaces are identical)
# ---------------------------------------------------------------------------
class TrafficEnv:
    ARRIVAL   = 0.4    # P(new car per lane per tick)
    DEPART    = 2      # cars/tick cleared from a green lane
    MAX_QUEUE = 15     # normalisation ceiling

    def __init__(self):
        self.queues = np.zeros(4, dtype=np.float32)
        self.phase  = 0

    def reset(self) -> np.ndarray:
        self.queues[:] = 0
        self.phase = 0
        return self._obs()

    def step(self, action: int):
        # Stochastic arrivals
        self.queues += np.random.binomial(1, self.ARRIVAL, size=4).astype(np.float32)
        self.phase = action

        # Departures + shaped reward
        reward = 0.0
        green  = [0, 1] if self.phase == 0 else [2, 3]
        for i in range(4):
            if i in green:
                cleared = min(self.queues[i], self.DEPART)
                self.queues[i] -= cleared
                reward += cleared * 0.5          # reward for clearing cars
            else:
                reward -= self.queues[i] * 0.1   # penalty for each waiting car

        self.queues = np.clip(self.queues, 0, 20)

        # Soft reset if total queue explodes (keeps training stable)
        done = bool(self.queues.sum() > 60)
        if done:
            self.queues[:] = 0

        return self._obs(), reward, done

    def _obs(self) -> np.ndarray:
        """Normalised observation – must match backend Intersection.obs()"""
        return (np.clip(self.queues, 0, self.MAX_QUEUE) / self.MAX_QUEUE).astype(np.float32)


# ---------------------------------------------------------------------------
# Training loop  (Double-DQN)
# ---------------------------------------------------------------------------
def train(
    total_steps : int   = 40_000,
    lr          : float = 1e-3,
    gamma       : float = 0.99,
    batch_size  : int   = 64,
    target_sync : int   = 500,
    eps_start   : float = 1.0,
    eps_end     : float = 0.05,
    eps_decay   : int   = 20_000,
    min_buf     : int   = 512,
) -> DQN:
    print(f"\nStarting Double-DQN training ({total_steps:,} steps) …\n")
    device = torch.device("cpu")

    env    = TrafficEnv()
    policy = DQN().to(device)
    target = DQN().to(device)
    target.load_state_dict(policy.state_dict())
    target.eval()

    optimizer  = optim.Adam(policy.parameters(), lr=lr)
    loss_fn    = nn.SmoothL1Loss()   # Huber – robust to outlier TD errors
    buffer     = ReplayBuffer()

    obs        = env.reset()
    ep_rewards : list = []
    ep_r       = 0.0

    for step in range(1, total_steps + 1):
        # Linear ε-decay
        eps = max(eps_end, eps_start - (eps_start - eps_end) * step / eps_decay)

        # ε-greedy action selection
        if random.random() < eps:
            action = random.randint(0, 1)
        else:
            with torch.no_grad():
                q_vals = policy(torch.tensor(obs).unsqueeze(0))
            action = int(q_vals.argmax(dim=1).item())

        next_obs, reward, done = env.step(action)
        buffer.push(obs, action, reward, next_obs, float(done))
        obs   = next_obs
        ep_r += reward

        if done:
            ep_rewards.append(ep_r)
            ep_r = 0.0
            obs  = env.reset()

        # Gradient step
        if len(buffer) >= min_buf:
            obs_b, act_b, rew_b, nxt_b, don_b = buffer.sample(batch_size)

            with torch.no_grad():
                # Double-DQN: policy picks action, target evaluates value
                next_act = policy(nxt_b).argmax(dim=1, keepdim=True)
                next_q   = target(nxt_b).gather(1, next_act).squeeze(1)
                td_tgt   = rew_b + gamma * next_q * (1 - don_b)

            curr_q = policy(obs_b).gather(1, act_b.unsqueeze(1)).squeeze(1)
            loss   = loss_fn(curr_q, td_tgt)

            optimizer.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(policy.parameters(), 10.0)
            optimizer.step()

        # Periodic target network sync
        if step % target_sync == 0:
            target.load_state_dict(policy.state_dict())

        # Progress log
        if step % 1_000 == 0:
            mean_r = np.mean(ep_rewards[-50:]) if ep_rewards else 0.0
            print(f"  step {step:>7,} / {total_steps:,}  |  ε={eps:.3f}  |  mean_reward(50ep)={mean_r:+.2f}")

    print("\n✅  Training complete.\n")
    return policy


# ---------------------------------------------------------------------------
# ONNX export + sanity-check with onnxruntime
# ---------------------------------------------------------------------------
def export_onnx(model: DQN, path: str):
    """
    Export the trained policy to ONNX opset 17.
    Dynamic batch axis is set so the backend can call it with batch=1.
    """
    model.eval()
    dummy = torch.zeros(1, 4, dtype=torch.float32)

    torch.onnx.export(
        model,
        dummy,
        path,
        input_names   = ["obs"],
        output_names  = ["q_values"],
        dynamic_axes  = {"obs": {0: "batch"}, "q_values": {0: "batch"}},
        opset_version = 17,
    )
    print(f"✅  Exported to {path}")

    # Verify with onnxruntime (same library used on Koyeb)
    try:
        import onnxruntime as ort
        sess    = ort.InferenceSession(path)
        test_in = np.zeros((1, 4), dtype=np.float32)
        out     = sess.run(["q_values"], {"obs": test_in})
        print(f"✅  ONNX Runtime verification passed.")
        print(f"    Input:  {test_in[0]}")
        print(f"    Output: {out[0][0]}  →  action = {int(np.argmax(out[0][0]))}")
    except ImportError:
        print("⚠️   onnxruntime not installed – skipping verification")
        print("    Install with: pip install onnxruntime")
    except Exception as exc:
        print(f"❌   ONNX verification failed: {exc}")


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Train DQN traffic light agent and export to ONNX"
    )
    parser.add_argument("--steps",  type=int,   default=40_000,
                        help="Total training steps (default: 40 000)")
    parser.add_argument("--lr",     type=float, default=1e-3,
                        help="Adam learning rate (default: 1e-3)")
    parser.add_argument("--output", type=str,   default="traffic_model.onnx",
                        help="Output ONNX file path")
    args = parser.parse_args()

    trained_model = train(total_steps=args.steps, lr=args.lr)
    export_onnx(trained_model, args.output)

    print(f"\nNext steps:")
    print(f"  1. cp {args.output} backend/")
    print(f"  2. Rebuild & redeploy the Koyeb Docker image.")
    print(f"  3. The DQN column will show 'ONNX Engine: Ready' in the dashboard.")
