"""CPU-based L-System offline renderer.

Unlike the attractor families, L-System uses string rewriting and turtle graphics,
which does not benefit from Numba vectorization. This module uses pure Python
for expansion and Pillow for rasterisation.
"""

import math
from collections.abc import Callable

import numpy as np
from PIL import Image, ImageDraw


def _expand_lsystem(
    axiom: str,
    rules: list[dict[str, str]],
    iterations: int,
    max_string_length: int = 10_000_000,
) -> str:
    """Iteratively apply L-System string rewriting.

    For each iteration, every character in the current string is replaced by its
    corresponding rule's replacement. Characters without a matching rule are
    preserved unchanged.

    Args:
        axiom: The starting axiom string.
        rules: List of dicts with "symbol" and "replacement" keys.
        iterations: Number of rewriting iterations.
        max_string_length: Maximum allowed string length. If the expanded string
            exceeds this value, it is returned immediately (truncated).

    Returns:
        The expanded string after all iterations (possibly truncated).
    """
    rule_map = {rule["symbol"]: rule["replacement"] for rule in rules}
    current = axiom

    for _ in range(iterations):
        next_chars: list[str] = []
        for char in current:
            replacement = rule_map.get(char)
            if replacement is not None:
                next_chars.append(replacement)
            else:
                next_chars.append(char)

        candidate = "".join(next_chars)
        if len(candidate) > max_string_length:
            return candidate
        current = candidate

    return current


def _turtle_walk(
    expanded: str,
    angle: float,
    step_length: float,
    starting_angle: float,
    draw_symbols: str = "F",
    push_pop_symbols: str = "[]",
    turn_symbols: dict[str, str] | None = None,
    max_segments: int = 500_000,
) -> list[tuple[float, float, float, float]]:
    """Walk the expanded L-System string as a turtle, emitting line segments.

    The turtle maintains a position (x, y) and heading in degrees. The walk
    processes each character of the expanded string:
    - Turn characters adjust the heading by ``angle``.
    - Draw characters advance the turtle forward by ``step_length``,
      emitting a segment from the old to the new position.
    - Push/pop characters save/restore the turtle state on a stack.

    Args:
        expanded: The expanded L-System string.
        angle: Turn angle in degrees.
        step_length: Distance moved per draw step.
        starting_angle: Initial heading in degrees (0 = right, 90 = up).
        draw_symbols: String of characters that draw a line segment.
        push_pop_symbols: Two-character string where the first char is push
            and the second is pop.
        turn_symbols: Dict with ``"left"`` and ``"right"`` keys mapping to
            characters. Defaults to ``{"left": "+", "right": "-"}``.
        max_segments: Maximum number of segments before truncation.

    Returns:
        List of ``(x1, y1, x2, y2)`` segment tuples in turtle coordinate space.
    """
    if turn_symbols is None:
        turn_symbols = {"left": "+", "right": "-"}

    draw_set = set(draw_symbols)
    push_char = push_pop_symbols[0] if len(push_pop_symbols) > 0 else ""
    pop_char = push_pop_symbols[1] if len(push_pop_symbols) > 1 else ""
    left_char = turn_symbols.get("left", "+")
    right_char = turn_symbols.get("right", "-")

    x = 0.0
    y = 0.0
    heading = starting_angle
    segments: list[tuple[float, float, float, float]] = []
    stack: list[tuple[float, float, float]] = []

    for char in expanded:
        if len(segments) >= max_segments:
            break

        if char == left_char:
            heading -= angle
        elif char == right_char:
            heading += angle
        elif push_char and char == push_char:
            stack.append((x, y, heading))
        elif pop_char and char == pop_char:
            if stack:
                x, y, heading = stack.pop()
        elif char in draw_set:
            heading_rad = math.radians(heading)
            nx = x + step_length * math.cos(heading_rad)
            ny = y + step_length * math.sin(heading_rad)
            segments.append((x, y, nx, ny))
            x, y = nx, ny

    return segments


def _segments_to_image(
    segments: list[tuple[float, float, float, float]],
    width: int,
    height: int,
    zoom: float = 1.0,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
    gamma: float = 1.0,
    exposure: float = 1.0,
    foreground: tuple[float, float, float] = (1.0, 1.0, 1.0),
    background: tuple[float, float, float] = (0.0, 0.0, 0.0),
    color: dict | None = None,
) -> np.ndarray:
    """Convert turtle segments to an RGB image using Pillow.

    The function computes a bounding box of all segment vertices, maps turtle
    coordinates to pixel coordinates (centered with zoom/offset), and draws
    each segment as a 1-pixel-wide line. Gamma and exposure tone mapping are
    applied to the final RGB array.

    Args:
        segments: List of ``(x1, y1, x2, y2)`` segments.
        width: Output image width in pixels.
        height: Output image height in pixels.
        zoom: Scaling factor (1.0 fits the drawing to the viewport).
        offset_x: Horizontal offset as a fraction of the image width.
        offset_y: Vertical offset as a fraction of the image height.
        gamma: Gamma correction value applied to the output.
        exposure: Exposure multiplier applied to the output.
        foreground: Default line colour as ``(r, g, b)`` in [0, 1].
        background: Default background colour as ``(r, g, b)`` in [0, 1].
        color: Optional config dict. If provided, its ``"foreground"`` and
            ``"background"`` keys override the corresponding parameters.

    Returns:
        ``(height, width, 3)`` float32 array in [0, 1].
    """
    # Resolve colours from optional color dict
    if color is not None:
        fg = tuple(color["foreground"]) if "foreground" in color else foreground  # type: ignore[arg-type]
        bg = tuple(color["background"]) if "background" in color else background  # type: ignore[arg-type]
    else:
        fg = foreground
        bg = background

    bg_int = tuple(int(round(c * 255)) for c in bg)
    fg_int = tuple(int(round(c * 255)) for c in fg)

    img = Image.new("RGBA", (width, height), (*bg_int, 255))
    draw = ImageDraw.Draw(img)

    if not segments:
        arr = np.array(img, dtype=np.float32) / 255.0
        return arr[:, :, :3]

    # Compute bounding box from all segment vertices
    all_x: list[float] = []
    all_y: list[float] = []
    for x1, y1, x2, y2 in segments:
        all_x.append(x1)
        all_x.append(x2)
        all_y.append(y1)
        all_y.append(y2)

    x_min, x_max = min(all_x), max(all_x)
    y_min, y_max = min(all_y), max(all_y)

    # Handle degenerate case where all vertices are identical
    x_span = max(x_max - x_min, 1e-10)
    y_span = max(y_max - y_min, 1e-10)
    center_x = (x_min + x_max) / 2.0
    center_y = (y_min + y_max) / 2.0

    scale = min(width / x_span, height / y_span) * zoom

    # Draw each segment as a 1-pixel-wide line
    for x1, y1, x2, y2 in segments:
        px1 = (x1 - center_x) * scale + width / 2.0 + offset_x * width / 2.0
        py1 = -(y1 - center_y) * scale + height / 2.0 + offset_y * height / 2.0
        px2 = (x2 - center_x) * scale + width / 2.0 + offset_x * width / 2.0
        py2 = -(y2 - center_y) * scale + height / 2.0 + offset_y * height / 2.0
        draw.line([(px1, py1), (px2, py2)], fill=(*fg_int, 255), width=1)

    # Convert to float32 RGB array
    arr = np.array(img, dtype=np.float32) / 255.0
    rgb = arr[:, :, :3]

    # Apply tone mapping
    if gamma != 1.0:
        rgb = np.power(rgb, 1.0 / gamma)
    if exposure != 1.0:
        rgb = rgb * exposure
    rgb = np.clip(rgb, 0.0, 1.0)

    return rgb


def render_lsystem(
    axiom: str,
    rules: list[dict[str, str]],
    iterations: int,
    angle: float,
    step_length: float,
    starting_angle: float,
    draw_symbols: str = "F",
    push_pop_symbols: str = "[]",
    turn_symbols: dict[str, str] | None = None,
    width: int = 1920,
    height: int = 1080,
    zoom: float = 1.0,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
    gamma: float = 1.0,
    exposure: float = 1.0,
    color: dict | None = None,
    progress_callback: Callable[[float], None] | None = None,
) -> np.ndarray:
    """Render an L-System to an RGB image.

    Orchestrates expansion, turtle walk, and rasterisation. The result is a
    ``(height, width, 3)`` float32 array in [0, 1] suitable for encoding to
    PNG or TIFF by the caller.

    Args:
        axiom: The starting axiom string.
        rules: List of dicts with ``"symbol"`` and ``"replacement"`` keys.
        iterations: Number of rewriting iterations.
        angle: Turn angle in degrees.
        step_length: Distance moved per draw step.
        starting_angle: Initial heading in degrees (0 = right, 90 = up).
        draw_symbols: String of characters that draw a line segment.
        push_pop_symbols: Two-character string for push/pop.
        turn_symbols: Dict with ``"left"`` / ``"right"`` keys.
        width: Output image width in pixels.
        height: Output image height in pixels.
        zoom: Zoom factor.
        offset_x: Horizontal offset.
        offset_y: Vertical offset.
        gamma: Gamma correction.
        exposure: Exposure multiplier.
        color: Optional colour config dict with ``"foreground"`` and/or
            ``"background"`` keys.
        progress_callback: Optional callback invoked with a 0.0-1.0 progress
            value during rendering.

    Returns:
        ``(height, width, 3)`` float32 array in [0, 1].
    """
    if iterations > 9:
        raise ValueError(
            f"iterations must be <= 9, got {iterations}"
        )

    if progress_callback is not None:
        progress_callback(0.0)

    expanded = _expand_lsystem(axiom, rules, iterations)

    if progress_callback is not None:
        progress_callback(0.3)

    segments = _turtle_walk(
        expanded,
        angle,
        step_length,
        starting_angle,
        draw_symbols,
        push_pop_symbols,
        turn_symbols,
    )

    if progress_callback is not None:
        progress_callback(0.6)

    image = _segments_to_image(
        segments,
        width,
        height,
        zoom,
        offset_x,
        offset_y,
        gamma,
        exposure,
        color=color,
    )

    if progress_callback is not None:
        progress_callback(1.0)

    return image
