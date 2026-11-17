"""Tests for reusable CPU/GPU visual comparison metrics."""

import numpy as np
import pytest

from modules.render_backends.validation import compare_histograms


def test_identical_histograms_pass_all_visual_metrics() -> None:
    histogram = np.random.default_rng(19).integers(0, 100, size=(32, 48))
    metrics = compare_histograms(histogram, histogram.copy())
    assert metrics["luminance_correlation"] == pytest.approx(1.0)
    assert metrics["normalized_luminance_mae"] == 0.0
    assert metrics["bright_structure_iou"] == 1.0
    assert metrics["ssim"] == pytest.approx(1.0)


def test_different_histograms_lower_visual_metrics() -> None:
    cpu = np.zeros((32, 32), dtype=np.uint32)
    gpu = np.zeros((32, 32), dtype=np.uint32)
    cpu[:, :16] = np.arange(32, dtype=np.uint32)[:, None] + 1
    gpu[:, 16:] = np.arange(32, dtype=np.uint32)[:, None] + 1
    metrics = compare_histograms(cpu, gpu)
    assert metrics["luminance_correlation"] < 0.99
    assert metrics["bright_structure_iou"] < 0.95
    assert metrics["ssim"] < 0.99


def test_visual_comparison_rejects_shape_mismatch() -> None:
    with pytest.raises(ValueError, match="尺寸不一致"):
        compare_histograms(np.ones((4, 4)), np.ones((4, 5)))


def test_visual_comparison_rejects_blank_histogram() -> None:
    with pytest.raises(ValueError, match="空白"):
        compare_histograms(np.zeros((4, 4)), np.zeros((4, 4)))
