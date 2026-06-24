"""Test to cover offline.py numba branch by mocking numba at import time."""

import sys
import types

import numpy as np


def _make_fake_numba():
    """Create a fake numba module with njit and prange."""
    fake_numba = types.ModuleType("numba")

    def njit(*args, **kwargs):
        if len(args) == 1 and callable(args[0]):
            return args[0]
        def decorator(fn):
            return fn
        return decorator

    fake_numba.njit = njit
    fake_numba.prange = range
    return fake_numba


class _MissingNumba(types.ModuleType):
    """Stand-in for numba that makes ``from numba import ...`` fail."""

    def __getattr__(self, name: str) -> None:
        raise ImportError(f"cannot import name '{name}' from 'numba'")


def test_numba_import_branch() -> None:
    """Re-import offline.py with fake numba to execute lines 14, 80-123."""
    fake_numba = _make_fake_numba()
    original_numba = sys.modules.get("numba")

    sys.modules["numba"] = fake_numba
    try:
        if "modules.clifford.offline" in sys.modules:
            del sys.modules["modules.clifford.offline"]
        if "modules.clifford" in sys.modules:
            del sys.modules["modules.clifford"]
        if "modules" in sys.modules:
            del sys.modules["modules"]

        import modules.clifford.offline as mod

        assert mod._HAS_NUMBA is True
        assert hasattr(mod, "_clifford_step_numba")
        assert hasattr(mod, "_render_histogram_numba")

        seeds = np.random.default_rng(42).uniform(-1.0, 1.0, size=(100, 2)).astype(np.float64)
        hist = mod._render_histogram_numba(
            -1.4, 1.6, 1.0, 0.7,
            32, 32,
            100, 0, 5,
            1.0, 0.0, 0.0,
            seeds,
            None,
        )
        assert hist.shape == (32, 32)
        assert hist.dtype == np.uint32
        assert np.sum(hist) > 0

    finally:
        for key in ("modules.clifford.offline", "modules.clifford", "modules"):
            sys.modules.pop(key, None)

        # Verify the no-numba fallback branch by making numba imports fail.
        sys.modules["numba"] = _MissingNumba("numba")
        import modules.clifford.offline as restored
        assert restored._HAS_NUMBA is False

        # Restore the real numba state so subsequent tests see the same environment.
        if original_numba is not None:
            sys.modules["numba"] = original_numba
        else:
            sys.modules.pop("numba", None)
        for key in ("modules.clifford.offline", "modules.clifford", "modules"):
            sys.modules.pop(key, None)
        import modules.clifford.offline as final_mod
        assert final_mod._HAS_NUMBA is (original_numba is not None)


def test_dejong_numba_import_branch() -> None:
    """Re-import offline.py with fake numba to execute lines 14, 106-198 of dejong/offline.py."""
    fake_numba = _make_fake_numba()
    original_numba = sys.modules.get("numba")

    sys.modules["numba"] = fake_numba
    try:
        for key in ("modules.dejong.offline", "modules.dejong", "modules"):
            sys.modules.pop(key, None)

        import modules.dejong.offline as mod

        assert mod._HAS_NUMBA is True
        assert hasattr(mod, "_dejong_step_numba")
        assert hasattr(mod, "_render_histogram_numba")

        seeds = np.random.default_rng(42).uniform(-1.0, 1.0, size=(100, 2)).astype(np.float64)
        hist = mod._render_histogram_numba(
            1.4, -1.6, 1.0, 0.7,
            32, 32,
            1, 0, 5,
            1.0, 0.0, 0.0,
            seeds,
            None,
        )
        assert hist.shape == (32, 32)
        assert hist.dtype == np.uint32
        assert np.sum(hist) > 0

    finally:
        for key in ("modules.dejong.offline", "modules.dejong", "modules"):
            sys.modules.pop(key, None)

        # Verify the no-numba fallback branch by making numba imports fail.
        sys.modules["numba"] = _MissingNumba("numba")
        import modules.dejong.offline as restored
        assert restored._HAS_NUMBA is False

        # Restore the real numba state so subsequent tests see the same environment.
        if original_numba is not None:
            sys.modules["numba"] = original_numba
        else:
            sys.modules.pop("numba", None)
        for key in ("modules.dejong.offline", "modules.dejong", "modules"):
            sys.modules.pop(key, None)
        import modules.dejong.offline as final_mod
        assert final_mod._HAS_NUMBA is (original_numba is not None)


def test_svensson_numba_import_branch() -> None:
    """Re-import offline.py with fake numba to execute lines 14, 106-198 of svensson/offline.py."""
    fake_numba = _make_fake_numba()
    original_numba = sys.modules.get("numba")

    sys.modules["numba"] = fake_numba
    try:
        for key in ("modules.svensson.offline", "modules.svensson", "modules"):
            sys.modules.pop(key, None)

        import modules.svensson.offline as mod

        assert mod._HAS_NUMBA is True
        assert hasattr(mod, "_svensson_step_numba")
        assert hasattr(mod, "_render_histogram_numba")

        seeds = np.random.default_rng(42).uniform(-1.0, 1.0, size=(100, 2)).astype(np.float64)
        hist = mod._render_histogram_numba(
            1.4, -1.6, 1.0, 0.7,
            32, 32,
            1, 0, 5,
            1.0, 0.0, 0.0,
            seeds,
            None,
        )
        assert hist.shape == (32, 32)
        assert hist.dtype == np.uint32
        assert np.sum(hist) > 0

    finally:
        for key in ("modules.svensson.offline", "modules.svensson", "modules"):
            sys.modules.pop(key, None)

        # Verify the no-numba fallback branch by making numba imports fail.
        sys.modules["numba"] = _MissingNumba("numba")
        import modules.svensson.offline as restored
        assert restored._HAS_NUMBA is False

        # Restore the real numba state so subsequent tests see the same environment.
        if original_numba is not None:
            sys.modules["numba"] = original_numba
        else:
            sys.modules.pop("numba", None)
        for key in ("modules.svensson.offline", "modules.svensson", "modules"):
            sys.modules.pop(key, None)
        import modules.svensson.offline as final_mod
        assert final_mod._HAS_NUMBA is (original_numba is not None)

