# Tracing / Alienation (《溯源与异化》)

[中文说明](README.zh-CN.md) | English

> **"Tracing / Alienation"** is a generative art project exploring the boundary between mathematical determinism and digital mutation.
> 
> The project translates the deterministic paths of mathematical formulas into sensory visual entities. Taking the Clifford attractor equation as its logical origin (*Tracing*), it introduces micro-chaotic perturbations into strict algorithm tracks, prompting geometric rules to evolve into organic, high-dimensional structures (*Alienation*). Hovering between **the ephemeral digital flow and the absolute high-fidelity capture**, the project investigates how code transcends its original logic at the edge of algorithmic determinism, self-splitting and mutating into an alienated visual monument.

---

## Key Features

- **Dual-Rendering Architecture**: Native WebGL fragment shaders for instant, 60fps interactive web preview combined with parallel JIT-compiled CPU (Numba/NumPy) rendering for extreme high-fidelity capture.
- **Shared Parametric Contract**: Consistent mathematical representation controlled by canonical schemas in `modules/<family>/schema.json` supporting Clifford, Peter de Jong, and Svensson attractor families.
- **Sensory Technical Translation**: Interactive sliders mapped directly to technical fields (e.g., particle density, chaos perturbation, exposure, and gamma).
- **CreationSnapshot & VisualAnchor Management**: Offline creation snapshot and visual anchor management with bidirectional synchronization between SQLite database records and the browser's local candidate list.

## Quick Start

```bash
# 1. Install dependencies
uv sync

# 2. Run backend FastAPI server (port 8000)
cd backend && uv run uvicorn main:app --reload --port 8000

# 3. Install frontend dependencies
cd ../frontend && pnpm install

# 4. Start frontend Vite dev server
pnpm dev
```

## Running Tests

```bash
# Backend unit & integration tests
cd backend && uv run pytest --cov

# Frontend vitest suite
cd frontend && pnpm test --run
```

## Project Directory Layout

- `frontend/` — React + TS + Vite + native WebGL progressive/single-pass canvas.
- `backend/` — FastAPI + SQLite creation snapshot / visual anchor management + offline render queue.
- `modules/` — Abstract mathematical modules containing parameter schemas and offline CPU renderers.
- `tests/` — Cross-end mathematical determinism and regression test suite.
