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
    IFSParams,
    IFSTransform,
    IkedaParams,
    Keyframe,
    LSystemParams,
    LSystemRule,
    LSystemTurnSymbols,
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
    "ifs": IFSParams,
    "lsystem": LSystemParams,
}

# Families that use the ``equations`` field (a/b/c/d) for animation.
_ATTRACTOR_FAMILIES = frozenset(
    {"clifford", "dejong", "svensson", "gumowskimira", "hopalong", "ikeda"}
)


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


def _lerp_ifs_transforms(
    a: list[dict],
    b: list[dict],
    t: float,
) -> list[dict]:
    """Interpolate between two lists of IFS transforms.

    Both lists must have the same length.  Each coefficient is linearly
    interpolated independently.
    """
    result: list[dict] = []
    for ta, tb in zip(a, b, strict=True):
        result.append({
            "a": _lerp(ta["a"], tb["a"], t),
            "b": _lerp(ta["b"], tb["b"], t),
            "c": _lerp(ta["c"], tb["c"], t),
            "d": _lerp(ta["d"], tb["d"], t),
            "e": _lerp(ta["e"], tb["e"], t),
            "f": _lerp(ta["f"], tb["f"], t),
            "prob": _lerp(ta["prob"], tb["prob"], t),
        })
    return result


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
            render = p1["render"]
            render2 = p2["render"]
            color = p1["color"]
            color2 = p2["color"]

            base: dict[str, object] = {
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

            # Attractor families: interpolate equations a/b/c/d
            equations = p1.get("equations")
            equations2 = p2.get("equations")
            if equations is not None and equations2 is not None:
                base["equations"] = {
                    "a": _lerp(equations["a"], equations2["a"], t_eased),
                    "b": _lerp(equations["b"], equations2["b"], t_eased),
                    "c": _lerp(equations["c"], equations2["c"], t_eased),
                    "d": _lerp(equations["d"], equations2["d"], t_eased),
                }

            # IFS: interpolate transforms
            ifs1 = p1.get("ifs_transforms", [])
            ifs2 = p2.get("ifs_transforms", [])
            if ifs1 and ifs2 and len(ifs1) == len(ifs2):
                base["ifs_transforms"] = _lerp_ifs_transforms(ifs1, ifs2, t_eased)

            # L-System: interpolate angle, step_length, and rules
            base["lsystem_angle"] = _lerp(
                p1.get("lsystem_angle", 25.0),
                p2.get("lsystem_angle", 25.0),
                t_eased,
            )
            base["lsystem_step_length"] = _lerp(
                p1.get("lsystem_step_length", 10.0),
                p2.get("lsystem_step_length", 10.0),
                t_eased,
            )
            # L-System rules: interpolate replacement strings is not meaningful,
            # so we take the keyframe with higher t (closer to k2)
            rules1 = p1.get("lsystem_rules", [])
            rules2 = p2.get("lsystem_rules", [])
            base["lsystem_rules"] = rules2 if t_eased > 0.5 else rules1

            return base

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
    output_recipe_dict = animation.output_recipe.model_dump()

    color_dict = animation.color.model_dump()
    interpolated_color = interpolated["color"]
    color_dict.update(
        {
            "background": interpolated_color["background"],
            "foreground": interpolated_color["foreground"],
        }
    )

    # Attractor families use equations; IFS uses transforms; L-System uses
    # its own fields.  Build the appropriate kwargs for the family.
    if animation.family in _ATTRACTOR_FAMILIES:
        return family_class(
            family=animation.family,
            version=animation.version,
            equations=interpolated["equations"],
            render=render_dict,
            output_recipe=output_recipe_dict,
            color=color_dict,
        )

    if animation.family == "ifs":
        ifs_transforms = interpolated.get("ifs_transforms", [])
        transform_models = [
            IFSTransform(**t) for t in ifs_transforms
        ] if ifs_transforms else None
        return family_class(
            family=animation.family,
            version=animation.version,
            transforms=transform_models if transform_models else [
                IFSTransform(a=0.5, b=0, c=0, d=0.5, e=0, f=0, prob=1.0),
            ],
            affine_mode=animation.affine_mode if animation.affine_mode is not None else "random",
            iterations=animation.iterations if animation.iterations is not None else 1_000_000,
            initial_x=animation.initial_x if animation.initial_x is not None else 0.0,
            initial_y=animation.initial_y if animation.initial_y is not None else 0.0,
            color_by_transform=animation.color_by_transform if animation.color_by_transform is not None else True,
            render=render_dict,
            output_recipe=output_recipe_dict,
            color=color_dict,
        )

    if animation.family == "lsystem":
        ls_rules = interpolated.get("lsystem_rules", [])
        rule_models = [
            LSystemRule(**r) for r in ls_rules
        ] if ls_rules else None
        return family_class(
            family=animation.family,
            version=animation.version,
            axiom=animation.axiom if animation.axiom is not None else "F",
            rules=rule_models if rule_models else [
                LSystemRule(symbol="F", replacement="F+F--F+F"),
            ],
            iterations=animation.iterations if animation.iterations is not None else 4,
            angle=interpolated.get("lsystem_angle", 25.0),
            step_length=interpolated.get("lsystem_step_length", 10.0),
            starting_angle=animation.starting_angle if animation.starting_angle is not None else 90.0,
            draw_symbols=animation.draw_symbols if animation.draw_symbols is not None else "F",
            push_pop_symbols=animation.push_pop_symbols if animation.push_pop_symbols is not None else "[]",
            turn_symbols=animation.turn_symbols if animation.turn_symbols is not None else LSystemTurnSymbols(),
            render=render_dict,
            output_recipe=output_recipe_dict,
            color=color_dict,
        )

    # Fallback (should not reach here for known families)
    return family_class(
        family=animation.family,
        version=animation.version,
        equations=interpolated.get("equations", {"a": 0, "b": 0, "c": 0, "d": 0}),
        render=render_dict,
        output_recipe=output_recipe_dict,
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

        # Per-frame progress callback that reports both intra-frame and
        # overall progress to the caller.  Default-arg binding captures
        # the current frame index so each closure sees the correct value.
        def _frame_progress(
            intra: float,
            _idx: int = frame_idx,
            _total: int = total_frames,
        ) -> None:
            if progress_callback is not None:
                overall = (_idx + intra) / _total
                progress_callback(overall, _idx + 1, _total)

        intensity = render_params(frame_params, progress_callback=_frame_progress)
        frame_path = frames_dir / f"frame_{frame_idx:06d}.png"
        export_png(intensity, frame_params, frame_path)

        if progress_callback is not None:
            progress_callback(
                (frame_idx + 1) / total_frames,
                frame_idx + 1,
                total_frames,
            )

    return frames_dir
