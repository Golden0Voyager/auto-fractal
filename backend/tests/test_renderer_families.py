"""Tests for the rendering orchestration service with De Jong and Svensson attractors."""

import numpy as np
from models.schemas import (
    DeJongParams,
    GumowskiMiraParams,
    HopalongParams,
    IkedaParams,
    SvenssonParams,
)
from services.renderer import render_params


def test_render_params_dejong() -> None:
    """render_params works with DeJongParams."""
    params = DeJongParams(
        equations={"a": 1.4, "b": -1.6, "c": 1.0, "d": 0.7},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64},
    )

    image = render_params(params)

    assert image.shape == (64, 64)
    assert image.dtype == np.float32
    assert np.all(image >= 0.0)
    assert np.all(image <= 1.0)


def test_render_params_svensson() -> None:
    """render_params works with SvenssonParams."""
    params = SvenssonParams(
        equations={"a": 1.4, "b": -1.6, "c": 1.0, "d": 0.7},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64},
    )

    image = render_params(params)

    assert image.shape == (64, 64)
    assert image.dtype == np.float32
    assert np.all(image >= 0.0)
    assert np.all(image <= 1.0)


def test_render_params_gumowskimira() -> None:
    """render_params works with GumowskiMiraParams."""
    params = GumowskiMiraParams(
        equations={"a": 0.01, "b": 0.99, "c": -0.1, "d": 1.0},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64},
    )

    image = render_params(params)

    assert image.shape == (64, 64)
    assert image.dtype == np.float32
    assert np.all(image >= 0.0)
    assert np.all(image <= 1.0)


def test_render_params_hopalong() -> None:
    """render_params works with HopalongParams."""
    params = HopalongParams(
        equations={"a": 2.0, "b": 1.0, "c": 0.0, "d": 0.0},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64},
    )

    image = render_params(params)

    assert image.shape == (64, 64)
    assert image.dtype == np.float32
    assert np.all(image >= 0.0)
    assert np.all(image <= 1.0)


def test_render_params_ikeda() -> None:
    """render_params works with IkedaParams."""
    params = IkedaParams(
        equations={"a": 0.4, "b": 6.0, "c": 1.0, "d": 0.9},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64},
    )

    image = render_params(params)

    assert image.shape == (64, 64)
    assert image.dtype == np.float32
    assert np.all(image >= 0.0)
    assert np.all(image <= 1.0)

