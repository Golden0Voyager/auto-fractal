"""Coverage for IFS offline.py numba branch and numpy fallback.

The Numba ``@njit`` functions execute as compiled code at runtime, so the
coverage tracer cannot see their bodies. Re-importing the module with a fake
numba whose ``njit`` is a no-op runs those bodies as pure Python. Separately,
forcing ``_HAS_NUMBA = False`` exercises the vectorized NumPy fallback.
"""

import sys
import types

import numpy as np
import pytest


def _make_fake_numba() -> types.ModuleType:
    """Create a fake numba module whose njit is a no-op decorator."""
    fake_numba = types.ModuleType("numba")

    def njit(*args, **kwargs):  # type: ignore[no-untyped-def]
        if len(args) == 1 and callable(args[0]):
            return args[0]

        def decorator(fn):  # type: ignore[no-untyped-def]
            return fn

        return decorator

    fake_numba.njit = njit  # type: ignore[attr-defined]
    fake_numba.prange = range  # type: ignore[attr-defined]
    return fake_numba


def test_ifs_numba_branch_bodies() -> None:
    """Re-import ifs.offline with fake numba to execute the njit function bodies."""
    fake_numba = _make_fake_numba()
    original_numba = sys.modules.get("numba")

    sys.modules["numba"] = fake_numba
    try:
        for name in ("modules.ifs.offline", "modules.ifs", "modules"):
            sys.modules.pop(name, None)

        import modules.ifs.offline as mod

        assert mod._HAS_NUMBA is True
        assert hasattr(mod, "_render_batch_numba")
        assert hasattr(mod, "_render_histogram_numba")

        transforms = [
            {"a": 0.85, "b": 0.04, "c": -0.04, "d": 0.85, "e": 0.0, "f": 1.6, "prob": 0.5},
            {"a": 0.2, "b": -0.26, "c": 0.23, "d": 0.22, "e": 0.0, "f": 1.6, "prob": 0.5},
        ]
        seeds = (
            np.random.default_rng(42)
            .uniform(-1.0, 1.0, size=(64, 2))
            .astype(np.float64)
        )
        progress: list[float] = []
        hist = mod._render_histogram_numba(
            transforms,
            48,
            48,
            base_iters=200,
            remainder=10,
            warmup=10,
            zoom=1.0,
            offset_x=0.0,
            offset_y=0.0,
            seeds=seeds,
            seed=7,
            progress_callback=progress.append,
        )
        assert hist.shape == (48, 48)
        assert hist.sum() > 0
        assert progress and progress[-1] <= 1.0
    finally:
        if original_numba is not None:
            sys.modules["numba"] = original_numba
        else:
            sys.modules.pop("numba", None)
        for name in ("modules.ifs.offline", "modules.ifs", "modules"):
            sys.modules.pop(name, None)


def test_ifs_numpy_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    """Forcing _HAS_NUMBA=False exercises the vectorized NumPy fallback path."""
    import modules.ifs.offline as mod

    monkeypatch.setattr(mod, "_HAS_NUMBA", False)

    transforms = [
        {"a": 0.0, "b": 0.0, "c": 0.0, "d": 0.16, "e": 0.0, "f": 0.0, "prob": 0.01},
        {"a": 0.85, "b": 0.04, "c": -0.04, "d": 0.85, "e": 0.0, "f": 1.6, "prob": 0.85},
        {"a": 0.2, "b": -0.26, "c": 0.23, "d": 0.22, "e": 0.0, "f": 1.6, "prob": 0.07},
        {"a": -0.15, "b": 0.28, "c": 0.26, "d": 0.24, "e": 0.0, "f": 0.44, "prob": 0.07},
    ]
    progress: list[float] = []
    hist = mod.render_ifs(
        transforms,
        width=96,
        height=96,
        iterations=40_000,
        warmup=20,
        progress_callback=progress.append,
    )
    assert hist.shape == (96, 96)
    assert hist.sum() > 0
    assert progress and progress[-1] == 1.0


def test_ifs_numpy_fallback_deterministic(monkeypatch: pytest.MonkeyPatch) -> None:
    """NumPy fallback is deterministic for a fixed seed."""
    import modules.ifs.offline as mod

    monkeypatch.setattr(mod, "_HAS_NUMBA", False)

    transforms = [
        {"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0, "f": 0, "prob": 0.5},
        {"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0.5, "f": 0.5, "prob": 0.5},
    ]
    h1 = mod.render_ifs(transforms, width=32, height=32, iterations=2_000, seed=11)
    h2 = mod.render_ifs(transforms, width=32, height=32, iterations=2_000, seed=11)
    assert np.array_equal(h1, h2)
