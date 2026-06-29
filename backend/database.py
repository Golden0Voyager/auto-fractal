"""SQLite database layer for parameter presets and render jobs."""

import json
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from config import settings
from sqlalchemy import JSON, Boolean, Column, DateTime, Float, Integer, String, create_engine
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
    timeline = Column(JSON, nullable=True)
    is_animation = Column(Boolean, nullable=False, default=False)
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

    session = _SessionLocal()
    try:
        _seed_default_presets(session)
    finally:
        session.close()


def _seed_default_presets(session: Session) -> None:
    """Seed default presets if the table is empty."""
    if session.query(Preset).count() > 0:
        return

    from models.presets import DEFAULT_PRESETS

    display_names = {
        "classic": "Clifford 经典",
        "coral": "Clifford 珊瑚 (海葵)",
        "neural": "Clifford 神经网络",
        "dejong_classic": "De Jong 经典",
        "dejong_cosmic": "De Jong 宇宙螺旋",
        "svensson_classic": "Svensson 经典",
        "svensson_spidery": "Svensson 丝网触角",
        "botanical_fern": "Clifford 羊齿蕨叶 (植物)",
        "octopus_tentacle": "Svensson 卷曲吸盘 (章鱼)",
        "gumowskimira_classic": "Gumowski-Mira 经典",
        "gumowskimira_biomorph": "Gumowski-Mira 生物拟态",
        "hopalong_classic": "Hopalong 经典",
        "hopalong_nebula": "Hopalong 璀璨星云",
        "ikeda_classic": "Ikeda 经典",
        "ikeda_silk": "Ikeda 丝绸水墨",
        "ifs_barnsley_fern": "IFS 巴恩斯利蕨叶",
        "ifs_sierpinski": "IFS 谢尔宾斯基三角",
        "ifs_dragon": "IFS 龙形曲线",
        "lsystem_koch": "L-System 科赫雪花",
        "lsystem_sierpinski_arrowhead": "L-System 谢尔宾斯基箭头",
        "lsystem_plant": "L-System 分形植物",
        "lsystem_hilbert": "L-System 希尔伯特曲线",
        "lsystem_dragon": "L-System 龙形曲线",
    }

    for key, params in DEFAULT_PRESETS.items():
        name = display_names.get(key, key.title().replace("_", " "))
        preset = Preset(
            name=name,
            family=params.family,
            params=params.model_dump(mode="json"),
            is_animation=False,
        )
        session.add(preset)
    session.commit()


def get_session() -> Session:
    """Yield a database session."""
    if _SessionLocal is None:
        init_database()

    session = _SessionLocal()
    try:
        yield session
    finally:
        session.close()


def create_preset(
    session: Session,
    name: str,
    params: dict[str, Any],
    timeline: dict[str, Any] | None = None,
    is_animation: bool = False,
) -> Preset:
    """Create a new preset."""
    preset = Preset(
        name=name,
        params=params,
        timeline=timeline,
        is_animation=is_animation,
    )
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
