"""Tests for the CUDA render backend."""

import numpy as np
import pytest
from models.schemas import CliffordParams

from modules.render_backends.cpu import CPUBackend
from modules.render_backends.cuda import CUDABackend


def _cupy_available() -> bool:
    try:
        import cupy as cp
        return cp.cuda.runtime.getDeviceCount() > 0
    except Exception:
        return False


def _histogram_correlation(a: np.ndarray, b: np.ndarray) -> float:
    """Pearson correlation between two normalized histograms."""
    a_flat = a.ravel().astype(np.float64)
    b_flat = b.ravel().astype(np.float64)
    a_sum = a_flat.sum()
    b_sum = b_flat.sum()
    if a_sum == 0 or b_sum == 0:
        return 0.0
    a_norm = a_flat / a_sum
    b_norm = b_flat / b_sum
    return float(np.corrcoef(a_norm, b_norm)[0, 1])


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
    # A small fraction of orbit points may fall outside the 64x64 viewport,
    # so the histogram sum can be slightly lower than the iteration count.
    assert hist.sum() >= 0.99 * params.output_recipe.iterations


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


@pytest.mark.skipif(not _cupy_available(), reason="CuPy/CUDA not available")
def test_cuda_cpu_gpu_visual_consistency() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 50_000, "width": 128, "height": 128, "device": "cuda"},
    )
    cpu_hist = CPUBackend().render(params)
    gpu_hist = CUDABackend().render(params)
    assert cpu_hist.shape == gpu_hist.shape

    try:
        from skimage.metrics import structural_similarity as ssim

        score = ssim(
            cpu_hist.astype(np.float64),
            gpu_hist.astype(np.float64),
            data_range=float(max(cpu_hist.max(), gpu_hist.max(), 1)),
        )
    except ImportError:
        # Fallback when scikit-image is not installed: use Pearson correlation
        # between normalized histograms. The same >0.99 threshold applies.
        score = _histogram_correlation(cpu_hist, gpu_hist)

    assert score > 0.99
