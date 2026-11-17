"""CUDA backend and lazy runtime detection for offline rendering."""

from collections.abc import Callable

import numpy as np
from models.schemas import CliffordParams, FractalParams

from modules._seed import seed_count_for_iterations
from modules.render_backends.base import BackendAvailability, GPUMemoryError

_CLIFFORD_WARMUP = 100
_CLIFFORD_SEED = 42
_BLOCK_SIZE = 128

_CLIFFORD_KERNEL = r"""
extern "C" __global__
void render_clifford(
    const double* seeds,
    unsigned int* histogram,
    int seed_count,
    int width,
    int height,
    int base_iterations,
    int remainder,
    int warmup,
    double zoom,
    double offset_x,
    double offset_y,
    double a,
    double b,
    double c,
    double d
) {
    int seed_index = blockIdx.x * blockDim.x + threadIdx.x;
    if (seed_index >= seed_count) return;

    double x = seeds[seed_index * 2];
    double y = seeds[seed_index * 2 + 1];
    for (int index = 0; index < warmup; ++index) {
        double next_x = sin(a * y) + c * cos(a * x);
        double next_y = sin(b * x) + d * cos(b * y);
        x = next_x;
        y = next_y;
    }

    int iterations = base_iterations + (seed_index < remainder ? 1 : 0);
    for (int index = 0; index < iterations; ++index) {
        double next_x = sin(a * y) + c * cos(a * x);
        double next_y = sin(b * x) + d * cos(b * y);
        x = next_x;
        y = next_y;

        int px = (int)((x * zoom + offset_x) * width / 4.0 + width / 2.0);
        int py = (int)((y * zoom + offset_y) * height / 4.0 + height / 2.0);
        if (px >= 0 && px < width && py >= 0 && py < height) {
            atomicAdd(&histogram[py * width + px], 1U);
        }
    }
}
"""


def probe_cuda() -> BackendAvailability:
    """Inspect CuPy and NVIDIA device availability for diagnostics and dispatch."""
    try:
        import cupy as cp
    except ImportError:
        return BackendAvailability(False, "未安装 CuPy，CUDA 后端不可用")

    try:
        device_count = int(cp.cuda.runtime.getDeviceCount())
    except Exception as exc:
        return BackendAvailability(False, f"CUDA 运行环境不可用：{exc}")

    if device_count < 1:
        return BackendAvailability(False, "未检测到可用的 NVIDIA GPU")
    return BackendAvailability(True, f"检测到 {device_count} 个 CUDA 设备", device_count)


def _clifford_work(params: CliffordParams) -> tuple[np.ndarray, int, int]:
    """Build exactly the same seeds and iteration split as the CPU renderer."""
    iterations = params.output_recipe.iterations
    seed_count = seed_count_for_iterations(iterations)
    rng = np.random.default_rng(_CLIFFORD_SEED)
    seeds = rng.uniform(-1.0, 1.0, size=(seed_count, 2)).astype(np.float64)
    base_iterations = iterations // seed_count
    remainder = iterations - base_iterations * seed_count
    return seeds, base_iterations, remainder


class CUDABackend:
    """Render supported families with CuPy raw kernels."""

    name = "cuda"

    def is_available(self) -> bool:
        return probe_cuda().available

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        if params.family != "clifford":
            raise NotImplementedError("CUDA 渲染当前仅支持 Clifford")
        return self._render_clifford(params, progress_callback)

    def _render_clifford(
        self,
        params: CliffordParams,
        progress_callback: Callable[[float], None] | None,
    ) -> np.ndarray:
        import cupy as cp

        recipe = params.output_recipe
        seeds, base_iterations, remainder = _clifford_work(params)
        try:
            seeds_gpu = cp.asarray(seeds)
            histogram_gpu = cp.zeros(recipe.height * recipe.width, dtype=cp.uint32)
        except (MemoryError, cp.cuda.memory.OutOfMemoryError) as exc:
            raise GPUMemoryError(f"CUDA 显存不足：{exc}") from exc

        kernel = cp.RawKernel(_CLIFFORD_KERNEL, "render_clifford")
        grid_size = (len(seeds) + _BLOCK_SIZE - 1) // _BLOCK_SIZE
        kernel(
            (grid_size,),
            (_BLOCK_SIZE,),
            (
                seeds_gpu,
                histogram_gpu,
                np.int32(len(seeds)),
                np.int32(recipe.width),
                np.int32(recipe.height),
                np.int32(base_iterations),
                np.int32(remainder),
                np.int32(_CLIFFORD_WARMUP),
                np.float64(params.view.zoom),
                np.float64(params.view.offset_x),
                np.float64(params.view.offset_y),
                np.float64(params.equations.a),
                np.float64(params.equations.b),
                np.float64(params.equations.c),
                np.float64(params.equations.d),
            ),
        )
        histogram = cp.asnumpy(histogram_gpu).reshape(recipe.height, recipe.width)
        if progress_callback is not None:
            progress_callback(1.0)
        return histogram
