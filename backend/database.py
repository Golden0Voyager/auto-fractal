"""SQLite database layer for parameter presets and render jobs."""

import json
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from config import settings
from sqlalchemy import JSON, Column, DateTime, String, create_engine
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
    progress = Column(JSON, nullable=True)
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
