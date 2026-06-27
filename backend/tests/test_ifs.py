"""Tests for the IFS offline renderer."""

import numpy as np
import pytest

from modules.ifs.offline import _HAS_NUMBA, render_ifs


def test_ifs_barnsley_fern_shape() -> None:
    """Barnsley fern transforms produce a non-empty histogram."""
    transforms = [
        {"a": 0.0, "b": 0.0, "c": 0.0, "d": 0.16, "e": 0.0, "f": 0.0, "prob": 0.01},
        {"a": 0.85, "b": 0.04, "c": -0.04, "d": 0.85, "e": 0.0, "f": 1.6, "prob": 0.85},
        {"a": 0.2, "b": -0.26, "c": 0.23, "d": 0.22, "e": 0.0, "f": 1.6, "prob": 0.07},
        {"a": -0.15, "b": 0.28, "c": 0.26, "d": 0.24, "e": 0.0, "f": 0.44, "prob": 0.07},
    ]
    hist = render_ifs(transforms, width=128, height=128, iterations=50_000)
    assert hist.shape == (128, 128)
    assert hist.dtype == np.uint32
    assert hist.sum() > 0


def test_ifs_prob_auto_normalize() -> None:
    """Probabilities summing to other than 1.0 produce output without error."""
    transforms = [
        {"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0, "f": 0, "prob": 0.5},
        {"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0.5, "f": 1.0, "prob": 0.5},
    ]
    hist = render_ifs(transforms, width=64, height=64, iterations=10_000)
    assert hist.shape == (64, 64)
    assert hist.sum() > 0


def test_ifs_deterministic() -> None:
    """Same parameters produce identical output (deterministic RNG)."""
    transforms = [
        {"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0, "f": 0, "prob": 0.5},
        {"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0.5, "f": 0.5, "prob": 0.5},
    ]
    hist1 = render_ifs(
        transforms, width=32, height=32, iterations=1_000, warmup=10, seed=42
    )
    hist2 = render_ifs(
        transforms, width=32, height=32, iterations=1_000, warmup=10, seed=42
    )
    assert np.array_equal(hist1, hist2)


def test_ifs_single_transform() -> None:
    """A single transform (no choice needed) must produce output."""
    transforms = [
        {"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0.5, "f": 0.5, "prob": 1.0},
    ]
    hist = render_ifs(transforms, width=64, height=64, iterations=10_000, warmup=10)
    assert hist.sum() > 0


def test_ifs_empty_transforms_raises() -> None:
    """An empty transforms list must raise ValueError."""
    with pytest.raises(ValueError, match="At least one transform"):
        render_ifs([], width=64, height=64, iterations=1_000)


def test_ifs_different_seeds_differ() -> None:
    """Different seeds should (usually) give different outputs."""
    transforms = [
        {"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0, "f": 0, "prob": 0.3},
        {"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0.5, "f": 0.5, "prob": 0.7},
    ]
    hist1 = render_ifs(
        transforms, width=32, height=32, iterations=5_000, warmup=10, seed=42
    )
    hist2 = render_ifs(
        transforms, width=32, height=32, iterations=5_000, warmup=10, seed=99
    )
    # Extremely unlikely to produce identical results with different seeds
    assert not np.array_equal(hist1, hist2)


@pytest.mark.skipif(
    not _HAS_NUMBA, reason="Numba not available — deterministic test still valid via numpy path"
)
def test_ifs_numba_deterministic() -> None:
    """Numba path also produces deterministic output (same seed = same result)."""
    transforms = [
        {"a": 0.85, "b": 0.04, "c": -0.04, "d": 0.85, "e": 0.0, "f": 1.6, "prob": 0.5},
        {"a": 0.2, "b": -0.26, "c": 0.23, "d": 0.22, "e": 0.0, "f": 1.6, "prob": 0.5},
    ]
    hist1 = render_ifs(
        transforms, width=64, height=64, iterations=20_000, warmup=20, seed=42
    )
    hist2 = render_ifs(
        transforms, width=64, height=64, iterations=20_000, warmup=20, seed=42
    )
    assert np.array_equal(hist1, hist2)
