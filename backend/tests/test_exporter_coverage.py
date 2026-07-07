"""Supplementary tests for exporter.py to improve coverage."""

from pathlib import Path
from unittest.mock import patch

import numpy as np
import tifffile
from models.schemas import CliffordParams
from PIL import Image
from services.exporter import _apply_palette, export_png, export_tiff


def _make_intensity() -> np.ndarray:
    rng = np.random.default_rng(7)
    return rng.random((32, 32)).astype(np.float32)


def _make_params(palette: str = "inferno") -> CliffordParams:
    return CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        output_recipe={"iterations": 1_000, "width": 64, "height": 64},
        color={"palette": palette, "background": [0.1, 0.1, 0.1]},
    )


def test_apply_palette_plasma() -> None:
    intensity = _make_intensity()
    result = _apply_palette(intensity, "plasma", (0.0, 0.0, 0.0))
    assert result.shape == (32, 32, 3)
    assert result.dtype == np.float32
    assert np.all(result >= 0.0)
    assert np.all(result <= 1.0)


def test_apply_palette_viridis() -> None:
    intensity = _make_intensity()
    result = _apply_palette(intensity, "viridis", (0.0, 0.0, 0.0))
    assert result.shape == (32, 32, 3)
    assert np.all(result >= 0.0)
    assert np.all(result <= 1.0)


def test_apply_palette_magma() -> None:
    intensity = _make_intensity()
    result = _apply_palette(intensity, "magma", (0.0, 0.0, 0.0))
    assert result.shape == (32, 32, 3)
    assert np.all(result >= 0.0)
    assert np.all(result <= 1.0)


def test_apply_palette_custom_fallback() -> None:
    intensity = _make_intensity()
    result = _apply_palette(intensity, "custom", (0.5, 0.5, 0.5))
    assert result.shape == (32, 32, 3)
    assert np.all(result >= 0.0)
    assert np.all(result <= 1.0)


def test_apply_palette_unknown_name() -> None:
    intensity = _make_intensity()
    result = _apply_palette(intensity, "nonexistent", (0.0, 0.0, 0.0))
    assert result.shape == (32, 32, 3)


def test_apply_palette_background_blending() -> None:
    intensity = np.zeros((4, 4), dtype=np.float32)
    result = _apply_palette(intensity, "inferno", (1.0, 0.0, 0.0))
    assert result.shape == (4, 4, 3)
    expected = np.full((4, 4, 3), [1.0, 0.0, 0.0], dtype=np.float32)
    np.testing.assert_allclose(result, expected, atol=1e-6)


def test_export_tiff_all_palettes(tmp_path: Path) -> None:
    intensity = _make_intensity()
    for palette in ("inferno", "plasma", "viridis", "magma"):
        params = _make_params(palette)
        output = tmp_path / f"{palette}.tiff"
        result = export_tiff(intensity, params, output)
        assert result.exists()
        image = tifffile.imread(result)
        assert image.shape == (32, 32, 3)
        assert image.dtype == np.uint16


def test_export_tiff_creates_parent_dirs(tmp_path: Path) -> None:
    intensity = _make_intensity()
    params = _make_params()
    output = tmp_path / "nested" / "deep" / "out.tiff"
    result = export_tiff(intensity, params, output)
    assert result.exists()


def test_export_tiff_with_icc_profile(tmp_path: Path) -> None:
    intensity = _make_intensity()
    params = _make_params()
    output = tmp_path / "with_icc.tiff"

    fake_icc = b"fake-icc-profile-bytes"
    with patch("services.exporter.ADOBE_RGB_PROFILE_PATH") as mock_path:
        mock_path.exists.return_value = True
        mock_path.read_bytes.return_value = fake_icc
        result = export_tiff(intensity, params, output)

    assert result.exists()
    with tifffile.TiffFile(result) as tif:
        tags = tif.pages[0].tags
        assert 34675 in {tag.code for tag in tags.values()}


def test_export_tiff_no_icc_profile(tmp_path: Path) -> None:
    intensity = _make_intensity()
    params = _make_params()
    output = tmp_path / "no_icc.tiff"

    with patch("services.exporter.ADOBE_RGB_PROFILE_PATH") as mock_path:
        mock_path.exists.return_value = False
        result = export_tiff(intensity, params, output)

    assert result.exists()
    with tifffile.TiffFile(result) as tif:
        tags = tif.pages[0].tags
        assert 34675 not in {tag.code for tag in tags.values()}


def test_export_png_creates_valid_file(tmp_path: Path) -> None:
    """PNG export produces an 8-bit RGB file."""
    intensity = _make_intensity()
    params = _make_params()
    output = tmp_path / "output.png"

    result = export_png(intensity, params, output)

    assert result.exists()
    with Image.open(result) as image:
        assert image.format == "PNG"
        assert image.mode == "RGB"
        assert image.size == (32, 32)
