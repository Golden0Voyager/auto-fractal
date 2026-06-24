"""Tests for the new attractor offline renderers (De Jong and Svensson)."""

import numpy as np

from modules.dejong.offline import render_dejong
from modules.svensson.offline import render_svensson


def test_render_dejong_produces_histogram() -> None:
    """Rendering with small iterations produces a non-negative histogram."""
    hist = render_dejong(
        a=1.4,
        b=-1.6,
        c=1.0,
        d=0.7,
        width=32,
        height=32,
        iterations=5_000,
        warmup=10,
    )

    assert hist.shape == (32, 32)
    assert hist.dtype == np.uint32
    assert np.all(hist >= 0)


def test_render_dejong_deterministic() -> None:
    """Same parameters produce identical output."""
    hist1 = render_dejong(
        a=1.4,
        b=-1.6,
        c=1.0,
        d=0.7,
        width=32,
        height=32,
        iterations=1_000,
        warmup=10,
        seed=42,
    )
    hist2 = render_dejong(
        a=1.4,
        b=-1.6,
        c=1.0,
        d=0.7,
        width=32,
        height=32,
        iterations=1_000,
        warmup=10,
        seed=42,
    )

    assert np.array_equal(hist1, hist2)


def test_render_svensson_produces_histogram() -> None:
    """Rendering with small iterations produces a non-negative histogram."""
    hist = render_svensson(
        a=1.4,
        b=-1.6,
        c=1.0,
        d=0.7,
        width=32,
        height=32,
        iterations=5_000,
        warmup=10,
    )

    assert hist.shape == (32, 32)
    assert hist.dtype == np.uint32
    assert np.all(hist >= 0)


def test_render_svensson_deterministic() -> None:
    """Same parameters produce identical output."""
    hist1 = render_svensson(
        a=1.4,
        b=-1.6,
        c=1.0,
        d=0.7,
        width=32,
        height=32,
        iterations=1_000,
        warmup=10,
        seed=42,
    )
    hist2 = render_svensson(
        a=1.4,
        b=-1.6,
        c=1.0,
        d=0.7,
        width=32,
        height=32,
        iterations=1_000,
        warmup=10,
        seed=42,
    )

    assert np.array_equal(hist1, hist2)


def test_dejong_step_numpy() -> None:
    """Directly test the vectorized NumPy step function for De Jong."""
    from modules.dejong.offline import _dejong_step
    x = np.array([0.0, 1.0, -1.0])
    y = np.array([0.0, 1.0, -1.0])
    nx, ny = _dejong_step(x, y, 1.4, -1.6, 1.0, 0.7)
    assert nx.shape == (3,)
    assert ny.shape == (3,)
    assert np.all(np.isfinite(nx))
    assert np.all(np.isfinite(ny))


def test_render_histogram_numpy_dejong() -> None:
    """Directly test the NumPy vectorized histogram renderer for De Jong."""
    from modules.dejong.offline import _render_histogram_numpy
    rng = np.random.default_rng(42)
    seeds = rng.uniform(-1.0, 1.0, size=(100, 2)).astype(np.float64)

    progress_calls = []
    def progress_cb(v):
        progress_calls.append(v)

    hist = _render_histogram_numpy(
        a=1.4, b=-1.6, c=1.0, d=0.7,
        width=32, height=32,
        iterations=500, warmup=5,
        zoom=1.5, offset_x=0.1, offset_y=-0.1,
        seeds=seeds,
        progress_callback=progress_cb,
    )
    assert hist.shape == (32, 32)
    assert hist.dtype == np.uint32
    assert np.sum(hist) > 0
    assert len(progress_calls) > 0
    assert progress_calls[-1] == 1.0


def test_render_dejong_numpy_fallback(monkeypatch) -> None:
    """Test render_dejong with _HAS_NUMBA forced to False."""
    import modules.dejong.offline as dejong_mod
    monkeypatch.setattr(dejong_mod, "_HAS_NUMBA", False)

    hist = dejong_mod.render_dejong(
        a=1.4,
        b=-1.6,
        c=1.0,
        d=0.7,
        width=32,
        height=32,
        iterations=1_000,
        warmup=10,
        seed=42,
    )
    assert hist.shape == (32, 32)
    assert np.sum(hist) > 0


def test_svensson_step_numpy() -> None:
    """Directly test the vectorized NumPy step function for Svensson."""
    from modules.svensson.offline import _svensson_step
    x = np.array([0.0, 1.0, -1.0])
    y = np.array([0.0, 1.0, -1.0])
    nx, ny = _svensson_step(x, y, 1.4, -1.6, 1.0, 0.7)
    assert nx.shape == (3,)
    assert ny.shape == (3,)
    assert np.all(np.isfinite(nx))
    assert np.all(np.isfinite(ny))


def test_render_histogram_numpy_svensson() -> None:
    """Directly test the NumPy vectorized histogram renderer for Svensson."""
    from modules.svensson.offline import _render_histogram_numpy
    rng = np.random.default_rng(42)
    seeds = rng.uniform(-1.0, 1.0, size=(100, 2)).astype(np.float64)

    progress_calls = []
    def progress_cb(v):
        progress_calls.append(v)

    hist = _render_histogram_numpy(
        a=1.4, b=-1.6, c=1.0, d=0.7,
        width=32, height=32,
        iterations=500, warmup=5,
        zoom=1.5, offset_x=0.1, offset_y=-0.1,
        seeds=seeds,
        progress_callback=progress_cb,
    )
    assert hist.shape == (32, 32)
    assert hist.dtype == np.uint32
    assert np.sum(hist) > 0
    assert len(progress_calls) > 0
    assert progress_calls[-1] == 1.0


def test_render_svensson_numpy_fallback(monkeypatch) -> None:
    """Test render_svensson with _HAS_NUMBA forced to False."""
    import modules.svensson.offline as svensson_mod
    monkeypatch.setattr(svensson_mod, "_HAS_NUMBA", False)

    hist = svensson_mod.render_svensson(
        a=1.4,
        b=-1.6,
        c=1.0,
        d=0.7,
        width=32,
        height=32,
        iterations=1_000,
        warmup=10,
        seed=42,
    )
    assert hist.shape == (32, 32)
    assert np.sum(hist) > 0


def test_seed_count_for_iterations_zero_dejong() -> None:
    """Test _seed_count_for_iterations with <= 0 values for De Jong."""
    from modules.dejong.offline import _seed_count_for_iterations
    assert _seed_count_for_iterations(0) == 64
    assert _seed_count_for_iterations(-5) == 64


def test_seed_count_for_iterations_zero_svensson() -> None:
    """Test _seed_count_for_iterations with <= 0 values for Svensson."""
    from modules.svensson.offline import _seed_count_for_iterations
    assert _seed_count_for_iterations(0) == 64
    assert _seed_count_for_iterations(-5) == 64


