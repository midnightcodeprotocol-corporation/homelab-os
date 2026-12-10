"""ORM model for optional homelab service integrations."""
from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class IntegrationConfig(Base):
    """Configured external integration with encrypted credentials."""

    __tablename__ = "integration_configs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False, unique=True, index=True)
    adapter_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    base_url: Mapped[str] = mapped_column(String(512), nullable=False)
    verify_ssl: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    timeout_seconds: Mapped[float] = mapped_column(Float, nullable=False, default=5.0)
    cache_ttl_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=20)
    poll_interval_sec: Mapped[int] = mapped_column(Integer, nullable=False, default=30)
    config_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    secrets_encrypted: Mapped[str] = mapped_column(Text, nullable=False, default="")
    last_health_status: Mapped[str] = mapped_column(String(24), nullable=False, default="unknown")
    last_health_message: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    last_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
