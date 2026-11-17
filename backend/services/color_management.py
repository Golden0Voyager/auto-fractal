"""Color-space conversion and ICC profile loading for final image exports."""

from pathlib import Path
from typing import Literal

import numpy as np

ColorSpace = Literal["sRGB", "AdobeRGB", "DisplayP3"]

_ASSETS_PATH = Path(__file__).parent.parent.parent / "assets"
_ICC_PROFILE_PATHS: dict[ColorSpace, Path] = {
    "sRGB": _ASSETS_PATH / "sRGB.icc",
    "AdobeRGB": _ASSETS_PATH / "AdobeRGB1998.icc",
    "DisplayP3": _ASSETS_PATH / "DisplayP3.icc",
}

# D65 RGB-to-XYZ matrices from CSS Color 4. Their inverses let us convert
# between working spaces without reducing 16-bit TIFF data to 8-bit first.
_SRGB_TO_XYZ = np.array(
    [
        [0.41239079926595934, 0.357584339383878, 0.1804807884018343],
        [0.21263900587151027, 0.715168678767756, 0.07219231536073371],
        [0.01933081871559182, 0.11919477979462598, 0.9505321522496607],
    ],
    dtype=np.float64,
)
_ADOBE_RGB_TO_XYZ = np.array(
    [
        [0.5766690429101305, 0.1855582379065463, 0.1882286462349947],
        [0.29734497525053605, 0.6273635662554661, 0.07529145849399788],
        [0.02703136138641234, 0.07068885253582723, 0.9913375368376388],
    ],
    dtype=np.float64,
)
_DISPLAY_P3_TO_XYZ = np.array(
    [
        [0.4865709486482162, 0.26566769316909306, 0.1982172852343625],
        [0.2289745640697488, 0.6917385218365064, 0.079286914093745],
        [0.0, 0.04511338185890264, 1.043944368900976],
    ],
    dtype=np.float64,
)


def load_icc_profile(color_space: ColorSpace) -> bytes:
    """Load the exact profile associated with an export color space."""
    path = _ICC_PROFILE_PATHS[color_space]
    try:
        return path.read_bytes()
    except FileNotFoundError as exc:
        raise RuntimeError(f"缺少 {color_space} ICC 色彩配置文件：{path}") from exc


def _decode_srgb(rgb: np.ndarray) -> np.ndarray:
    return np.where(
        rgb <= 0.04045,
        rgb / 12.92,
        ((rgb + 0.055) / 1.055) ** 2.4,
    )


def _encode_srgb(linear: np.ndarray) -> np.ndarray:
    return np.where(
        linear <= 0.0031308,
        linear * 12.92,
        1.055 * np.power(linear, 1.0 / 2.4) - 0.055,
    )


def convert_srgb_to(rgb: np.ndarray, color_space: ColorSpace) -> np.ndarray:
    """Convert sRGB-encoded float RGB values to the requested output space.

    The calculation stays in floating point so 16-bit exports retain their
    precision. Values are encoded with the transfer function of the embedded
    destination profile, not merely tagged with a different color space.
    """
    if color_space == "sRGB":
        return rgb

    srgb = np.asarray(rgb, dtype=np.float64)
    linear_srgb = _decode_srgb(np.clip(srgb, 0.0, 1.0))
    xyz = linear_srgb @ _SRGB_TO_XYZ.T

    if color_space == "AdobeRGB":
        destination_to_xyz = _ADOBE_RGB_TO_XYZ
    elif color_space == "DisplayP3":
        destination_to_xyz = _DISPLAY_P3_TO_XYZ
    else:
        raise ValueError(f"不支持的导出色彩空间：{color_space}")

    xyz_to_destination = np.linalg.inv(destination_to_xyz)
    linear_destination = np.clip(xyz @ xyz_to_destination.T, 0.0, 1.0)
    if color_space == "AdobeRGB":
        encoded = np.power(linear_destination, 1.0 / 2.19921875)
    else:
        encoded = _encode_srgb(linear_destination)
    return np.clip(encoded, 0.0, 1.0).astype(np.float32)
