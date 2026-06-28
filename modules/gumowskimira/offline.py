"""CPU-based Gumowski-Mira attractor renderer.

Uses Numba when available for acceleration, otherwise falls back to a
vectorized NumPy implementation suitable for smaller render jobs.
"""

from collections.abc import Callable
from typing import cast

import numpy as np

from modules._seed import seed_count_for_iterations as _seed_count_for_iterations

try:
    from numba import njit, prange

    _HAS_NUMBA = True
except ImportError:
    _HAS_NUMBA = False

    def njit(*args, **kwargs):  # type: ignore[no-redef]
        """No-op decorator when Numba is unavailable."""
        if len(args) == 1 and callable(args[0]):
            return args[0]
        def decorator(fn):
            return fn
        return decorator

    prange = range  # type: ignore[assignment]


def _gumowskimira_step(
    x: np.ndarray,
    y: np.ndarray,
    a: float,
    b: float,
    c: float,
    d: float,
) -> tuple[np.ndarray, np.ndarray]:
    """Vectorized Gumowski-Mira attractor iteration.

    We generalize F(x) = a*x + (c * x*x) / (d + x*x) allowing users to
    control the shape and symmetry more dynamically.
    """
    denom = np.abs(d) + x * x
    denom = np.where(denom < 1e-9, 1e-9, denom)
    f_x = a * x + (c * x * x) / denom
    nx = b * y + f_x

    denom_nx = np.abs(d) + nx * nx
    denom_nx = np.where(denom_nx < 1e-9, 1e-9, denom_nx)
    f_nx = a * nx + (c * nx * nx) / denom_nx
    ny = -x + f_nx
    return nx, ny


def _render_histogram_numpy(
    a: float,
    b: float,
    c: float,
    d: float,
    width: int,
    height: int,
    iterations: int,
    warmup: int,
    zoom: float,
    offset_x: float,
    offset_y: float,
    seeds: np.ndarray,
    progress_callback: Callable[[float], None] | None,
) -> np.ndarray:
    """Render a 2D density histogram using NumPy vectorization."""
    n_seeds = len(seeds)
    x = seeds[:, 0].copy() * 0.1
    y = seeds[:, 1].copy() * 0.1

    for _ in range(warmup):
        x, y = _gumowskimira_step(x, y, a, b, c, d)

    hist = np.zeros((height, width), dtype=np.uint32)

    base_iters = iterations // n_seeds
    remainder = iterations - base_iters * n_seeds
    total_loops = base_iters + (1 if remainder > 0 else 0)
    report_every = max(1, total_loops // 20)

    for loop in range(total_loops):
        active = n_seeds if loop < base_iters else remainder
        if active <= 0:  # pragma: no cover
            break

        x[:active], y[:active] = _gumowskimira_step(
            x[:active], y[:active], a, b, c, d
        )

        px = ((x[:active] / 20.0) * zoom + offset_x) * width / 4.0 + width / 2.0
        py = ((y[:active] / 20.0) * zoom + offset_y) * height / 4.0 + height / 2.0
        px = px.astype(np.int32)
        py = py.astype(np.int32)

        valid = (px >= 0) & (px < width) & (py >= 0) & (py < height)
        valid &= np.isfinite(x[:active]) & np.isfinite(y[:active])
        np.add.at(hist, (py[valid], px[valid]), 1)

        if progress_callback is not None and (loop + 1) % report_every == 0:
            progress_callback(min(1.0, (loop + 1) / total_loops))

    if progress_callback is not None:
        progress_callback(1.0)
    return hist


if _HAS_NUMBA:

    @njit(cache=True)
    def _gumowskimira_step_numba(
        x: float, y: float, a: float, b: float, c: float, d: float
    ) -> tuple[float, float]:
        """Single Gumowski-Mira attractor iteration."""
        denom = abs(d) + x * x
        if denom < 1e-9:
            denom = 1e-9
        f_x = a * x + (c * x * x) / denom
        nx = b * y + f_x

        denom_nx = abs(d) + nx * nx
        if denom_nx < 1e-9:
            denom_nx = 1e-9
        f_nx = a * nx + (c * nx * nx) / denom_nx
        ny = -x + f_nx
        return float(nx), float(ny)

    @njit(parallel=True, cache=True)
    def _render_batch_numba(
        a: float,
        b: float,
        c: float,
        d: float,
        width: int,
        height: int,
        base_iters: int,
        remainder: int,
        warmup: int,
        zoom: float,
        offset_x: float,
        offset_y: float,
        seeds: np.ndarray,
        thread_hists: np.ndarray,
    ) -> None:
        """Render all seeds in parallel using per-thread histograms."""
        n_seeds = len(seeds)
        n_threads = len(thread_hists)
        chunk = (n_seeds + n_threads - 1) // n_threads

        for thread_idx in prange(n_threads):
            start = thread_idx * chunk
            end = min(start + chunk, n_seeds)
            local_hist = thread_hists[thread_idx]

            for seed_idx in range(start, end):
                x = float(seeds[seed_idx, 0]) * 0.1
                y = float(seeds[seed_idx, 1]) * 0.1

                for _ in range(warmup):
                    x, y = _gumowskimira_step_numba(x, y, a, b, c, d)

                total = base_iters + (1 if seed_idx < remainder else 0)
                for _ in range(total):
                    x, y = _gumowskimira_step_numba(x, y, a, b, c, d)

                    if not (np.isfinite(x) and np.isfinite(y)):
                        break

                    px = int(((x / 20.0) * zoom + offset_x) * width / 4.0 + width / 2.0)
                    py = int(((y / 20.0) * zoom + offset_y) * height / 4.0 + height / 2.0)

                    if 0 <= px < width and 0 <= py < height:
                        local_hist[py, px] += 1

    def _render_histogram_numba(
        a: float,
        b: float,
        c: float,
        d: float,
        width: int,
        height: int,
        base_iters: int,
        remainder: int,
        warmup: int,
        zoom: float,
        offset_x: float,
        offset_y: float,
        seeds: np.ndarray,
        progress_callback: Callable[[float], None] | None,
    ) -> np.ndarray:
        """Render a 2D density histogram using parallel Numba."""
        try:
            import numba as _numba
            n_threads = _numba.get_num_threads()
        except Exception:
            n_threads = 1

        thread_hists = np.zeros((n_threads, height, width), dtype=np.uint32)
        _render_batch_numba(
            a, b, c, d,
            width, height,
            base_iters, remainder, warmup,
            zoom, offset_x, offset_y,
            seeds,
            thread_hists,
        )
        hist = thread_hists.sum(axis=0, dtype=np.uint32)

        if progress_callback is not None:
            progress_callback(1.0)
        return hist


def render_gumowskimira(
    a: float,
    b: float,
    c: float,
    d: float,
    width: int,
    height: int,
    iterations: int = 10_000_000,
    warmup: int = 100,
    zoom: float = 1.0,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
    seed: int = 42,
    progress_callback: Callable[[float], None] | None = None,
) -> np.ndarray:
    """Render a Gumowski-Mira attractor density histogram.

    The total number of orbit evaluations is exactly ``iterations``.
    """
    rng = np.random.default_rng(seed)
    n_seeds = _seed_count_for_iterations(iterations)
    seeds = rng.uniform(-1.0, 1.0, size=(n_seeds, 2)).astype(np.float64)

    base_iters = iterations // n_seeds
    remainder = iterations - base_iters * n_seeds

    if _HAS_NUMBA:
        hist = _render_histogram_numba(
            a,
            b,
            c,
            d,
            width,
            height,
            base_iters,
            remainder,
            warmup,
            zoom,
            offset_x,
            offset_y,
            seeds,
            progress_callback,
        )
    else:
        hist = _render_histogram_numpy(
            a,
            b,
            c,
            d,
            width,
            height,
            iterations,
            warmup,
            zoom,
            offset_x,
            offset_y,
            seeds,
            progress_callback,
        )

    return cast(np.ndarray, hist)
