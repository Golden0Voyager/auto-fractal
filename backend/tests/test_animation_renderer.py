"""Tests for animation frame rendering and interpolation."""

from pathlib import Path

import numpy as np
import pytest
from models.schemas import (
    AnimationColorSettings,
    AnimationRequest,
    EasingType,
    Keyframe,
    KeyframeColor,
    KeyframeEquations,
    KeyframeIFSTransform,
    KeyframeParams,
    KeyframeRender,
    OutputRecipe,
    RenderSettings,
    Timeline,
)
from services.animation_renderer import (
    _build_frame_params,
    _ease,
    _interpolate_keyframes,
    get_animation_frames_dir,
    render_animation_frames,
)


def test_ease_linear() -> None:
    assert _ease(0.0, EasingType.linear) == 0.0
    assert _ease(0.5, EasingType.linear) == 0.5
    assert _ease(1.0, EasingType.linear) == 1.0


def test_ease_in_quad() -> None:
    assert _ease(0.0, EasingType.ease_in_quad) == 0.0
    assert _ease(1.0, EasingType.ease_in_quad) == 1.0
    assert _ease(0.5, EasingType.ease_in_quad) == 0.25


def test_ease_out_quad() -> None:
    assert _ease(0.5, EasingType.ease_out_quad) == 0.75


def test_interpolate_keyframes_two() -> None:
    kf1 = Keyframe(
        time=0.0,
        params=KeyframeParams(
            equations=KeyframeEquations(a=-1.4, b=1.6, c=1.0, d=0.7),
            render=KeyframeRender(zoom=1.0, offset_x=0.0, offset_y=0.0),
            color=KeyframeColor(background=(0.0, 0.0, 0.0), foreground=(1.0, 1.0, 1.0)),
        ),
        easing=EasingType.linear,
    )
    kf2 = Keyframe(
        time=10.0,
        params=KeyframeParams(
            equations=KeyframeEquations(a=1.4, b=-1.6, c=-1.0, d=-0.7),
            render=KeyframeRender(zoom=2.0, offset_x=1.0, offset_y=-1.0),
            color=KeyframeColor(background=(1.0, 1.0, 1.0), foreground=(0.0, 0.0, 0.0)),
        ),
        easing=EasingType.linear,
    )
    timeline = Timeline(duration=10.0, fps=30, keyframes=[kf1, kf2])

    result = _interpolate_keyframes(timeline.keyframes, 5.0)
    assert result["equations"]["a"] == pytest.approx(0.0, abs=1e-6)
    assert result["render"]["zoom"] == pytest.approx(1.5, abs=1e-6)
    assert result["color"]["background"] == pytest.approx((0.5, 0.5, 0.5), abs=1e-6)


def test_build_frame_params() -> None:
    animation = AnimationRequest(
        family="clifford",
        timeline=Timeline(
            duration=1.0,
            fps=10,
            keyframes=[
                Keyframe(
                    time=0.0,
                    params=KeyframeParams(
                        equations=KeyframeEquations(a=-1.4, b=1.6, c=1.0, d=0.7),
                        render=KeyframeRender(zoom=1.0),
                        color=KeyframeColor(),
                    ),
                    easing=EasingType.linear,
                ),
                Keyframe(
                    time=1.0,
                    params=KeyframeParams(
                        equations=KeyframeEquations(a=-1.4, b=1.6, c=1.0, d=0.7),
                        render=KeyframeRender(zoom=2.0),
                        color=KeyframeColor(),
                    ),
                    easing=EasingType.linear,
                ),
            ],
        ),
        render=RenderSettings(),
        output_recipe=OutputRecipe(iterations=1_000, width=64, height=64),
        color=AnimationColorSettings(),
    )
    params = _build_frame_params(animation, 0.5)
    assert params.family == "clifford"
    assert params.render.zoom == pytest.approx(1.5, abs=1e-6)
    assert params.output_recipe.iterations == 1_000


def test_build_frame_params_ifs_iterations_fixed() -> None:
    """IFS frames must use a fixed transform-application count of 1,000,000."""
    animation = AnimationRequest(
        family="ifs",
        timeline=Timeline(
            duration=1.0,
            fps=10,
            keyframes=[
                Keyframe(
                    time=0.0,
                    params=KeyframeParams(
                        render=KeyframeRender(zoom=1.0),
                        color=KeyframeColor(),
                        ifs_transforms=[
                            KeyframeIFSTransform(
                                a=0.5, b=0.0, c=0.0, d=0.5, e=0.0, f=0.0, prob=1.0
                            ),
                        ],
                    ),
                    easing=EasingType.linear,
                ),
                Keyframe(
                    time=1.0,
                    params=KeyframeParams(
                        render=KeyframeRender(zoom=2.0),
                        color=KeyframeColor(),
                        ifs_transforms=[
                            KeyframeIFSTransform(
                                a=0.5, b=0.0, c=0.0, d=0.5, e=0.0, f=0.0, prob=1.0
                            ),
                        ],
                    ),
                    easing=EasingType.linear,
                ),
            ],
        ),
        render=RenderSettings(),
        output_recipe=OutputRecipe(iterations=1_000, width=64, height=64),
        color=AnimationColorSettings(),
    )
    params = _build_frame_params(animation, 0.5)
    assert params.family == "ifs"
    assert params.iterations == 1_000_000


def test_get_animation_frames_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from config import settings

    monkeypatch.setattr(settings, "outputs_dir", tmp_path)
    frames_dir = get_animation_frames_dir("job-123")
    assert frames_dir == tmp_path / "animations" / "job-123" / "frames"


def test_render_animation_frames_calls_progress(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from config import settings

    monkeypatch.setattr(settings, "outputs_dir", tmp_path)

    animation = AnimationRequest(
        family="clifford",
        timeline=Timeline(
            duration=0.2,
            fps=10,
            keyframes=[
                Keyframe(
                    time=0.0,
                    params=KeyframeParams(
                        equations=KeyframeEquations(a=-1.4, b=1.6, c=1.0, d=0.7),
                        render=KeyframeRender(),
                        color=KeyframeColor(),
                    ),
                    easing=EasingType.linear,
                ),
                Keyframe(
                    time=0.2,
                    params=KeyframeParams(
                        equations=KeyframeEquations(a=-1.4, b=1.6, c=1.0, d=0.7),
                        render=KeyframeRender(),
                        color=KeyframeColor(),
                    ),
                    easing=EasingType.linear,
                ),
            ],
        ),
        render=RenderSettings(),
        output_recipe=OutputRecipe(iterations=1_000, width=64, height=64),
        color=AnimationColorSettings(),
    )

    progress_calls: list[tuple[float, int, int]] = []

    def fake_render(_params: object, _callback: object | None = None, **kwargs: object) -> object:
        return np.zeros((64, 64), dtype=np.float32)

    def fake_export(_intensity: object, _params: object, path: Path) -> Path:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"png")
        return path

    monkeypatch.setattr("services.animation_renderer.render_params", fake_render)
    monkeypatch.setattr("services.animation_renderer.export_png", fake_export)

    render_animation_frames(
        "job-1",
        animation,
        lambda p, c, t: progress_calls.append((p, c, t)),
    )

    assert len(progress_calls) == 2
    assert progress_calls[-1][0] == 1.0
    assert progress_calls[-1][2] == 2
    frames = sorted(get_animation_frames_dir("job-1").glob("frame_*.png"))
    assert len(frames) == 2
