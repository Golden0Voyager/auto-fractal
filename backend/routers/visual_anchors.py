"""Visual anchor API routes."""

from typing import Any

from fastapi import APIRouter, HTTPException
from models.visual_anchors import get_visual_anchor, list_visual_anchors

router = APIRouter(prefix="/api/v1/visual-anchors")


@router.get("")
async def get_visual_anchors() -> list[dict[str, Any]]:
    """List all built-in visual anchors."""
    return list_visual_anchors()


@router.get("/{anchor_id}")
async def get_visual_anchor_by_id(anchor_id: str) -> dict[str, Any]:
    """Get a specific visual anchor by ID."""
    anchor = get_visual_anchor(anchor_id)
    if anchor["id"] != anchor_id:
        raise HTTPException(status_code=404, detail="Visual anchor not found")
    return anchor
