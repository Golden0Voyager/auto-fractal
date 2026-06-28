"""Shared seed-count utility for offline attractor renderers.

All attractor-family renderers use the same fixed-seed strategy: a bounded
number of random starting points, each running ``iterations // n_seeds``
(plus at most one extra) steps so the total work is exactly ``iterations``.

Previously this function was duplicated in every module.  It now lives here
as the single source of truth.
"""

# Fixed upper bound for seed count. Keeps memory usage constant regardless of
# ``iterations`` and makes the total work O(iterations) instead of
# O(iterations^2).
_MAX_SEEDS = 4096
_SEED_ALIGN = 64


def seed_count_for_iterations(iterations: int) -> int:
    """Return a fixed seed count aligned to ``_SEED_ALIGN``.

    Each seed runs ``iterations // n_seeds`` (plus at most one extra) steps,
    so the total number of orbit evaluations is exactly ``iterations``.
    """
    if iterations <= 0:
        return _SEED_ALIGN
    raw = max(_SEED_ALIGN, iterations // 100)
    aligned = ((raw + _SEED_ALIGN - 1) // _SEED_ALIGN) * _SEED_ALIGN
    return min(aligned, _MAX_SEEDS)
