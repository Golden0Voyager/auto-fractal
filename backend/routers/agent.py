"""Agent API for text-to-animation generation."""

import json
import os
from typing import Any

from fastapi import APIRouter, HTTPException
from models.schemas import EasingType, Timeline
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/v1/agent")


class AnimationPromptRequest(BaseModel):
    """Request body for generating an animation draft from a prompt."""

    prompt: str = Field(min_length=1)
    base_params: dict[str, Any] = Field(default_factory=dict)
    duration: float = Field(ge=0.1, le=300.0, default=10.0)


class AnimationDraftResponse(BaseModel):
    """Response containing the generated animation timeline."""

    timeline: dict[str, Any]


_EASING_NAMES = [e.value for e in EasingType]


def _build_system_prompt(base_params: dict[str, Any]) -> str:
    return f"""You are an animation assistant for a fractal art application. The user describes a desired motion, and you generate keyframes for a parameter-driven animation.

The base static parameters are:
{json.dumps(base_params, indent=2, ensure_ascii=False)}

Animatable parameters (each keyframe must include all of these):
- equations: {{"a": float [-3,3], "b": float [-3,3], "c": float [-3,3], "d": float [-3,3]}}
- view: {{"zoom": float [0.1,10], "offset_x": float, "offset_y": float, "gamma": float [0.1,5], "exposure": float [0.1,10]}}
- color: {{"background": [r,g,b], "foreground": [r,g,b]}} (RGB values in [0,1])

Easing options (use exactly these strings): {_EASING_NAMES}

Rules:
1. Generate 2-8 keyframes.
2. First keyframe must be at time=0, last at time=duration.
3. Use easing to create natural motion.
4. Clamp all numeric values to their valid ranges.
5. Return ONLY valid JSON in this exact shape (no markdown, no explanation):
{{
  "duration": 10,
  "fps": 30,
  "keyframes": [
    {{
      "time": 0,
      "params": {{
        "equations": {{"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7}},
        "view": {{"zoom": 1.0, "offset_x": 0, "offset_y": 0, "gamma": 1.0, "exposure": 1.0}},
        "color": {{"background": [0,0,0], "foreground": [1,1,1]}}
      }},
      "easing": "linear"
    }}
  ]
}}
"""


def _extract_json(text: str) -> str:
    """Extract JSON from a response that may be wrapped in markdown."""
    text = text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].startswith("```"):
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def _clamp(value: float, minimum: float, maximum: float) -> float:
    return max(minimum, min(maximum, value))


def _sanitize_timeline(timeline: dict[str, Any]) -> dict[str, Any]:
    """Clamp animation values to valid ranges and ensure two keyframes."""
    keyframes = timeline.get("keyframes", [])
    for kf in keyframes:
        params = kf.get("params", {})
        # Normalize legacy `render` keyframes to the canonical `view` field,
        # stripping output-only fields so they do not leak into KeyframeView.
        if "render" in params and "view" not in params:
            view = params.pop("render")
            if isinstance(view, dict):
                view = dict(view)
                for key in ("iterations", "width", "height", "format"):
                    view.pop(key, None)
            params["view"] = view
        equations = params.get("equations", {})
        for key in ("a", "b", "c", "d"):
            equations[key] = _clamp(float(equations.get(key, 0)), -3.0, 3.0)
        view = params.get("view", {})
        view["zoom"] = _clamp(float(view.get("zoom", 1.0)), 0.1, 10.0)
        view["gamma"] = _clamp(float(view.get("gamma", 1.0)), 0.1, 5.0)
        view["exposure"] = _clamp(float(view.get("exposure", 1.0)), 0.1, 10.0)

        def _clamp_rgb(color: list[float]) -> list[float]:
            return [_clamp(float(c), 0.0, 1.0) for c in color]

        color = params.get("color", {})
        color["background"] = _clamp_rgb(color.get("background", [0.0, 0.0, 0.0]))
        color["foreground"] = _clamp_rgb(color.get("foreground", [1.0, 1.0, 1.0]))

    # Guarantee at least two keyframes if something went wrong.
    if len(keyframes) < 2:
        duration = float(timeline.get("duration", 10.0))
        first = keyframes[0] if keyframes else None
        last_params = (
            first["params"]
            if first
            else {
                "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
                "view": {"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
                "color": {"background": [0.0, 0.0, 0.0], "foreground": [1.0, 1.0, 1.0]},
            }
        )
        keyframes = [
            {"time": 0.0, "params": last_params, "easing": "linear"},
            {"time": duration, "params": last_params, "easing": "linear"},
        ]
        timeline["keyframes"] = keyframes

    return timeline


@router.post("/animation-draft")
async def generate_animation_draft(request: AnimationPromptRequest) -> AnimationDraftResponse:
    """Generate an animation timeline from a natural language prompt."""
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="Agent service unavailable: ANTHROPIC_API_KEY not configured",
        )

    try:
        import anthropic
    except ImportError as exc:
        raise HTTPException(
            status_code=503,
            detail="Agent service unavailable: anthropic package not installed",
        ) from exc

    client = anthropic.Anthropic(api_key=api_key)
    system_prompt = _build_system_prompt(request.base_params)

    try:
        message = client.messages.create(
            model="claude-3-5-sonnet-20241022",
            max_tokens=2048,
            system=system_prompt,
            messages=[
                {
                    "role": "user",
                    "content": f"Create an animation: {request.prompt}. Duration: {request.duration}s.",
                }
            ],
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Agent request failed: {exc}") from exc

    content = message.content[0].text
    try:
        raw_json = _extract_json(content)
        timeline_data = json.loads(raw_json)
    except json.JSONDecodeError as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Agent returned invalid JSON: {exc}",
        ) from exc

    timeline_data = _sanitize_timeline(timeline_data)
    try:
        Timeline.model_validate(timeline_data)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Agent timeline failed validation: {exc}",
        ) from exc

    return AnimationDraftResponse(timeline=timeline_data)
