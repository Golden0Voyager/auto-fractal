"""CPU-based Clifford attractor renderer.

Uses Numba when available for acceleration, otherwise falls back to a
vectorized NumPy implementation suitable for smaller render jobs.
"""

from collections.abc import Callable
from typing import cast

import numpy as np

try:
    from numba import njit, prange

    _HAS_NUMBA = True
except ImportError:
    _HAS_NUMBA = False
    njit = None  # type: ignore[assignment]
    prange = range  # type: ignore[assignment]


# Fixed upper bound for seed count. Keeps memory usage constant regardless of
# ``iterations`` and makes the total work O(iterations) instead of
# O(iterations^2).
_MAX_SEEDS = 4096
_SEED_ALIGN = 64


def _clifford_step(
    x: np.ndarray,
    y: np.ndarray,
    a: float,
    b: float,
    c: float,
    d: float,
) -> tuple[np.ndarray, np.ndarray]:
    """Vectorized Clifford attractor iteration."""
    nx = np.sin(a * y) + c * np.cos(a * x)
    ny = np.sin(b * x) + d * np.cos(b * y)
    return nx, ny


def _seed_count_for_iterations(iterations: int) -> int:
    """Return a fixed seed count aligned to ``_SEED_ALIGN``.

    Each seed runs ``iterations // n_seeds`` (plus at most one extra) steps,
    so the total number of orbit evaluations is exactly ``iterations``.
    """
    if iterations <= 0:
        return _SEED_ALIGN
    raw = max(_SEED_ALIGN, iterations // 100)
    aligned = ((raw + _SEED_ALIGN - 1) // _SEED_ALIGN) * _SEED_ALIGN
    return min(aligned, _MAX_SEEDS)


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
    x = seeds[:, 0].copy()
    y = seeds[:, 1].copy()

    for _ in range(warmup):
        x, y = _clifford_step(x, y, a, b, c, d)

    hist = np.zeros((height, width), dtype=np.uint32)

    base_iters = iterations // n_seeds
    remainder = iterations - base_iters * n_seeds
    total_loops = base_iters + (1 if remainder > 0 else 0)
    report_every = max(1, total_loops // 20)

    for loop in range(total_loops):
        active = n_seeds if loop < base_iters else remainder
        if active <= 0:
            break

        x[:active], y[:active] = _clifford_step(
            x[:active], y[:active], a, b, c, d
        )
        px = (x[:active] * zoom + offset_x) * width / 4.0 + width / 2.0
        py = (y[:active] * zoom + offset_y) * height / 4.0 + height / 2.0
        px = px.astype(np.int32)
        py = py.astype(np.int32)

        valid = (px >= 0) & (px < width) & (py >= 0) & (py < height)
        np.add.at(hist, (py[valid], px[valid]), 1)

        if progress_callback is not None and (loop + 1) % report_every == 0:
            progress_callback(min(1.0, (loop + 1) / total_loops))

    if progress_callback is not None:
        progress_callback(1.0)
    return hist


if _HAS_NUMBA:

    @njit(cache=True)
    def _clifford_step_numba(
        x: float, y: float, a: float, b: float, c: float, d: float
    ) -> tuple[float, float]:
        """Single Clifford attractor iteration."""
        nx = np.sin(a * y) + c * np.cos(a * x)
        ny = np.sin(b * x) + d * np.cos(b * y)
        return float(nx), float(ny)

    @njit(parallel=True)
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
        batch_start: int,
        batch_end: int,
        hist: np.ndarray,
    ) -> None:
        """Render one batch of seeds into the shared histogram."""
        for seed_idx in prange(batch_start, batch_end):
            x = float(seeds[seed_idx, 0])
            y = float(seeds[seed_idx, 1])

            for _ in range(warmup):
                x, y = _clifford_step_numba(x, y, a, b, c, d)

            total = base_iters + (1 if seed_idx < remainder else 0)
            for _ in range(total):
                x, y = _clifford_step_numba(x, y, a, b, c, d)

                px = int((x * zoom + offset_x) * width / 4.0 + width / 2.0)
                py = int((y * zoom + offset_y) * height / 4.0 + height / 2.0)

                if 0 <= px < width and 0 <= py < height:
                    hist[py, px] += 1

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
        """Render a 2D density histogram using batched Numba parallelism."""
        hist = np.zeros((height, width), dtype=np.uint32)
        n_seeds = len(seeds)
        batch_size = 512
        n_batches = (n_seeds + batch_size - 1) // batch_size

        for batch_idx in range(n_batches):
            start = batch_idx * batch_size
            end = min(start + batch_size, n_seeds)
            _render_batch_numba(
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
                start,
                end,
                hist,
            )
            if progress_callback is not None:
                progress_callback(min(1.0, (batch_idx + 1) / n_batches))

        return hist


def render_clifford(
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
    """Render a Clifford attractor density histogram.

    The total number of orbit evaluations is exactly ``iterations``. To avoid
    allocating a huge seed array, the renderer uses a fixed number of random
    seeds and distributes iterations evenly across them.

    Args:
        a, b, c, d: Clifford attractor parameters.
        width: Output image width in pixels.
        height: Output image height in pixels.
        iterations: Total orbit iterations to accumulate.
        warmup: Number of warmup iterations before accumulation.
        zoom: Spatial zoom factor.
        offset_x, offset_y: Spatial offsets.
        seed: Random seed for initial conditions.
        progress_callback: Optional callback invoked with a 0.0-1.0 progress
            value during rendering.

    Returns:
        2D uint32 density histogram with shape (height, width).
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
