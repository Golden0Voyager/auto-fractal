"""Deterministic tests for lazy CUDA runtime detection."""

import sys
from types import SimpleNamespace

import numpy as np
import pytest
from models.schemas import CliffordParams, DeJongParams

from modules.render_backends.cpu import CPUBackend
from modules.render_backends.cuda import (
    _CLIFFORD_KERNEL,
    CUDABackend,
    _clifford_work,
    probe_cuda,
)


def _fake_cupy(device_count: int) -> SimpleNamespace:
    runtime = SimpleNamespace(getDeviceCount=lambda: device_count)
    return SimpleNamespace(cuda=SimpleNamespace(runtime=runtime))


def test_probe_cuda_detects_devices(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(sys.modules, "cupy", _fake_cupy(2))
    result = probe_cuda()
    assert result.available
    assert result.device_count == 2
    assert "2 个" in result.detail


def test_probe_cuda_handles_no_devices(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(sys.modules, "cupy", _fake_cupy(0))
    result = probe_cuda()
    assert not result.available
    assert "未检测到" in result.detail


def test_probe_cuda_handles_missing_cupy(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(sys.modules, "cupy", None)
    result = probe_cuda()
    assert not result.available
    assert "未安装 CuPy" in result.detail


def test_probe_cuda_handles_driver_errors(monkeypatch: pytest.MonkeyPatch) -> None:
    def fail() -> int:
        raise RuntimeError("driver missing")

    runtime = SimpleNamespace(getDeviceCount=fail)
    fake_cupy = SimpleNamespace(cuda=SimpleNamespace(runtime=runtime))
    monkeypatch.setitem(sys.modules, "cupy", fake_cupy)
    result = probe_cuda()
    assert not result.available
    assert "driver missing" in result.detail


def test_clifford_kernel_matches_cpu_equations_and_projection() -> None:
    assert "sin(a * y) + c * cos(a * x)" in _CLIFFORD_KERNEL
    assert "sin(b * x) + d * cos(b * y)" in _CLIFFORD_KERNEL
    assert "(x * zoom + offset_x) * width / 4.0 + width / 2.0" in _CLIFFORD_KERNEL
    assert "(y * zoom + offset_y) * height / 4.0 + height / 2.0" in _CLIFFORD_KERNEL
    assert "seed_index < remainder" in _CLIFFORD_KERNEL
    assert "atomicAdd" in _CLIFFORD_KERNEL


def test_clifford_work_reuses_cpu_seed_sequence() -> None:
    params = CliffordParams(output_recipe={"iterations": 5_000, "width": 64, "height": 64})
    seeds, base_iterations, remainder = _clifford_work(params)
    expected = np.random.default_rng(42).uniform(-1.0, 1.0, size=(64, 2))
    np.testing.assert_array_equal(seeds, expected)
    assert base_iterations == 78
    assert remainder == 8


def test_cuda_rejects_unsupported_family_before_importing_cupy() -> None:
    with pytest.raises(NotImplementedError, match="仅支持 Clifford"):
        CUDABackend().render(DeJongParams())


_CUDA_AVAILABLE = probe_cuda().available


@pytest.mark.skipif(not _CUDA_AVAILABLE, reason="CuPy/CUDA 不可用")
def test_cuda_clifford_is_deterministic_and_matches_cpu() -> None:
    params = CliffordParams(
        output_recipe={"iterations": 200_000, "width": 128, "height": 128},
        view={"splat_mode": "binning"},
    )
    backend = CUDABackend()
    progress: list[float] = []
    gpu = backend.render(params, progress.append)
    gpu_repeat = backend.render(params)
    cpu = CPUBackend().render(params)

    assert gpu.shape == (128, 128)
    assert gpu.dtype == np.uint32
    assert progress == [1.0]
    np.testing.assert_array_equal(gpu, gpu_repeat)

    cpu_normalized = cpu.astype(np.float64) / max(float(cpu.max()), 1.0)
    gpu_normalized = gpu.astype(np.float64) / max(float(gpu.max()), 1.0)
    cpu_zero_mean = cpu_normalized - cpu_normalized.mean()
    gpu_zero_mean = gpu_normalized - gpu_normalized.mean()
    correlation = float(
        np.mean(cpu_zero_mean * gpu_zero_mean)
        / max(float(cpu_normalized.std() * gpu_normalized.std()), 1e-12)
    )
    mae = float(np.mean(np.abs(cpu_normalized - gpu_normalized)))
    assert correlation > 0.99
    assert mae < 0.05
