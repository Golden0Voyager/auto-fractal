"""Parameter preset API routes."""

from typing import Any

from database import delete_preset, get_preset_by_id, get_session, list_presets
from fastapi import APIRouter, Depends, HTTPException
from models import CliffordParams
from models import list_presets as list_clifford_presets
from sqlalchemy.orm import Session

router = APIRouter(prefix="/api/v1/params")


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
            "created_at": preset.created_at.isoformat() if preset.created_at else None,
        }
        for preset in presets
    ]


@router.post("/presets")
async def create_preset_endpoint(
    params: CliffordParams,
    name: str = "未命名预设",
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    """Save a new parameter preset."""
    from database import create_preset

    preset = create_preset(session, name=name, params=params.model_dump(mode="json"))
    return {
        "id": preset.id,
        "name": preset.name,
        "family": preset.family,
        "params": preset.params,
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
