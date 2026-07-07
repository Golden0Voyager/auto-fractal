"""Parameter preset API routes."""

from typing import Any

from database import delete_preset, get_preset_by_id, get_session, list_presets
from fastapi import APIRouter, Depends, HTTPException
from models import FractalParams
from models.presets import list_presets as list_clifford_presets
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

router = APIRouter(prefix="/api/v1/params")


class PresetCreate(BaseModel):
    """Request body for creating or updating a preset."""

    params: FractalParams
    name: str = Field(default="未命名预设")
    timeline: dict[str, Any] | None = Field(default=None)
    is_animation: bool = Field(default=False)


@router.get("/presets")
async def get_presets(session: Session = Depends(get_session)) -> list[dict[str, Any]]:
    """List all saved parameter presets."""
    presets = list_presets(session)
    return [
        {
            "id": preset.id,
            "name": preset.name,
            "family": preset.family,
            "params": preset.params,
            "timeline": preset.timeline,
            "is_animation": preset.is_animation,
            "created_at": preset.created_at.isoformat() if preset.created_at else None,
        }
        for preset in presets
    ]


@router.post("/presets")
async def create_preset_endpoint(
    request: PresetCreate,
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    """Save a new parameter preset."""
    from database import create_preset

    preset = create_preset(
        session,
        name=request.name,
        params=request.params.model_dump(mode="json"),
        timeline=request.timeline,
        is_animation=request.is_animation,
    )
    return {
        "id": preset.id,
        "name": preset.name,
        "family": preset.family,
        "params": preset.params,
        "timeline": preset.timeline,
        "is_animation": preset.is_animation,
        "created_at": preset.created_at.isoformat() if preset.created_at else None,
    }


@router.get("/presets/{preset_id}")
async def get_preset_endpoint(
    preset_id: str,
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    """Get a specific preset by ID."""
    preset = get_preset_by_id(session, preset_id)
    if preset is None:
        raise HTTPException(status_code=404, detail="Preset not found")
    return {
        "id": preset.id,
        "name": preset.name,
        "family": preset.family,
        "params": preset.params,
        "timeline": preset.timeline,
        "is_animation": preset.is_animation,
        "created_at": preset.created_at.isoformat() if preset.created_at else None,
    }


@router.delete("/presets/{preset_id}")
async def delete_preset_endpoint(
    preset_id: str,
    session: Session = Depends(get_session),
) -> dict[str, bool]:
    """Delete a preset by ID."""
    deleted = delete_preset(session, preset_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Preset not found")
    return {"deleted": True}


@router.get("/clifford/builtins")
async def get_builtin_presets() -> dict[str, list[str]]:
    """List built-in Clifford attractor presets."""
    return {"presets": list_clifford_presets()}
