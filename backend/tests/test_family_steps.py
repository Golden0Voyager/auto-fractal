"""Tests for family step functions."""

import math

import numpy as np
import pytest

from modules.gumowskimira.offline import _gumowskimira_step
from modules.hopalong.offline import _hopalong_step
from modules.ikeda.offline import _ikeda_step
from modules.render_backends.family_steps import (
    CUDA_STEP_TEMPLATES,
    ORBIT_SCALES,
    clifford_step,
    gumowskimira_step,
    hopalong_step,
    ifs_select_transform,
    ikeda_step,
    normalize_ifs_probs,
)


def test_clifford_step_matches_cpu_implementation() -> None:
    x, y = 0.1, -0.2
    eq = {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7}
    nx, ny = clifford_step(x, y, eq)
    assert math.isclose(nx, math.sin(eq["a"] * y) + eq["c"] * math.cos(eq["a"] * x))
    assert math.isclose(ny, math.sin(eq["b"] * x) + eq["d"] * math.cos(eq["b"] * y))


def test_gumowskimira_step_matches_cpu_implementation() -> None:
    x, y = 0.3, -0.5
    eq = {"a": 0.0, "b": 0.5, "c": -0.75, "d": 0.0}
    nx, ny = gumowskimira_step(x, y, eq)
    ref_x, ref_y = _gumowskimira_step(
        np.array(x), np.array(y), eq["a"], eq["b"], eq["c"], eq["d"]
    )
    assert math.isclose(nx, ref_x.item())
    assert math.isclose(ny, ref_y.item())


def test_hopalong_step_matches_cpu_implementation() -> None:
    x, y = 1.2, -0.8
    eq = {"a": 1.1, "b": 0.5, "c": 1.0, "d": 0.3}
    nx, ny = hopalong_step(x, y, eq)
    ref_x, ref_y = _hopalong_step(
        np.array(x), np.array(y), eq["a"], eq["b"], eq["c"], eq["d"]
    )
    assert math.isclose(nx, ref_x.item())
    assert math.isclose(ny, ref_y.item())


def test_ikeda_step_matches_cpu_implementation() -> None:
    x, y = 0.2, -0.4
    eq = {"a": 0.4, "b": 6.0, "c": 0.9, "d": 0.85}
    nx, ny = ikeda_step(x, y, eq)
    ref_x, ref_y = _ikeda_step(
        np.array(x), np.array(y), eq["a"], eq["b"], eq["c"], eq["d"]
    )
    assert math.isclose(nx, ref_x.item())
    assert math.isclose(ny, ref_y.item())


def test_normalize_ifs_probs_equal_when_no_prob() -> None:
    transforms = [{"a": 1.0, "b": 0.0, "c": 0.0, "d": 1.0, "e": 0.0, "f": 0.0}] * 4
    probs = normalize_ifs_probs(transforms)
    assert probs == [0.25, 0.25, 0.25, 0.25]


def test_normalize_ifs_probs_empty_transforms_returns_empty() -> None:
    assert normalize_ifs_probs([]) == []


def test_ifs_select_transform_empty_cumsum_raises() -> None:
    with pytest.raises(ValueError):
        ifs_select_transform(0.0, ())


def test_cuda_templates_cover_all_orbit_families() -> None:
    families = {"clifford", "dejong", "svensson", "gumowskimira", "hopalong", "ikeda"}
    assert families <= set(CUDA_STEP_TEMPLATES.keys())


def test_orbit_scales_cover_all_orbit_families() -> None:
    families = {"clifford", "dejong", "svensson", "gumowskimira", "hopalong", "ikeda"}
    assert families <= set(ORBIT_SCALES.keys())
    assert all(isinstance(v, float) and v > 0.0 for v in ORBIT_SCALES.values())
