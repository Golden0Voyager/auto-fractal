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
from modules.render_backends.family_steps import ORBIT_SCALES
from modules.render_backends.mlx_family_steps import _mlx_step_functions


class MLXBackend:
    """MLX backend for Apple Silicon CPU/GPU acceleration."""

    name = "mlx"

    def is_available(self) -> bool:
        try:
            import mlx.core as mx

            return mx.default_device().type in (
                mx.DeviceType.cpu,
                mx.DeviceType.gpu,
            )
        except (ImportError, AttributeError):
            return False

    def _render_orbit_family(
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

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        mlx_families = _mlx_step_functions()
        if params.family in mlx_families:
            return self._render_orbit_family(
                params, progress_callback, mlx_families
            )
        raise NotImplementedError(
            f"MLX backend does not yet support family '{params.family}'"
        )
