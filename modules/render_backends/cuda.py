"""CUDA render backend using CuPy."""

from collections.abc import Callable
from typing import Any

import numpy as np
from models.schemas import FractalParams

from modules._seed import seed_count_for_iterations
from modules.render_backends.base import GPUMemoryError
from modules.render_backends.family_steps import CUDA_STEP_TEMPLATES, ORBIT_SCALES

_CUDA_ORBIT_KERNEL = r"""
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
    {{FAMILY_PARAMS}}
) {
    int seed_idx = blockIdx.x * blockDim.x + threadIdx.x;
    if (seed_idx >= n_seeds) return;

    double x = seeds[seed_idx * 2];
    double y = seeds[seed_idx * 2 + 1];

    for (int i = 0; i < warmup; i++) {
        {{STEP}}
    }

    int total = base_iters + (seed_idx < remainder ? 1 : 0);
    for (int i = 0; i < total; i++) {
        {{STEP}}
        int px = (int)(((x / scale) * zoom + offset_x) * width / 4.0 + width / 2.0);
        int py = (int)(((y / scale) * zoom + offset_y) * height / 4.0 + height / 2.0);
        if (px >= 0 && px < width && py >= 0 && py < height) {
            atomicAdd(&hist[py * width + px], 1U);
        }
    }
}
"""

_CUDA_IFS_KERNEL = r"""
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
"""


def _family_param_args(family: str, params: FractalParams) -> dict[str, Any]:
    """Return kernel arguments specific to the attractor family."""
    if family not in CUDA_STEP_TEMPLATES:
        raise ValueError(f"Unknown orbit family for CUDA backend: '{family}'")
    eq = params.equations.model_dump()
    return {
        "a": eq["a"],
        "b": eq["b"],
        "c": eq["c"],
        "d": eq["d"],
    }


_FAMILY_PARAM_DECL = "double a, double b, double c, double d, double scale"


def _build_kernel(family: str) -> str:
    step = CUDA_STEP_TEMPLATES[family]
    return _CUDA_ORBIT_KERNEL.replace("{{FAMILY_PARAMS}}", _FAMILY_PARAM_DECL).replace("{{STEP}}", step)


class CUDABackend:
    """CUDA backend using CuPy raw kernels."""

    name = "cuda"

    def is_available(self) -> bool:  # pragma: no cover
        try:
            import cupy as cp

            return cp.cuda.runtime.getDeviceCount() > 0
        except Exception:
            return False

    def _render_orbit_family(  # pragma: no cover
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

        # ORBIT_SCALES keeps GPU coordinate mapping consistent with the CPU
        # renderers: Gumowski-Mira values are divided by 20 and Hopalong values
        # by 25 before pixel mapping. A family with a CUDA step template but no
        # scale entry would silently mis-render, so fail fast here.
        if family not in ORBIT_SCALES:
            raise ValueError(f"Family '{family}' has a CUDA step template but is missing from ORBIT_SCALES")
        scale = ORBIT_SCALES[family]

        n_seeds = seed_count_for_iterations(iterations)
        base_iters = iterations // n_seeds
        remainder = iterations - base_iters * n_seeds
        warmup = 100

        rng = np.random.default_rng(42)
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
                np.float64(extra["a"]),
                np.float64(extra["b"]),
                np.float64(extra["c"]),
                np.float64(extra["d"]),
                np.float64(scale),
            ),
        )

        hist = cp.asnumpy(hist_gpu).reshape((height, width))

        if progress_callback is not None:
            progress_callback(1.0)
        return hist

    def _render_ifs(  # pragma: no cover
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

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        """Render a raw uint32 density histogram.

        Like CPUBackend, this returns the un-normalized orbit hit count for the
        requested family. Gaussian blur, normalization, gamma and exposure are
        applied later by backend.services.renderer.py, so the backend contract
        deliberately stays at raw uint32 histograms.
        """
        if params.family == "lsystem":
            raise NotImplementedError(
                "L-System rendering is CPU-only in this phase; use device='cpu' or 'auto'"
            )
        if params.family in CUDA_STEP_TEMPLATES:
            return self._render_orbit_family(params, progress_callback)
        if params.family == "ifs":
            return self._render_ifs(params, progress_callback)
        raise NotImplementedError(f"CUDA backend does not yet support family '{params.family}'")
