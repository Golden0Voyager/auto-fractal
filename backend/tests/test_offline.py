"""Tests for the Clifford offline renderer."""

import numpy as np
import pytest

from modules.clifford.offline import render_clifford


@pytest.mark.slow
def test_render_clifford_produces_histogram() -> None:
    """Rendering with small iterations produces a non-negative histogram."""
    hist = render_clifford(
        a=-1.4,
        b=1.6,
        c=1.0,
        d=0.7,
        width=64,
        height=64,
        iterations=10_000,
        warmup=10,
    )

    assert hist.shape == (64, 64)
    assert hist.dtype == np.uint32
    assert np.all(hist >= 0)


def test_render_clifford_deterministic() -> None:
    """Same parameters produce identical output."""
    hist1 = render_clifford(
        a=-1.4,
        b=1.6,
        c=1.0,
        d=0.7,
        width=32,
        height=32,
        iterations=1_000,
        warmup=10,
        seed=42,
    )
    hist2 = render_clifford(
        a=-1.4,
        b=1.6,
        c=1.0,
        d=0.7,
        width=32,
        height=32,
        iterations=1_000,
        warmup=10,
        seed=42,
    )

    assert np.array_equal(hist1, hist2)
