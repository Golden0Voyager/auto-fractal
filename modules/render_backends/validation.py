"""Dependency-free visual comparison metrics for CPU/GPU render validation."""

import numpy as np


def _gaussian_blur(image: np.ndarray, sigma: float = 1.5) -> np.ndarray:
    radius = max(1, int(np.ceil(sigma * 3.0)))
    coordinates = np.arange(-radius, radius + 1, dtype=np.float64)
    kernel = np.exp(-(coordinates**2) / (2.0 * sigma * sigma))
    kernel /= kernel.sum()

    padded = np.pad(image, ((0, 0), (radius, radius)), mode="edge")
    horizontal = np.apply_along_axis(
        lambda row: np.convolve(row, kernel, mode="valid"), 1, padded
    )
    padded = np.pad(horizontal, ((radius, radius), (0, 0)), mode="edge")
    return np.apply_along_axis(
        lambda column: np.convolve(column, kernel, mode="valid"), 0, padded
    )


def _normalized_tone_map(histogram: np.ndarray) -> np.ndarray:
    maximum = float(np.max(histogram))
    if maximum <= 0.0:
        raise ValueError("无法比较空白渲染直方图")
    normalized = histogram.astype(np.float64) / maximum
    return np.power(normalized, 0.5)


def _ssim(first: np.ndarray, second: np.ndarray) -> float:
    first_mean = _gaussian_blur(first)
    second_mean = _gaussian_blur(second)
    first_variance = _gaussian_blur(first * first) - first_mean * first_mean
    second_variance = _gaussian_blur(second * second) - second_mean * second_mean
    covariance = _gaussian_blur(first * second) - first_mean * second_mean
    c1 = 0.01**2
    c2 = 0.03**2
    numerator = (2.0 * first_mean * second_mean + c1) * (2.0 * covariance + c2)
    denominator = (first_mean**2 + second_mean**2 + c1) * (
        first_variance + second_variance + c2
    )
    return float(np.mean(numerator / denominator))


def compare_histograms(cpu: np.ndarray, gpu: np.ndarray) -> dict[str, float]:
    """Compare tone-mapped histograms using structure, error, and SSIM."""
    if cpu.shape != gpu.shape:
        raise ValueError(f"CPU/GPU 图像尺寸不一致：{cpu.shape} != {gpu.shape}")
    cpu_tone = _normalized_tone_map(cpu)
    gpu_tone = _normalized_tone_map(gpu)

    cpu_zero_mean = cpu_tone - cpu_tone.mean()
    gpu_zero_mean = gpu_tone - gpu_tone.mean()
    denominator = max(float(cpu_tone.std() * gpu_tone.std()), 1e-12)
    correlation = float(np.mean(cpu_zero_mean * gpu_zero_mean) / denominator)
    mae = float(np.mean(np.abs(cpu_tone - gpu_tone)))

    cpu_mask = cpu_tone > np.percentile(cpu_tone, 90)
    gpu_mask = gpu_tone > np.percentile(gpu_tone, 90)
    union = np.logical_or(cpu_mask, gpu_mask).sum()
    bright_iou = float(np.logical_and(cpu_mask, gpu_mask).sum() / max(union, 1))
    return {
        "luminance_correlation": correlation,
        "normalized_luminance_mae": mae,
        "bright_structure_iou": bright_iou,
        "ssim": _ssim(cpu_tone, gpu_tone),
    }
