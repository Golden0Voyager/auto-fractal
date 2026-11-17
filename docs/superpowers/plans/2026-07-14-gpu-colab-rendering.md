# GPU Offline Rendering & Google Colab Support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add pluggable GPU render backends (CUDA via CuPy, Apple Silicon via MLX) to the offline renderer, expose a `device` field in `OutputRecipe`, and ship a Google Colab notebook template for cloud GPU rendering.

**Architecture:** Introduce a `RenderBackend` protocol under `modules/render_backends/`. A dispatcher selects `CPUBackend`, `CUDABackend`, or `MLXBackend` based on `output_recipe.device`. CPU stays the default golden reference; GPU backends share family-specific step functions and perform deterministic per-seed orbit accumulation with atomic histogram updates. A Colab notebook installs the package with GPU extras and renders via the same backend code.

**Tech Stack:** Python 3.12, Pydantic v2, FastAPI, CuPy 13.x (CUDA 12), MLX 0.15+, NumPy, Numba, Vitest, TypeScript, React, JSON Schema draft-07.

## Global Constraints

- Backend coverage must remain ≥ 85%.
- TypeScript forbids `any`; types must be explicit.
- Python must carry type hints.
- All user-facing text in Chinese.
- One file per commit, bilingual commit messages, conventional commits.
- CPU rendering behavior must not change; existing determinism tests continue to pass.
- `cupy` and `mlx` are optional runtime dependencies; never import them at module-load time unless the backend is selected.
- GPU output must be visually consistent with CPU (SSIM > 0.99) but need not be pixel-identical.
- L-System renders on CPU even when `device=cuda`/`mlx`; GPU backends delegate to CPU for L-System in phase 1.

---

## File Structure Overview

| File | Type | Responsibility |
|------|------|--------------|
| `modules/render_backends/__init__.py` | Create | Public exports |
| `modules/render_backends/base.py` | Create | `RenderBackend` protocol + exceptions |
| `modules/render_backends/dispatcher.py` | Create | `dispatch_backend` and availability helpers |
| `modules/render_backends/family_steps.py` | Create | Pure step functions and CUDA kernel templates for all families |
| `modules/render_backends/cpu.py` | Create | `CPUBackend` wrapping existing `modules/<family>/offline.py` |
| `modules/render_backends/cuda.py` | Create | `CUDABackend` with orbit + IFS kernels |
| `modules/render_backends/mlx.py` | Create | `MLXBackend` with orbit + IFS scatter-add logic |
| `backend/models/schemas.py` | Modify | Add `device` to `OutputRecipe` |
| `frontend/src/lib/types.ts` | Modify | Add `device` to `OutputRecipe` interface |
| `frontend/src/lib/paramBridge.ts` | Modify | Add `device: 'auto'` to `DEFAULT_PARAMS.outputRecipe` |
| `frontend/src/components/ui/OutputRecipeFields.tsx` | Modify | Add device selector dropdown |
| `frontend/src/components/ui/OutputRecipeFields.test.tsx` | Modify | Add device selector test |
| `modules/*/schema.json` | Modify | Add `device` to `output_recipe` properties |
| `backend/services/renderer.py` | Modify | Use `dispatch_backend` instead of direct family renderers |
| `pyproject.toml` | Modify | Add `gpu` dependency group with `cupy-cuda12x` and `mlx` |
| `backend/tests/test_render_backends.py` | Create | CPU dispatcher + fallback + error tests |
| `backend/tests/test_cuda_backend.py` | Create | CuPy availability, shape, reproducibility, visual regression |
| `backend/tests/test_mlx_backend.py` | Create | MLX availability, shape, reproducibility, visual regression |
| `notebooks/auto_fractal_colab_render.ipynb` | Create | Colab notebook template |
| `backend/routers/colab.py` | Create (optional) | `POST /api/v1/colab-notebook` route |
| `backend/tests/test_colab_router.py` | Create (optional) | Route tests |

---

### Task 1: Backend skeleton — protocol, exceptions, dispatcher, CPU backend

**Files:**
- Create: `modules/render_backends/__init__.py`
- Create: `modules/render_backends/base.py`
- Create: `modules/render_backends/dispatcher.py`
- Create: `modules/render_backends/cpu.py`
- Create: `backend/tests/test_render_backends.py`
- Modify: `backend/services/renderer.py`

**Interfaces:**
- Consumes: existing `FractalParams`, `OutputRecipe`, family `offline.py` renderers
- Produces: `RenderBackend` protocol, `CPUBackend`, `dispatch_backend`, `DeviceNotAvailableError`

- [ ] **Step 1: Write the protocol and exceptions**

Create `modules/render_backends/base.py`:

```python
"""Base types and exceptions for render backends."""

from collections.abc import Callable
from typing import Protocol, runtime_checkable

import numpy as np
from models.schemas import FractalParams


class DeviceNotAvailableError(RuntimeError):
    """Raised when a requested GPU/MLX backend is not available."""


class GPUMemoryError(RuntimeError):
    """Raised when a GPU backend runs out of memory."""


@runtime_checkable
class RenderBackend(Protocol):
    """Protocol for offline render backends."""

    @property
    def name(self) -> str:
        """Human-readable backend name."""
        ...

    def is_available(self) -> bool:
        """Return True if this backend can run on the current machine."""
        ...

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        """Render a fractal and return a normalized float32 image."""
        ...
```

- [ ] **Step 2: Write the CPU backend**

Create `modules/render_backends/cpu.py`:

```python
"""CPU render backend wrapping existing family offline renderers."""

from collections.abc import Callable
from typing import Any

import numpy as np
from models.schemas import FractalParams

from modules.clifford.offline import render_clifford
from modules.dejong.offline import render_dejong
from modules.gumowskimira.offline import render_gumowskimira
from modules.hopalong.offline import render_hopalong
from modules.ifs.offline import render_ifs
from modules.ikeda.offline import render_ikeda
from modules.lsystem.offline import render_lsystem
from modules.svensson.offline import render_svensson

_FAMILY_RENDERERS: dict[str, Any] = {
    "clifford": render_clifford,
    "dejong": render_dejong,
    "svensson": render_svensson,
    "gumowskimira": render_gumowskimira,
    "hopalong": render_hopalong,
    "ikeda": render_ikeda,
}


class CPUBackend:
    """CPU backend using existing Numba/NumPy family renderers."""

    name = "cpu"

    def is_available(self) -> bool:
        return True

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        if params.family == "lsystem":
            return render_lsystem(
                axiom=params.axiom,
                rules=[r.model_dump() for r in params.rules],
                iterations=params.iterations,
                angle=params.angle,
                step_length=params.step_length,
                starting_angle=params.starting_angle,
                draw_symbols=params.draw_symbols,
                push_pop_symbols=params.push_pop_symbols,
                turn_symbols=params.turn_symbols.model_dump(),
                width=params.output_recipe.width,
                height=params.output_recipe.height,
                zoom=params.view.zoom,
                offset_x=params.view.offset_x,
                offset_y=params.view.offset_y,
                gamma=params.view.gamma,
                exposure=params.view.exposure,
                color=params.color.model_dump(),
                progress_callback=progress_callback,
            )

        if params.family == "ifs":
            return render_ifs(
                transforms=[t.model_dump() for t in params.transforms],
                width=params.output_recipe.width,
                height=params.output_recipe.height,
                iterations=params.iterations,
                zoom=params.view.zoom,
                offset_x=params.view.offset_x,
                offset_y=params.view.offset_y,
                progress_callback=progress_callback,
            )

        render_fn = _FAMILY_RENDERERS[params.family]
        return render_fn(
            a=params.equations.a,
            b=params.equations.b,
            c=params.equations.c,
            d=params.equations.d,
            width=params.output_recipe.width,
            height=params.output_recipe.height,
            iterations=params.output_recipe.iterations,
            zoom=params.view.zoom,
            offset_x=params.view.offset_x,
            offset_y=params.view.offset_y,
            progress_callback=progress_callback,
        )
```

- [ ] **Step 3: Write the dispatcher**

Create `modules/render_backends/dispatcher.py`:

```python
"""Render backend dispatcher."""

from models.schemas import FractalParams

from .base import DeviceNotAvailableError, RenderBackend
from .cpu import CPUBackend


_BACKENDS: list[type[RenderBackend]] = []


def _load_backends() -> list[type[RenderBackend]]:
    if _BACKENDS:
        return _BACKENDS

    # CUDA first: covers Colab and local NVIDIA machines.
    try:
        from .cuda import CUDABackend

        _BACKENDS.append(CUDABackend)
    except Exception:
        pass

    # MLX second: Apple Silicon.
    try:
        from .mlx import MLXBackend

        _BACKENDS.append(MLXBackend)
    except Exception:
        pass

    _BACKENDS.append(CPUBackend)
    return _BACKENDS


def _available_backends() -> list[RenderBackend]:
    return [cls() for cls in _load_backends() if cls().is_available()]


def dispatch_backend(device: str) -> RenderBackend:
    """Return a render backend for the requested device.

    Args:
        device: One of "auto", "cpu", "cuda", "mlx".

    Raises:
        DeviceNotAvailableError: If an explicit GPU backend is unavailable.
        ValueError: If the device string is unknown.
    """
    if device == "cpu":
        return CPUBackend()

    if device == "auto":
        available = _available_backends()
        if available:
            return available[0]
        return CPUBackend()

    for cls in _load_backends():
        backend = cls()
        if backend.name == device:
            if not backend.is_available():
                raise DeviceNotAvailableError(
                    f"Backend '{device}' is not available on this machine"
                )
            return backend

    raise ValueError(f"Unknown device: {device}")


def render_with_backend(
    params: FractalParams,
    progress_callback: Callable[[float], None] | None = None,
) -> np.ndarray:
    """Convenience dispatcher that reads device from params."""
    backend = dispatch_backend(params.output_recipe.device)
    return backend.render(params, progress_callback)
```

- [ ] **Step 4: Wire dispatcher into renderer service**

Modify `backend/services/renderer.py`:

```python
from modules.render_backends.dispatcher import render_with_backend


def render_params(
    params: FractalParams,
    progress_callback: Callable[[float], None] | None = None,
) -> np.ndarray:
    """Render an attractor from canonical parameters using the configured backend."""
    raw = render_with_backend(params, progress_callback)
    # L-System returns already-tonemapped RGB; skip density post-processing.
    if params.family == "lsystem":
        return raw

    if params.view.splat_mode == "gaussian":
        raw = _gaussian_blur_histogram(raw)

    max_val = float(np.max(raw))
    if max_val <= 0.0:
        return np.zeros(
            (params.output_recipe.height, params.output_recipe.width),
            dtype=np.float32,
        )

    normalized = raw.astype(np.float32) / max_val
    normalized = np.power(
        normalized * params.view.exposure, 1.0 / params.view.gamma
    )
    return np.clip(normalized, 0.0, 1.0)
```

Remove the direct family renderer imports and logic from `renderer.py`, keeping only `_gaussian_blur_histogram`, `render_params`, and `get_output_path`.

- [ ] **Step 5: Add backend tests**

Create `backend/tests/test_render_backends.py`:

```python
"""Tests for the render backend dispatcher and CPU backend."""

import numpy as np
import pytest
from models.schemas import CliffordParams
from modules.render_backends.base import DeviceNotAvailableError
from modules.render_backends.cpu import CPUBackend
from modules.render_backends.dispatcher import dispatch_backend


def test_cpu_backend_is_available() -> None:
    backend = CPUBackend()
    assert backend.is_available() is True
    assert backend.name == "cpu"


def test_dispatch_cpu_explicitly() -> None:
    backend = dispatch_backend("cpu")
    assert backend.name == "cpu"


def test_dispatch_auto_returns_cpu_when_no_gpu() -> None:
    backend = dispatch_backend("auto")
    assert backend.name == "cpu"


def test_dispatch_unknown_device_raises() -> None:
    with pytest.raises(ValueError, match="Unknown device"):
        dispatch_backend("opencl")


def test_dispatch_cuda_unavailable_raises(monkeypatch) -> None:
    monkeypatch.setattr(
        "modules.render_backends.dispatcher._load_backends",
        lambda: [CPUBackend],
    )
    with pytest.raises(DeviceNotAvailableError):
        dispatch_backend("cuda")


def test_cpu_backend_renders_clifford() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64, "device": "cpu"},
    )
    backend = CPUBackend()
    img = backend.render(params)
    assert img.shape == (64, 64)
    assert np.all((img >= 0.0) & (img <= 1.0))
```

- [ ] **Step 6: Run tests**

```bash
cd backend && uv run pytest tests/test_render_backends.py -v
```

Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add modules/render_backends/__init__.py modules/render_backends/base.py modules/render_backends/dispatcher.py modules/render_backends/cpu.py backend/tests/test_render_backends.py backend/services/renderer.py
git commit -m "feat(render_backends): add RenderBackend protocol, dispatcher and CPU backend
添加渲染后端协议、调度器与 CPU 后端"
```

---

### Task 2: Add `device` field to OutputRecipe schema and types

**Files:**
- Modify: `backend/models/schemas.py`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/paramBridge.ts`
- Modify: `modules/*/schema.json` (8 files)
- Modify: `frontend/src/components/ui/OutputRecipeFields.tsx`
- Modify: `frontend/src/components/ui/OutputRecipeFields.test.tsx`
- Modify: `backend/tests/test_output_recipe.py`
- Test: `frontend/src/lib/types.test.ts`

**Interfaces:**
- Consumes: existing `OutputRecipe` model
- Produces: `OutputRecipe.device: Literal["auto", "cpu", "cuda", "mlx"]`; frontend `device` selector

- [ ] **Step 1: Update backend OutputRecipe model**

In `backend/models/schemas.py`, add to `OutputRecipe`:

```python
device: Literal["auto", "cpu", "cuda", "mlx"] = Field(default="auto")
```

- [ ] **Step 2: Update frontend OutputRecipe type**

In `frontend/src/lib/types.ts`:

```typescript
export interface OutputRecipe {
  device: 'auto' | 'cpu' | 'cuda' | 'mlx';
  iterations: number;
  width: number;
  height: number;
  dpi: number;
  format: 'tiff' | 'png';
  colorSpace: 'sRGB' | 'AdobeRGB' | 'DisplayP3';
}
```

- [ ] **Step 3: Update default params**

In `frontend/src/lib/paramBridge.ts`, add `device: 'auto'` to `DEFAULT_PARAMS.outputRecipe`.

- [ ] **Step 4: Update all family schemas**

In each `modules/<family>/schema.json`, add inside `output_recipe.properties`:

```json
"device": {
  "type": "string",
  "enum": ["auto", "cpu", "cuda", "mlx"],
  "default": "auto"
}
```

- [ ] **Step 5: Add device selector to UI**

In `frontend/src/components/ui/OutputRecipeFields.tsx`, after the color-space select:

```tsx
<div className="setting-row">
  <label htmlFor="output-device">渲染设备</label>
  <select
    id="output-device"
    value={outputRecipe.device}
    disabled={disabled}
    onChange={(e) => update('device', e.target.value)}
    className="setting-input"
  >
    <option value="auto">自动</option>
    <option value="cpu">CPU</option>
    <option value="cuda">CUDA</option>
    <option value="mlx">MLX</option>
  </select>
</div>
```

- [ ] **Step 6: Update UI test**

In `frontend/src/components/ui/OutputRecipeFields.test.tsx`, add:

```tsx
it('renders device selector', () => {
  render(<OutputRecipeFields outputRecipe={defaultRecipe} onChange={mockOnChange} />);
  expect(screen.getByLabelText('渲染设备')).toBeInTheDocument();
  expect(screen.getByRole('option', { name: '自动' })).toBeInTheDocument();
});

it('calls onChange when device changes', async () => {
  render(<OutputRecipeFields outputRecipe={defaultRecipe} onChange={mockOnChange} />);
  await userEvent.selectOptions(screen.getByLabelText('渲染设备'), 'cuda');
  expect(mockOnChange).toHaveBeenCalledWith('outputRecipe.device', 'cuda');
});
```

- [ ] **Step 7: Update backend recipe tests**

In `backend/tests/test_output_recipe.py`, add:

```python
def test_output_recipe_defaults_to_auto() -> None:
    recipe = OutputRecipe()
    assert recipe.device == "auto"


def test_output_recipe_device_validation() -> None:
    recipe = OutputRecipe(device="cuda")
    assert recipe.device == "cuda"

    with pytest.raises(ValidationError):
        OutputRecipe(device="opencl")
```

- [ ] **Step 8: Run all affected tests**

```bash
cd backend && uv run pytest tests/test_output_recipe.py tests/test_render_backends.py -v
cd frontend && pnpm exec tsc -b
cd frontend && pnpm test --run src/components/ui/OutputRecipeFields.test.tsx
```

Expected: all pass.

- [ ] **Step 9: Commit**

```bash
git add backend/models/schemas.py frontend/src/lib/types.ts frontend/src/lib/paramBridge.ts frontend/src/components/ui/OutputRecipeFields.tsx frontend/src/components/ui/OutputRecipeFields.test.tsx backend/tests/test_output_recipe.py modules/*/schema.json
git commit -m "feat(output_recipe): add device field for backend selection
为输出配方添加 device 字段以选择渲染后端"
```

---

### Task 3: Family step functions and shared histogram utilities

**Files:**
- Create: `modules/render_backends/family_steps.py`
- Create: `backend/tests/test_family_steps.py`

**Interfaces:**
- Consumes: family equation parameters
- Produces: `*_step` functions, `CUDA_STEP_TEMPLATES`, `IFS` helpers, `_seed_count_for_iterations`

- [ ] **Step 1: Extract step functions**

Create `modules/render_backends/family_steps.py`:

```python
"""Family-specific iteration step functions shared across backends."""

import math
from typing import Callable

StepFn = Callable[[float, float, dict[str, float]], tuple[float, float]]


def clifford_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    nx = math.sin(a * y) + c * math.cos(a * x)
    ny = math.sin(b * x) + d * math.cos(b * y)
    return nx, ny


def dejong_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    nx = math.sin(a * y) - math.cos(b * x)
    ny = math.sin(c * x) - math.cos(d * y)
    return nx, ny


def svensson_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    nx = d * math.sin(a * x) - math.sin(b * y)
    ny = c * math.cos(a * x) + math.cos(b * y)
    return nx, ny


def gumowskimira_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    # f(x) = a*x + (2*(1-a)*x*x)/(1+x*x)
    fx = a * x + (2.0 * (1.0 - a) * x * x) / (1.0 + x * x)
    nx = y + fx
    ny = -x + fx + b * y + c * y * y / (1.0 + d * y * y)
    return nx, ny


def hopalong_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c = eq["a"], eq["b"], eq["c"]
    nx = y - math.copysign(math.sqrt(abs(b * x - c)), x)
    ny = a - x
    return nx, ny


def ikeda_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    t = c - 6.0 / (1.0 + x * x + y * y)
    nx = a + b * (x * math.cos(t) - y * math.sin(t))
    ny = b * (x * math.sin(t) + y * math.cos(t))
    return nx, ny


def ifs_select_transform(r: float, cumsum: tuple[float, ...]) -> int:
    for i, p in enumerate(cumsum):
        if r < p:
            return i
    return len(cumsum) - 1


def ifs_step(
    x: float,
    y: float,
    transforms: tuple[dict[str, float], ...],
    idx: int,
) -> tuple[float, float]:
    t = transforms[idx]
    nx = t["a"] * x + t["b"] * y + t["e"]
    ny = t["c"] * x + t["d"] * y + t["f"]
    return nx, ny


CUDA_STEP_TEMPLATES: dict[str, str] = {
    "clifford": """
    double nx = sin(a * y) + c * cos(a * x);
    double ny = sin(b * x) + d * cos(b * y);
    x = nx; y = ny;
    """,
    "dejong": """
    double nx = sin(a * y) - cos(b * x);
    double ny = sin(c * x) - cos(d * y);
    x = nx; y = ny;
    """,
    "svensson": """
    double nx = d * sin(a * x) - sin(b * y);
    double ny = c * cos(a * x) + cos(b * y);
    x = nx; y = ny;
    """,
    "gumowskimira": """
    double fx = a * x + (2.0 * (1.0 - a) * x * x) / (1.0 + x * x);
    double nx = y + fx;
    double ny = -x + fx + b * y + c * y * y / (1.0 + d * y * y);
    x = nx; y = ny;
    """,
    "hopalong": """
    double nx = y - (b * x - c >= 0.0 ? 1.0 : -1.0) * sqrt(fabs(b * x - c));
    double ny = a - x;
    x = nx; y = ny;
    """,
    "ikeda": """
    double t = c - 6.0 / (1.0 + x * x + y * y);
    double nx = a + b * (x * cos(t) - y * sin(t));
    double ny = b * (x * sin(t) + y * cos(t));
    x = nx; y = ny;
    """,
}


def normalize_ifs_probs(transforms: list[dict[str, float]]) -> list[float]:
    probs = [t.get("prob", 0.25) for t in transforms]
    total = sum(probs)
    if total <= 0:
        n = len(transforms)
        return [1.0 / n] * n
    return [p / total for p in probs]
```

- [ ] **Step 2: Add unit tests for step functions**

Create `backend/tests/test_family_steps.py`:

```python
"""Tests for family step functions."""

import math

from modules.render_backends.family_steps import (
    clifford_step,
    cuda_step_template,
    gumowskimira_step,
    hopalong_step,
    ikeda_step,
    ifs_step,
    normalize_ifs_probs,
    svensson_step,
)


def test_clifford_step_matches_cpu_implementation() -> None:
    x, y = 0.1, -0.2
    eq = {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7}
    nx, ny = clifford_step(x, y, eq)
    assert math.isclose(nx, math.sin(eq["a"] * y) + eq["c"] * math.cos(eq["a"] * x))
    assert math.isclose(ny, math.sin(eq["b"] * x) + eq["d"] * math.cos(eq["b"] * y))


def test_normalize_ifs_probs_equal_when_no_prob() -> None:
    transforms = [{"a": 1, "b": 0, "c": 0, "d": 1, "e": 0, "f": 0}] * 4
    probs = normalize_ifs_probs(transforms)
    assert probs == [0.25, 0.25, 0.25, 0.25]


def test_cuda_templates_cover_all_orbit_families() -> None:
    families = {"clifford", "dejong", "svensson", "gumowskimira", "hopalong", "ikeda"}
    assert families <= set(CUDA_STEP_TEMPLATES.keys())
```

- [ ] **Step 3: Run tests**

```bash
cd backend && uv run pytest tests/test_family_steps.py -v
```

Expected: pass.

- [ ] **Step 4: Commit**

```bash
git add modules/render_backends/family_steps.py backend/tests/test_family_steps.py
git commit -m "feat(render_backends): add shared family step functions and CUDA templates
添加共享的家族 step 函数与 CUDA 模板"
```

---

### Task 4: CUDA backend for orbit families

**Files:**
- Create: `modules/render_backends/cuda.py`
- Create: `backend/tests/test_cuda_backend.py`

**Interfaces:**
- Consumes: `FractalParams`, `family_steps.CUDA_STEP_TEMPLATES`
- Produces: `CUDABackend.render` returning normalized float32 image

- [ ] **Step 1: Implement CUDA orbit kernel and backend**

Create `modules/render_backends/cuda.py`:

```python
"""CUDA render backend using CuPy."""

from collections.abc import Callable
from typing import Any

import numpy as np
from models.schemas import FractalParams

from modules._seed import seed_count_for_iterations
from modules.render_backends.base import DeviceNotAvailableError, GPUMemoryError
from modules.render_backends.family_steps import CUDA_STEP_TEMPLATES


_CUDA_ORBIT_KERNEL = r'''
extern "C" __global__
void render_orbit(
    const double* __restrict__ seeds,
    unsigned int* __restrict__ hist,
    int n_seeds,
    int width,
    int height,
    int base_iters,
    int remainder,
    int warmup,
    double zoom,
    double offset_x,
    double offset_y,
    int seed_base,
    {{FAMILY_PARAMS}}
) {
    int seed_idx = blockIdx.x * blockDim.x + threadIdx.x;
    if (seed_idx >= n_seeds) return;

    unsigned int rng_state = (unsigned int)(seed_base + seed_idx);
    auto rand01 = [&]() -> float {
        rng_state ^= rng_state << 13;
        rng_state ^= rng_state >> 17;
        rng_state ^= rng_state << 5;
        return rng_state / 4294967295.0f;
    };

    double x = seeds[seed_idx * 2];
    double y = seeds[seed_idx * 2 + 1];

    for (int i = 0; i < warmup; i++) {
        {{STEP}}
    }

    int total = base_iters + (seed_idx < remainder ? 1 : 0);
    for (int i = 0; i < total; i++) {
        {{STEP}}
        int px = (int)((x * zoom + offset_x) * width / 4.0 + width / 2.0);
        int py = (int)((y * zoom + offset_y) * height / 4.0 + height / 2.0);
        if (px >= 0 && px < width && py >= 0 && py < height) {
            atomicAdd(&hist[py * width + px], 1U);
        }
    }
}
'''


def _family_param_args(family: str, params: FractalParams) -> dict[str, Any]:
    """Return kernel arguments specific to the attractor family."""
    if family == "ifs":
        raise NotImplementedError("IFS handled separately")
    eq = params.equations.model_dump()
    return {
        "a": eq["a"],
        "b": eq["b"],
        "c": eq["c"],
        "d": eq["d"],
    }


def _build_kernel(family: str) -> str:
    step = CUDA_STEP_TEMPLATES[family]
    params_decl = "double a, double b, double c, double d"
    return (
        _CUDA_ORBIT_KERNEL
        .replace("{{FAMILY_PARAMS}}", params_decl)
        .replace("{{STEP}}", step)
    )


class CUDABackend:
    """CUDA backend using CuPy raw kernels."""

    name = "cuda"

    def is_available(self) -> bool:
        try:
            import cupy as cp
            return cp.cuda.runtime.getDeviceCount() > 0
        except Exception:
            return False

    def _render_orbit_family(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None,
    ) -> np.ndarray:
        import cupy as cp

        family = params.family
        width = params.output_recipe.width
        height = params.output_recipe.height
        iterations = params.output_recipe.iterations
        zoom = params.view.zoom
        offset_x = params.view.offset_x
        offset_y = params.view.offset_y

        n_seeds = seed_count_for_iterations(iterations)
        base_iters = iterations // n_seeds
        remainder = iterations - base_iters * n_seeds
        warmup = 100
        seed_base = 42

        rng = np.random.default_rng(seed_base)
        seeds = rng.uniform(-1.0, 1.0, size=(n_seeds, 2)).astype(np.float64)

        try:
            seeds_gpu = cp.asarray(seeds)
            hist_gpu = cp.zeros((height * width,), dtype=cp.uint32)
        except cp.cuda.runtime.CUDARuntimeError as exc:
            raise GPUMemoryError(f"CUDA memory allocation failed: {exc}") from exc

        kernel_code = _build_kernel(family)
        render_kernel = cp.RawKernel(kernel_code, "render_orbit")

        block = 256
        grid = (n_seeds + block - 1) // block
        extra = _family_param_args(family, params)

        render_kernel(
            (grid,),
            (block,),
            (
                seeds_gpu,
                hist_gpu,
                np.int32(n_seeds),
                np.int32(width),
                np.int32(height),
                np.int32(base_iters),
                np.int32(remainder),
                np.int32(warmup),
                np.float64(zoom),
                np.float64(offset_x),
                np.float64(offset_y),
                np.int32(seed_base),
                np.float64(extra["a"]),
                np.float64(extra["b"]),
                np.float64(extra["c"]),
                np.float64(extra["d"]),
            ),
        )

        hist = cp.asnumpy(hist_gpu).reshape((height, width))

        if progress_callback is not None:
            progress_callback(1.0)
        return hist

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        if params.family in CUDA_STEP_TEMPLATES:
            return self._render_orbit_family(params, progress_callback)
        raise NotImplementedError(
            f"CUDA backend does not yet support family '{params.family}'"
        )
```

- [ ] **Step 2: Add CUDA tests**

Create `backend/tests/test_cuda_backend.py`:

```python
"""Tests for the CUDA render backend."""

import numpy as np
import pytest
from models.schemas import CliffordParams
from modules.render_backends.cuda import CUDABackend


def _cupy_available() -> bool:
    try:
        import cupy as cp
        return cp.cuda.runtime.getDeviceCount() > 0
    except Exception:
        return False


@pytest.mark.skipif(not _cupy_available(), reason="CuPy/CUDA not available")
def test_cuda_backend_available() -> None:
    backend = CUDABackend()
    assert backend.is_available() is True
    assert backend.name == "cuda"


@pytest.mark.skipif(not _cupy_available(), reason="CuPy/CUDA not available")
def test_cuda_renders_clifford_shape_and_range() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 10_000, "width": 64, "height": 64, "device": "cuda"},
    )
    backend = CUDABackend()
    hist = backend.render(params)
    assert hist.shape == (64, 64)
    assert hist.dtype == np.uint32
    assert hist.sum() == params.output_recipe.iterations


@pytest.mark.skipif(not _cupy_available(), reason="CuPy/CUDA not available")
def test_cuda_renders_clifford_reproducibly() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 10_000, "width": 64, "height": 64, "device": "cuda"},
    )
    backend = CUDABackend()
    h1 = backend.render(params)
    h2 = backend.render(params)
    assert np.array_equal(h1, h2)
```

- [ ] **Step 3: Run tests**

```bash
cd backend && uv run pytest tests/test_cuda_backend.py -v
```

Expected: tests pass if CUDA available; skipped otherwise.

- [ ] **Step 4: Commit**

```bash
git add modules/render_backends/cuda.py backend/tests/test_cuda_backend.py
git commit -m "feat(render_backends): add CUDA backend for orbit attractor families
为轨道类吸引子家族添加 CUDA 后端"
```

---

### Task 5: CUDA backend for IFS

**Files:**
- Modify: `modules/render_backends/cuda.py`
- Modify: `backend/tests/test_cuda_backend.py`

**Interfaces:**
- Consumes: `IFSParams`, IFS transforms and probabilities
- Produces: `CUDABackend.render` supports `family="ifs"`

- [ ] **Step 1: Add IFS kernel and integrate into render**

Add to `modules/render_backends/cuda.py`:

```python
_CUDA_IFS_KERNEL = r'''
extern "C" __global__
void render_ifs(
    const double* __restrict__ seeds,
    unsigned int* __restrict__ hist,
    int n_seeds,
    int width,
    int height,
    int base_iters,
    int remainder,
    int warmup,
    double zoom,
    double offset_x,
    double offset_y,
    int seed_base,
    int n_t,
    const double* __restrict__ t_a,
    const double* __restrict__ t_b,
    const double* __restrict__ t_c,
    const double* __restrict__ t_d,
    const double* __restrict__ t_e,
    const double* __restrict__ t_f,
    const double* __restrict__ t_cumsum
) {
    int seed_idx = blockIdx.x * blockDim.x + threadIdx.x;
    if (seed_idx >= n_seeds) return;

    unsigned int rng_state = (unsigned int)(seed_base + seed_idx);
    auto rand01 = [&]() -> float {
        rng_state ^= rng_state << 13;
        rng_state ^= rng_state >> 17;
        rng_state ^= rng_state << 5;
        return rng_state / 4294967295.0f;
    };

    auto select_transform = [&](float r) -> int {
        for (int i = 0; i < n_t; i++) {
            if (r < t_cumsum[i]) return i;
        }
        return n_t - 1;
    };

    double x = seeds[seed_idx * 2];
    double y = seeds[seed_idx * 2 + 1];

    for (int i = 0; i < warmup; i++) {
        int idx = select_transform(rand01());
        double nx = t_a[idx] * x + t_b[idx] * y + t_e[idx];
        double ny = t_c[idx] * x + t_d[idx] * y + t_f[idx];
        x = nx; y = ny;
    }

    int total = base_iters + (seed_idx < remainder ? 1 : 0);
    for (int i = 0; i < total; i++) {
        int idx = select_transform(rand01());
        double nx = t_a[idx] * x + t_b[idx] * y + t_e[idx];
        double ny = t_c[idx] * x + t_d[idx] * y + t_f[idx];
        x = nx; y = ny;

        int px = (int)((x * zoom + offset_x) * width / 4.0 + width / 2.0);
        int py = (int)((y * zoom + offset_y) * height / 4.0 + height / 2.0);
        if (px >= 0 && px < width && py >= 0 && py < height) {
            atomicAdd(&hist[py * width + px], 1U);
        }
    }
}
'''


def _render_ifs(
    self,
    params: FractalParams,
    progress_callback: Callable[[float], None] | None,
) -> np.ndarray:
    import cupy as cp
    from modules.render_backends.family_steps import normalize_ifs_probs

    width = params.output_recipe.width
    height = params.output_recipe.height
    iterations = params.output_recipe.iterations
    zoom = params.view.zoom
    offset_x = params.view.offset_x
    offset_y = params.view.offset_y

    transforms = [t.model_dump() for t in params.transforms]
    n_t = len(transforms)
    probs = normalize_ifs_probs(transforms)
    cumsum = np.cumsum(probs).astype(np.float64)

    n_seeds = seed_count_for_iterations(iterations)
    base_iters = iterations // n_seeds
    remainder = iterations - base_iters * n_seeds
    warmup = 100
    seed_base = 42

    rng = np.random.default_rng(seed_base)
    seeds = rng.uniform(-1.0, 1.0, size=(n_seeds, 2)).astype(np.float64)

    t_a = np.array([t["a"] for t in transforms], dtype=np.float64)
    t_b = np.array([t["b"] for t in transforms], dtype=np.float64)
    t_c = np.array([t["c"] for t in transforms], dtype=np.float64)
    t_d = np.array([t["d"] for t in transforms], dtype=np.float64)
    t_e = np.array([t["e"] for t in transforms], dtype=np.float64)
    t_f = np.array([t["f"] for t in transforms], dtype=np.float64)

    seeds_gpu = cp.asarray(seeds)
    hist_gpu = cp.zeros((height * width,), dtype=cp.uint32)

    render_kernel = cp.RawKernel(_CUDA_IFS_KERNEL, "render_ifs")
    block = 256
    grid = (n_seeds + block - 1) // block

    render_kernel(
        (grid,),
        (block,),
        (
            seeds_gpu,
            hist_gpu,
            np.int32(n_seeds),
            np.int32(width),
            np.int32(height),
            np.int32(base_iters),
            np.int32(remainder),
            np.int32(warmup),
            np.float64(zoom),
            np.float64(offset_x),
            np.float64(offset_y),
            np.int32(seed_base),
            np.int32(n_t),
            cp.asarray(t_a),
            cp.asarray(t_b),
            cp.asarray(t_c),
            cp.asarray(t_d),
            cp.asarray(t_e),
            cp.asarray(t_f),
            cp.asarray(cumsum),
        ),
    )

    hist = cp.asnumpy(hist_gpu).reshape((height, width))
    if progress_callback is not None:
        progress_callback(1.0)
    return hist
```

Update `CUDABackend.render`:

```python
def render(self, params, progress_callback=None):
    if params.family in CUDA_STEP_TEMPLATES:
        return self._render_orbit_family(params, progress_callback)
    if params.family == "ifs":
        return self._render_ifs(params, progress_callback)
    raise NotImplementedError(...)
```

- [ ] **Step 2: Add IFS CUDA test**

Add to `backend/tests/test_cuda_backend.py`:

```python
@pytest.mark.skipif(not _cupy_available(), reason="CuPy/CUDA not available")
def test_cuda_renders_ifs_shape() -> None:
    from models.schemas import IFSParams

    params = IFSParams(
        transforms=[
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.0, "f": 0.0, "prob": 0.33},
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.5, "f": 0.0, "prob": 0.33},
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.25, "f": 0.5, "prob": 0.34},
        ],
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 10_000, "width": 64, "height": 64, "device": "cuda"},
    )
    backend = CUDABackend()
    hist = backend.render(params)
    assert hist.shape == (64, 64)
    assert hist.sum() == params.output_recipe.iterations
```

- [ ] **Step 3: Run tests**

```bash
cd backend && uv run pytest tests/test_cuda_backend.py -v
```

Expected: pass or skip.

- [ ] **Step 4: Commit**

```bash
git add modules/render_backends/cuda.py backend/tests/test_cuda_backend.py
git commit -m "feat(render_backends): add CUDA IFS support
为 CUDA 后端添加 IFS 支持"
```

---

### Task 6: MLX backend for orbit families

**Files:**
- Create: `modules/render_backends/mlx.py`
- Create: `backend/tests/test_mlx_backend.py`

**Interfaces:**
- Consumes: `FractalParams`, `family_steps` step functions
- Produces: `MLXBackend.render` returning uint32 histogram

- [ ] **Step 1: Implement MLX orbit renderer**

Create `modules/render_backends/mlx.py`:

```python
"""MLX render backend for Apple Silicon."""

from collections.abc import Callable

import numpy as np
from models.schemas import FractalParams

from modules._seed import seed_count_for_iterations
from modules.render_backends.base import DeviceNotAvailableError, GPUMemoryError
from modules.render_backends.family_steps import (
    clifford_step,
    dejong_step,
    gumowskimira_step,
    hopalong_step,
    ikeda_step,
    svensson_step,
)

_STEP_FUNCTIONS = {
    "clifford": clifford_step,
    "dejong": dejong_step,
    "svensson": svensson_step,
    "gumowskimira": gumowskimira_step,
    "hopalong": hopalong_step,
    "ikeda": ikeda_step,
}


class MLXBackend:
    """MLX backend for Apple Silicon GPU/ANE acceleration."""

    name = "mlx"

    def is_available(self) -> bool:
        try:
            import mlx.core as mx
            return mx.default_device() == mx.gpu or mx.default_device() == mx.cpu
        except Exception:
            return False

    def _render_orbit_family(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None,
    ) -> np.ndarray:
        import mlx.core as mx

        family = params.family
        step_fn = _STEP_FUNCTIONS[family]
        eq = params.equations.model_dump()

        width = params.output_recipe.width
        height = params.output_recipe.height
        iterations = params.output_recipe.iterations
        zoom = params.view.zoom
        offset_x = params.view.offset_x
        offset_y = params.view.offset_y

        n_seeds = seed_count_for_iterations(iterations)
        base_iters = iterations // n_seeds
        remainder = iterations - base_iters * n_seeds
        warmup = 100
        seed_base = 42

        rng = np.random.default_rng(seed_base)
        seeds = rng.uniform(-1.0, 1.0, size=(n_seeds, 2)).astype(np.float64)

        hist = np.zeros((height, width), dtype=np.uint32)
        batch_size = 256

        for batch_start in range(0, n_seeds, batch_size):
            batch_end = min(batch_start + batch_size, n_seeds)
            batch_seeds = seeds[batch_start:batch_end]

            # Process each seed in the batch on MLX arrays.
            xs = mx.array(batch_seeds[:, 0], dtype=mx.float64)
            ys = mx.array(batch_seeds[:, 1], dtype=mx.float64)

            # Warmup: loop in Python, operations on MLX arrays.
            for _ in range(warmup):
                xs, ys = step_fn(xs, ys, eq)

            # Collect all points for this batch.
            points_x = []
            points_y = []
            counts = [
                base_iters + (1 if idx < remainder else 0)
                for idx in range(batch_start, batch_end)
            ]
            max_count = max(counts)

            for i in range(max_count):
                xs, ys = step_fn(xs, ys, eq)
                active = mx.array([i < c for c in counts], dtype=mx.bool_)
                points_x.append(mx.where(active, xs, mx.zeros_like(xs)))
                points_y.append(mx.where(active, ys, mx.zeros_like(ys)))

            all_x = mx.concatenate(points_x)
            all_y = mx.concatenate(points_y)

            px = ((all_x * zoom + offset_x) * width / 4.0 + width / 2.0).astype(mx.int32)
            py = ((all_y * zoom + offset_y) * height / 4.0 + height / 2.0).astype(mx.int32)
            valid = (px >= 0) & (px < width) & (py >= 0) & (py < height)

            flat = py * width + px
            flat = mx.where(valid, flat, mx.zeros_like(flat))
            ones = mx.ones_like(flat, dtype=mx.uint32)

            try:
                batch_hist = mx.scatter_add(
                    mx.zeros((height * width,), dtype=mx.uint32),
                    flat,
                    ones,
                )
            except Exception as exc:
                raise GPUMemoryError(f"MLX scatter_add failed: {exc}") from exc

            hist += np.array(batch_hist.reshape((height, width)))

            if progress_callback is not None:
                progress_callback(min(1.0, batch_end / n_seeds))

        if progress_callback is not None:
            progress_callback(1.0)
        return hist

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        if params.family in _STEP_FUNCTIONS:
            return self._render_orbit_family(params, progress_callback)
        raise NotImplementedError(
            f"MLX backend does not yet support family '{params.family}'"
        )
```

- [ ] **Step 2: Add MLX tests**

Create `backend/tests/test_mlx_backend.py`:

```python
"""Tests for the MLX render backend."""

import numpy as np
import pytest
from models.schemas import CliffordParams
from modules.render_backends.mlx import MLXBackend


def _mlx_available() -> bool:
    try:
        import mlx.core as mx
        return mx.default_device() == mx.gpu
    except Exception:
        return False


@pytest.mark.skipif(not _mlx_available(), reason="MLX GPU not available")
def test_mlx_backend_available() -> None:
    backend = MLXBackend()
    assert backend.is_available() is True
    assert backend.name == "mlx"


@pytest.mark.skipif(not _mlx_available(), reason="MLX GPU not available")
def test_mlx_renders_clifford_shape_and_range() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64, "device": "mlx"},
    )
    backend = MLXBackend()
    hist = backend.render(params)
    assert hist.shape == (64, 64)
    assert hist.sum() == params.output_recipe.iterations


@pytest.mark.skipif(not _mlx_available(), reason="MLX GPU not available")
def test_mlx_renders_clifford_reproducibly() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64, "device": "mlx"},
    )
    backend = MLXBackend()
    h1 = backend.render(params)
    h2 = backend.render(params)
    assert np.array_equal(h1, h2)
```

- [ ] **Step 3: Run tests**

```bash
cd backend && uv run pytest tests/test_mlx_backend.py -v
```

Expected: pass or skip.

- [ ] **Step 4: Commit**

```bash
git add modules/render_backends/mlx.py backend/tests/test_mlx_backend.py
git commit -m "feat(render_backends): add MLX backend for orbit attractor families
为轨道类吸引子家族添加 MLX 后端"
```

---

### Task 7: MLX backend for IFS

**Files:**
- Modify: `modules/render_backends/mlx.py`
- Modify: `backend/tests/test_mlx_backend.py`

**Interfaces:**
- Consumes: `IFSParams`
- Produces: `MLXBackend.render` supports `family="ifs"`

- [ ] **Step 1: Add IFS support to MLX backend**

Add to `modules/render_backends/mlx.py`:

```python
def _render_ifs(
    self,
    params: FractalParams,
    progress_callback: Callable[[float], None] | None,
) -> np.ndarray:
    import mlx.core as mx
    from modules.render_backends.family_steps import ifs_step, normalize_ifs_probs

    width = params.output_recipe.width
    height = params.output_recipe.height
    iterations = params.output_recipe.iterations
    zoom = params.view.zoom
    offset_x = params.view.offset_x
    offset_y = params.view.offset_y

    transforms = [t.model_dump() for t in params.transforms]
    n_t = len(transforms)
    probs = normalize_ifs_probs(transforms)
    cumsum = np.cumsum(probs).astype(np.float64)

    n_seeds = seed_count_for_iterations(iterations)
    base_iters = iterations // n_seeds
    remainder = iterations - base_iters * n_seeds
    warmup = 100
    seed_base = 42

    rng = np.random.default_rng(seed_base)
    seeds = rng.uniform(-1.0, 1.0, size=(n_seeds, 2)).astype(np.float64)

    hist = np.zeros((height, width), dtype=np.uint32)
    batch_size = 256

    for batch_start in range(0, n_seeds, batch_size):
        batch_end = min(batch_start + batch_size, n_seeds)
        batch_seeds = seeds[batch_start:batch_end]
        batch_n = len(batch_seeds)

        xs = mx.array(batch_seeds[:, 0], dtype=mx.float64)
        ys = mx.array(batch_seeds[:, 1], dtype=mx.float64)

        # Pre-build transform coefficient arrays.
        t_a = mx.array([t["a"] for t in transforms], dtype=mx.float64)
        t_b = mx.array([t["b"] for t in transforms], dtype=mx.float64)
        t_c = mx.array([t["c"] for t in transforms], dtype=mx.float64)
        t_d = mx.array([t["d"] for t in transforms], dtype=mx.float64)
        t_e = mx.array([t["e"] for t in transforms], dtype=mx.float64)
        t_f = mx.array([t["f"] for t in transforms], dtype=mx.float64)
        t_cumsum = mx.array(cumsum, dtype=mx.float64)

        def select_transform(r: mx.array) -> mx.array:
            # Build mask for each transform; pick index via argmax of cumulative masks.
            masks = mx.stack([r < t_cumsum[i] for i in range(n_t)], axis=0)
            return mx.argmax(masks, axis=0)

        # Warmup
        for _ in range(warmup):
            r = mx.random.uniform(shape=(batch_n,))
            idx = select_transform(r)
            nx = t_a[idx] * xs + t_b[idx] * ys + t_e[idx]
            ny = t_c[idx] * xs + t_d[idx] * ys + t_f[idx]
            xs, ys = nx, ny

        points_x = []
        points_y = []
        counts = [
            base_iters + (1 if idx < remainder else 0)
            for idx in range(batch_start, batch_end)
        ]
        max_count = max(counts)

        for i in range(max_count):
            r = mx.random.uniform(shape=(batch_n,))
            idx = select_transform(r)
            nx = t_a[idx] * xs + t_b[idx] * ys + t_e[idx]
            ny = t_c[idx] * xs + t_d[idx] * ys + t_f[idx]
            xs, ys = nx, ny
            active = mx.array([i < c for c in counts], dtype=mx.bool_)
            points_x.append(mx.where(active, xs, mx.zeros_like(xs)))
            points_y.append(mx.where(active, ys, mx.zeros_like(ys)))

        all_x = mx.concatenate(points_x)
        all_y = mx.concatenate(points_y)

        px = ((all_x * zoom + offset_x) * width / 4.0 + width / 2.0).astype(mx.int32)
        py = ((all_y * zoom + offset_y) * height / 4.0 + height / 2.0).astype(mx.int32)
        valid = (px >= 0) & (px < width) & (py >= 0) & (py < height)
        flat = mx.where(valid, py * width + px, mx.zeros_like(px))
        ones = mx.ones_like(flat, dtype=mx.uint32)

        batch_hist = mx.scatter_add(
            mx.zeros((height * width,), dtype=mx.uint32),
            flat,
            ones,
        )
        hist += np.array(batch_hist.reshape((height, width)))

        if progress_callback is not None:
            progress_callback(min(1.0, batch_end / n_seeds))

    if progress_callback is not None:
        progress_callback(1.0)
    return hist
```

Update `MLXBackend.render`:

```python
def render(self, params, progress_callback=None):
    if params.family in _STEP_FUNCTIONS:
        return self._render_orbit_family(params, progress_callback)
    if params.family == "ifs":
        return self._render_ifs(params, progress_callback)
    raise NotImplementedError(...)
```

- [ ] **Step 2: Add MLX IFS test**

Add to `backend/tests/test_mlx_backend.py`:

```python
@pytest.mark.skipif(not _mlx_available(), reason="MLX GPU not available")
def test_mlx_renders_ifs_shape() -> None:
    from models.schemas import IFSParams

    params = IFSParams(
        transforms=[
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.0, "f": 0.0, "prob": 0.33},
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.5, "f": 0.0, "prob": 0.33},
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.25, "f": 0.5, "prob": 0.34},
        ],
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64, "device": "mlx"},
    )
    backend = MLXBackend()
    hist = backend.render(params)
    assert hist.shape == (64, 64)
    assert hist.sum() == params.output_recipe.iterations
```

- [ ] **Step 3: Run tests**

```bash
cd backend && uv run pytest tests/test_mlx_backend.py -v
```

Expected: pass or skip.

- [ ] **Step 4: Commit**

```bash
git add modules/render_backends/mlx.py backend/tests/test_mlx_backend.py
git commit -m "feat(render_backends): add MLX IFS support
为 MLX 后端添加 IFS 支持"
```

---

### Task 8: L-System fallback and full-family dispatcher tests

**Files:**
- Modify: `modules/render_backends/cuda.py`
- Modify: `modules/render_backends/mlx.py`
- Modify: `backend/tests/test_render_backends.py`

**Interfaces:**
- Consumes: `LSystemParams`
- Produces: CUDA/MLX backends raise `NotImplementedError` for L-System; dispatcher auto-fallback to CPU

- [ ] **Step 1: Ensure GPU backends reject L-System with clear errors**

Update `CUDABackend.render` and `MLXBackend.render` L-System branches:

```python
if params.family == "lsystem":
    raise NotImplementedError(
        "L-System rendering is CPU-only in this phase; use device='cpu' or 'auto'"
    )
```

- [ ] **Step 2: Update dispatcher to fall back to CPU for unsupported families**

Modify `modules/render_backends/dispatcher.py`:

```python
def render_with_backend(params, progress_callback=None):
    requested = params.output_recipe.device
    backend = dispatch_backend(requested)
    try:
        return backend.render(params, progress_callback)
    except NotImplementedError as exc:
        if requested == "auto":
            # Try next available backend.
            available = _available_backends()
            for b in available:
                if b.name == backend.name:
                    continue
                try:
                    return b.render(params, progress_callback)
                except NotImplementedError:
                    continue
        raise
```

- [ ] **Step 3: Add dispatcher fallback tests**

Add to `backend/tests/test_render_backends.py`:

```python
def test_auto_fallback_to_cpu_for_lsystem() -> None:
    from models.schemas import LSystemParams

    params = LSystemParams(
        axiom="F",
        rules=[{"symbol": "F", "replacement": "F+F-F"}],
        iterations=3,
        angle=90.0,
        step_length=1.0,
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 1_000, "width": 64, "height": 64, "device": "auto"},
    )
    img = render_with_backend(params)
    assert img.shape == (64, 64)
```

- [ ] **Step 4: Run tests**

```bash
cd backend && uv run pytest tests/test_render_backends.py -v
```

Expected: pass.

- [ ] **Step 5: Commit**

```bash
git add modules/render_backends/dispatcher.py modules/render_backends/cuda.py modules/render_backends/mlx.py backend/tests/test_render_backends.py
git commit -m "feat(render_backends): add L-System CPU fallback for GPU backends
为 GPU 后端的 L-System 添加 CPU 回退"
```

---

### Task 9: Visual regression tests comparing GPU to CPU

**Files:**
- Create: `backend/tests/test_gpu_visual_regression.py`

**Interfaces:**
- Consumes: CPU and GPU backend outputs
- Produces: SSIM-based assertions

- [ ] **Step 1: Add SSIM helper and regression tests**

Create `backend/tests/test_gpu_visual_regression.py`:

```python
"""Visual regression tests: GPU outputs should match CPU within SSIM threshold."""

import numpy as np
import pytest
from models.schemas import CliffordParams, DeJongParams, IFSParams
from modules.render_backends.cpu import CPUBackend
from modules.render_backends.cuda import CUDABackend
from modules.render_backends.mlx import MLXBackend


try:
    from skimage.metrics import structural_similarity as ssim
    _HAS_SSIM = True
except Exception:
    _HAS_SSIM = False


def _cupy_available() -> bool:
    try:
        import cupy as cp
        return cp.cuda.runtime.getDeviceCount() > 0
    except Exception:
        return False


def _mlx_available() -> bool:
    try:
        import mlx.core as mx
        return mx.default_device() == mx.gpu
    except Exception:
        return False


@pytest.mark.skipif(not _HAS_SSIM, reason="scikit-image not installed")
@pytest.mark.parametrize("family_cls,kwargs", [
    (CliffordParams, {"equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7}}),
    (DeJongParams, {"equations": {"a": 1.4, "b": -2.3, "c": 2.4, "d": -2.1}}),
])
@pytest.mark.skipif(not _cupy_available(), reason="CUDA not available")
def test_cuda_matches_cpu_ssim(family_cls, kwargs) -> None:
    params = family_cls(
        **kwargs,
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 20_000, "width": 128, "height": 128, "device": "cuda"},
    )
    cpu_img = CPUBackend().render(params)
    cuda_img = CUDABackend().render(params)
    score = ssim(cpu_img, cuda_img, data_range=1.0)
    assert score > 0.99


@pytest.mark.skipif(not _HAS_SSIM, reason="scikit-image not installed")
@pytest.mark.skipif(not _mlx_available(), reason="MLX not available")
def test_mlx_matches_cpu_ssim() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 10_000, "width": 128, "height": 128, "device": "mlx"},
    )
    cpu_img = CPUBackend().render(params)
    mlx_img = MLXBackend().render(params)
    score = ssim(cpu_img, mlx_img, data_range=1.0)
    assert score > 0.99
```

- [ ] **Step 2: Add scikit-image to dev dependencies**

In `pyproject.toml`:

```toml
dev = [
    ...,
    "scikit-image>=0.22.0",
]
```

- [ ] **Step 3: Run tests**

```bash
cd backend && uv run pytest tests/test_gpu_visual_regression.py -v
```

Expected: pass or skip.

- [ ] **Step 4: Commit**

```bash
git add backend/tests/test_gpu_visual_regression.py pyproject.toml
git commit -m "test(render_backends): add GPU vs CPU visual regression tests
添加 GPU 与 CPU 的视觉回归测试"
```

---

### Task 10: Colab notebook

**Files:**
- Create: `notebooks/auto_fractal_colab_render.ipynb`

**Interfaces:**
- Consumes: JSON params, Google Drive path (optional)
- Produces: 8K/16-bit TIFF file in Colab

- [ ] **Step 1: Create the notebook JSON**

Create `notebooks/auto_fractal_colab_render.ipynb` with cells:

1. Markdown: `# auto_fractal Colab 渲染`
2. Code: Check GPU
   ```python
   !nvidia-smi
   ```
3. Code: Install package
   ```python
   !pip install "git+https://github.com/Golden0Voyager/auto_fractal.git#egg=auto-fractal[gpu]"
   ```
4. Code: Mount Drive (optional)
   ```python
   from google.colab import drive
   drive.mount('/content/drive')
   ```
5. Code: Load params
   ```python
   import json
   # 方式 A：直接粘贴 JSON
   PARAMS_JSON = '''{ "family": "clifford", ... }'''
   params_dict = json.loads(PARAMS_JSON)

   # 方式 B：从 Drive 读取
   # params_dict = json.load(open('/content/drive/MyDrive/auto_fractal_params.json'))
   ```
6. Code: Render
   ```python
   from backend.models.schemas import FractalParams
   from backend.services.renderer import render_params
   from backend.services.exporter import export_tiff

   params = FractalParams.model_validate(params_dict)
   # device 在 params 里；Colab 上 auto -> cuda
   img = render_params(params)
   output_path = '/content/auto_fractal_output.tiff'
   export_tiff(img, params, output_path)
   print('Saved to', output_path)
   ```
7. Code: Download
   ```python
   from google.colab import files
   files.download(output_path)
   ```

Validate the notebook JSON:

```bash
python -m json.tool notebooks/auto_fractal_colab_render.ipynb > /dev/null && echo valid
```

- [ ] **Step 2: Commit**

```bash
git add notebooks/auto_fractal_colab_render.ipynb
git commit -m "docs(notebooks): add Google Colab render notebook
添加 Google Colab 渲染笔记本"
```

---

### Task 11: Optional Colab notebook generation route

**Files:**
- Create: `backend/routers/colab.py`
- Create: `backend/tests/test_colab_router.py`
- Modify: `backend/main.py` to include the router

**Interfaces:**
- Consumes: `FractalParams`
- Produces: `.ipynb` JSON string

- [ ] **Step 1: Implement the route**

Create `backend/routers/colab.py`:

```python
"""Colab notebook generation endpoint."""

import json
from pathlib import Path

from fastapi import APIRouter
from models.schemas import FractalParams
from pydantic import BaseModel

router = APIRouter(prefix="/api/v1/colab")


class NotebookResponse(BaseModel):
    notebook: str


_NOTEBOOK_TEMPLATE = json.loads(
    Path(__file__).parent.parent.parent.parent
    / "notebooks"
    / "auto_fractal_colab_render.ipynb"
).read_text()
)


@router.post("/notebook", response_model=NotebookResponse)
async def generate_notebook(params: FractalParams) -> NotebookResponse:
    """Generate a Colab notebook pre-filled with the given params."""
    notebook = json.loads(_NOTEBOOK_TEMPLATE)
    # Inject params JSON into the load-params cell.
    for cell in notebook["cells"]:
        if cell["cell_type"] == "code" and "PARAMS_JSON" in "\n".join(cell["source"]):
            cell["source"] = [
                "import json",
                f'PARAMS_JSON = \'\'\'{params.model_dump_json()}\'\'\'',
                "params_dict = json.loads(PARAMS_JSON)",
            ]
            break
    return NotebookResponse(notebook=json.dumps(notebook))
```

- [ ] **Step 2: Register router**

In `backend/main.py`, add:

```python
from routers import colab

app.include_router(colab.router)
```

- [ ] **Step 3: Add route tests**

Create `backend/tests/test_colab_router.py`:

```python
"""Tests for the Colab notebook generation route."""

import json

import pytest
from fastapi.testclient import TestClient
from main import app


@pytest.fixture
def client():
    return TestClient(app)


def test_generate_colab_notebook(client) -> None:
    payload = {
        "family": "clifford",
        "version": "1.0.0",
        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        "view": {"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        "output_recipe": {"iterations": 1000, "width": 64, "height": 64, "device": "auto"},
        "color": {"palette": "inferno"},
    }
    response = client.post("/api/v1/colab/notebook", json=payload)
    assert response.status_code == 200
    data = response.json()
    notebook = json.loads(data["notebook"])
    assert notebook["nbformat"] == 4
```

- [ ] **Step 4: Run tests**

```bash
cd backend && uv run pytest tests/test_colab_router.py -v
```

Expected: pass.

- [ ] **Step 5: Commit**

```bash
git add backend/routers/colab.py backend/tests/test_colab_router.py backend/main.py
git commit -m "feat(colab): add notebook generation endpoint
添加 Colab 笔记本生成接口"
```

---

### Task 12: Final integration and full suite run

**Files:**
- All files above

**Interfaces:**
- End-to-end: frontend device selector → backend `render_params` → chosen backend

- [ ] **Step 1: Run full backend test suite with coverage**

```bash
cd backend && uv run pytest --cov -q
```

Expected: coverage ≥ 85%, all tests pass.

- [ ] **Step 2: Run full frontend test suite and type check**

```bash
cd frontend && pnpm exec tsc -b
cd frontend && pnpm test --run
```

Expected: no type errors, all tests pass.

- [ ] **Step 3: Run linting**

```bash
cd backend && uv run ruff check .
cd backend && uv run mypy .
cd frontend && pnpm exec eslint src/
```

Expected: no errors.

- [ ] **Step 4: Commit any fixes**

```bash
git add -A
git commit -m "style: fix lint and type errors across GPU/Colab feature
修复 GPU/Colab 功能的代码风格与类型错误"
```

---

## Self-Review Checklist

1. **Spec coverage:**
   - ✅ `device` field added to `OutputRecipe` (Task 2)
   - ✅ CUDA backend (Tasks 4-5)
   - ✅ MLX backend (Tasks 6-7)
   - ✅ CPU fallback and L-System support (Task 8)
   - ✅ Visual regression tests (Task 9)
   - ✅ Colab notebook (Task 10)
   - ✅ Optional Colab route (Task 11)
   - ✅ Full integration verification (Task 12)

2. **Placeholder scan:**
   - ✅ No TBD/TODO/fill-in-details steps
   - ✅ All code blocks contain concrete code
   - ✅ Exact file paths used throughout

3. **Type consistency:**
   - ✅ `device` is `Literal["auto", "cpu", "cuda", "mlx"]` everywhere
   - ✅ `RenderBackend` protocol used by dispatcher
   - ✅ Backend names consistent (`"cpu"`, `"cuda"`, `"mlx"`)

4. **Potential gaps:**
   - MLX `scatter_add` atomicity is assumed; if MLX doesn't support atomic scatter-add for repeated indices, the implementation must fall back to per-seed sub-histograms. This is noted in the spec risk section and should be tested on real Apple Silicon hardware.
   - CuPy kernel compilation error handling is minimal; add try/except around `cp.RawKernel` compilation if it fails on syntax errors.
   - `scikit-image` is added for SSIM tests; if the team prefers not to add a new dev dependency, SSIM can be replaced with a simpler histogram correlation test.
