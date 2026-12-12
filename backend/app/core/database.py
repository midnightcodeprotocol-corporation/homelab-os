"""SQLAlchemy database engine, session factory, and initialization."""
from collections.abc import Generator
from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from app.core.config import settings


class Base(DeclarativeBase):
    """Base class for all ORM models."""


def _make_engine(url: str):
    connect_args = {}
    is_sqlite = url.startswith("sqlite")
    if is_sqlite:
        settings.data_dir.mkdir(parents=True, exist_ok=True)
        connect_args = {"check_same_thread": False, "timeout": 15}
    eng = create_engine(url, echo=False, future=True, connect_args=connect_args)
    if is_sqlite:

        @event.listens_for(eng, "connect")
        def _set_sqlite_pragmas(dbapi_conn, _conn_record):
            cursor = dbapi_conn.cursor()
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA busy_timeout=5000")
            cursor.close()

    return eng


engine = _make_engine(settings.resolved_database_url)
SessionLocal = sessionmaker(bind=engine, class_=Session, autocommit=False, autoflush=False)


def get_db() -> Generator[Session, None, None]:
    """Yield a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db(bind_engine=None) -> None:
    """Create tables and run safe, additive, idempotent schema upgrades."""
    import app.models.auth  # noqa: F401
    import app.models.automation  # noqa: F401
    import app.models.dashboard  # noqa: F401
    import app.models.integration  # noqa: F401
    import app.models.monitoring  # noqa: F401
    import app.models.network  # noqa: F401
    import app.models.operations  # noqa: F401
    import app.models.planner  # noqa: F401
    import app.models.service  # noqa: F401
    import app.models.system  # noqa: F401

    target_engine = bind_engine or engine
    Base.metadata.create_all(bind=target_engine)
    _apply_additive_migrations(target_engine)


def _apply_additive_migrations(target_engine=None) -> None:
    """Add newly introduced nullable/defaulted columns without touching user data."""
    target_engine = target_engine or engine
    inspector = inspect(target_engine)
    columns = {table: {col["name"] for col in inspector.get_columns(table)} for table in inspector.get_table_names()}
    additions = {
        "integration_configs": {
            "poll_interval_sec": "INTEGER NOT NULL DEFAULT 30",
            "last_health_status": "VARCHAR(24) NOT NULL DEFAULT 'unknown'",
            "last_health_message": "VARCHAR(512) NOT NULL DEFAULT ''",
            "last_checked_at": "DATETIME",
            "created_at": "DATETIME",
            "updated_at": "DATETIME",
        },
        "network_devices": {
            "links_json": "TEXT NOT NULL DEFAULT '[]'",
        },
        "metric_samples": {
            "temp_sensors_json": "TEXT NOT NULL DEFAULT '[]'",
        },
    }
    with target_engine.begin() as connection:
        connection.execute(
            text(
                "CREATE TABLE IF NOT EXISTS schema_migrations "
                "(version VARCHAR(64) PRIMARY KEY, applied_at TIMESTAMP NOT NULL)"
            )
        )
        for table, fields in additions.items():
            if table not in columns:
                continue
            for name, ddl in fields.items():
                if name not in columns[table]:
                    connection.execute(text(f'ALTER TABLE "{table}" ADD COLUMN "{name}" {ddl}'))
        connection.execute(
            text(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (:version, CURRENT_TIMESTAMP) "
                "ON CONFLICT (version) DO NOTHING"
            ),
            {"version": "phase1-additive-schema"},
        )
