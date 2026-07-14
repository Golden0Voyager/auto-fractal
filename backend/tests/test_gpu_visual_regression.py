"""Visual regression tests: GPU outputs should match CPU within SSIM threshold."""

import pytest
from models.schemas import CliffordParams, DeJongParams

from modules.render_backends.cpu import CPUBackend
from modules.render_backends.cuda import CUDABackend
from modules.render_backends.mlx import MLXBackend

try:
    from skimage.metrics import structural_similarity as ssim
    _HAS_SSIM = True
except Exception:
    _HAS_SSIM = False


def _cupy_available() -> bool:
    try:
        import cupy as cp
        return cp.cuda.runtime.getDeviceCount() > 0
    except Exception:
        return False


def _mlx_available() -> bool:
    try:
        import mlx.core as mx
        return mx.default_device() == mx.gpu
    except Exception:
        return False


@pytest.mark.skipif(not _HAS_SSIM, reason="scikit-image not installed")
@pytest.mark.parametrize("family_cls,kwargs", [
    (CliffordParams, {"equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7}}),
    (DeJongParams, {"equations": {"a": 1.4, "b": -2.3, "c": 2.4, "d": -2.1}}),
])
@pytest.mark.skipif(not _cupy_available(), reason="CUDA not available")
def test_cuda_matches_cpu_ssim(family_cls, kwargs) -> None:
    params = family_cls(
        **kwargs,
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 20_000, "width": 128, "height": 128, "device": "cuda"},
    )
    cpu_img = CPUBackend().render(params)
    cuda_img = CUDABackend().render(params)
    score = ssim(cpu_img, cuda_img, data_range=1.0)
    assert score > 0.99


@pytest.mark.skipif(not _HAS_SSIM, reason="scikit-image not installed")
@pytest.mark.skipif(not _mlx_available(), reason="MLX not available")
def test_mlx_matches_cpu_ssim() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 10_000, "width": 128, "height": 128, "device": "mlx"},
    )
    cpu_img = CPUBackend().render(params)
    mlx_img = MLXBackend().render(params)
    score = ssim(cpu_img, mlx_img, data_range=1.0)
    assert score > 0.99
