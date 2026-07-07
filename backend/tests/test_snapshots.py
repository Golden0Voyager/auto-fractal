import pytest
from database import (
    create_snapshot,
    delete_snapshot,
    init_database,
    list_snapshots,
)


@pytest.fixture
def fresh_db(tmp_path):
    db_path = tmp_path / "test.db"
    init_database(str(db_path))


def test_create_snapshot(fresh_db):
    from database import get_session
    session = next(get_session())
    snapshot = create_snapshot(
        session,
        name="test snapshot",
        family="clifford",
        params={"family": "clifford", "version": "1.0.0"},
    )
    assert snapshot.name == "test snapshot"
    assert snapshot.family == "clifford"
    assert snapshot.timeline is None


def test_create_animation_snapshot(fresh_db):
    from database import get_session
    session = next(get_session())
    snapshot = create_snapshot(
        session,
        name="anim snapshot",
        family="clifford",
        params={"family": "clifford", "version": "1.0.0"},
        timeline={"duration": 5, "fps": 30, "keyframes": []},
    )
    assert snapshot.timeline is not None
    assert snapshot.timeline["duration"] == 5


def test_list_and_delete_snapshot(fresh_db):
    from database import get_session
    session = next(get_session())
    snapshot = create_snapshot(session, name="listed", family="clifford", params={"family": "clifford"})
    snapshots = list_snapshots(session)
    assert len(snapshots) == 1
    assert delete_snapshot(session, snapshot.id) is True
    assert delete_snapshot(session, snapshot.id) is False


def test_migration_from_legacy_presets_is_idempotent(tmp_path):
    """A legacy presets table is migrated to creation_snapshots once and only once."""
    from datetime import UTC, datetime

    from database import _migrate_presets_to_snapshots
    from sqlalchemy import JSON, Boolean, Column, DateTime, MetaData, String, Table, create_engine, inspect
    from sqlalchemy.orm import sessionmaker

    db_path = tmp_path / "legacy.db"
    legacy_engine = create_engine(f"sqlite:///{db_path}")
    metadata = MetaData()
    old_presets = Table(
        "presets",
        metadata,
        Column("id", String, primary_key=True),
        Column("name", String, nullable=False),
        Column("family", String, nullable=False),
        Column("params", JSON, nullable=False),
        Column("timeline", JSON, nullable=True),
        Column("is_animation", Boolean, nullable=False, default=False),
        Column("created_at", DateTime, nullable=True),
    )
    metadata.create_all(legacy_engine)
    legacy_session_factory = sessionmaker(bind=legacy_engine)
    legacy_session = legacy_session_factory()
    legacy_session.execute(
        old_presets.insert().values(
            id="legacy-1",
            name="legacy preset",
            family="clifford",
            params={"family": "clifford", "version": "1.0.0"},
            timeline=None,
            is_animation=False,
            created_at=datetime.now(UTC),
        )
    )
    legacy_session.commit()
    legacy_session.close()
    legacy_engine.dispose()

    init_database(str(db_path))

    from database import _engine, get_session

    session = next(get_session())
    snapshots = list_snapshots(session)
    assert len(snapshots) == 1
    assert snapshots[0].name == "legacy preset"
    assert snapshots[0].family == "clifford"
    assert not inspect(_engine).has_table("presets")

    # A timestamped backup of the database file was created next to the db.
    backup_dir = db_path.parent / ".backup"
    assert backup_dir.exists()
    backups = list(backup_dir.glob(f"{db_path.name}.backup.*"))
    assert len(backups) == 1
    assert backups[0].stat().st_size > 0

    # Running the migration again is a no-op.
    _migrate_presets_to_snapshots(session)
    assert len(list_snapshots(session)) == 1


def test_migration_skips_backup_when_presets_table_is_empty(tmp_path):
    """No backup is created when the legacy presets table exists but is empty."""
    from sqlalchemy import JSON, Boolean, Column, DateTime, MetaData, String, Table, create_engine
    from sqlalchemy.orm import sessionmaker

    db_path = tmp_path / "empty_legacy.db"
    legacy_engine = create_engine(f"sqlite:///{db_path}")
    metadata = MetaData()
    old_presets = Table(
        "presets",
        metadata,
        Column("id", String, primary_key=True),
        Column("name", String, nullable=False),
        Column("family", String, nullable=False),
        Column("params", JSON, nullable=False),
        Column("timeline", JSON, nullable=True),
        Column("is_animation", Boolean, nullable=False, default=False),
        Column("created_at", DateTime, nullable=True),
    )
    metadata.create_all(legacy_engine)
    legacy_engine.dispose()

    init_database(str(db_path))

    backup_dir = db_path.parent / ".backup"
    assert not backup_dir.exists() or not list(backup_dir.glob(f"{db_path.name}.backup.*"))
