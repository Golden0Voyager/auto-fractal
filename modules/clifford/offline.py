"""CPU-based Clifford attractor renderer.

Uses Numba when available for acceleration, otherwise falls back to a
vectorized NumPy implementation suitable for smaller render jobs.
"""

from typing import cast

import numpy as np

try:
    from numba import njit, prange

    _HAS_NUMBA = True
except ImportError:
    _HAS_NUMBA = False
    njit = None  # type: ignore[assignment]
    prange = range  # type: ignore[assignment]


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
) -> np.ndarray:
    """Render a 2D density histogram using NumPy vectorization."""
    x = seeds[:, 0].copy()
    y = seeds[:, 1].copy()

    for _ in range(warmup):
        x, y = _clifford_step(x, y, a, b, c, d)

    hist = np.zeros((height, width), dtype=np.uint32)

    # Process in chunks to keep memory usage reasonable
    chunk_size = min(iterations, 100_000)
    for start in range(0, iterations, chunk_size):
        end = min(start + chunk_size, iterations)
        cx = x[start:end].copy()
        cy = y[start:end].copy()

        for _ in range(iterations // len(seeds) if iterations >= len(seeds) else 1):
            cx, cy = _clifford_step(cx, cy, a, b, c, d)
            px = (cx * zoom + offset_x) * width / 4.0 + width / 2.0
            py = (cy * zoom + offset_y) * height / 4.0 + height / 2.0
            px = px.astype(np.int32)
            py = py.astype(np.int32)

            valid = (px >= 0) & (px < width) & (py >= 0) & (py < height)
            np.add.at(hist, (py[valid], px[valid]), 1)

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
    def _render_histogram_numba(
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
    ) -> np.ndarray:
        """Render a 2D density histogram using Numba."""
        hist = np.zeros((height, width), dtype=np.uint32)

        for seed_idx in prange(len(seeds)):
            x = float(seeds[seed_idx, 0])
            y = float(seeds[seed_idx, 1])

            for _ in range(warmup):
                x, y = _clifford_step_numba(x, y, a, b, c, d)

            for _ in range(iterations):
                x, y = _clifford_step_numba(x, y, a, b, c, d)

                px = int((x * zoom + offset_x) * width / 4.0 + width / 2.0)
                py = int((y * zoom + offset_y) * height / 4.0 + height / 2.0)

                if 0 <= px < width and 0 <= py < height:
                    hist[py, px] += 1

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
) -> np.ndarray:
    """Render a Clifford attractor density histogram.

    Args:
        a, b, c, d: Clifford attractor parameters.
        width: Output image width in pixels.
        height: Output image height in pixels.
        iterations: Total orbit iterations to accumulate.
        warmup: Number of warmup iterations before accumulation.
        zoom: Spatial zoom factor.
        offset_x, offset_y: Spatial offsets.
        seed: Random seed for initial conditions.

    Returns:
        2D uint32 density histogram with shape (height, width).
    """
    rng = np.random.default_rng(seed)
    seeds = rng.uniform(-1.0, 1.0, size=(iterations, 2)).astype(np.float64)

    if _HAS_NUMBA:
        hist = _render_histogram_numba(
            a, b, c, d,
            width, height,
            iterations,
            warmup,
            zoom,
            offset_x, offset_y,
            seeds,
        )
    else:
        hist = _render_histogram_numpy(
            a, b, c, d,
            width, height,
            iterations,
            warmup,
            zoom,
            offset_x, offset_y,
            seeds,
        )

    return cast(np.ndarray, hist)
