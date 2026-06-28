"""CPU-based IFS (Iterated Function System) renderer.

Uses Numba when available for acceleration, otherwise falls back to a
vectorized NumPy implementation suitable for smaller render jobs.

The IFS transform formula is:

    x' = a*x + b*y + e
    y' = c*x + d*y + f

where each transform has a probability weight that controls how often it is
selected during the random walk.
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


def _normalize_probs(transforms: list[dict[str, float]]) -> np.ndarray:
    """Normalize transform probabilities to sum to 1.0.

    Args:
        transforms: List of transform dicts, each with an optional ``prob`` key
            (defaults to equal weight).

    Returns:
        1D float64 array of normalized probabilities summing to 1.0.
    """
    probs = np.array([t.get("prob", 0.25) for t in transforms], dtype=np.float64)
    total = probs.sum()
    probs = (
        np.ones(len(transforms), dtype=np.float64) / len(transforms)
        if total <= 0
        else probs / total
    )
    return probs


def _render_histogram_numpy(
    transforms: list[dict[str, float]],
    width: int,
    height: int,
    iterations: int,
    warmup: int,
    zoom: float,
    offset_x: float,
    offset_y: float,
    seeds: np.ndarray,
    seed: int,
    progress_callback: Callable[[float], None] | None,
) -> np.ndarray:
    """Render a 2D density histogram using NumPy vectorization.

    Uses ``np.random.seed(seed)`` internally to ensure deterministic
    transform selection during the random walk.
    """
    np.random.seed(seed)

    n_seeds = len(seeds)

    # Extract coefficient arrays
    t_a = np.array([t["a"] for t in transforms], dtype=np.float64)
    t_b = np.array([t["b"] for t in transforms], dtype=np.float64)
    t_c = np.array([t["c"] for t in transforms], dtype=np.float64)
    t_d = np.array([t["d"] for t in transforms], dtype=np.float64)
    t_e = np.array([t["e"] for t in transforms], dtype=np.float64)
    t_f = np.array([t["f"] for t in transforms], dtype=np.float64)
    t_cumsum = np.cumsum(_normalize_probs(transforms))

    x = seeds[:, 0].copy()
    y = seeds[:, 1].copy()

    # Warmup
    for _ in range(warmup):
        r = np.random.random(n_seeds)
        indices = np.searchsorted(t_cumsum, r)
        nx = t_a[indices] * x + t_b[indices] * y + t_e[indices]
        ny = t_c[indices] * x + t_d[indices] * y + t_f[indices]
        x = nx
        y = ny

    hist = np.zeros((height, width), dtype=np.uint32)

    base_iters = iterations // n_seeds
    remainder = iterations - base_iters * n_seeds
    total_loops = base_iters + (1 if remainder > 0 else 0)
    report_every = max(1, total_loops // 20)

    for loop in range(total_loops):
        active = n_seeds if loop < base_iters else remainder
        if active <= 0:
            break

        r = np.random.random(active)
        indices = np.searchsorted(t_cumsum, r)
        nx = t_a[indices] * x[:active] + t_b[indices] * y[:active] + t_e[indices]
        ny = t_c[indices] * x[:active] + t_d[indices] * y[:active] + t_f[indices]
        x[:active] = nx
        y[:active] = ny

        px = ((x[:active] * zoom + offset_x) * width / 4.0 + width / 2.0).astype(
            np.int32
        )
        py = ((y[:active] * zoom + offset_y) * height / 4.0 + height / 2.0).astype(
            np.int32
        )

        valid = (px >= 0) & (px < width) & (py >= 0) & (py < height)
        np.add.at(hist, (py[valid], px[valid]), 1)

        if progress_callback is not None and (loop + 1) % report_every == 0:
            progress_callback(min(1.0, (loop + 1) / total_loops))

    if progress_callback is not None:
        progress_callback(1.0)
    return hist


if _HAS_NUMBA:

    @njit(cache=True)
    def _ifs_step_numba(
        x: float,
        y: float,
        a: float,
        b: float,
        c: float,
        d: float,
        e: float,
        f: float,
    ) -> tuple[float, float]:
        """Single IFS iteration using affine transform coefficients."""
        nx = a * x + b * y + e
        ny = c * x + d * y + f
        return float(nx), float(ny)

    @njit
    def _select_transform(
        r: float,
        t_cumsum: np.ndarray,
        n_t: int,
    ) -> int:
        """Select a transform index using cumulative probability.

        Performs a linear scan of the cumulative probability array. This is
        efficient for small numbers of transforms (typical IFS uses 2-6).
        """
        for i in range(n_t):
            if r < t_cumsum[i]:
                return i
        return n_t - 1

    @njit(parallel=True, cache=True)
    def _render_batch_numba(
        t_a: np.ndarray,
        t_b: np.ndarray,
        t_c: np.ndarray,
        t_d: np.ndarray,
        t_e: np.ndarray,
        t_f: np.ndarray,
        t_cumsum: np.ndarray,
        n_t: int,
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
        seed: int,
    ) -> None:
        """Render all seeds in parallel using per-thread histograms.

        Each ``prange`` iteration corresponds to one thread, which processes
        a contiguous block of seeds sequentially.  This avoids race
        conditions on the shared histogram while enabling real parallelism.

        Determinism is preserved because: (1) each seed's RNG is seeded with
        ``seed + seed_idx`` independently of chunk/thread layout, (2) each
        thread writes exclusively to its own sub-histogram, and (3) the caller
        merges per-thread histograms in a deterministic order.
        """
        n_seeds = len(seeds)
        n_threads = len(thread_hists)
        chunk = (n_seeds + n_threads - 1) // n_threads

        for thread_idx in prange(n_threads):
            start = thread_idx * chunk
            end = min(start + chunk, n_seeds)
            local_hist = thread_hists[thread_idx]

            for seed_idx in range(start, end):
                # Seed per-seed so that each seed's RNG state is independent
                # of the chunk/thread layout.  This preserves cross-machine
                # determinism regardless of ``n_threads``.
                np.random.seed(seed + seed_idx)

                x = float(seeds[seed_idx, 0])
                y = float(seeds[seed_idx, 1])

                for _ in range(warmup):
                    idx = _select_transform(np.random.random(), t_cumsum, n_t)
                    x, y = _ifs_step_numba(
                        x, y,
                        t_a[idx], t_b[idx], t_c[idx], t_d[idx], t_e[idx], t_f[idx],
                    )

                total = base_iters + (1 if seed_idx < remainder else 0)
                for _ in range(total):
                    idx = _select_transform(np.random.random(), t_cumsum, n_t)
                    x, y = _ifs_step_numba(
                        x, y,
                        t_a[idx], t_b[idx], t_c[idx], t_d[idx], t_e[idx], t_f[idx],
                    )

                    px = int((x * zoom + offset_x) * width / 4.0 + width / 2.0)
                    py = int((y * zoom + offset_y) * height / 4.0 + height / 2.0)

                    if 0 <= px < width and 0 <= py < height:
                        local_hist[py, px] += 1

    def _render_histogram_numba(
        transforms: list[dict[str, float]],
        width: int,
        height: int,
        base_iters: int,
        remainder: int,
        warmup: int,
        zoom: float,
        offset_x: float,
        offset_y: float,
        seeds: np.ndarray,
        seed: int,
        progress_callback: Callable[[float], None] | None,
    ) -> np.ndarray:
        """Render a 2D density histogram using parallel Numba.

        Allocates one histogram per thread to avoid write races, then merges
        them deterministically with ``np.sum(axis=0)``.
        """
        n_t = len(transforms)
        t_a = np.array([t["a"] for t in transforms], dtype=np.float64)
        t_b = np.array([t["b"] for t in transforms], dtype=np.float64)
        t_c = np.array([t["c"] for t in transforms], dtype=np.float64)
        t_d = np.array([t["d"] for t in transforms], dtype=np.float64)
        t_e = np.array([t["e"] for t in transforms], dtype=np.float64)
        t_f = np.array([t["f"] for t in transforms], dtype=np.float64)
        t_cumsum = np.cumsum(_normalize_probs(transforms))

        try:
            import numba as _numba
            n_threads = _numba.get_num_threads()
        except Exception:
            n_threads = 1

        thread_hists = np.zeros((n_threads, height, width), dtype=np.uint32)
        _render_batch_numba(
            t_a,
            t_b,
            t_c,
            t_d,
            t_e,
            t_f,
            t_cumsum,
            n_t,
            width,
            height,
            base_iters,
            remainder,
            warmup,
            zoom,
            offset_x,
            offset_y,
            seeds,
            thread_hists,
            seed,
        )
        hist = thread_hists.sum(axis=0, dtype=np.uint32)

        if progress_callback is not None:
            progress_callback(1.0)
        return hist


def render_ifs(
    transforms: list[dict[str, float]],
    width: int,
    height: int,
    iterations: int = 1_000_000,
    warmup: int = 100,
    zoom: float = 1.0,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
    seed: int = 42,
    progress_callback: Callable[[float], None] | None = None,
) -> np.ndarray:
    """Render an IFS attractor density histogram.

    The total number of orbit evaluations is exactly ``iterations``. To avoid
    allocating a huge seed array, the renderer uses a fixed number of random
    seeds and distributes iterations evenly across them.

    Args:
        transforms: List of dicts, each with keys ``a``, ``b``, ``c``, ``d``,
            ``e``, ``f``, and optional ``prob`` (default equal weight).
        width: Output image width in pixels.
        height: Output image height in pixels.
        iterations: Total orbit iterations to accumulate.
        warmup: Number of warmup iterations before accumulation.
        zoom: Spatial zoom factor.
        offset_x: Spatial offset in the x-direction.
        offset_y: Spatial offset in the y-direction.
        seed: Random seed for initial conditions.
        progress_callback: Optional callback invoked with a 0.0-1.0 progress
            value during rendering.

    Returns:
        2D uint32 density histogram with shape (height, width).

    Raises:
        ValueError: If ``transforms`` is empty.
    """
    if not transforms:
        raise ValueError("At least one transform is required.")
    if len(transforms) > 6:
        raise ValueError(
            f"IFS supports at most 6 transforms, got {len(transforms)}."
        )

    rng = np.random.default_rng(seed)
    n_seeds = _seed_count_for_iterations(iterations)
    seeds = rng.uniform(-1.0, 1.0, size=(n_seeds, 2)).astype(np.float64)

    base_iters = iterations // n_seeds
    remainder = iterations - base_iters * n_seeds

    if _HAS_NUMBA:
        hist = _render_histogram_numba(
            transforms,
            width,
            height,
            base_iters,
            remainder,
            warmup,
            zoom,
            offset_x,
            offset_y,
            seeds,
            seed,
            progress_callback,
        )
    else:
        hist = _render_histogram_numpy(
            transforms,
            width,
            height,
            iterations,
            warmup,
            zoom,
            offset_x,
            offset_y,
            seeds,
            seed,
            progress_callback,
        )

    return cast(np.ndarray, hist)
