"""MLX render backend for Apple Silicon.

The orbit-attractor step functions in :mod:`modules.render_backends.family_steps`
use the standard-library :mod:`math` module, which cannot operate on
:class:`mlx.core.array`.  The MLX backend therefore uses the vectorized
MLX-native equivalents defined in
:mod:`modules.render_backends.mlx_family_steps`.
"""

from collections.abc import Callable

import numpy as np
from models.schemas import FractalParams

from modules._seed import seed_count_for_iterations
from modules.render_backends.base import GPUMemoryError
from modules.render_backends.family_steps import ORBIT_SCALES, normalize_ifs_probs
from modules.render_backends.mlx_family_steps import _mlx_step_functions

# Cache the MLX step-function mapping so it is built only once per process.
_mlx_step_functions_cache: dict[str, Callable] | None = None


def _cached_mlx_step_functions() -> dict[str, Callable]:
    global _mlx_step_functions_cache
    if _mlx_step_functions_cache is None:
        _mlx_step_functions_cache = _mlx_step_functions()
    return _mlx_step_functions_cache


class MLXBackend:
    """MLX backend for Apple Silicon CPU/GPU acceleration."""

    name = "mlx"

    def is_available(self) -> bool:  # pragma: no cover
        try:
            import mlx.core as mx

            return mx.default_device().type in (
                mx.DeviceType.cpu,
                mx.DeviceType.gpu,
            )
        except (ImportError, AttributeError):
            return False

    def _render_orbit_family(  # pragma: no cover
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None,
        mlx_families: dict[str, Callable],
    ) -> np.ndarray:
        import mlx.core as mx

        family = params.family
        step_fn = mlx_families[family]
        scale = ORBIT_SCALES[family]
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
        seeds = rng.uniform(-1.0, 1.0, size=(n_seeds, 2)).astype(np.float32)

        hist = np.zeros((height, width), dtype=np.uint32)
        batch_size = 256

        for batch_start in range(0, n_seeds, batch_size):
            batch_end = min(batch_start + batch_size, n_seeds)
            batch_seeds = seeds[batch_start:batch_end]

            # Process each seed in the batch on MLX arrays.
            xs = mx.array(batch_seeds[:, 0], dtype=mx.float32)
            ys = mx.array(batch_seeds[:, 1], dtype=mx.float32)

            # Warmup: loop in Python, operations on MLX arrays.
            for _ in range(warmup):
                xs, ys = step_fn(xs, ys, eq)

            # Collect all points for this batch.
            points_x = []
            points_y = []
            active_masks = []
            counts = [
                base_iters + (1 if idx < remainder else 0)
                for idx in range(batch_start, batch_end)
            ]
            max_count = max(counts)

            for i in range(max_count):
                xs, ys = step_fn(xs, ys, eq)
                active = mx.array(counts) > i
                points_x.append(xs)
                points_y.append(ys)
                active_masks.append(active)

            all_x = mx.concatenate(points_x)
            all_y = mx.concatenate(points_y)
            all_active = mx.concatenate(active_masks)

            # ORBIT_SCALES keeps GPU coordinate mapping consistent with the CPU
            # renderers: Gumowski-Mira values are divided by 20 and Hopalong
            # values by 25 before pixel mapping.
            scaled_x = all_x / scale
            scaled_y = all_y / scale

            px = ((scaled_x * zoom + offset_x) * width / 4.0 + width / 2.0).astype(
                mx.int32
            )
            py = ((scaled_y * zoom + offset_y) * height / 4.0 + height / 2.0).astype(
                mx.int32
            )
            valid = (px >= 0) & (px < width) & (py >= 0) & (py < height)
            keep = all_active & valid

            flat = py * width + px
            flat = mx.where(keep, flat, mx.zeros_like(flat))
            ones = mx.where(
                keep,
                mx.ones_like(flat, dtype=mx.uint32),
                mx.zeros_like(flat, dtype=mx.uint32),
            )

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
                progress_callback(batch_end / n_seeds)

        return hist

    def _render_ifs(  # pragma: no cover
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None,
    ) -> np.ndarray:
        """Render an iterated function system using MLX.

        Seeded transform random selection and per-batch coordinate generation
        make the output deterministic for a given parameter set.
        """
        import mlx.core as mx

        width = params.output_recipe.width
        height = params.output_recipe.height
        iterations = params.output_recipe.iterations
        zoom = params.view.zoom
        offset_x = params.view.offset_x
        offset_y = params.view.offset_y

        transforms = [t.model_dump() for t in params.transforms]
        n_t = len(transforms)
        probs = normalize_ifs_probs(transforms)
        # MLX float64 is CPU-only, so keep IFS probabilities and coordinates in
        # float32. Cumulative probabilities are bounded in [0, 1] and the small
        # precision loss is negligible for transform selection.
        cumsum = np.cumsum(probs).astype(np.float32)

        n_seeds = seed_count_for_iterations(iterations)
        base_iters = iterations // n_seeds
        remainder = iterations - base_iters * n_seeds
        warmup = 100
        seed_base = 42

        rng = np.random.default_rng(seed_base)
        seeds = rng.uniform(-1.0, 1.0, size=(n_seeds, 2)).astype(np.float32)

        hist = np.zeros((height, width), dtype=np.uint32)
        batch_size = 256

        for batch_start in range(0, n_seeds, batch_size):
            batch_end = min(batch_start + batch_size, n_seeds)
            batch_seeds = seeds[batch_start:batch_end]
            batch_n = len(batch_seeds)

            xs = mx.array(batch_seeds[:, 0], dtype=mx.float32)
            ys = mx.array(batch_seeds[:, 1], dtype=mx.float32)

            # Pre-build transform coefficient arrays.
            t_a = mx.array([t["a"] for t in transforms], dtype=mx.float32)
            t_b = mx.array([t["b"] for t in transforms], dtype=mx.float32)
            t_c = mx.array([t["c"] for t in transforms], dtype=mx.float32)
            t_d = mx.array([t["d"] for t in transforms], dtype=mx.float32)
            t_e = mx.array([t["e"] for t in transforms], dtype=mx.float32)
            t_f = mx.array([t["f"] for t in transforms], dtype=mx.float32)
            t_cumsum = mx.array(cumsum, dtype=mx.float32)

            def select_transform(
                r: mx.array,
                t_cumsum: mx.array = t_cumsum,
                n_t: int = n_t,
            ) -> mx.array:
                # Build mask for each transform; pick index via argmax of cumulative masks.
                masks = mx.stack([r < t_cumsum[i] for i in range(n_t)], axis=0)
                return mx.argmax(masks, axis=0)

            # Warmup
            mx.random.seed(seed_base + batch_start)
            for _ in range(warmup):
                r = mx.random.uniform(shape=(batch_n,))
                idx = select_transform(r)
                nx = t_a[idx] * xs + t_b[idx] * ys + t_e[idx]
                ny = t_c[idx] * xs + t_d[idx] * ys + t_f[idx]
                xs, ys = nx, ny

            points_x = []
            points_y = []
            active_masks = []
            counts = mx.array(
                [
                    base_iters + (1 if idx < remainder else 0)
                    for idx in range(batch_start, batch_end)
                ],
                dtype=mx.int32,
            )
            max_count = int(counts.max().item())

            for i in range(max_count):
                r = mx.random.uniform(shape=(batch_n,))
                idx = select_transform(r)
                nx = t_a[idx] * xs + t_b[idx] * ys + t_e[idx]
                ny = t_c[idx] * xs + t_d[idx] * ys + t_f[idx]
                xs, ys = nx, ny
                active = counts > i
                points_x.append(xs)
                points_y.append(ys)
                active_masks.append(active)

            all_x = mx.concatenate(points_x)
            all_y = mx.concatenate(points_y)
            all_active = mx.concatenate(active_masks)

            px = ((all_x * zoom + offset_x) * width / 4.0 + width / 2.0).astype(
                mx.int32
            )
            py = ((all_y * zoom + offset_y) * height / 4.0 + height / 2.0).astype(
                mx.int32
            )
            valid = (px >= 0) & (px < width) & (py >= 0) & (py < height)
            keep = all_active & valid

            flat = py * width + px
            flat = mx.where(keep, flat, mx.zeros_like(flat))
            ones = mx.where(
                keep,
                mx.ones_like(flat, dtype=mx.uint32),
                mx.zeros_like(flat, dtype=mx.uint32),
            )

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

        return hist

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        if params.family == "lsystem":
            raise NotImplementedError(
                "L-System rendering is CPU-only in this phase; use device='cpu' or 'auto'"
            )
        mlx_families = _cached_mlx_step_functions()
        if params.family in mlx_families:
            return self._render_orbit_family(
                params, progress_callback, mlx_families
            )
        if params.family == "ifs":
            return self._render_ifs(params, progress_callback)
        raise NotImplementedError(
            f"MLX backend does not yet support family '{params.family}'"
        )
