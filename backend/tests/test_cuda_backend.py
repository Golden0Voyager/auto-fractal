"""Tests for the CUDA render backend."""

import numpy as np
import pytest
from models.schemas import CliffordParams, IFSParams

from modules.render_backends.cpu import CPUBackend
from modules.render_backends.cuda import CUDABackend

_CUPY_AVAILABLE = CUDABackend().is_available()


@pytest.mark.skipif(not _CUPY_AVAILABLE, reason="CuPy/CUDA not available")
def test_cuda_backend_available() -> None:
    backend = CUDABackend()
    assert backend.is_available() is True
    assert backend.name == "cuda"


@pytest.mark.skipif(not _CUPY_AVAILABLE, reason="CuPy/CUDA not available")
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
    # A small fraction of orbit points may fall outside the 64x64 viewport,
    # so the histogram sum can be slightly lower than the iteration count.
    assert hist.sum() >= 0.99 * params.output_recipe.iterations


@pytest.mark.skipif(not _CUPY_AVAILABLE, reason="CuPy/CUDA not available")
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


@pytest.mark.skipif(not _CUPY_AVAILABLE, reason="CuPy/CUDA not available")
def test_cuda_cpu_gpu_visual_consistency() -> None:
    ssim = pytest.importorskip("skimage.metrics.structural_similarity")

    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 50_000, "width": 128, "height": 128, "device": "cuda"},
    )
    cpu_hist = CPUBackend().render(params)
    gpu_hist = CUDABackend().render(params)
    assert cpu_hist.shape == gpu_hist.shape

    score = ssim(
        cpu_hist.astype(np.float64),
        gpu_hist.astype(np.float64),
        data_range=float(max(cpu_hist.max(), gpu_hist.max(), 1)),
    )
    assert score > 0.99


@pytest.mark.skipif(not _CUPY_AVAILABLE, reason="CuPy/CUDA not available")
def test_cuda_renders_ifs_shape() -> None:
    params = IFSParams(
        transforms=[
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.0, "f": 0.0, "prob": 0.33},
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.5, "f": 0.0, "prob": 0.33},
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.25, "f": 0.5, "prob": 0.34},
        ],
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 10_000, "width": 64, "height": 64, "device": "cuda"},
    )
    backend = CUDABackend()
    hist = backend.render(params)
    assert hist.shape == (64, 64)
    assert hist.sum() == params.output_recipe.iterations
