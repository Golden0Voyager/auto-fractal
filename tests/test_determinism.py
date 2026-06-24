"""Cross-component deterministic regression tests.

Ensures that the same canonical parameters produce identical output
across the Python offline renderer.
"""

import numpy as np
from models.schemas import CliffordParams
from services.exporter import export_tiff
from services.renderer import render_params

from modules.clifford.offline import render_clifford


def test_offline_renderer_deterministic(tmp_path) -> None:
    """Same parameters and seed yield identical histograms."""
    hist1 = render_clifford(
        a=-1.4,
        b=1.6,
        c=1.0,
        d=0.7,
        width=64,
        height=64,
        iterations=5_000,
        warmup=10,
        seed=42,
    )
    hist2 = render_clifford(
        a=-1.4,
        b=1.6,
        c=1.0,
        d=0.7,
        width=64,
        height=64,
        iterations=5_000,
        warmup=10,
        seed=42,
    )

    assert np.array_equal(hist1, hist2)


def test_render_params_deterministic() -> None:
    """render_params yields identical normalized output for identical input."""
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        render={
            "iterations": 5_000,
            "width": 64,
            "height": 64,
            "zoom": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "gamma": 1.0,
            "exposure": 1.0,
        },
    )

    image1 = render_params(params)
    image2 = render_params(params)

    assert np.allclose(image1, image2)


def test_render_params_binning_splat_deterministic() -> None:
    """Binning splat mode is deterministic."""
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        render={
            "iterations": 5_000,
            "width": 64,
            "height": 64,
            "zoom": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "gamma": 1.0,
            "exposure": 1.0,
            "splat_mode": "binning",
        },
    )

    image1 = render_params(params)
    image2 = render_params(params)

    assert np.allclose(image1, image2)


def test_render_params_gaussian_splat_deterministic() -> None:
    """Gaussian splat mode is deterministic."""
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        render={
            "iterations": 5_000,
            "width": 64,
            "height": 64,
            "zoom": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "gamma": 1.0,
            "exposure": 1.0,
            "splat_mode": "gaussian",
        },
    )

    image1 = render_params(params)
    image2 = render_params(params)

    assert np.allclose(image1, image2)


def test_export_tiff_deterministic(tmp_path) -> None:
    """Exporting the same intensity twice produces identical files."""
    intensity = np.random.default_rng(42).random((32, 32)).astype(np.float32)
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        render={"iterations": 1_000, "width": 64, "height": 64},
        color={"palette": "inferno", "background": [0.0, 0.0, 0.0]},
    )

    path1 = tmp_path / "a.tiff"
    path2 = tmp_path / "b.tiff"

    export_tiff(intensity, params, path1)
    export_tiff(intensity, params, path2)

    assert path1.read_bytes() == path2.read_bytes()
