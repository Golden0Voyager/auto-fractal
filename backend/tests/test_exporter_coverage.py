"""Supplementary tests for exporter.py to improve coverage."""

from io import BytesIO
from pathlib import Path

import numpy as np
import pytest
import tifffile
from models.schemas import CliffordParams
from PIL import Image, ImageCms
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


@pytest.mark.parametrize(
    ("color_space", "profile_name"),
    [("sRGB", "sRGB"), ("AdobeRGB", "Adobe RGB"), ("DisplayP3", "Display P3")],
)
def test_export_tiff_writes_dpi_and_selected_icc(
    tmp_path: Path, color_space: str, profile_name: str
) -> None:
    params = _make_params()
    params.output_recipe = params.output_recipe.model_copy(
        update={"dpi": 240, "color_space": color_space}
    )
    output = tmp_path / f"{color_space}.tiff"
    result = export_tiff(_make_intensity(), params, output)

    with tifffile.TiffFile(result) as tif:
        tags = tif.pages[0].tags
        x_resolution = tags["XResolution"].value
        y_resolution = tags["YResolution"].value
        assert x_resolution[0] / x_resolution[1] == 240
        assert y_resolution[0] / y_resolution[1] == 240
        assert tags["ResolutionUnit"].value == 2
        profile = ImageCms.ImageCmsProfile(BytesIO(tags[34675].value))
        assert profile_name in ImageCms.getProfileDescription(profile)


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


@pytest.mark.parametrize(
    ("color_space", "profile_name"),
    [("sRGB", "sRGB"), ("AdobeRGB", "Adobe RGB"), ("DisplayP3", "Display P3")],
)
def test_export_png_writes_dpi_and_selected_icc(
    tmp_path: Path, color_space: str, profile_name: str
) -> None:
    params = _make_params()
    params.output_recipe = params.output_recipe.model_copy(
        update={"dpi": 240, "color_space": color_space}
    )
    output = tmp_path / f"{color_space}.png"
    result = export_png(_make_intensity(), params, output)

    with Image.open(result) as image:
        assert image.info["dpi"] == pytest.approx((240, 240), abs=0.02)
        profile = ImageCms.ImageCmsProfile(BytesIO(image.info["icc_profile"]))
        assert profile_name in ImageCms.getProfileDescription(profile)
