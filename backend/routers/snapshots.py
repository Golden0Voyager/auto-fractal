"""Creation snapshot API routes."""

from typing import Any

from database import create_snapshot, delete_snapshot, get_session, get_snapshot_by_id, list_snapshots
from fastapi import APIRouter, Depends, HTTPException
from models import FractalParams, Timeline
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

router = APIRouter(prefix="/api/v1/snapshots")


class SnapshotCreate(BaseModel):
    """Request body for creating a creation snapshot."""

    params: FractalParams
    name: str = Field(default="未命名快照")
    timeline: Timeline | None = Field(default=None)


def _snapshot_to_response(snapshot: Any) -> dict[str, Any]:
    """Serialize a CreationSnapshot to the API response shape."""
    return {
        "id": snapshot.id,
        "name": snapshot.name,
        "family": snapshot.family,
        "params": snapshot.params,
        "timeline": snapshot.timeline,
        "created_at": snapshot.created_at.isoformat() if snapshot.created_at else None,
    }


@router.get("")
async def get_snapshots(session: Session = Depends(get_session)) -> list[dict[str, Any]]:
    """List all creation snapshots."""
    snapshots = list_snapshots(session)
    return [_snapshot_to_response(snapshot) for snapshot in snapshots]


@router.post("")
async def create_snapshot_endpoint(
    request: SnapshotCreate,
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    """Save a new creation snapshot."""
    snapshot = create_snapshot(
        session,
        name=request.name,
        family=request.params.family,
        params=request.params.model_dump(mode="json"),
        timeline=request.timeline.model_dump(mode="json") if request.timeline else None,
    )
    return _snapshot_to_response(snapshot)


@router.get("/{snapshot_id}")
async def get_snapshot_endpoint(
    snapshot_id: str,
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    """Get a creation snapshot by ID."""
    snapshot = get_snapshot_by_id(session, snapshot_id)
    if snapshot is None:
        raise HTTPException(status_code=404, detail="Snapshot not found")
    return _snapshot_to_response(snapshot)


@router.delete("/{snapshot_id}")
async def delete_snapshot_endpoint(
    snapshot_id: str,
    session: Session = Depends(get_session),
) -> dict[str, bool]:
    """Delete a creation snapshot by ID."""
    deleted = delete_snapshot(session, snapshot_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Snapshot not found")
    return {"deleted": True}
