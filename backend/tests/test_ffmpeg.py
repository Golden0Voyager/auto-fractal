"""Tests for ffmpeg frame encoding helper."""

from pathlib import Path

import pytest
from services.ffmpeg import encode_frames_to_mp4, is_ffmpeg_available


@pytest.mark.skipif(not is_ffmpeg_available(), reason="ffmpeg not installed")
def test_encode_frames_to_mp4(tmp_path: Path) -> None:
    """Encode a few dummy PNG frames to an MP4 file."""
    from PIL import Image

    frames_dir = tmp_path / "frames"
    frames_dir.mkdir()
    for i in range(3):
        image = Image.new("RGB", (64, 64), color=(i * 80, i * 80, i * 80))
        image.save(frames_dir / f"frame_{i:06d}.png")

    output_path = tmp_path / "output.mp4"
    result = encode_frames_to_mp4(frames_dir, output_path, fps=10, width=64, height=64)

    assert result.exists()
    assert result.stat().st_size > 0


def test_is_ffmpeg_available() -> None:
    """Smoke test for the availability helper."""
    result = is_ffmpeg_available()
    assert isinstance(result, bool)
