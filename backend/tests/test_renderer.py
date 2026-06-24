"""Tests for the offline rendering orchestrator."""

import numpy as np
from models.schemas import CliffordParams
from services.renderer import render_params


def test_render_params_returns_normalized_array() -> None:
    """render_params returns a float32 array in [0, 1]."""
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        render={
            "iterations": 5_000,
            "width": 64,
            "height": 64,
            "zoom": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "gamma": 1.0,
            "exposure": 1.0,
        },
    )

    image = render_params(params)

    assert image.shape == (64, 64)
    assert image.dtype == np.float32
    assert np.all(image >= 0.0)
    assert np.all(image <= 1.0)


def test_render_params_gaussian_splat_mode() -> None:
    """Gaussian splat mode returns a valid normalized image."""
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        render={
            "iterations": 5_000,
            "width": 64,
            "height": 64,
            "zoom": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "gamma": 1.0,
            "exposure": 1.0,
            "splat_mode": "gaussian",
        },
    )

    image = render_params(params)

    assert image.shape == (64, 64)
    assert image.dtype == np.float32
    assert np.all(image >= 0.0)
    assert np.all(image <= 1.0)


def test_render_params_binning_splat_mode() -> None:
    """Binning splat mode returns a valid normalized image."""
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        render={
            "iterations": 5_000,
            "width": 64,
            "height": 64,
            "zoom": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "gamma": 1.0,
            "exposure": 1.0,
            "splat_mode": "binning",
        },
    )

    image = render_params(params)

    assert image.shape == (64, 64)
    assert image.dtype == np.float32
    assert np.all(image >= 0.0)
    assert np.all(image <= 1.0)
