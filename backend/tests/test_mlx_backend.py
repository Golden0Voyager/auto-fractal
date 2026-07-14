"""Tests for the MLX render backend."""

import numpy as np
import pytest
from models.schemas import CliffordParams, IFSParams

from modules.render_backends.cpu import CPUBackend
from modules.render_backends.mlx import MLXBackend


def _mlx_available() -> bool:
    return MLXBackend().is_available()


@pytest.mark.skipif(not _mlx_available(), reason="MLX not available")
def test_mlx_backend_available() -> None:
    backend = MLXBackend()
    assert backend.is_available() is True
    assert backend.name == "mlx"


@pytest.mark.skipif(not _mlx_available(), reason="MLX not available")
def test_mlx_renders_clifford_shape_and_range() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64, "device": "mlx"},
    )
    backend = MLXBackend()
    hist = backend.render(params)
    assert hist.shape == (64, 64)
    # Some orbit points may fall outside the viewport, so the histogram sum can
    # be less than the total iteration count.
    assert hist.sum() <= params.output_recipe.iterations
    assert hist.sum() > 0


@pytest.mark.skipif(not _mlx_available(), reason="MLX not available")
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


@pytest.mark.skipif(not _mlx_available(), reason="MLX not available")
def test_mlx_cpu_gpu_visual_consistency() -> None:
    pytest.importorskip("skimage.metrics")
    from skimage.metrics import structural_similarity as ssim

    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 50_000, "width": 128, "height": 128, "device": "mlx"},
    )
    cpu_hist = CPUBackend().render(params)
    mlx_hist = MLXBackend().render(params)
    assert cpu_hist.shape == mlx_hist.shape

    combined_max = max(float(cpu_hist.max()), float(mlx_hist.max()), 1.0)
    cpu_img = cpu_hist.astype(np.float64) / combined_max
    mlx_img = mlx_hist.astype(np.float64) / combined_max
    score = ssim(cpu_img, mlx_img, data_range=1.0)

    assert score > 0.99


@pytest.mark.skipif(not _mlx_available(), reason="MLX GPU not available")
def test_mlx_renders_ifs_shape() -> None:
    from models.schemas import IFSParams

    params = IFSParams(
        transforms=[
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.0, "f": 0.0, "prob": 0.33},
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.5, "f": 0.0, "prob": 0.33},
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.25, "f": 0.5, "prob": 0.34},
        ],
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64, "device": "mlx"},
    )
    backend = MLXBackend()
    hist = backend.render(params)
    assert hist.shape == (64, 64)
    assert hist.sum() == params.output_recipe.iterations


@pytest.mark.skipif(not _mlx_available(), reason="MLX not available")
def test_mlx_cpu_ifs_visual_consistency() -> None:
    pytest.importorskip("skimage.metrics")
    from skimage.metrics import structural_similarity as ssim

    params = IFSParams(
        transforms=[
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.0, "f": 0.0, "prob": 0.33},
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.5, "f": 0.0, "prob": 0.33},
            {"a": 0.5, "b": 0.0, "c": 0.0, "d": 0.5, "e": 0.25, "f": 0.5, "prob": 0.34},
        ],
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 50_000, "width": 128, "height": 128, "device": "mlx"},
    )
    cpu_hist = CPUBackend().render(params)
    mlx_hist = MLXBackend().render(params)
    assert cpu_hist.shape == mlx_hist.shape

    combined_max = max(float(cpu_hist.max()), float(mlx_hist.max()), 1.0)
    cpu_img = cpu_hist.astype(np.float64) / combined_max
    mlx_img = mlx_hist.astype(np.float64) / combined_max
    score = ssim(cpu_img, mlx_img, data_range=1.0)

    assert score > 0.99
