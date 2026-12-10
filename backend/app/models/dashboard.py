"""ORM model for dashboard quick notes."""
from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class QuickNote(Base):
    """Short operational note displayed on the Home Dashboard."""

    __tablename__ = "quick_notes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    author: Mapped[str] = mapped_column(String(64), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True
    )


class UserPreference(Base):
    """Persisted per-user launcher appearance and layout configuration."""

    __tablename__ = "user_preferences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    background_type: Mapped[str] = mapped_column(String(16), nullable=False, default="gradient")
    background_url: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    preset_id: Mapped[str] = mapped_column(String(32), nullable=False, default="aurora")
    blur_px: Mapped[int] = mapped_column(Integer, nullable=False, default=12)
    dim_opacity: Mapped[float] = mapped_column(Float, nullable=False, default=0.35)
    card_opacity: Mapped[float] = mapped_column(Float, nullable=False, default=0.46)
    tile_opacity: Mapped[float] = mapped_column(Float, nullable=False, default=0.08)
    recent_backgrounds_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    layout_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class BackgroundAsset(Base):
    """Raster image asset uploaded or fetched for a user's launcher background."""

    __tablename__ = "background_assets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    filename: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    url_path: Mapped[str] = mapped_column(String(256), nullable=False)
    source_type: Mapped[str] = mapped_column(String(16), nullable=False)
    original_url: Mapped[str] = mapped_column(String(2048), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True)


class LauncherShortcut(Base):
    """User-managed launcher link, independent of health-checked services."""

    __tablename__ = "launcher_shortcuts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(128), nullable=False)
    url: Mapped[str] = mapped_column(String(1024), nullable=False)
    ip_address: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    category: Mapped[str] = mapped_column(String(64), nullable=False, default="General")
    icon_type: Mapped[str] = mapped_column(String(16), nullable=False, default="letter")
    icon_value: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    is_favorite: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    open_in_new_tab: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
