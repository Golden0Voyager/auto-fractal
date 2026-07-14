"""Tests for the MLX render backend."""

import numpy as np
import pytest
from models.schemas import CliffordParams

from modules.render_backends.mlx import MLXBackend


def _mlx_available() -> bool:
    try:
        import mlx.core as mx

        return mx.default_device().type == mx.DeviceType.gpu
    except Exception:
        return False


@pytest.mark.skipif(not _mlx_available(), reason="MLX GPU not available")
def test_mlx_backend_available() -> None:
    backend = MLXBackend()
    assert backend.is_available() is True
    assert backend.name == "mlx"


@pytest.mark.skipif(not _mlx_available(), reason="MLX GPU not available")
def test_mlx_renders_clifford_shape_and_range() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64, "device": "mlx"},
    )
    backend = MLXBackend()
    hist = backend.render(params)
    assert hist.shape == (64, 64)
    assert hist.sum() == params.output_recipe.iterations


@pytest.mark.skipif(not _mlx_available(), reason="MLX GPU not available")
def test_mlx_renders_clifford_reproducibly() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64, "device": "mlx"},
    )
    backend = MLXBackend()
    h1 = backend.render(params)
    h2 = backend.render(params)
    assert np.array_equal(h1, h2)
