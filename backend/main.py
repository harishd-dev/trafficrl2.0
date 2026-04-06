"""
Traffic Light Optimizer - FastAPI Backend  (v2 — Triple Simulation)
====================================================================
Runs THREE parallel simulations every /sim-step tick:

  1. Baseline       – fixed 30-second green/red cycles (no intelligence)
  2. Q-Learning     – tabular Q-table agent (625 discrete states)
  3. DQN Optimizer  – Deep Q-Network loaded from traffic_model.onnx via
                      ONNX Runtime (no PyTorch required at inference time)

Koyeb Fail-Safe rules
─────────────────────
• pretrained_weights.json → loaded at startup for Q-Learning agent.
• traffic_model.onnx      → loaded at startup for DQN agent.
  If the file is missing the DQN sim returns a structured error payload
  instead of crashing – the rest of the API remains fully functional.
• Every RL calculation is wrapped in try/except; errors surface as JSON.
"""

import json
import os
import random
import time
from pathlib import Path
from typing import List, Optional

import numpy as np
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# onnxruntime is optional at import time so a missing wheel never kills startup
try:
    import onnxruntime as ort
    _ORT_AVAILABLE = True
except ImportError:
    _ORT_AVAILABLE = False

# ---------------------------------------------------------------------------
# App setup
# ---------------------------------------------------------------------------
app = FastAPI(title="Traffic Light Optimizer", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # lock to your Vercel URL in production
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Shared paths
# ---------------------------------------------------------------------------
WEIGHTS_PATH = Path("pretrained_weights.json")
ONNX_PATH    = Path("traffic_model.onnx")

# ---------------------------------------------------------------------------
# Logging helper
# ---------------------------------------------------------------------------
log_messages: List[str] = []

def _log(msg: str):
    ts    = time.strftime("%H:%M:%S")
    entry = f"[{ts}] {msg}"
    log_messages.append(entry)
    if len(log_messages) > 60:
        log_messages.pop(0)
    print(entry)

# ---------------------------------------------------------------------------
# Intersection simulator  (shared by all three agents)
# ---------------------------------------------------------------------------
class Intersection:
    """
    4-way intersection with stochastic arrivals and phase-controlled departures.

    Lanes  : [0=N, 1=S, 2=E, 3=W]
    Phase  : 0 → N+S green, E+W red
             1 → N+S red,   E+W green
    """
    ARRIVAL_RATE   = 0.4   # P(new car per lane per tick)
    DEPARTURE_RATE = 2     # cars/tick that can leave a green lane

    def __init__(self):
        self.queues       : List[int] = [0, 0, 0, 0]
        self.phase        : int       = 0
        self.phase_timer  : int       = 0
        self.total_wait   : int       = 0
        self.cars_cleared : int       = 0
        self.step_count   : int       = 0

    def _arrive(self):
        for i in range(4):
            if random.random() < self.ARRIVAL_RATE:
                self.queues[i] += 1

    def _depart(self):
        green = [0, 1] if self.phase == 0 else [2, 3]
        for i in range(4):
            if i in green:
                cleared = min(self.queues[i], self.DEPARTURE_RATE)
                self.queues[i]    -= cleared
                self.cars_cleared += cleared
            else:
                self.total_wait += self.queues[i]

    def step(self, action: Optional[int] = None) -> dict:
        """
        action=None  → baseline fixed-cycle logic (flip every 30 ticks)
        action=0/1   → agent overrides the phase directly
        """
        self.step_count += 1
        self._arrive()

        if action is not None:
            self.phase = action
        else:
            if self.phase_timer >= 30:
                self.phase       = 1 - self.phase
                self.phase_timer = 0
            self.phase_timer += 1

        self._depart()

        avg_wait = self.total_wait / max(self.step_count, 1)
        return {
            "queues"       : self.queues[:],
            "phase"        : self.phase,
            "total_wait"   : self.total_wait,
            "cars_cleared" : self.cars_cleared,
            "avg_wait"     : round(avg_wait, 2),
        }

    def reward(self) -> float:
        """Negative total queue → minimise congestion."""
        return -float(sum(self.queues))

    def obs(self) -> np.ndarray:
        """
        Normalised float32 observation vector used by the DQN.
        Shape: (4,) – each queue clamped to [0,15] then divided by 15.
        Must match the input shape the ONNX model was exported with.
        """
        return (np.clip(self.queues, 0, 15) / 15.0).astype(np.float32)

# ---------------------------------------------------------------------------
# Agent 1 – Tabular Q-Learning
# ---------------------------------------------------------------------------
class QLearningAgent:
    """
    State  : 4 queue bins (0-4 each) → 5^4 = 625 discrete states
    Action : 0 = NS green  |  1 = EW green
    Update : Bellman TD(0)
    """
    N_BINS    = 5
    N_STATES  = 5 ** 4
    N_ACTIONS = 2

    def __init__(self, lr=0.1, gamma=0.95, epsilon=0.05):
        self.lr      = lr
        self.gamma   = gamma
        self.epsilon = epsilon
        self.q_table = np.zeros((self.N_STATES, self.N_ACTIONS))

    @staticmethod
    def _bin(q: int) -> int:
        if q == 0:   return 0
        if q <= 3:   return 1
        if q <= 6:   return 2
        if q <= 10:  return 3
        return 4

    def _state_idx(self, queues: List[int]) -> int:
        idx = 0
        for q in queues:
            idx = idx * self.N_BINS + self._bin(q)
        return idx

    def choose_action(self, queues: List[int]) -> int:
        if random.random() < self.epsilon:
            return random.randint(0, 1)
        return int(np.argmax(self.q_table[self._state_idx(queues)]))

    def update(self, q_prev, action, reward, q_next):
        s      = self._state_idx(q_prev)
        s_next = self._state_idx(q_next)
        td     = reward + self.gamma * np.max(self.q_table[s_next]) - self.q_table[s, action]
        self.q_table[s, action] += self.lr * td

    def load_weights(self, path: str) -> bool:
        try:
            with open(path) as f:
                data = json.load(f)
            arr = np.array(data["q_table"])
            if arr.shape == (self.N_STATES, self.N_ACTIONS):
                self.q_table = arr
                return True
        except Exception:
            pass
        return False

    def save_weights(self, path: str):
        with open(path, "w") as f:
            json.dump({"q_table": self.q_table.tolist()}, f)

# ---------------------------------------------------------------------------
# Agent 2 – DQN via ONNX Runtime
# ---------------------------------------------------------------------------
class DQNAgent:
    """
    Wraps an ONNX model exported from train_dqn.py.

    Expected ONNX graph:
      input  : float32[1, 4]  (normalised queue lengths)
      output : float32[1, 2]  (Q-values for NS-green and EW-green)

    The agent is purely inferential – no gradient updates at runtime,
    which is perfect for a stateless Koyeb container.
    """

    def __init__(self):
        self.session : Optional[ort.InferenceSession] = None
        self.input_name  : str = ""
        self.output_name : str = ""
        self.ready  : bool = False
        self.error  : str  = ""

    def load(self, path: str) -> bool:
        """Try to load the ONNX model; return True on success."""
        if not _ORT_AVAILABLE:
            self.error = "onnxruntime not installed"
            return False
        try:
            opts = ort.SessionOptions()
            opts.log_severity_level = 3          # suppress verbose ORT logs
            self.session     = ort.InferenceSession(path, sess_options=opts)
            self.input_name  = self.session.get_inputs()[0].name
            self.output_name = self.session.get_outputs()[0].name
            self.ready       = True
            self.error       = ""
            return True
        except Exception as exc:
            self.error = str(exc)
            return False

    def choose_action(self, obs: np.ndarray) -> tuple[int, list]:
        """
        Forward-pass the observation through the network.
        Returns (action, q_values_list).
        Falls back to random action if the model isn't loaded.
        """
        if not self.ready:
            return random.randint(0, 1), [0.0, 0.0]
        try:
            inp  = obs.reshape(1, 4)
            out  = self.session.run([self.output_name], {self.input_name: inp})
            qv   = out[0][0].tolist()          # [Q(NS), Q(EW)]
            return int(np.argmax(qv)), qv
        except Exception as exc:
            self.error = str(exc)
            return random.randint(0, 1), [0.0, 0.0]

# ---------------------------------------------------------------------------
# Global state
# ---------------------------------------------------------------------------
ql_agent    = QLearningAgent()
dqn_agent   = DQNAgent()

baseline_ix = Intersection()
ql_ix       = Intersection()
dqn_ix      = Intersection()

ql_weights_loaded : bool = False
dqn_model_loaded  : bool = False

# ---------------------------------------------------------------------------
# Startup – load both model files
# ---------------------------------------------------------------------------
@app.on_event("startup")
def startup():
    global ql_weights_loaded, dqn_model_loaded

    # Q-Learning weights
    if WEIGHTS_PATH.exists():
        ql_weights_loaded = ql_agent.load_weights(str(WEIGHTS_PATH))
        _log("✅ Q-Learning weights loaded" if ql_weights_loaded
             else "⚠️  Q-Learning weights shape mismatch – using blank table")
    else:
        _log("ℹ️  pretrained_weights.json not found – Q-agent learning from scratch")

    # DQN ONNX model
    if not _ORT_AVAILABLE:
        _log("⚠️  onnxruntime not installed – DQN agent disabled")
    elif ONNX_PATH.exists():
        dqn_model_loaded = dqn_agent.load(str(ONNX_PATH))
        _log("✅ DQN model loaded from traffic_model.onnx" if dqn_model_loaded
             else f"❌ DQN model load failed: {dqn_agent.error}")
    else:
        _log("ℹ️  traffic_model.onnx not found – run train_dqn.py locally then redeploy")

# ---------------------------------------------------------------------------
# Shared light-map helper
# ---------------------------------------------------------------------------
def phase_to_lights(phase: int) -> dict:
    """phase 0 → N+S green; phase 1 → E+W green."""
    return {
        "N": "green" if phase == 0 else "red",
        "S": "green" if phase == 0 else "red",
        "E": "red"   if phase == 0 else "green",
        "W": "red"   if phase == 0 else "green",
    }

# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------
@app.get("/")
def health():
    return {
        "status"           : "ok",
        "ql_weights_loaded": ql_weights_loaded,
        "dqn_model_loaded" : dqn_model_loaded,
        "ort_available"    : _ORT_AVAILABLE,
    }


@app.get("/sim-step")
def sim_step():
    """
    Advance all three simulations by one tick.

    Decision logic per agent:
    ─────────────────────────
    Baseline   : flip phase every 30 ticks (no queues observed)
    Q-Learning : ε-greedy lookup in 625-state Q-table + Bellman update
    DQN        : forward-pass normalised queue obs through ONNX graph;
                 argmax of Q-value output selects the phase
    """
    try:
        # ── 1. Baseline ────────────────────────────────────────────────────
        baseline_state = baseline_ix.step(action=None)

        # ── 2. Q-Learning ──────────────────────────────────────────────────
        ql_prev   = ql_ix.queues[:]
        ql_action = ql_agent.choose_action(ql_prev)
        ql_state  = ql_ix.step(action=ql_action)
        ql_reward = ql_ix.reward()
        ql_agent.update(ql_prev, ql_action, ql_reward, ql_ix.queues)

        ql_q_values = ql_agent.q_table[
            ql_agent._state_idx(ql_ix.queues)
        ].tolist()

        # ── 3. DQN ─────────────────────────────────────────────────────────
        if dqn_model_loaded:
            dqn_obs    = dqn_ix.obs()
            dqn_action, dqn_qv = dqn_agent.choose_action(dqn_obs)
            dqn_state  = dqn_ix.step(action=dqn_action)
            dqn_payload = {
                **dqn_state,
                "lights"      : phase_to_lights(dqn_state["phase"]),
                "action"      : dqn_action,
                "q_values"    : [round(v, 3) for v in dqn_qv],
                "engine"      : "ready",
                "engine_msg"  : "ONNX Engine: Ready",
            }
        else:
            # Model absent – return error payload, do NOT step dqn_ix
            dqn_payload = {
                "engine"     : "offline",
                "engine_msg" : "ONNX Engine: Offline – traffic_model.onnx not found",
                "error"      : dqn_agent.error or "traffic_model.onnx not found",
                "queues"     : [0, 0, 0, 0],
                "phase"      : 0,
                "lights"     : phase_to_lights(0),
                "avg_wait"   : 0,
                "cars_cleared": 0,
                "action"     : None,
                "q_values"   : [0.0, 0.0],
            }

        return {
            "ok"               : True,
            "ql_weights_loaded": ql_weights_loaded,
            "dqn_model_loaded" : dqn_model_loaded,
            "baseline"         : {
                **baseline_state,
                "lights": phase_to_lights(baseline_state["phase"]),
            },
            "q_learning"       : {
                **ql_state,
                "lights"   : phase_to_lights(ql_state["phase"]),
                "action"   : ql_action,
                "reward"   : round(ql_reward, 2),
                "q_values" : ql_q_values,
            },
            "dqn_agent"        : dqn_payload,
            "logs"             : log_messages[-10:],
        }

    except Exception as exc:
        _log(f"❌ sim-step error: {exc}")
        return {"ok": False, "error": str(exc), "logs": log_messages[-10:]}


@app.post("/reset")
def reset():
    """Reset all three intersections."""
    global baseline_ix, ql_ix, dqn_ix
    baseline_ix = Intersection()
    ql_ix       = Intersection()
    dqn_ix      = Intersection()
    _log("🔄 All three simulations reset")
    return {"ok": True}


@app.post("/train")
def train(steps: int = 2000):
    """
    Live Q-Learning training (2 000 steps by default).
    DQN training must be done locally with train_dqn.py – PyTorch is not
    included in the Koyeb image to keep it lightweight.
    """
    try:
        train_ix = Intersection()
        trainer  = QLearningAgent(lr=0.1, gamma=0.95, epsilon=0.3)

        for _ in range(steps):
            prev   = train_ix.queues[:]
            action = trainer.choose_action(prev)
            train_ix.step(action=action)
            reward = train_ix.reward()
            trainer.update(prev, action, reward, train_ix.queues)

        ql_agent.q_table = trainer.q_table.copy()
        ql_agent.save_weights(str(WEIGHTS_PATH))

        global ql_weights_loaded
        ql_weights_loaded = True
        _log(f"✅ Q-Learning training complete ({steps} steps). Weights saved.")
        return {"ok": True, "steps": steps}
    except Exception as exc:
        _log(f"❌ train error: {exc}")
        return {"ok": False, "error": str(exc)}


@app.post("/reload-dqn")
def reload_dqn():
    """
    Hot-reload traffic_model.onnx without restarting the server.
    Useful after copying a freshly trained model into the container.
    """
    global dqn_model_loaded
    if not ONNX_PATH.exists():
        return {"ok": False, "error": "traffic_model.onnx not found"}
    dqn_model_loaded = dqn_agent.load(str(ONNX_PATH))
    msg = "✅ DQN model reloaded" if dqn_model_loaded else f"❌ Reload failed: {dqn_agent.error}"
    _log(msg)
    return {"ok": dqn_model_loaded, "message": msg}
