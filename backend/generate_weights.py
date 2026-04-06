"""
generate_weights.py
-------------------
Run this once locally (or in CI) to produce pretrained_weights.json.
The file is bundled into the Docker image so the agent works immediately
on Koyeb without a live training session.

Usage:
    python generate_weights.py          # default 20 000 steps
    python generate_weights.py 50000    # more steps = better weights
"""

import json
import random
import sys
import numpy as np


N_BINS    = 5
N_STATES  = N_BINS ** 4   # 625
N_ACTIONS = 2
ARRIVAL   = 0.4
DEPART    = 2


def bin_q(q):
    if q == 0:  return 0
    if q <= 3:  return 1
    if q <= 6:  return 2
    if q <= 10: return 3
    return 4


def state_idx(queues):
    idx = 0
    for q in queues:
        idx = idx * N_BINS + bin_q(q)
    return idx


def simulate(steps=20_000, lr=0.1, gamma=0.95, eps=0.3):
    q_table = np.zeros((N_STATES, N_ACTIONS))
    queues  = [0, 0, 0, 0]
    phase   = 0

    for _ in range(steps):
        # ε-greedy action
        if random.random() < eps:
            action = random.randint(0, 1)
        else:
            action = int(np.argmax(q_table[state_idx(queues)]))

        prev = queues[:]
        phase = action

        # arrivals
        queues = [q + (1 if random.random() < ARRIVAL else 0) for q in queues]

        # departures
        green = [0, 1] if phase == 0 else [2, 3]
        for i in range(4):
            if i in green:
                queues[i] = max(0, queues[i] - DEPART)

        reward = -float(sum(queues))

        s      = state_idx(prev)
        s_next = state_idx(queues)
        td     = reward + gamma * np.max(q_table[s_next]) - q_table[s, action]
        q_table[s, action] += lr * td

    return q_table


if __name__ == "__main__":
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 20_000
    print(f"Training for {n:,} steps …")
    qt = simulate(n)
    out = {"q_table": qt.tolist()}
    with open("pretrained_weights.json", "w") as f:
        json.dump(out, f)
    print("✅  pretrained_weights.json written")
