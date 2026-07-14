"""MLX render backend for Apple Silicon."""

from collections.abc import Callable

import numpy as np
from models.schemas import FractalParams

from modules._seed import seed_count_for_iterations
from modules.render_backends.base import GPUMemoryError
from modules.render_backends.family_steps import (
    ORBIT_SCALES,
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

            return mx.default_device().type in (mx.DeviceType.gpu, mx.DeviceType.cpu)
        except Exception:
            return False

    def _render_orbit_family(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None,
    ) -> np.ndarray:
        import mlx.core as mx

        def clifford_step(x, y, eq):
            a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
            nx = mx.sin(a * y) + c * mx.cos(a * x)
            ny = mx.sin(b * x) + d * mx.cos(b * y)
            return nx, ny

        def dejong_step(x, y, eq):
            a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
            nx = mx.sin(a * y) - mx.cos(b * x)
            ny = mx.sin(c * x) - mx.cos(d * y)
            return nx, ny

        def svensson_step(x, y, eq):
            a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
            nx = d * mx.sin(a * x) - mx.sin(b * y)
            ny = c * mx.cos(a * x) + mx.cos(b * y)
            return nx, ny

        def gumowskimira_step(x, y, eq):
            a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
            denom = mx.abs(d) + x * x
            denom = mx.where(denom < 1e-9, 1e-9, denom)
            f_x = a * x + (c * x * x) / denom
            nx = b * y + f_x
            denom_nx = mx.abs(d) + nx * nx
            denom_nx = mx.where(denom_nx < 1e-9, 1e-9, denom_nx)
            f_nx = a * nx + (c * nx * nx) / denom_nx
            ny = -x + f_nx
            return nx, ny

        def hopalong_step(x, y, eq):
            a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
            sgn = mx.where(x >= 0.0, 1.0, -1.0)
            nx = y - sgn * mx.sqrt(mx.abs(b * x - c))
            ny = a - x + d
            return nx, ny

        def ikeda_step(x, y, eq):
            a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
            r2 = x * x + y * y
            denom = r2 + mx.abs(c)
            denom = mx.where(denom < 1e-9, 1e-9, denom)
            t = a - b / denom
            nx = 1.0 + d * (x * mx.cos(t) - y * mx.sin(t))
            ny = d * (x * mx.sin(t) + y * mx.cos(t))
            return nx, ny

        mlx_step_functions = {
            "clifford": clifford_step,
            "dejong": dejong_step,
            "svensson": svensson_step,
            "gumowskimira": gumowskimira_step,
            "hopalong": hopalong_step,
            "ikeda": ikeda_step,
        }

        family = params.family
        if family not in mlx_step_functions:
            raise NotImplementedError(
                f"MLX backend does not yet support family '{family}'"
            )
        step_fn = mlx_step_functions[family]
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
        seeds = rng.uniform(-1.0, 1.0, size=(n_seeds, 2)).astype(np.float64)

        hist = np.zeros((height, width), dtype=np.uint32)
        batch_size = 256

        for batch_start in range(0, n_seeds, batch_size):
            batch_end = min(batch_start + batch_size, n_seeds)
            current_batch_size = batch_end - batch_start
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

            # Apply family-specific coordinate scaling to match CPU conventions.
            scaled_x = all_x / scale
            scaled_y = all_y / scale

            px = ((scaled_x * zoom + offset_x) * width / 4.0 + width / 2.0).astype(
                mx.int32
            )
            py = ((scaled_y * zoom + offset_y) * height / 4.0 + height / 2.0).astype(
                mx.int32
            )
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
            except Exception as scatter_exc:
                # Fallback: per-seed sub-histogram accumulation with NumPy.
                # MLX scatter_add may not atomically update repeated indices.
                try:
                    px_np = np.array(px)
                    py_np = np.array(py)
                    valid_np = np.array(valid)
                    sub_hist = np.zeros((height, width), dtype=np.uint32)
                    for seed_idx in range(current_batch_size):
                        seed_count = counts[seed_idx]
                        if seed_count <= 0:
                            continue
                        indices = np.arange(
                            seed_idx, seed_count * current_batch_size, current_batch_size
                        )
                        sx = px_np[indices]
                        sy = py_np[indices]
                        sv = valid_np[indices]
                        np.add.at(sub_hist, (sy[sv], sx[sv]), 1)
                    hist += sub_hist
                except Exception as fallback_exc:
                    raise GPUMemoryError(
                        f"MLX scatter_add failed: {scatter_exc}; fallback also failed: {fallback_exc}"
                    ) from fallback_exc
            else:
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
