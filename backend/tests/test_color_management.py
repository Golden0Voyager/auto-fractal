"""Tests for floating-point color conversion and bundled ICC profiles."""

from io import BytesIO

import numpy as np
import pytest
from PIL import Image, ImageCms
from services.color_management import _ICC_PROFILE_PATHS, convert_srgb_to, load_icc_profile


@pytest.mark.parametrize(
    ("color_space", "profile_name"),
    [
        ("sRGB", "sRGB"),
        ("AdobeRGB", "Adobe RGB"),
        ("DisplayP3", "Display P3"),
    ],
)
def test_bundled_icc_profiles_match_output_names(color_space: str, profile_name: str) -> None:
    profile = ImageCms.ImageCmsProfile(BytesIO(load_icc_profile(color_space)))
    assert profile_name in ImageCms.getProfileDescription(profile)


def test_srgb_conversion_is_bit_identical() -> None:
    rgb = np.random.default_rng(17).random((8, 9, 3)).astype(np.float32)
    converted = convert_srgb_to(rgb, "sRGB")
    assert converted is rgb
    np.testing.assert_array_equal(converted, rgb)


@pytest.mark.parametrize("color_space", ["AdobeRGB", "DisplayP3"])
def test_color_conversion_matches_littlecms(color_space: str) -> None:
    colors = np.array(
        [
            [1.0, 0.0, 0.0],
            [0.0, 1.0, 0.0],
            [0.0, 0.0, 1.0],
            [0.2, 0.4, 0.6],
            [0.8, 0.5, 0.1],
            [0.5, 0.5, 0.5],
        ],
        dtype=np.float32,
    )
    uint8 = np.rint(colors * 255.0).astype(np.uint8).reshape(2, 3, 3)
    source = Image.fromarray(uint8, mode="RGB")
    reference = ImageCms.profileToProfile(
        source,
        ImageCms.getOpenProfile(str(_ICC_PROFILE_PATHS["sRGB"])),
        ImageCms.getOpenProfile(str(_ICC_PROFILE_PATHS[color_space])),
        outputMode="RGB",
    )

    converted = convert_srgb_to(uint8.astype(np.float32) / 255.0, color_space)
    actual = np.rint(converted * 255.0).astype(np.uint8)
    np.testing.assert_allclose(actual, np.asarray(reference), atol=2)


def test_wide_gamut_conversion_preserves_float_precision() -> None:
    gradients = np.linspace(0.0, 1.0, 4096, dtype=np.float32).reshape(1, -1, 1)
    rgb = np.repeat(gradients, 3, axis=2)
    converted = convert_srgb_to(rgb, "DisplayP3")
    assert converted.dtype == np.float32
    assert len(np.unique(converted)) == gradients.size
    np.testing.assert_allclose(converted, rgb, atol=1e-6)
