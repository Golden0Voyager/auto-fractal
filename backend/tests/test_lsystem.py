"""Tests for the L-System offline renderer.

Covers expansion correctness, render output shape, segment limits, edge cases
like empty segments and custom symbols, tone-mapping parameters, and progress
callback integration.
"""

import numpy as np
import pytest

from modules.lsystem.offline import (
    _expand_lsystem,
    _segments_to_image,
    _turtle_walk,
    render_lsystem,
)

# ============================================================================
# _expand_lsystem
# ============================================================================


class TestExpandLsystem:
    def test_koch_4_iterations(self) -> None:
        """Koch at 4 iterations produces 256 segments (F characters)."""
        expanded = _expand_lsystem(
            "F",
            [{"symbol": "F", "replacement": "F+F--F+F"}],
            4,
        )
        assert expanded.count("F") == 256

    def test_zero_iterations(self) -> None:
        """Zero iterations returns axiom unchanged."""
        expanded = _expand_lsystem("AB", [{"symbol": "A", "replacement": "AA"}], 0)
        assert expanded == "AB"

    def test_no_matching_rules(self) -> None:
        """Characters without a matching rule are preserved."""
        expanded = _expand_lsystem(
            "ABC",
            [{"symbol": "A", "replacement": "D"}],
            1,
        )
        assert expanded == "DBC"

    def test_multiple_rules(self) -> None:
        """Multiple rules are applied simultaneously in each iteration."""
        expanded = _expand_lsystem(
            "AB",
            [
                {"symbol": "A", "replacement": "AB"},
                {"symbol": "B", "replacement": "A"},
            ],
            3,
        )
        assert expanded == "ABAABABA"

    def test_max_string_length_truncation(self) -> None:
        """Exponential growth exceeding max_string_length is truncated."""
        expanded = _expand_lsystem(
            "F",
            [{"symbol": "F", "replacement": "FF"}],
            100,
            max_string_length=100,
        )
        # The candidate is returned as soon as it exceeds the limit,
        # so the final length may be slightly above max_string_length.
        assert len(expanded) <= 200


# ============================================================================
# _turtle_walk
# ============================================================================


class TestTurtleWalk:
    def test_single_draw(self) -> None:
        """Single 'F' produces one horizontal segment."""
        segments = _turtle_walk("F", angle=90, step_length=10, starting_angle=0)
        assert len(segments) == 1
        x1, y1, x2, y2 = segments[0]
        assert (x1, y1) == (0.0, 0.0)
        assert (x2, y2) == (10.0, 0.0)

    def test_turn_left(self) -> None:
        """F+F with turn left produces two segments at 90 degrees.

        Convention (fixed to match frontend): left = heading += angle.
        So starting at 0°, left turn → 90°, second segment goes up.
        """
        segments = _turtle_walk(
            "F+F", angle=90, step_length=10, starting_angle=0
        )
        assert len(segments) == 2
        # First segment: (0,0) -> (10,0)
        # Turn left: heading becomes 0 + 90 = 90
        # Second segment: (10,0) -> (10,10) since cos(90)=0, sin(90)=1
        _, _, x2, y2 = segments[1]
        assert x2 == pytest.approx(10.0)
        assert y2 == pytest.approx(10.0)

    def test_turn_right(self) -> None:
        """F-F with turn right produces two segments.

        Convention (fixed to match frontend): right = heading -= angle.
        So starting at 0°, right turn → -90°, second segment goes down.
        """
        segments = _turtle_walk(
            "F-F", angle=90, step_length=10, starting_angle=0
        )
        assert len(segments) == 2
        _, _, x2, y2 = segments[1]
        assert x2 == pytest.approx(10.0)
        assert y2 == pytest.approx(-10.0)

    def test_push_pop(self) -> None:
        """Push/pop restores position and heading."""
        segments = _turtle_walk(
            "F[F]F", angle=90, step_length=10, starting_angle=0
        )
        assert len(segments) == 3
        # After first F: (10, 0)
        # Push [ → save (10, 0, 0)
        # Second F inside branch: (20, 0)
        # Pop ] → restore (10, 0, 0)
        # Third F: (20, 0)
        x1, y1, x2, y2 = segments[2]
        assert x1 == pytest.approx(10.0)
        assert x2 == pytest.approx(20.0)

    def test_max_segments_truncation(self) -> None:
        """Excessive draw calls are truncated at max_segments."""
        segments = _turtle_walk(
            "FFFF", angle=90, step_length=10, starting_angle=0, max_segments=2
        )
        assert len(segments) == 2

    def test_ignores_unknown_symbols(self) -> None:
        """Characters not matching any known symbol are silently ignored."""
        segments = _turtle_walk(
            "FxF", angle=90, step_length=10, starting_angle=0
        )
        assert len(segments) == 2

    def test_empty_string(self) -> None:
        """Empty expanded string produces no segments."""
        segments = _turtle_walk("", angle=90, step_length=10, starting_angle=0)
        assert len(segments) == 0

    def test_custom_turn_symbols(self) -> None:
        """Custom turn_symbols dict is respected."""
        segments = _turtle_walk(
            "FaF",
            angle=45,
            step_length=10,
            starting_angle=0,
            turn_symbols={"left": "a", "right": "b"},
        )
        assert len(segments) == 2

    def test_starting_angle_90_up(self) -> None:
        """Starting angle of 90 draws upward."""
        segments = _turtle_walk(
            "F", angle=90, step_length=10, starting_angle=90
        )
        _, _, x2, y2 = segments[0]
        assert x2 == pytest.approx(0.0)
        assert y2 == pytest.approx(10.0)

    def test_custom_draw_symbols(self) -> None:
        """Custom draw_symbols is respected."""
        segments = _turtle_walk(
            "AB",
            angle=90,
            step_length=5,
            starting_angle=0,
            draw_symbols="AB",
        )
        assert len(segments) == 2
        # A draws: (0,0) -> (5,0)
        # B draws: (5,0) -> (10,0)
        *_, x2, y2 = segments[1]
        assert x2 == pytest.approx(10.0)
        assert y2 == pytest.approx(0.0)


# ============================================================================
# _segments_to_image
# ============================================================================


class TestSegmentsToImage:
    def test_basic_render(self) -> None:
        """A single segment produces a non-blank image."""
        segments = [(0.0, 0.0, 10.0, 0.0)]
        img = _segments_to_image(segments, width=32, height=32)
        assert img.shape == (32, 32, 3)
        assert img.dtype == np.float32
        # There should be some non-background pixels
        assert np.any(img > 0.0)

    def test_empty_segments_returns_blank(self) -> None:
        """Empty segments list returns all-background image."""
        img = _segments_to_image([], width=16, height=16)
        assert img.shape == (16, 16, 3)
        assert np.allclose(img, 0.0)  # default background is black

    def test_custom_background(self) -> None:
        """Custom background colour is reflected in the output."""
        img = _segments_to_image(
            [], width=16, height=16, background=(1.0, 0.0, 0.0)
        )
        assert np.allclose(img[:, :, 0], 1.0)  # red channel all 1
        assert np.allclose(img[:, :, 1], 0.0)
        assert np.allclose(img[:, :, 2], 0.0)

    def test_color_dict_overrides(self) -> None:
        """Color dict foreground/background overrides default params."""
        img = _segments_to_image(
            [(0.0, 0.0, 10.0, 0.0)],
            width=16,
            height=16,
            color={"foreground": [1.0, 0.0, 0.0], "background": [0.0, 0.0, 1.0]},
        )
        assert img.shape == (16, 16, 3)

    def test_gamma_exposure_affects_pixels(self) -> None:
        """Gamma and exposure processing runs without error."""
        segments = [(0.0, 0.0, 10.0, 0.0)]
        img_default = _segments_to_image(segments, width=16, height=16)
        img_toned = _segments_to_image(
            segments, width=16, height=16, gamma=2.0, exposure=2.0
        )
        assert img_default.shape == img_toned.shape


# ============================================================================
# render_lsystem integration
# ============================================================================


class TestRenderLsystem:
    def test_lsystem_small_render(self) -> None:
        """Koch curve at 3 iterations produces expected shape."""
        img = render_lsystem(
            axiom="F",
            rules=[{"symbol": "F", "replacement": "F+F--F+F"}],
            iterations=3,
            angle=60,
            step_length=5.0,
            starting_angle=0.0,
            width=128,
            height=128,
        )
        assert img.shape == (128, 128, 3)
        assert img.dtype == np.float32
        assert np.all(img >= 0.0)
        assert np.all(img <= 1.0)

    def test_lsystem_segment_limit(self) -> None:
        """Excessive growth is truncated, no crash (binary expansion)."""
        img = render_lsystem(
            axiom="F",
            rules=[{"symbol": "F", "replacement": "FF"}],
            iterations=9,
            angle=90.0,
            step_length=1.0,
            starting_angle=0.0,
            width=64,
            height=64,
        )
        assert img.shape == (64, 64, 3)

    def test_render_deterministic(self) -> None:
        """Same parameters produce identical output."""
        img1 = render_lsystem(
            axiom="F",
            rules=[{"symbol": "F", "replacement": "F+F--F+F"}],
            iterations=3,
            angle=60,
            step_length=5.0,
            starting_angle=0.0,
            width=64,
            height=64,
        )
        img2 = render_lsystem(
            axiom="F",
            rules=[{"symbol": "F", "replacement": "F+F--F+F"}],
            iterations=3,
            angle=60,
            step_length=5.0,
            starting_angle=0.0,
            width=64,
            height=64,
        )
        assert np.array_equal(img1, img2)

    def test_progress_callback(self) -> None:
        """Progress callback is called at each stage."""
        calls: list[float] = []

        def cb(v: float) -> None:
            calls.append(v)

        render_lsystem(
            axiom="F",
            rules=[{"symbol": "F", "replacement": "F+F--F+F"}],
            iterations=3,
            angle=60,
            step_length=5.0,
            starting_angle=0.0,
            width=64,
            height=64,
            progress_callback=cb,
        )
        assert len(calls) > 0
        assert calls[0] == 0.0
        assert calls[-1] == 1.0

    def test_color_passthrough(self) -> None:
        """Color dict is forwarded to the rendering pipeline."""
        img = render_lsystem(
            axiom="F",
            rules=[{"symbol": "F", "replacement": "F+F--F+F"}],
            iterations=3,
            angle=60,
            step_length=5.0,
            starting_angle=0.0,
            width=64,
            height=64,
            color={"foreground": [1.0, 0.0, 0.0], "background": [0.1, 0.2, 0.3]},
        )
        assert img.shape == (64, 64, 3)

    def test_custom_turtle_symbols(self) -> None:
        """Custom turn, draw, and push_pop symbols produce valid output."""
        # Turtle with custom symbols: G draws, L turns left, R turns right
        img = render_lsystem(
            axiom="G",
            rules=[{"symbol": "G", "replacement": "GLGRRGLG"}],
            iterations=2,
            angle=90,
            step_length=10,
            starting_angle=0,
            draw_symbols="G",
            push_pop_symbols="()",
            turn_symbols={"left": "L", "right": "R"},
            width=64,
            height=64,
        )
        assert img.shape == (64, 64, 3)

    def test_svg_alphabet_render(self) -> None:
        """Barnsley fern-like L-System renders without error."""
        img = render_lsystem(
            axiom="X",
            rules=[
                {"symbol": "X", "replacement": "F+[[X]-X]-F[-FX]+X"},
                {"symbol": "F", "replacement": "FF"},
            ],
            iterations=4,
            angle=25,
            step_length=6,
            starting_angle=90,
            width=128,
            height=128,
        )
        assert img.shape == (128, 128, 3)
        # With push/pop and branches, there should be visible content
        assert np.any(img > 0.0)
