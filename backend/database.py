"""SQLite database layer for parameter presets and render jobs."""

import json
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from config import settings
from sqlalchemy import Float, JSON, Column, DateTime, String, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    """SQLAlchemy declarative base."""
    pass


class Preset(Base):
    """Stored parameter preset."""

    __tablename__ = "presets"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String, nullable=False)
    family = Column(String, nullable=False, default="clifford")
    params = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))


class RenderJob(Base):
    """Offline render job record."""

    __tablename__ = "render_jobs"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    status = Column(String, nullable=False, default="queued")
    params = Column(JSON, nullable=False)
    output_path = Column(String, nullable=True)
    error_message = Column(String, nullable=True)
    progress = Column(Float, nullable=True, default=0.0)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    updated_at = Column(DateTime, default=lambda: datetime.now(UTC))


def _json_serializer(obj: Any) -> Any:
    """Serialize non-standard JSON types."""
    if isinstance(obj, datetime):
        return obj.isoformat()
    raise TypeError(f"Object of type {type(obj)} is not JSON serializable")


_engine: Any = None
_SessionLocal: Any = None


def init_database(db_path: str | None = None) -> None:
    """Initialize the database engine and tables."""
    global _engine, _SessionLocal

    path = Path(db_path or settings.database_url.replace("sqlite:///", ""))
    path.parent.mkdir(parents=True, exist_ok=True)

    _engine = create_engine(
        f"sqlite:///{path}",
        json_serializer=lambda obj: json.dumps(obj, default=_json_serializer),
    )
    _SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_engine)
    Base.metadata.create_all(bind=_engine)


def get_session() -> Session:
    """Yield a database session."""
    if _SessionLocal is None:
        init_database()

    session = _SessionLocal()
    try:
        yield session
    finally:
        session.close()


def create_preset(session: Session, name: str, params: dict[str, Any]) -> Preset:
    """Create a new preset."""
    preset = Preset(name=name, params=params)
    session.add(preset)
    session.commit()
    session.refresh(preset)
    return preset


def get_preset_by_id(session: Session, preset_id: str) -> Preset | None:
    """Retrieve a preset by ID."""
    return session.query(Preset).filter(Preset.id == preset_id).first()


def list_presets(session: Session) -> list[Preset]:
    """List all presets ordered by creation time."""
    return session.query(Preset).order_by(Preset.created_at.desc()).all()


def delete_preset(session: Session, preset_id: str) -> bool:
    """Delete a preset by ID."""
    preset = get_preset_by_id(session, preset_id)
    if preset is None:
        return False
    session.delete(preset)
    session.commit()
    return True


def create_render_job(session: Session, params: dict[str, Any]) -> RenderJob:
    """Create a new render job record."""
    job = RenderJob(status="queued", params=params, progress=0.0)
    session.add(job)
    session.commit()
    session.refresh(job)
    return job


def get_render_job(session: Session, job_id: str) -> RenderJob | None:
    """Retrieve a render job by ID."""
    return session.query(RenderJob).filter(RenderJob.id == job_id).first()


def update_render_job(
    session: Session,
    job_id: str,
    status: str | None = None,
    output_path: str | None = None,
    error_message: str | None = None,
    progress: float | None = None,
) -> RenderJob | None:
    """Update a render job's mutable fields and refresh updated_at."""
    job = get_render_job(session, job_id)
    if job is None:
        return None

    if status is not None:
        job.status = status
    if output_path is not None:
        job.output_path = output_path
    if error_message is not None:
        job.error_message = error_message
    if progress is not None:
        job.progress = progress
    job.updated_at = datetime.now(UTC)

    session.commit()
    session.refresh(job)
    return job


def delete_render_job(session: Session, job_id: str) -> bool:
    """Delete a render job by ID."""
    job = get_render_job(session, job_id)
    if job is None:
        return False
    session.delete(job)
    session.commit()
    return True


def list_render_jobs(session: Session) -> list[RenderJob]:
    """List all render jobs ordered by creation time descending."""
    return session.query(RenderJob).order_by(RenderJob.created_at.desc()).all()
