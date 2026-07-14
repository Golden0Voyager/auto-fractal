"""Tests for the CUDA render backend."""

import numpy as np
import pytest
from models.schemas import CliffordParams

from modules.render_backends.cuda import CUDABackend


def _cupy_available() -> bool:
    try:
        import cupy as cp
        return cp.cuda.runtime.getDeviceCount() > 0
    except Exception:
        return False


@pytest.mark.skipif(not _cupy_available(), reason="CuPy/CUDA not available")
def test_cuda_backend_available() -> None:
    backend = CUDABackend()
    assert backend.is_available() is True
    assert backend.name == "cuda"


@pytest.mark.skipif(not _cupy_available(), reason="CuPy/CUDA not available")
def test_cuda_renders_clifford_shape_and_range() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 10_000, "width": 64, "height": 64, "device": "cuda"},
    )
    backend = CUDABackend()
    hist = backend.render(params)
    assert hist.shape == (64, 64)
    assert hist.dtype == np.uint32
    assert hist.sum() == params.output_recipe.iterations


@pytest.mark.skipif(not _cupy_available(), reason="CuPy/CUDA not available")
def test_cuda_renders_clifford_reproducibly() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 10_000, "width": 64, "height": 64, "device": "cuda"},
    )
    backend = CUDABackend()
    h1 = backend.render(params)
    h2 = backend.render(params)
    assert np.array_equal(h1, h2)
