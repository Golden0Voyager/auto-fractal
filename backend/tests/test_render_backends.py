"""Tests for backend dispatch and the CPU golden implementation."""

import numpy as np
import pytest
from models.schemas import CliffordParams, LSystemParams

import modules.render_backends.dispatcher as backend_dispatcher
from modules.render_backends.base import BackendAvailability, DeviceNotAvailableError
from modules.render_backends.cpu import CPUBackend
from modules.render_backends.dispatcher import dispatch_backend


def test_cpu_is_default_and_auto_fallback() -> None:
    assert dispatch_backend().name == "cpu"
    assert dispatch_backend("auto").name == "cpu"
    assert dispatch_backend("cpu").is_available()


def test_unknown_device_is_rejected() -> None:
    with pytest.raises(ValueError, match="未知渲染设备"):
        dispatch_backend("opencl")


def test_cuda_unavailable_explains_probe_result(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        backend_dispatcher,
        "probe_cuda",
        lambda: BackendAvailability(False, "未安装 CuPy"),
    )
    with pytest.raises(DeviceNotAvailableError, match="未安装 CuPy"):
        dispatch_backend("cuda")


def test_cuda_can_be_selected_explicitly_when_available(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        backend_dispatcher,
        "probe_cuda",
        lambda: BackendAvailability(True, "检测到 CUDA", 1),
    )
    backend = dispatch_backend("cuda")
    assert backend.name == "cuda"
    assert dispatch_backend("auto").name == "cpu"


def test_mlx_has_explicit_pending_error() -> None:
    with pytest.raises(DeviceNotAvailableError, match="尚未接入"):
        dispatch_backend("mlx")


def test_cpu_backend_renders_clifford_histogram() -> None:
    params = CliffordParams(
        output_recipe={"iterations": 5_000, "width": 64, "height": 64},
    )
    image = CPUBackend().render(params)
    assert image.shape == (64, 64)
    assert np.issubdtype(image.dtype, np.number)
    assert np.sum(image) > 0


def test_cpu_backend_preserves_lsystem_rgb_output() -> None:
    params = LSystemParams(
        rules=[{"symbol": "F", "replacement": "F+F"}],
        output_recipe={"width": 64, "height": 64},
    )
    image = CPUBackend().render(params)
    assert image.shape == (64, 64, 3)
    assert image.dtype == np.float32
