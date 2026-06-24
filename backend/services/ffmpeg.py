"""FFmpeg wrapper for encoding animation frame sequences."""

import shutil
import subprocess
from pathlib import Path


def is_ffmpeg_available() -> bool:
    """Return True if the ``ffmpeg`` executable is on PATH."""
    return shutil.which("ffmpeg") is not None


def encode_frames_to_mp4(
    frames_dir: Path,
    output_path: Path,
    fps: int,
    width: int,
    height: int,
) -> Path:
    """Encode a directory of numbered PNG frames to an H.264 MP4.

    Args:
        frames_dir: Directory containing ``frame_000000.png`` ... files.
        output_path: Destination MP4 path.
        fps: Frames per second.
        width: Output video width in pixels.
        height: Output video height in pixels.

    Returns:
        The output path.

    Raises:
        RuntimeError: If ffmpeg exits with a non-zero status.
    """
    output_path.parent.mkdir(parents=True, exist_ok=True)
    input_pattern = str(frames_dir / "frame_%06d.png")

    cmd = [
        "ffmpeg",
        "-y",
        "-framerate",
        str(fps),
        "-i",
        input_pattern,
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "medium",
        "-crf",
        "18",
        "-s",
        f"{width}x{height}",
        str(output_path),
    ]

    result = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if result.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {result.stderr}")

    return output_path
