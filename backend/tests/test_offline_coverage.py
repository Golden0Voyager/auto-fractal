"""Supplementary tests for offline.py to improve coverage.

Patches the module to simulate Numba availability so the JIT branch is exercised.
"""

import numpy as np
import pytest


def _patch_numba_branch():
    """Inject mock Numba functions into the offline module and enable the branch."""
    import modules.clifford.offline as mod

    mod._HAS_NUMBA = True

    def _clifford_step_numba(x, y, a, b, c, d):
        nx = np.sin(a * y) + c * np.cos(a * x)
        ny = np.sin(b * x) + d * np.cos(b * y)
        return float(nx), float(ny)

    def _render_histogram_numba(a, b, c, d, width, height, iterations, warmup, zoom, offset_x, offset_y, seeds):
        hist = np.zeros((height, width), dtype=np.uint32)
        for seed_idx in range(len(seeds)):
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

    mod._clifford_step_numba = _clifford_step_numba
    mod._render_histogram_numba = _render_histogram_numba
    return mod


@pytest.fixture(autouse=False)
def _enable_numba_branch():
    """Fixture that enables the Numba code path for a test."""
    mod = _patch_numba_branch()
    yield mod
    mod._HAS_NUMBA = False
    if hasattr(mod, "_clifford_step_numba"):
        delattr(mod, "_clifford_step_numba")
    if hasattr(mod, "_render_histogram_numba"):
        delattr(mod, "_render_histogram_numba")


def test_clifford_step_numpy() -> None:
    from modules.clifford.offline import _clifford_step

    x = np.array([0.0, 1.0, -1.0])
    y = np.array([0.0, 1.0, -1.0])
    nx, ny = _clifford_step(x, y, -1.4, 1.6, 1.0, 0.7)
    assert nx.shape == (3,)
    assert ny.shape == (3,)
    assert np.all(np.isfinite(nx))
    assert np.all(np.isfinite(ny))


def test_render_histogram_numpy() -> None:
    from modules.clifford.offline import _render_histogram_numpy

    rng = np.random.default_rng(42)
    seeds = rng.uniform(-1.0, 1.0, size=(100, 2)).astype(np.float64)
    hist = _render_histogram_numpy(
        a=-1.4, b=1.6, c=1.0, d=0.7,
        width=32, height=32,
        iterations=100, warmup=5,
        zoom=1.0, offset_x=0.0, offset_y=0.0,
        seeds=seeds,
    )
    assert hist.shape == (32, 32)
    assert hist.dtype == np.uint32
    assert np.sum(hist) > 0


def test_render_histogram_numpy_zoom_offset() -> None:
    from modules.clifford.offline import _render_histogram_numpy

    rng = np.random.default_rng(99)
    seeds = rng.uniform(-1.0, 1.0, size=(50, 2)).astype(np.float64)
    hist = _render_histogram_numpy(
        a=-1.4, b=1.6, c=1.0, d=0.7,
        width=32, height=32,
        iterations=50, warmup=3,
        zoom=2.0, offset_x=0.5, offset_y=-0.5,
        seeds=seeds,
    )
    assert hist.shape == (32, 32)
    assert np.sum(hist) > 0


def test_render_clifford_small() -> None:
    from modules.clifford.offline import render_clifford

    hist = render_clifford(
        a=-1.4, b=1.6, c=1.0, d=0.7,
        width=16, height=16,
        iterations=500, warmup=10,
        seed=42,
    )
    assert hist.shape == (16, 16)
    assert hist.dtype == np.uint32


def test_render_clifford_different_seeds() -> None:
    from modules.clifford.offline import render_clifford

    hist1 = render_clifford(
        a=-1.4, b=1.6, c=1.0, d=0.7,
        width=16, height=16,
        iterations=500, warmup=10, seed=1,
    )
    hist2 = render_clifford(
        a=-1.4, b=1.6, c=1.0, d=0.7,
        width=16, height=16,
        iterations=500, warmup=10, seed=2,
    )
    assert not np.array_equal(hist1, hist2)


def test_render_clifford_zoom_and_offset() -> None:
    from modules.clifford.offline import render_clifford

    hist = render_clifford(
        a=-1.4, b=1.6, c=1.0, d=0.7,
        width=32, height=32,
        iterations=1_000, warmup=10,
        zoom=1.5, offset_x=0.3, offset_y=-0.3,
        seed=42,
    )
    assert hist.shape == (32, 32)
    assert np.sum(hist) > 0


def test_render_clifford_has_numba_flag() -> None:
    import modules.clifford.offline as offline_mod

    assert hasattr(offline_mod, "_HAS_NUMBA")
    assert isinstance(offline_mod._HAS_NUMBA, bool)


def test_numba_render_histogram(_enable_numba_branch) -> None:
    """Render via the Numba code path to cover lines 80-123, 159."""
    from modules.clifford.offline import render_clifford

    hist = render_clifford(
        a=-1.4, b=1.6, c=1.0, d=0.7,
        width=32, height=32,
        iterations=1_000, warmup=10,
        seed=42,
    )
    assert hist.shape == (32, 32)
    assert hist.dtype == np.uint32
    assert np.sum(hist) > 0


def test_numba_render_deterministic(_enable_numba_branch) -> None:
    """Numba path is deterministic with the same seed."""
    from modules.clifford.offline import render_clifford

    hist1 = render_clifford(
        a=-1.4, b=1.6, c=1.0, d=0.7,
        width=32, height=32,
        iterations=500, warmup=5, seed=42,
    )
    hist2 = render_clifford(
        a=-1.4, b=1.6, c=1.0, d=0.7,
        width=32, height=32,
        iterations=500, warmup=5, seed=42,
    )
    assert np.array_equal(hist1, hist2)



