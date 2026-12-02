"""SQLAlchemy database engine, session factory, and initialization."""
from collections.abc import Generator
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from app.core.config import settings


class Base(DeclarativeBase):
    """Base class for all ORM models."""


def _make_engine(url: str):
    connect_args = {}
    if url.startswith("sqlite"):
        settings.data_dir.mkdir(parents=True, exist_ok=True)
        connect_args = {"check_same_thread": False}
    return create_engine(url, echo=False, future=True, connect_args=connect_args)


engine = _make_engine(settings.resolved_database_url)
SessionLocal = sessionmaker(bind=engine, class_=Session, autocommit=False, autoflush=False)


def get_db() -> Generator[Session, None, None]:
    """Yield a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create database tables if they do not yet exist."""
    import app.models.auth  # noqa: F401
    import app.models.automation  # noqa: F401
    import app.models.dashboard  # noqa: F401
    import app.models.integration  # noqa: F401
    import app.models.monitoring  # noqa: F401
    import app.models.network  # noqa: F401
    import app.models.operations  # noqa: F401
    import app.models.service  # noqa: F401
    import app.models.system  # noqa: F401

    Base.metadata.create_all(bind=engine)
