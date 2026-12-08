
# 🚦 Traffic Light Optimizer | AI-Powered Adaptive Traffic Control

<div align="center">

### Reinforcement Learning · Deep Learning · Real-Time Simulation · MLOps

An end-to-end intelligent traffic signal optimization system that compares traditional traffic control with Reinforcement Learning and Deep Reinforcement Learning through an interactive, real-time simulation dashboard.

[![Live Demo](https://img.shields.io/badge/Live_Demo-Launch_Application-00C853?style=for-the-badge&logo=vercel)](https://frontend-of-trafficrl2-0.vercel.app/)
[![Portfolio](https://img.shields.io/badge/Portfolio-Harish_D-2563EB?style=for-the-badge&logo=googlechrome)](https://harishps.vercel.app/)
[![GitHub](https://img.shields.io/badge/GitHub-Harish_D-181717?style=for-the-badge&logo=github)](https://github.com/harishd-dev)

![Python](https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white)
![PyTorch](https://img.shields.io/badge/PyTorch-EE4C2C?style=flat-square&logo=pytorch&logoColor=white)
![ONNX](https://img.shields.io/badge/ONNX-005CED?style=flat-square&logo=onnx)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

</div>

---

## 📌 Project Overview

Traditional traffic signal systems operate using predefined timing cycles, regardless of changing traffic density. This can result in unnecessary vehicle waiting times, inefficient traffic flow, and increased congestion.

This project explores an adaptive approach using Reinforcement Learning (RL) and Deep Reinforcement Learning (DRL) to optimize traffic signal decisions dynamically.

The application runs three independent traffic intersection simulations simultaneously, enabling real-time comparison between:

- Fixed-Time Traffic Control — conventional rule-based baseline.
- Q-Learning — tabular reinforcement learning.
- Double Deep Q-Network (DDQN) — neural network-based decision-making.

The system integrates machine learning model training, optimized inference, REST API development, interactive visualization, and cloud deployment into a complete end-to-end application.

---

## 🌐 Live Application

| Resource | Link |
|---|---|
| Interactive Dashboard | [Launch Live Demo](https://frontend-of-trafficrl2-0.vercel.app/) |
| Developer Portfolio | [Visit My Portfolio](https://harishps.vercel.app/) |
| GitHub Profile | [harishd-dev](https://github.com/harishd-dev) |

> The backend is hosted on a free-tier cloud instance. Initial requests may experience a cold-start delay.

### Try the application

1. Open the live dashboard.
2. Click **Run** to initialize the simulations.
3. Observe traffic signal decisions across all three agents.
4. Compare waiting times, vehicle throughput, and queue lengths.
5. Use **Train Q** to perform additional Q-Learning training.
6. Reset the simulation to begin a new comparison.

---

## ✨ Key Features

- Real-time simulation of three traffic control strategies.
- Adaptive traffic signal decisions using reinforcement learning.
- Double DQN architecture with experience replay.
- Pretrained Q-Learning model with 625 discrete states.
- Lightweight neural network inference using ONNX Runtime.
- Interactive performance comparison dashboard.
- Live Q-Learning retraining through REST APIs.
- Dynamic ONNX model reloading without restarting the server.
- Graceful fallback when the neural network model is unavailable.
- Docker-based backend deployment and cloud-hosted frontend.
- Real-time system logs and raw API response inspection.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| Programming | Python, JavaScript |
| Machine Learning | Reinforcement Learning, Q-Learning, Double DQN |
| Deep Learning | PyTorch |
| Model Inference | ONNX, ONNX Runtime |
| Numerical Computing | NumPy |
| Backend | FastAPI, Uvicorn, Pydantic |
| Frontend | React, Vite, Tailwind CSS |
| Containerization | Docker |
| Backend Deployment | Koyeb |
| Frontend Deployment | Vercel |
| Version Control | Git, GitHub |

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[User] --> B[React Dashboard - Vercel]
    B <-->|REST API / JSON| C[FastAPI Backend - Koyeb]

    C --> D[Fixed-Time Controller]
    C --> E[Q-Learning Agent]
    C --> F[Double DQN Agent]

    G[Offline Q-Learning Training] --> H[Pretrained Q-Table]
    H --> E

    I[PyTorch Model Training] --> J[ONNX Model Export]
    J --> K[ONNX Runtime]
    K --> F

    D --> L[Simulation Metrics]
    E --> L
    F --> L

    L --> C
```

### Architecture Design

The system separates model training from production inference.

Deep learning models are trained locally using PyTorch and exported to ONNX format. The deployed backend uses ONNX Runtime instead of requiring the complete PyTorch framework.

This approach reduces deployment dependencies while allowing the application to perform neural network inference in a resource-constrained cloud environment.

The frontend communicates with the FastAPI backend through REST endpoints, polling simulation state every 800 milliseconds.

---

## 🧠 Reinforcement Learning Implementation

### 01 — Fixed-Time Traffic Controller

The baseline agent represents conventional traffic signal management.

- Fixed 30-tick signal cycle.
- Alternates between North–South and East–West traffic.
- Does not adapt to changing queue lengths.
- Provides a reference for evaluating learning-based approaches.

### 02 — Q-Learning Agent

A model-free reinforcement learning algorithm that learns traffic signal decisions through interaction with the simulated environment.

#### State Space

Each of the four traffic lanes is discretized into five queue-length categories.

| Queue Length | State Bin |
|---|---|
| 0 vehicles | 0 |
| 1–3 vehicles | 1 |
| 4–6 vehicles | 2 |
| 7–10 vehicles | 3 |
| 11+ vehicles | 4 |

Total state space:

**5⁴ = 625 discrete states**

#### Action Space

| Action | Decision |
|---|---|
| 0 | North–South green |
| 1 | East–West green |

#### Reward Function

```text
Reward = -(North + South + East + West)
```

The objective is to minimize the total number of waiting vehicles.

#### Bellman Update

```math
Q(s,a) \leftarrow Q(s,a) +
\alpha \left[r+\gamma\max_{a'}Q(s',a')-Q(s,a)\right]
```

#### Hyperparameters

| Parameter | Value |
|---|---|
| Learning Rate | 0.10 |
| Discount Factor | 0.95 |
| Exploration Rate | 0.05 |
| Offline Training Steps | 30,000 |
| Default Online Retraining Steps | 2,000 |
| State Space | 625 |
| Action Space | 2 |

The pretrained Q-table is bundled with the backend, allowing the agent to operate immediately after deployment.

---

### 03 — Double Deep Q-Network (DDQN)

The deep reinforcement learning agent replaces the traditional Q-table with a neural network that approximates action-value functions.

Unlike tabular Q-Learning, the neural network can generalize across normalized traffic queue combinations.

#### Neural Network Architecture

```mermaid
flowchart TD
    A[Input Layer - 4 Normalized Queue Values]
    A --> B[Linear Layer - 64 Neurons]
    B --> C[ReLU Activation]
    C --> D[Linear Layer - 64 Neurons]
    D --> E[ReLU Activation]
    E --> F[Output Layer - 2 Q-Values]
    F --> G[Action Selection]
```

| Layer | Configuration |
|---|---|
| Input | 4 normalized queue values |
| Hidden Layer 1 | 64 neurons + ReLU |
| Hidden Layer 2 | 64 neurons + ReLU |
| Output | 2 action Q-values |

#### Training Strategy

- Double DQN algorithm to mitigate Q-value overestimation.
- Separate policy and target networks.
- Experience replay to reduce correlation between training samples.
- Epsilon-greedy exploration with linear decay.
- Reward shaping based on vehicle throughput and queue lengths.

#### Training Configuration

| Parameter | Value |
|---|---|
| Default Training Steps | 40,000 |
| Replay Buffer Capacity | 20,000 |
| Target Network Synchronization | Every 500 steps |
| Initial Epsilon | 1.0 |
| Final Epsilon | 0.05 |
| Exploration Decay Steps | 20,000 |
| Model Framework | PyTorch |
| Export Format | ONNX |
| Inference Engine | ONNX Runtime |

#### Reward Function

```text
Reward = (0.5 × Vehicles Cleared)
         - (0.1 × Waiting Vehicles)
```

The reward encourages efficient vehicle movement while penalizing congestion.

---

## 📊 Model Comparison & Evaluation

| Characteristic | Fixed-Time | Q-Learning | Double DQN |
|---|---|---|---|
| Decision Strategy | Rule-based | Learned Q-table | Neural network |
| Adaptive Control | No | Yes | Yes |
| State Representation | Fixed timing | Discrete queues | Normalized queues |
| Training Required | No | Yes | Yes |
| Generalization | Limited | Discrete state-based | Function approximation |
| Runtime | Python | NumPy | ONNX Runtime |

### Performance Metrics

The dashboard exposes the following metrics for comparative evaluation:

- Average waiting time.
- Total cumulative waiting time.
- Vehicles successfully cleared.
- Queue length per traffic lane.
- Agent-selected actions.
- Predicted Q-values.
- Simulation step count.

The objective is to evaluate whether adaptive reinforcement learning strategies can improve traffic efficiency compared with a conventional fixed-time controller.

### Evaluation Scope

This project evaluates traffic control strategies within a simulated four-direction intersection.

Performance depends on traffic arrival patterns, simulation duration, training configuration, and reward design. The live dashboard provides interactive comparisons rather than a fixed, independently validated performance benchmark.

---

## ⚙️ ML Engineering & Deployment Pipeline

```mermaid
flowchart LR
    A[Traffic Environment] --> B[PyTorch Training]
    B --> C[Trained DDQN Model]
    C --> D[ONNX Export]
    D --> E[ONNX Runtime]
    E --> F[FastAPI Service]
    F --> G[React Dashboard]
```

### Engineering Decisions

**Training–Inference Separation**

PyTorch is used for offline training, while ONNX Runtime handles deployed inference.

**Lightweight Deployment**

The backend avoids installing the complete PyTorch training framework, reducing deployment overhead.

**Model Hot Reloading**

The ONNX model can be reloaded through a dedicated API endpoint without restarting the application.

**Fault Tolerance**

If the ONNX model is unavailable, the DQN agent reports an offline state while the remaining simulation agents continue operating.

**Interactive Retraining**

The Q-Learning agent supports additional training through the dashboard and backend API.

---

## 🖥️ Interactive Dashboard

| Component | Functionality |
|---|---|
| Run / Pause | Control real-time simulation |
| Train Q | Execute additional Q-Learning training |
| Reset | Restart all intersection simulations |
| Intersection Visualization | Display traffic signals and vehicle queues |
| Performance Metrics | Compare agent behavior |
| Model Status | Monitor Q-table and ONNX model availability |
| System Logs | Inspect backend events |
| Raw JSON | Examine live API responses |

---

## 🔌 REST API Documentation

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Service health and model status |
| GET | `/sim-step` | Advance all simulations by one step |
| POST | `/train?steps=N` | Retrain the Q-Learning agent |
| POST | `/reset` | Reset all simulation environments |
| POST | `/reload-dqn` | Reload the ONNX model |

### Example Simulation Response

The following is an illustrative API response, not a measured benchmark result.

```json
{
  "ok": true,
  "ql_weights_loaded": true,
  "dqn_model_loaded": true,
  "baseline": {
    "queues": [3, 2, 5, 1],
    "phase": 0,
    "avg_wait": 4.21,
    "cars_cleared": 148
  },
  "q_learning": {
    "queues": [1, 1, 2, 0],
    "phase": 1,
    "avg_wait": 2.85,
    "cars_cleared": 201,
    "action": 1,
    "reward": -4.0
  },
  "dqn_agent": {
    "queues": [0, 1, 1, 0],
    "phase": 1,
    "avg_wait": 2.10,
    "cars_cleared": 219,
    "action": 1,
    "q_values": [0.412, 0.887],
    "engine": "ready"
  }
}
```

---

## 📁 Project Structure

```text
traffic-light-optimizer/
│
├── backend/
│   ├── main.py
│   ├── generate_weights.py
│   ├── train_dqn.py
│   ├── pretrained_weights.json
│   ├── traffic_model.onnx
│   ├── requirements.txt
│   └── Dockerfile
│
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   ├── vercel.json
│   ├── .env.example
│   └── package.json
│
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

- Python
- Node.js and npm
- Git
- Docker (optional)

### Step 1 — Backend Setup

```bash
cd backend

pip install -r requirements.txt

uvicorn main:app --reload --port 8000
```

The backend loads the pretrained Q-Learning weights automatically.

### Step 2 — Train the Q-Learning Agent (Optional)

```bash
python generate_weights.py 30000
```

For additional training:

```bash
python generate_weights.py 100000
```

### Step 3 — Train and Export the DDQN Model

Install local training dependencies:

```bash
pip install torch numpy onnx onnxruntime
```

Train the model:

```bash
python train_dqn.py
```

For extended training:

```bash
python train_dqn.py --steps 80000 --lr 5e-4
```

Ensure the exported `traffic_model.onnx` file is located in the `backend/` directory.

Restart the backend or reload the model:

```bash
curl -X POST http://localhost:8000/reload-dqn
```

### Step 4 — Frontend Setup

```bash
cd frontend

npm install
```

Create a `.env.local` file:

```env
VITE_API_URL=http://localhost:8000
```

Start the development server:

```bash
npm run dev
```

Open:

```text
http://localhost:5173
```

---

## ☁️ Cloud Deployment

### Backend — Koyeb

- Deploy the backend using the included Dockerfile.
- Bundle pretrained Q-Learning weights.
- Include the exported ONNX model in the Docker build.
- Enable the ONNX model COPY instruction in the Dockerfile.
- Deploy and expose the FastAPI service.

### Frontend — Vercel

Configure the backend endpoint in the Vercel environment variables:

```env
VITE_API_URL=https://your-service-name.koyeb.app
```

Redeploy the frontend after updating environment variables.

### Deployment Considerations

- Free-tier backend instances may enter sleep mode.
- The frontend retries requests during backend cold starts.
- ONNX Runtime enables inference without installing PyTorch.
- Missing ONNX models are handled without terminating the backend.
- Production CORS configuration should restrict allowed origins.

---

## 🔧 Troubleshooting

| Issue | Recommended Solution |
|---|---|
| ONNX Engine Offline | Train, export and include the ONNX model |
| Backend Timeout | Allow the cloud instance to complete its cold start |
| Q-Learning Not Improving | Increase training steps |
| ONNX Runtime Import Error | Verify dependencies and Docker build logs |
| CORS Error | Configure the deployed frontend origin |
| Undefined API URL | Set `VITE_API_URL` and redeploy |
| DQN Training Instability | Adjust learning rate or extend training |

---

## 🎯 Technical Competencies Demonstrated

This project demonstrates practical implementation across the machine learning application lifecycle:

- Reinforcement learning problem formulation.
- State-space and action-space design.
- Reward engineering.
- Neural network architecture design.
- Double DQN training and experience replay.
- Model serialization and ONNX conversion.
- Optimized machine learning inference.
- REST API development.
- Full-stack application integration.
- Containerized cloud deployment.
- Interactive model performance evaluation.
- Runtime error handling and model availability monitoring.

---

## 🔮 Future Enhancements

- Multi-intersection traffic network optimization.
- Integration with SUMO traffic simulation.
- Computer vision-based vehicle detection.
- Real-world traffic density estimation.
- Emergency vehicle prioritization.
- Pedestrian-aware traffic signal control.
- Reproducible benchmarking across multiple random seeds.
- Comparative evaluation across different traffic distributions.
- Experiment tracking and model versioning.
- CI/CD automation and automated testing.

---

## 👨‍💻 About the Developer

**Harish D**

Applied Data Science | Artificial Intelligence | Machine Learning

Interested in building intelligent, data-driven applications that combine machine learning research with practical software engineering and deployment.

[![Portfolio](https://img.shields.io/badge/Portfolio-Visit_Website-2563EB?style=for-the-badge&logo=vercel)](https://harishps.vercel.app/)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=for-the-badge&logo=linkedin)](https://www.linkedin.com/in/harishd-dev/)
[![GitHub](https://img.shields.io/badge/GitHub-Follow-181717?style=for-the-badge&logo=github)](https://github.com/harishd-dev)

---

<div align="center">

**Built with Python, Reinforcement Learning, and a focus on practical AI engineering.**

⭐ If you find this project interesting, consider starring the repository.

</div>
