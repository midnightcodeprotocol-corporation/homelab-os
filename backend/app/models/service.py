"""ORM model for the centralized Service Catalog."""
from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class ServiceItem(Base):
    """Managed homelab service entry in the catalog."""

    __tablename__ = "service_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    description: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    url: Mapped[str] = mapped_column(String(512), nullable=False)
    ip_address: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    group_name: Mapped[str] = mapped_column(String(64), nullable=False, default="General", index=True)
    icon: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    tags_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    is_favorite: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_planned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    probe_kind: Mapped[str] = mapped_column(String(16), nullable=False, default="http")
    probe_target: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    verify_ssl: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    metadata_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    last_status: Mapped[str] = mapped_column(String(16), nullable=False, default="unknown")
    last_latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    last_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
