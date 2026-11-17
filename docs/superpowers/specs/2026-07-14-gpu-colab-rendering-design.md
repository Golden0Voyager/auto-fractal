# GPU Offline Rendering & Google Colab Support Design

## 背景与目标

当前 `auto_fractal` 的离线渲染完全依赖 CPU（Numba/NumPy）。对于 8K 16-bit TIFF 输出，迭代次数动辄千万级，CPU 渲染耗时较长。

本设计目标：

1. 在本地支持 NVIDIA GPU（CUDA）和 Apple Silicon（MLX）加速离线渲染。
2. 提供 Google Colab 一键渲染能力，利用 Colab 免费 T4 GPU。
3. 保持 CPU 渲染作为默认 golden reference，现有测试与视觉基准不变。
4. 覆盖全部 8 个算法家族（Clifford、De Jong、Svensson、Ikeda、Hopalong、Gumowski-Mira、IFS、L-System）。

## 核心原则

- **视觉等价，非像素一致**：GPU/MLX/CUDA 输出允许与 CPU 输出有微小 bin 计数差异，但必须视觉一致（SSIM > 0.99）。同一 backend、同一 seed 必须可复现。
- **可选依赖，按需加载**：`cupy` 与 `mlx` 不进入默认依赖组，仅在 `gpu` 组安装，运行时动态检测。
- **CPU 为默认**：`device="auto"` 在不可用硬件时自动回退 CPU；显式指定 `cuda`/`mlx` 但不可用时抛出清晰错误。
- **模块化**：新增 `modules/render_backends/` 包，不破坏现有 `modules/<family>/offline.py` 接口。

## Schema 变更

### 后端 `OutputRecipe`

```python
# backend/models/schemas.py
class OutputRecipe(BaseModel):
    device: Literal["auto", "cpu", "cuda", "mlx"] = Field(default="auto")
    iterations: int = Field(default=1_000_000, ge=1)
    width: int = Field(default=1920, ge=1)
    height: int = Field(default=1080, ge=1)
    dpi: int = Field(default=300, ge=1)
    format: Literal["tiff", "png"] = Field(default="tiff")
    color_space: Literal["sRGB", "AdobeRGB"] = Field(default="sRGB")
```

### 前端 `OutputRecipe`

```typescript
// frontend/src/lib/types.ts
export interface OutputRecipe {
  device: 'auto' | 'cpu' | 'cuda' | 'mlx';
  iterations: number;
  width: number;
  height: number;
  dpi: number;
  format: 'tiff' | 'png';
  colorSpace: 'sRGB' | 'AdobeRGB';
}
```

### JSON Schema

所有 `modules/<family>/schema.json` 中 `output_recipe` 对象的 `properties` 增加：

```json
"device": {
  "type": "string",
  "enum": ["auto", "cpu", "cuda", "mlx"],
  "default": "auto"
}
```

## 架构设计

### 目录结构

```
modules/
├── render_backends/
│   ├── __init__.py
│   ├── base.py              # RenderBackend 协议
│   ├── dispatcher.py        # 按 device 选择 backend
│   ├── family_steps.py      # 各家族 step 函数（纯 Python/字符串）
│   ├── cpu.py               # CPU backend（封装现有 offline.py）
│   ├── cuda.py              # CuPy CUDA backend
│   └── mlx.py               # MLX backend
├── <family>/
│   ├── schema.json
│   ├── offline.py           # 现有 CPU 渲染器，保持不变
│   └── realtime.glsl.ts
```

### RenderBackend 协议

```python
from collections.abc import Callable
from typing import Protocol, runtime_checkable
import numpy as np
from models.schemas import FractalParams

@runtime_checkable
class RenderBackend(Protocol):
    @property
    def name(self) -> str: ...

    def is_available(self) -> bool: ...

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray: ...
```

### Dispatcher

```python
# modules/render_backends/dispatcher.py
from models.schemas import FractalParams
from .cpu import CPUBackend
from .cuda import CUDABackend
from .mlx import MLXBackend

_BACKENDS = [CUDABackend, MLXBackend, CPUBackend]


def dispatch_backend(device: str) -> RenderBackend:
    if device == "cpu":
        return CPUBackend()
    if device == "cuda":
        backend = CUDABackend()
        if not backend.is_available():
            raise DeviceNotAvailableError("CUDA backend requested but CuPy/NVIDIA GPU is not available")
        return backend
    if device == "mlx":
        backend = MLXBackend()
        if not backend.is_available():
            raise DeviceNotAvailableError("MLX backend requested but MLX/Apple Silicon is not available")
        return backend
    if device == "auto":
        for cls in _BACKENDS:
            backend = cls()
            if backend.is_available():
                return backend
        return CPUBackend()
    raise ValueError(f"Unknown device: {device}")
```

`_BACKENDS` 顺序：CUDA 优先于 MLX（在 Colab/NVIDIA 环境下），MLX 优先于 CPU（在 Apple Silicon 上）。`CPUBackend` 永远兜底。

## Family Steps

`modules/render_backends/family_steps.py` 把各家族迭代逻辑写成纯函数或字符串模板，供 CPU/CUDA/MLX 复用。

### 轨道类家族

```python
from typing import Callable
import math

StepFn = Callable[[float, float, dict[str, float]], tuple[float, float]]


def clifford_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    nx = math.sin(a * y) + c * math.cos(a * x)
    ny = math.sin(b * x) + d * math.cos(b * y)
    return nx, ny


def dejong_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    ...


#  CUDA 用字符串模板，注入 kernel
CUDA_STEP_TEMPLATES = {
    "clifford": """
    float nx = sinf(a * y) + c * cosf(a * x);
    float ny = sinf(b * x) + d * cosf(b * y);
    x = nx; y = ny;
    """,
    "dejong": "...",
    ...
}
```

### IFS

```python
def ifs_select_transform(r: float, cumsum: list[float]) -> int:
    for i, p in enumerate(cumsum):
        if r < p:
            return i
    return len(cumsum) - 1


def ifs_step(
    x: float,
    y: float,
    transforms: list[dict[str, float]],
    transform_idx: int,
) -> tuple[float, float]:
    t = transforms[transform_idx]
    nx = t["a"] * x + t["b"] * y + t["e"]
    ny = t["c"] * x + t["d"] * y + t["f"]
    return nx, ny
```

### L-System

L-System 不进入通用 histogram 累加框架。`family_steps.py` 暴露：

```python
L_SYSTEM_GPU_SUPPORTED = False
```

`CPUBackend.render` 对 `family == "lsystem"` 调用现有 `render_lsystem`；CUDA/MLX backend 对 L-System 抛出 `NotImplementedError` 并在 dispatcher 中说明“L-System 当前仅支持 CPU”。

## CPU Backend

`CPUBackend` 是对现有 `modules/<family>/offline.py` 的薄封装，保持 100% 行为不变。

```python
# modules/render_backends/cpu.py
from models.schemas import FractalParams
from modules.clifford.offline import render_clifford
from modules.dejong.offline import render_dejong
...
from modules.lsystem.offline import render_lsystem


class CPUBackend:
    name = "cpu"

    def is_available(self) -> bool:
        return True

    def render(self, params, progress_callback=None):
        if params.family == "lsystem":
            return render_lsystem(...)
        if params.family == "ifs":
            return render_ifs(...)
        # 轨道类统一调用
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

## CUDA Backend

### Kernel 设计

每个线程处理一个 seed 的完整 orbit，避免线程间同步。直方图用全局 `uint32` 数组 + `atomicAdd`。

```python
# modules/render_backends/cuda.py
CUDA_ORBIT_KERNEL = r'''
extern "C" __global__
void render_orbit(
    const double* seeds,
    unsigned int* hist,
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
    /* family-specific params */
    double a, double b, double c, double d
) {
    int seed_idx = blockIdx.x * blockDim.x + threadIdx.x;
    if (seed_idx >= n_seeds) return;

    // 轻量 XORWOW RNG，seed = seed_base + seed_idx
    unsigned int rng_state = (unsigned int)(seed_base + seed_idx);
    #define RAND() ({ \
        rng_state ^= rng_state << 13; \
        rng_state ^= rng_state >> 17; \
        rng_state ^= rng_state << 5; \
        rng_state / 4294967295.0f; \
    })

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
```

`{{STEP}}` 由 `CUDA_STEP_TEMPLATES[params.family]` 渲染替换。

### 随机数策略

- 每个 seed 的 RNG 状态初始化为 `seed_base + seed_idx`。
- 使用 XORWOW 或 Philox4x32_10 轻量 RNG，不依赖 cuRAND（减少依赖）。
- 轨道类：RNG 仅用于 seed 初始值（实际已传入 seeds 数组），迭代过程无随机性。
- IFS：每次选 transform 时调用 `RAND()`，因此需要确定性的 per-seed RNG。

### 进度回调

CuPy 长 kernel 难以中断，因此：

1. 把 `n_seeds` 拆成多个 batch（例如每 batch 1024 个 seed）。
2. 每完成一个 batch 调用一次 `progress_callback`。
3. 最终返回合并后的 histogram。

### 可用性检测

```python
def is_available(self) -> bool:
    try:
        import cupy as cp
        return cp.cuda.runtime.getDeviceCount() > 0
    except Exception:
        return False
```

## MLX Backend

### 实现策略

MLX 的 `mx.scatter_add` 可用于直方图累加：

```python
# modules/render_backends/mlx.py
import mlx.core as mx


def _render_orbit_mlx(
    step_template: str,
    seeds: np.ndarray,
    width: int,
    height: int,
    base_iters: int,
    remainder: int,
    warmup: int,
    zoom: float,
    offset_x: float,
    offset_y: float,
    seed_base: int,
    eq: dict[str, float],
) -> np.ndarray:
    x = mx.array(seeds[:, 0], dtype=mx.float64)
    y = mx.array(seeds[:, 1], dtype=mx.float64)
    n_seeds = len(seeds)

    # warmup
    for _ in range(warmup):
        x, y = _mlx_step(step_template, x, y, eq)

    # 需要为每个 seed 记录 iters 数
    counts = mx.full((n_seeds,), base_iters, dtype=mx.int32)
    if remainder > 0:
        counts = counts + mx.where(mx.arange(n_seeds) < remainder, 1, 0)

    # 展开所有迭代点为一个大数组：每 seed 重复 counts[i] 次
    # 这里用 loop 或 vmap；8K 输出时总点数 = iterations，需要避免 OOM
    # 实际实现可按 batch 处理
    ...

    px = ((x * zoom + offset_x) * width / 4.0 + width / 2.0).astype(mx.int32)
    py = ((y * zoom + offset_y) * height / 4.0 + height / 2.0).astype(mx.int32)
    valid = (px >= 0) & (px < width) & (py >= 0) & (py < height)

    flat = py * width + px
    flat = mx.where(valid, flat, -1)
    hist = mx.scatter_add(
        mx.zeros((height * width,), dtype=mx.uint32),
        flat,
        mx.ones_like(flat, dtype=mx.uint32),
    )
    return np.array(hist.reshape((height, width)))
```

### Batch 处理

MLX  scatter_add 对 `flat == -1` 的无效索引需要过滤。更安全的做法：

1. 每轮处理一个 seed batch。
2. 在该 batch 内循环 `counts[i]` 次，生成所有点。
3. 过滤越界点后 scatter_add。
4. 累积到 CPU histogram。

这样避免一次性展开 `iterations` 个点（可能数千万）。

### 可用性检测

```python
def is_available(self) -> bool:
    try:
        import mlx.core as mx
        # MLX 在 macOS ARM 上默认可用；这里只检测是否能导入
        return True
    except Exception:
        return False
```

## Renderer 服务改造

`backend/services/renderer.py` 的 `render_params` 改为：

```python
from modules.render_backends.dispatcher import dispatch_backend


def render_params(params, progress_callback=None):
    backend = dispatch_backend(params.output_recipe.device)
    return backend.render(params, progress_callback)
```

`splat_mode` 的 Gaussian blur 和 `gamma`/`exposure` 调整保留在 `render_params` 中，作为后处理。backend 只返回 raw histogram。

## Colab 集成

### Notebook 模板

新增 `notebooks/auto_fractal_colab_render.ipynb`：

1. **环境检查**：`!nvidia-smi` 确认 T4 GPU。
2. **安装**：
   ```python
   !pip install "git+https://github.com/Golden0Voyager/auto_fractal.git#egg=auto-fractal[gpu]"
   ```
3. **参数输入**：
   - 方式 A：用户直接粘贴 JSON。
   - 方式 B：从 Google Drive 读取 `params.json`。
4. **渲染**：
   ```python
   from backend.models.schemas import FractalParams
   from backend.services.renderer import render_params
   from backend.services.exporter import export_tiff

   params = FractalParams.model_validate(json.load(open("params.json")))
   # device 已在 params 中，Colab 上 auto -> cuda
   img = render_params(params)
   export_tiff(img, params, "/content/output.tiff")
   ```
5. **下载**：提供 `files.download` cell。

### 后端 Colab Notebook 生成路由（可选）

新增 `backend/routers/colab.py`：

```python
@router.post("/api/v1/colab-notebook")
async def generate_colab_notebook(params: FractalParams):
    """Return a .ipynb JSON string pre-filled with the given params."""
    notebook = _build_notebook(params.model_dump(mode="json"))
    return {"notebook": notebook}
```

前端可在导出面板加“在 Colab 打开”按钮，调用此路由下载 notebook。

## 依赖与打包

### pyproject.toml

```toml
[dependency-groups]
dev = [...]
render = ["numba>=0.59.0"]
gpu = ["cupy-cuda12x>=13.0", "mlx>=0.15.0"]
```

### 平台说明

- `cupy-cuda12x`：支持 CUDA 12.x，Colab T4 当前使用 CUDA 12。
- `mlx`：仅支持 macOS Apple Silicon；在 Linux/Windows 上安装会失败或不可用，因此必须只在运行时 import。

## 错误处理

新增异常：

```python
class DeviceNotAvailableError(RuntimeError):
    """Requested GPU/MLX backend is not available on this machine."""


class GPUMemoryError(RuntimeError):
    """GPU memory insufficient for the requested output size."""
```

后端路由统一转换：

```python
try:
    img = render_params(params)
except DeviceNotAvailableError as exc:
    raise HTTPException(status_code=503, detail=str(exc)) from exc
except GPUMemoryError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc
```

## 测试策略

### 1. 可用性测试

```python
@pytest.mark.skipif(not _cupy_available(), reason="CuPy not installed")
def test_cuda_backend_available():
    from modules.render_backends.cuda import CUDABackend
    backend = CUDABackend()
    assert backend.is_available() or not _nvidia_gpu_present()
```

### 2. 形状与范围测试

```python
@pytest.mark.parametrize("device", ["cpu", "cuda", "mlx"])
def test_backend_output_shape_and_range(device):
    if device == "cuda" and not _cupy_available(): pytest.skip(...)
    if device == "mlx" and not _mlx_available(): pytest.skip(...)

    params = CliffordParams(..., output_recipe={"device": device, ...})
    img = render_params(params)
    assert img.shape == (params.output_recipe.height, params.output_recipe.width)
    assert np.all((img >= 0) & (img <= 1))
```

### 3. 自身可复现测试

```python
@pytest.mark.parametrize("device", ["cpu", "cuda", "mlx"])
def test_backend_self_reproducible(device):
    ...
    img1 = render_params(params)
    img2 = render_params(params)
    assert np.allclose(img1, img2)
```

### 4. CPU Golden 视觉回归

```python
@pytest.mark.parametrize("device", ["cuda", "mlx"])
def test_gpu_visually_matches_cpu(device):
    ...
    cpu_img = render_params(cpu_params)
    gpu_img = render_params(gpu_params)
    assert _ssim(cpu_img, gpu_img) > 0.99
```

### 5. Fallback 与错误测试

```python
def test_explicit_cuda_without_cupy_raises():
    # mock cupy unavailable
    params = CliffordParams(..., output_recipe={"device": "cuda"})
    with pytest.raises(HTTPException):
        render_params(params)
```

## 实施顺序建议

1. **Backend 骨架**：创建 `RenderBackend` 协议、`CPUBackend`、`dispatcher`。
2. **Schema 与类型**：`OutputRecipe.device`、前端类型、JSON schema。
3. **CUDA Backend**：轨道类 6 家族 + IFS。
4. **MLX Backend**：轨道类 6 家族 + IFS。
5. **L-System 处理**：在 CUDA/MLX backend 中显式不支持，走 CPU fallback 或报错。
6. **Colab Notebook**：`notebooks/auto_fractal_colab_render.ipynb`。
7. **可选后端路由**：`/api/v1/colab-notebook`。
8. **测试**：可用性、形状、可复现、视觉回归、错误处理。

## 未解决问题/风险

1. **MLX `scatter_add` 原子性**：需要实际验证 MLX 对重复索引的 scatter_add 是否为原子操作；若不是，需改为 per-seed sub-histogram + reduce。
2. **CuPy 安装体积**：`cupy-cuda12x` 较大，Colab 安装需 1-2 分钟。
3. **L-System GPU 收益**：turtle 解释本质串行，GPU 加速有限，一期建议保持 CPU。
4. **Determinism 与 RNG**：CUDA 使用自定义轻量 RNG，需验证同一 GPU 上多次运行结果一致。
