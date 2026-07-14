"""Tests for family step functions."""

import math

from modules.render_backends.family_steps import (
    CUDA_STEP_TEMPLATES,
    clifford_step,
    gumowskimira_step,
    hopalong_step,
    ikeda_step,
    ifs_step,
    normalize_ifs_probs,
    svensson_step,
)


def test_clifford_step_matches_cpu_implementation() -> None:
    x, y = 0.1, -0.2
    eq = {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7}
    nx, ny = clifford_step(x, y, eq)
    assert math.isclose(nx, math.sin(eq["a"] * y) + eq["c"] * math.cos(eq["a"] * x))
    assert math.isclose(ny, math.sin(eq["b"] * x) + eq["d"] * math.cos(eq["b"] * y))


def test_normalize_ifs_probs_equal_when_no_prob() -> None:
    transforms = [{"a": 1, "b": 0, "c": 0, "d": 1, "e": 0, "f": 0}] * 4
    probs = normalize_ifs_probs(transforms)
    assert probs == [0.25, 0.25, 0.25, 0.25]


def test_cuda_templates_cover_all_orbit_families() -> None:
    families = {"clifford", "dejong", "svensson", "gumowskimira", "hopalong", "ikeda"}
    assert families <= set(CUDA_STEP_TEMPLATES.keys())
