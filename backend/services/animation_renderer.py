"""Animation frame rendering service."""

from collections.abc import Callable
from pathlib import Path
from typing import TYPE_CHECKING

from config import settings
from models.schemas import (
    AnimationRequest,
    CliffordParams,
    DeJongParams,
    EasingType,
    FractalParams,
    GumowskiMiraParams,
    HopalongParams,
    IkedaParams,
    Keyframe,
    SvenssonParams,
)
from services.exporter import export_png
from services.renderer import render_params

if TYPE_CHECKING:
    pass

_FAMILY_CLASSES: dict[str, type[FractalParams]] = {
    "clifford": CliffordParams,
    "dejong": DeJongParams,
    "svensson": SvenssonParams,
    "gumowskimira": GumowskiMiraParams,
    "hopalong": HopalongParams,
    "ikeda": IkedaParams,
}


def _ease(t: float, easing: EasingType) -> float:
    """Apply easing function to normalized time ``t`` in ``[0, 1]``."""
    clamped = max(0.0, min(1.0, t))
    if easing == EasingType.linear:
        return clamped
    if easing == EasingType.ease_in_quad:
        return clamped * clamped
    if easing == EasingType.ease_out_quad:
        return 1.0 - (1.0 - clamped) * (1.0 - clamped)
    if easing == EasingType.ease_in_out_quad:
        return (
            2.0 * clamped * clamped
            if clamped < 0.5
            else 1.0 - (-2.0 * clamped + 2.0) ** 2 / 2.0
        )
    if easing == EasingType.ease_in_cubic:
        return clamped * clamped * clamped
    if easing == EasingType.ease_out_cubic:
        return 1.0 - (1.0 - clamped) ** 3
    if easing == EasingType.ease_in_out_cubic:
        return (
            4.0 * clamped * clamped * clamped
            if clamped < 0.5
            else 1.0 - (-2.0 * clamped + 2.0) ** 3 / 2.0
        )
    return clamped


def _lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def _lerp_tuple(
    a: tuple[float, float, float],
    b: tuple[float, float, float],
    t: float,
) -> tuple[float, float, float]:
    return (_lerp(a[0], b[0], t), _lerp(a[1], b[1], t), _lerp(a[2], b[2], t))


def _interpolate_keyframes(keyframes: list[Keyframe], time: float) -> dict[str, object]:
    """Find surrounding keyframes and interpolate parameters."""
    if time <= keyframes[0].time:
        return keyframes[0].params.model_dump()
    last = keyframes[-1]
    if time >= last.time:
        return last.params.model_dump()

    for i in range(len(keyframes) - 1):
        k1 = keyframes[i]
        k2 = keyframes[i + 1]
        if k1.time <= time <= k2.time:
            segment_duration = k2.time - k1.time
            if segment_duration == 0.0:
                return k1.params.model_dump()
            t = (time - k1.time) / segment_duration
            t_eased = _ease(t, k1.easing)

            p1 = k1.params.model_dump()
            p2 = k2.params.model_dump()
            equations = p1["equations"]
            equations2 = p2["equations"]
            render = p1["render"]
            render2 = p2["render"]
            color = p1["color"]
            color2 = p2["color"]

            return {
                "equations": {
                    "a": _lerp(equations["a"], equations2["a"], t_eased),
                    "b": _lerp(equations["b"], equations2["b"], t_eased),
                    "c": _lerp(equations["c"], equations2["c"], t_eased),
                    "d": _lerp(equations["d"], equations2["d"], t_eased),
                },
                "render": {
                    "zoom": _lerp(render["zoom"], render2["zoom"], t_eased),
                    "offset_x": _lerp(render["offset_x"], render2["offset_x"], t_eased),
                    "offset_y": _lerp(render["offset_y"], render2["offset_y"], t_eased),
                    "gamma": _lerp(render["gamma"], render2["gamma"], t_eased),
                    "exposure": _lerp(render["exposure"], render2["exposure"], t_eased),
                },
                "color": {
                    "background": _lerp_tuple(
                        color["background"], color2["background"], t_eased
                    ),
                    "foreground": _lerp_tuple(
                        color["foreground"], color2["foreground"], t_eased
                    ),
                },
            }

    return last.params.model_dump()


def _build_frame_params(
    animation: AnimationRequest,
    frame_time: float,
) -> FractalParams:
    """Construct a ``FractalParams`` object for a specific frame time."""
    interpolated = _interpolate_keyframes(
        animation.timeline.keyframes,
        frame_time,
    )

    family_class = _FAMILY_CLASSES[animation.family]
    render_dict = animation.render.model_dump()
    interpolated_render = interpolated["render"]
    render_dict.update(
        {
            "zoom": interpolated_render["zoom"],
            "offset_x": interpolated_render["offset_x"],
            "offset_y": interpolated_render["offset_y"],
            "gamma": interpolated_render["gamma"],
            "exposure": interpolated_render["exposure"],
        }
    )

    color_dict = animation.color.model_dump()
    interpolated_color = interpolated["color"]
    color_dict.update(
        {
            "background": interpolated_color["background"],
            "foreground": interpolated_color["foreground"],
        }
    )

    return family_class(
        family=animation.family,
        version=animation.version,
        equations=interpolated["equations"],
        render=render_dict,
        color=color_dict,
    )


def get_animation_frames_dir(job_id: str) -> Path:
    """Return the directory used to store frames for an animation job."""
    return settings.outputs_path / "animations" / job_id / "frames"


def render_animation_frames(
    job_id: str,
    animation: AnimationRequest,
    progress_callback: Callable[[float, int, int], None] | None = None,
) -> Path:
    """Render all frames for an animation and return the frames directory.

    Args:
        job_id: Unique animation job identifier.
        animation: Canonical animation request.
        progress_callback: Optional callback invoked with
            ``(overall_progress, current_frame, total_frames)`` after each frame.

    Returns:
        Path to the directory containing the numbered PNG frames.
    """
    total_frames = int(animation.timeline.duration * animation.timeline.fps)
    frames_dir = get_animation_frames_dir(job_id)
    frames_dir.mkdir(parents=True, exist_ok=True)

    for frame_idx in range(total_frames):
        frame_time = frame_idx / animation.timeline.fps
        frame_params = _build_frame_params(animation, frame_time)

        intensity = render_params(frame_params, progress_callback=None)
        frame_path = frames_dir / f"frame_{frame_idx:06d}.png"
        export_png(intensity, frame_params, frame_path)

        if progress_callback is not None:
            progress_callback(
                (frame_idx + 1) / total_frames,
                frame_idx + 1,
                total_frames,
            )

    return frames_dir
