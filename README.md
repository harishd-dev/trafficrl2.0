# 🚦 Traffic Light Optimizer — Baseline · Q-Learning · DQN

A real-time dashboard that runs **three simultaneous traffic-intersection
simulations** and lets you watch a Deep Q-Network beat a hand-tuned rule
system — live, in the browser.

```
backend/   → FastAPI + Q-Learning + DQN via ONNX Runtime  (deploy → Koyeb)
frontend/  → React + Vite + Tailwind  (deploy → Vercel)
```

---

## What's inside

| Agent | Algorithm | Runtime | File |
|---|---|---|---|
| **Baseline** | Fixed 30-second green/red cycle | Python | `main.py` |
| **Q-Learning** | Tabular Q-table, 625 states, TD(0) | Python + NumPy | `main.py` |
| **DQN Agent** | Double-DQN, 3-layer MLP | ONNX Runtime | `traffic_model.onnx` |

The DQN is **trained locally** with PyTorch (`train_dqn.py`) then exported
to a self-contained `.onnx` file that the server loads with `onnxruntime` —
no PyTorch on the server, keeping the Docker image lean.

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│  React Dashboard  (Vercel)                              │
│                                                         │
│  [Baseline] │ [Q-Learning] │ [DQN Agent]                │
│                                                         │
│  polls GET /sim-step every 800 ms                       │
└──────────────────────────┬──────────────────────────────┘
                           │ HTTP / JSON
┌──────────────────────────▼──────────────────────────────┐
│  FastAPI Backend  (Koyeb)                               │
│                                                         │
│  Startup                                                │
│    ├─ load pretrained_weights.json  → Q-Learning agent  │
│    └─ load traffic_model.onnx       → DQN agent (ORT)   │
│         if missing → engine="offline", no crash         │
│                                                         │
│  GET  /sim-step   → tick all 3 sims, return JSON        │
│  POST /train      → re-train Q-table (2 000 steps)      │
│  POST /reset      → restart all 3 intersections         │
│  POST /reload-dqn → hot-swap ONNX model, no restart     │
└─────────────────────────────────────────────────────────┘

Local machine only
┌─────────────────────────────────────────────────────────┐
│  train_dqn.py  (PyTorch — NOT on Koyeb)                 │
│    Double-DQN · Experience Replay · ε-decay             │
│    → exports traffic_model.onnx                         │
│  generate_weights.py  (NumPy only)                      │
│    → exports pretrained_weights.json                    │
└─────────────────────────────────────────────────────────┘
```

---

## How each agent makes decisions

### 1 — Baseline (Fixed Cycle)

No intelligence. Flips phase every **30 ticks**:

```
tick 0-29  → N+S green, E+W red
tick 30-59 → N+S red,   E+W green
tick 60    → repeat
```

### 2 — Q-Learning Agent

Classic tabular Reinforcement Learning.

**State encoding:**
Each of the 4 lane queues (N, S, E, W) is bucketed into 5 bins:

| Queue length | Bin |
|---|---|
| 0 cars | 0 |
| 1–3 cars | 1 |
| 4–6 cars | 2 |
| 7–10 cars | 3 |
| 11+ cars | 4 |

4 lanes × 5 bins = **5⁴ = 625 discrete states**

**Action space:** `0` = keep N+S green · `1` = keep E+W green

**Reward:** `r = −(N + S + E + W)` — negative total queue; minimise waiting.

**Bellman update (every tick):**
```
Q(s, a) ← Q(s, a) + α · [r + γ · max Q(s') − Q(s, a)]
           α = 0.10 (learning rate)
           γ = 0.95 (discount factor)
```

**Exploration:** ε-greedy with ε = 0.05 at inference
(exploits learned table 95% of the time).

The Q-table is pre-trained for 30 000 steps offline (`generate_weights.py`)
and baked into the Docker image as `pretrained_weights.json`.
The `/train` endpoint can refine it live (2 000 more steps).

### 3 — DQN Agent (Deep Q-Network)

Neural Q-function instead of a lookup table — can generalise across
unseen queue combinations rather than memorising each of 625 slots.

**Network architecture:**
```
Input  float32[1, 4]  ← normalised queues  (queue ÷ 15, clamped 0–1)
  │
  ├─ Linear(4 → 64) + ReLU
  ├─ Linear(64 → 64) + ReLU
  └─ Linear(64 → 2)
  │
Output float32[1, 2]  ← Q(s, NS-green) · Q(s, EW-green)
```

**Training algorithm:** Double-DQN
- Separate *policy* network (updated every step) and *target* network
  (synced every 500 steps) — prevents overestimation of Q-values.
- Experience Replay buffer (20 000 transitions) breaks correlation
  between consecutive samples.
- Shaped reward: `+0.5` per car cleared · `−0.1` per waiting car
- ε decays linearly from 1.0 → 0.05 over 20 000 steps.

**Inference (on Koyeb):**
PyTorch is **not** installed on the server. The trained model is loaded
from `traffic_model.onnx` by `onnxruntime` — a ~7 MB wheel vs ~800 MB
for the full PyTorch stack. If the `.onnx` file is absent, the DQN
column displays a structured offline card; the rest of the API keeps
running normally.

---

## File structure

```
traffic-light-optimizer/
│
├── backend/
│   ├── main.py                  FastAPI app — all 3 agents + 5 endpoints
│   ├── generate_weights.py      Offline Q-table training (NumPy only)
│   ├── train_dqn.py             Local DQN training + ONNX export (PyTorch)
│   ├── pretrained_weights.json  Q-table trained for 30 000 steps (bundled)
│   ├── traffic_model.onnx       DQN weights — generate locally, then add here
│   ├── requirements.txt         fastapi · uvicorn · numpy · gymnasium · onnxruntime
│   └── Dockerfile               Multi-stage build for Koyeb
│
└── frontend/
    ├── src/
    │   ├── App.jsx              Full dashboard — all components in one file
    │   ├── main.jsx             React entry point
    │   └── index.css            Tailwind base + CSS custom properties
    ├── index.html
    ├── vite.config.js           Dev proxy → localhost:8000
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── vercel.json              SPA rewrite rule
    ├── .env.example             VITE_API_URL template
    └── package.json
```

---

## Quickstart — local development

### Step 1 — Backend

```bash
cd backend

# Install server dependencies (no PyTorch needed here)
pip install -r requirements.txt

# (Optional) regenerate Q-Learning weights from scratch
python generate_weights.py 30000

# Start the API server
uvicorn main:app --reload --port 8000
```

The server starts immediately. Q-Learning is ready (weights pre-loaded).
DQN shows "ONNX Engine: Offline" until you add the model file (Step 2).

### Step 2 — Train the DQN locally (optional but recommended)

```bash
# Install PyTorch + ONNX tooling — local only, NOT added to requirements.txt
pip install torch numpy onnx onnxruntime

# Train for 40 000 steps (~60 s on a modern laptop)
python train_dqn.py

# For a stronger model use more steps
python train_dqn.py --steps 80000 --lr 5e-4

# Copy the exported model next to main.py
cp traffic_model.onnx backend/
```

After copying, call `POST /reload-dqn` to hot-swap the model into a
running server, or simply restart `uvicorn`.

### Step 3 — Frontend

```bash
cd frontend

# Point the dev server at the local backend
cp .env.example .env.local
# Edit .env.local:  VITE_API_URL=http://localhost:8000

npm install
npm run dev
```

Open **http://localhost:5173**, press **▶ Run** and all three intersections
start ticking together.

---

## Deployment

### Backend → Koyeb (free tier)

1. Push `backend/` to a GitHub repository.
2. Koyeb dashboard → **Create Service** → **GitHub**.
3. Builder: **Dockerfile** (auto-detected).
4. Koyeb injects `$PORT` at runtime — the `CMD` already reads it.
5. No extra environment variables required.
   - `pretrained_weights.json` is baked into the image; Q-Learning works
     immediately without a live training session.
   - To enable DQN: run `train_dqn.py` locally, place `traffic_model.onnx`
     in `backend/`, uncomment `# COPY traffic_model.onnx .` in the
     `Dockerfile`, then rebuild and redeploy.

> **Free-tier sleep behaviour:** Koyeb free instances sleep after ~5 minutes
> of inactivity. The React frontend handles this gracefully — it shows a
> **Backend Timeout** chip and keeps retrying every 800 ms. The first
> request after wake-up may take ~10 seconds; subsequent ticks are instant.

### Frontend → Vercel (free tier)

```bash
cd frontend
vercel        # follow the CLI prompts
# — or — import the GitHub repo from the Vercel dashboard
```

Add one environment variable in **Vercel → Project → Settings →
Environment Variables**:

```
Name   : VITE_API_URL
Value  : https://your-service-name.koyeb.app
```

Trigger a redeploy after saving. Vite bakes `VITE_*` variables into the
JavaScript bundle at build time, so the change requires a new deployment.

---

## API reference

| Method | Path | Description |
|---|---|---|
| `GET` | `/` | Health check; returns `ql_weights_loaded`, `dqn_model_loaded`, `ort_available` |
| `GET` | `/sim-step` | Advance all 3 simulations one tick; returns full state JSON |
| `POST` | `/reset` | Restart all 3 intersections from zero |
| `POST` | `/train?steps=N` | Re-train Q-table for N steps (default 2 000); saves `pretrained_weights.json` |
| `POST` | `/reload-dqn` | Hot-reload `traffic_model.onnx` without restarting the server |

### `/sim-step` — full response schema

```jsonc
{
  "ok": true,
  "ql_weights_loaded": true,
  "dqn_model_loaded": true,

  // ── Baseline ──────────────────────────────────────────────────
  "baseline": {
    "queues":       [3, 2, 5, 1],          // [N, S, E, W] cars waiting
    "phase":        0,                     // 0 = NS green, 1 = EW green
    "lights":       { "N":"green", "S":"green", "E":"red", "W":"red" },
    "avg_wait":     4.21,                  // cumulative avg wait / step
    "cars_cleared": 148,
    "total_wait":   892
  },

  // ── Q-Learning ────────────────────────────────────────────────
  "q_learning": {
    "queues":       [1, 1, 2, 0],
    "phase":        1,
    "lights":       { "N":"red", "S":"red", "E":"green", "W":"green" },
    "avg_wait":     2.85,
    "cars_cleared": 201,
    "total_wait":   603,
    "action":       1,                     // action chosen this tick
    "reward":       -4.0,                  // r = -(sum of queues)
    "q_values":     [-12.3, -8.7]          // Q(s, NS) · Q(s, EW)
  },

  // ── DQN Agent — model loaded ──────────────────────────────────
  "dqn_agent": {
    "queues":       [0, 1, 1, 0],
    "phase":        1,
    "lights":       { "N":"red", "S":"red", "E":"green", "W":"green" },
    "avg_wait":     2.10,
    "cars_cleared": 219,
    "total_wait":   441,
    "action":       1,
    "q_values":     [0.412, 0.887],        // raw neural-net Q-value output
    "engine":       "ready",
    "engine_msg":   "ONNX Engine: Ready"
  },

  // ── DQN Agent — model NOT found (offline state) ───────────────
  // "dqn_agent": {
  //   "engine":       "offline",
  //   "engine_msg":   "ONNX Engine: Offline – traffic_model.onnx not found",
  //   "error":        "traffic_model.onnx not found",
  //   "queues":       [0, 0, 0, 0],
  //   "avg_wait":     0,
  //   "cars_cleared": 0,
  //   "action":       null,
  //   "q_values":     [0.0, 0.0]
  // },

  "logs": [
    "[12:01:05] ✅ Q-Learning weights loaded",
    "[12:01:05] ✅ DQN model loaded from traffic_model.onnx"
  ]
}
```

---

## Dashboard UI guide

| Control / Component | What it does |
|---|---|
| **▶ Run / ⏸ Pause** | Starts or stops the 800 ms polling loop |
| **⚡ Train Q** | Calls `POST /train` — runs 2 000 more Q-Learning steps |
| **↺ Reset** | Calls `POST /reset` — clears all intersection stats |
| **Status chips** | Live `Step N`, `Q-Weights ✓/–`, `ONNX ✓/–`, error states |
| **Intersection panels** | Animated traffic lights, car-queue dot grids, per-lane counts, avg wait, vehicles cleared, Q-values debug row |
| **ONNX Engine badge** | Shows `● ONNX Engine: Ready` or `○ ONNX Engine: Offline` on the DQN panel |
| **Metrics panel** | Progress bars comparing all active agents; best performer marked ★ |
| **System Logs tab** | Colour-coded backend log stream |
| **Raw JSON tab** | Full live `/sim-step` payload for debugging |

---

## Dependency summary

### Server (`requirements.txt` — installed in Koyeb Docker image)

| Package | Version | Purpose |
|---|---|---|
| `fastapi` | 0.111.0 | HTTP framework |
| `uvicorn[standard]` | 0.29.0 | ASGI server |
| `numpy` | 1.26.4 | Q-table arithmetic |
| `gymnasium` | 0.29.1 | RL environment interface |
| `pydantic` | 2.7.1 | Request/response validation |
| `onnxruntime` | 1.18.0 | DQN inference — no PyTorch needed |

### Local training only (never added to `requirements.txt`)

```bash
pip install torch numpy onnx onnxruntime
```

| Package | Purpose |
|---|---|
| `torch` | DQN training — Double-DQN backprop |
| `onnx` | ONNX graph validation post-export |
| `onnxruntime` | Post-export inference verification |

---

## Troubleshooting

**DQN column shows "ONNX Engine: Offline"**
Run `train_dqn.py` locally, copy `traffic_model.onnx` into `backend/`,
uncomment `COPY traffic_model.onnx .` in the `Dockerfile`, rebuild and
redeploy to Koyeb. Or call `POST /reload-dqn` if you have placed the file
into a running container manually.

**Backend Timeout chip in the UI**
The Koyeb free instance has gone to sleep. Wait ~10 seconds — it wakes on
the next poll automatically. No action required.

**`onnxruntime` import error on Koyeb**
Confirm `onnxruntime==1.18.0` is in `requirements.txt` and that the Docker
build log shows a successful `pip install`. Check Koyeb build logs for
any platform-wheel issues (the `linux/amd64` wheel is always available).

**Q-values not improving after many steps**
Click **⚡ Train Q** several times, or regenerate weights locally with
a higher step count and redeploy:
```bash
python generate_weights.py 100000
```

**CORS error in the browser console**
The backend `CORSMiddleware` currently allows all origins (`"*"`). For
production, replace `"*"` in `main.py` with your exact Vercel URL:
```python
allow_origins=["https://your-app.vercel.app"]
```

**Vercel build fails with `VITE_API_URL` undefined**
The variable must be added in Vercel → Project → Settings → Environment
Variables *before* triggering a redeploy. `VITE_*` variables are baked
into the bundle at build time and are not available at runtime.

**`train_dqn.py` runs but Q-values don't converge**
Try a longer warmup or smaller learning rate:
```bash
python train_dqn.py --steps 100000 --lr 3e-4
```
The default 40 000 steps is sufficient for basic performance; 100 000
steps typically produces an agent that clearly outperforms the baseline.
