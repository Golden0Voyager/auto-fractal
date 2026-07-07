"""SQLite database layer for creation snapshots and render jobs."""

import json
import logging
import shutil
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from config import settings
from sqlalchemy import JSON, Column, DateTime, Float, Integer, MetaData, String, Table, create_engine, inspect
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    """SQLAlchemy declarative base."""

    pass


class CreationSnapshot(Base):
    """User-created snapshot of a fractal composition."""

    __tablename__ = "creation_snapshots"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String, nullable=False)
    family = Column(String, nullable=False)
    params = Column(JSON, nullable=False)
    timeline = Column(JSON, nullable=True)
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


class AnimationJob(Base):
    """Offline animation render job record."""

    __tablename__ = "animation_jobs"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    status = Column(String, nullable=False, default="queued")
    params = Column(JSON, nullable=False)
    output_path = Column(String, nullable=True)
    error_message = Column(String, nullable=True)
    progress = Column(Float, nullable=True, default=0.0)
    current_frame = Column(Integer, nullable=True)
    total_frames = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    updated_at = Column(DateTime, default=lambda: datetime.now(UTC))


def _json_serializer(obj: Any) -> Any:
    """Serialize non-standard JSON types."""
    if isinstance(obj, datetime):
        return obj.isoformat()
    raise TypeError(f"Object of type {type(obj)} is not JSON serializable")


_engine: Any = None
_SessionLocal: Any = None


def _current_db_path() -> Path | None:
    """Return the filesystem path of the current engine, if any."""
    if _engine is None:
        return None
    db_path_str = getattr(_engine.url, "database", None)
    if not db_path_str:
        return None
    return Path(db_path_str)


def init_database(db_path: str | None = None) -> None:
    """Initialize the database engine and tables.

    If the engine is already bound to the requested database path, this
    function is a no-op. Otherwise it disposes the existing engine and
    rebuilds the session factory for the new path.
    """
    global _engine, _SessionLocal

    path = Path(db_path or settings.database_url.replace("sqlite:///", ""))
    path.parent.mkdir(parents=True, exist_ok=True)

    current_path = _current_db_path()
    if current_path is not None and current_path.resolve() == path.resolve():
        return

    if _engine is not None:
        _engine.dispose()

    _engine = create_engine(
        f"sqlite:///{path}",
        json_serializer=lambda obj: json.dumps(obj, default=_json_serializer),
    )
    _SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_engine)
    Base.metadata.create_all(bind=_engine)

    session = _SessionLocal()
    try:
        _migrate_presets_to_snapshots(session)
    finally:
        session.close()


def reset_database() -> None:
    """Dispose the current engine and reset module-level state.

    This helper is intended for tests that need a completely fresh database.
    """
    global _engine, _SessionLocal
    if _engine is not None:
        _engine.dispose()
    _engine = None
    _SessionLocal = None


def _backup_database(session: Session) -> Path | None:
    """Back up the SQLite database file before a destructive migration.

    Returns the path to the backup file, or ``None`` if the database path
    could not be determined or the file does not exist.
    """
    bind = session.bind
    engine: Engine | None
    if isinstance(bind, Engine):
        engine = bind
    elif isinstance(bind, Connection):
        engine = bind.engine
    else:
        logging.warning(
            "Cannot back up database: session.bind is not an Engine or Connection (got %r)",
            bind,
        )
        return None

    db_path_str = getattr(engine.url, "database", None)
    if not db_path_str:
        return None

    db_path = Path(db_path_str)
    if not db_path.exists():
        return None

    backup_dir = db_path.parent / ".backup"
    backup_dir.mkdir(parents=True, exist_ok=True)

    timestamp = datetime.now().strftime("%Y%m%dT%H%M%S")
    backup_name = f"{db_path.name}.backup.{timestamp}"
    backup_path = backup_dir / backup_name

    # Avoid overwriting an existing backup created in the same second.
    counter = 1
    original_backup_path = backup_path
    while backup_path.exists():
        backup_path = original_backup_path.parent / f"{original_backup_path.name}_{counter}"
        counter += 1

    shutil.copy2(db_path, backup_path)
    return backup_path


def _migrate_presets_to_snapshots(session: Session) -> None:
    """Migrate legacy presets table to creation_snapshots if it exists.

    A timestamped backup of the SQLite file is created in a ``.backup``
    directory next to the database file before the legacy table is dropped.

    If ``creation_snapshots`` already contains data, the legacy table is
    dropped without re-inserting, keeping the migration idempotent.
    """
    if _engine is None or not inspect(_engine).has_table("presets"):
        return

    if session.query(CreationSnapshot).count() > 0:
        # Snapshots already exist; drop the legacy table and exit.
        metadata = MetaData()
        old_presets = Table("presets", metadata, autoload_with=_engine)
        old_presets.drop(_engine)
        return

    metadata = MetaData()
    old_presets = Table("presets", metadata, autoload_with=_engine)
    rows = session.execute(old_presets.select()).mappings().all()
    if not rows:
        # Nothing to migrate; drop the empty legacy table.
        old_presets.drop(_engine)
        return

    _backup_database(session)

    for old in rows:
        snapshot = CreationSnapshot(
            name=old["name"],
            family=old["family"],
            params=old["params"],
            timeline=old["timeline"],
        )
        session.add(snapshot)
    session.commit()
    old_presets.drop(_engine)


def get_session() -> Session:
    """Yield a database session."""
    if _SessionLocal is None:
        init_database()

    session = _SessionLocal()
    try:
        yield session
    finally:
        session.close()


def create_snapshot(
    session: Session,
    name: str,
    family: str,
    params: dict[str, Any],
    timeline: dict[str, Any] | None = None,
) -> CreationSnapshot:
    """Create a new creation snapshot."""
    snapshot = CreationSnapshot(
        name=name,
        family=family,
        params=params,
        timeline=timeline,
    )
    session.add(snapshot)
    session.commit()
    session.refresh(snapshot)
    return snapshot


def get_snapshot_by_id(session: Session, snapshot_id: str) -> CreationSnapshot | None:
    """Retrieve a snapshot by ID."""
    return session.query(CreationSnapshot).filter(CreationSnapshot.id == snapshot_id).first()


def list_snapshots(session: Session) -> list[CreationSnapshot]:
    """List all snapshots ordered by creation time descending."""
    return session.query(CreationSnapshot).order_by(CreationSnapshot.created_at.desc()).all()


def delete_snapshot(session: Session, snapshot_id: str) -> bool:
    """Delete a snapshot by ID."""
    snapshot = get_snapshot_by_id(session, snapshot_id)
    if snapshot is None:
        return False
    session.delete(snapshot)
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


def list_pending_render_jobs(session: Session) -> list[RenderJob]:
    """List only non-terminal render jobs (queued, running, failed).

    Excludes done and cancelled jobs to avoid loading the entire job history
    into memory during startup recovery.
    """
    return (
        session.query(RenderJob)
        .filter(RenderJob.status.in_(["queued", "running", "failed"]))
        .order_by(RenderJob.created_at.desc())
        .all()
    )


def create_animation_job(
    session: Session,
    params: dict[str, Any],
    total_frames: int,
) -> AnimationJob:
    """Create a new animation render job record."""
    job = AnimationJob(
        status="queued",
        params=params,
        progress=0.0,
        current_frame=0,
        total_frames=total_frames,
    )
    session.add(job)
    session.commit()
    session.refresh(job)
    return job


def get_animation_job(session: Session, job_id: str) -> AnimationJob | None:
    """Retrieve an animation job by ID."""
    return session.query(AnimationJob).filter(AnimationJob.id == job_id).first()


def update_animation_job(
    session: Session,
    job_id: str,
    status: str | None = None,
    output_path: str | None = None,
    error_message: str | None = None,
    progress: float | None = None,
    current_frame: int | None = None,
) -> AnimationJob | None:
    """Update an animation job's mutable fields and refresh updated_at."""
    job = get_animation_job(session, job_id)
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
    if current_frame is not None:
        job.current_frame = current_frame
    job.updated_at = datetime.now(UTC)

    session.commit()
    session.refresh(job)
    return job


def delete_animation_job(session: Session, job_id: str) -> bool:
    """Delete an animation job by ID."""
    job = get_animation_job(session, job_id)
    if job is None:
        return False
    session.delete(job)
    session.commit()
    return True


def list_animation_jobs(session: Session) -> list[AnimationJob]:
    """List all animation jobs ordered by creation time descending."""
    return session.query(AnimationJob).order_by(AnimationJob.created_at.desc()).all()


def list_pending_animation_jobs(session: Session) -> list[AnimationJob]:
    """List only non-terminal animation jobs (queued, running, failed).

    Excludes done and cancelled jobs to avoid loading the entire job history
    into memory during startup recovery.
    """
    return (
        session.query(AnimationJob)
        .filter(AnimationJob.status.in_(["queued", "running", "failed"]))
        .order_by(AnimationJob.created_at.desc())
        .all()
    )
