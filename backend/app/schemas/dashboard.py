"""Pydantic schemas for application settings, weather, quick notes, and dashboard."""
import json
from datetime import datetime
from pydantic import BaseModel, Field, field_validator
from typing import Literal

# Mirrors PRESET_LIMITS.maxAggregateBytes in the frontend preset engine.
LAYOUT_MAX_BYTES = 4 * 1024 * 1024


class AppSettingsOut(BaseModel):
    """User-configurable application and dashboard settings."""

    timezone: str = "Asia/Jakarta"
    language: str = "en"
    theme: str = "dark"
    accent_color: str = "#c8f560"
    weather_enabled: bool = False
    weather_provider: str = "open-meteo"
    weather_location: str = ""
    weather_lat: float | None = None
    weather_lon: float | None = None
    show_weather_widget: bool = True
    show_notes_widget: bool = True
    show_shortcuts_widget: bool = True
    tutorial_enabled: bool = True


class AppSettingsUpdate(BaseModel):
    """Partial or full settings update payload."""

    timezone: str | None = Field(default=None, min_length=2, max_length=64)
    language: str | None = Field(default=None, pattern=r"^(en|id)$")
    theme: str | None = Field(default=None, pattern=r"^(dark|light)$")
    accent_color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    weather_enabled: bool | None = None
    weather_provider: str | None = Field(default=None, pattern=r"^(open-meteo)$")
    weather_location: str | None = Field(default=None, max_length=80)
    weather_lat: float | None = Field(default=None, ge=-90.0, le=90.0)
    weather_lon: float | None = Field(default=None, ge=-180.0, le=180.0)
    show_weather_widget: bool | None = None
    show_notes_widget: bool | None = None
    show_shortcuts_widget: bool | None = None
    tutorial_enabled: bool | None = None


class WeatherOut(BaseModel):
    """Weather widget response."""

    enabled: bool
    status: str
    provider: str
    location: str = ""
    temperature_c: float | None = None
    weather_code: int | None = None
    condition: str = ""


class QuickNoteCreate(BaseModel):
    """Create quick note payload."""

    content: str = Field(min_length=1, max_length=500)


class QuickNoteOut(BaseModel):
    """Quick note response."""

    id: int
    author: str
    content: str
    created_at: datetime


class DashboardOverviewOut(BaseModel):
    """Aggregated real dashboard metrics."""

    services_total: int
    services_online: int
    hosts_total: int
    hosts_online: int
    notes_count: int
    users_count: int
    audit_events_count: int


class DashboardPreferencesUpdate(BaseModel):
    background_type: Literal["image", "gradient", "solid"] | None = None
    background_url: str | None = Field(default=None, max_length=512)
    preset_id: str | None = Field(default=None, max_length=32)
    blur_px: int | None = Field(default=None, ge=0, le=32)
    dim_opacity: float | None = Field(default=None, ge=0, le=0.85)
    card_opacity: float | None = Field(default=None, ge=0.1, le=0.85)
    tile_opacity: float | None = Field(default=None, ge=0.04, le=0.4)
    layout: dict = Field(default_factory=dict)

    @field_validator("layout")
    @classmethod
    def validate_layout_size(cls, value: dict) -> dict:
        try:
            encoded = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        except (RecursionError, TypeError, ValueError) as exc:
            raise ValueError("layout must be a JSON object") from exc
        if len(encoded) > LAYOUT_MAX_BYTES:
            raise ValueError(
                f"layout is {len(encoded)} bytes; the limit is {LAYOUT_MAX_BYTES} bytes"
            )
        return value

    @field_validator("background_url")
    @classmethod
    def validate_background_path(cls, value: str | None) -> str | None:
        if value is None or value == "":
            return value
        if not value.startswith("/static/backgrounds/") or ".." in value or "\\" in value:
            raise ValueError("Background URL must reference a local background asset")
        return value


class DashboardPreferencesOut(BaseModel):
    background_type: Literal["image", "gradient", "solid"]
    background_url: str
    preset_id: str
    blur_px: int
    dim_opacity: float
    card_opacity: float
    tile_opacity: float
    recent_backgrounds: list[dict]
    layout: dict


class BackgroundAssetOut(BaseModel):
    id: int
    filename: str
    url_path: str
    source_type: Literal["upload", "url", "preset"]
    original_url: str
    created_at: datetime


class BackgroundFetchRequest(BaseModel):
    url: str = Field(min_length=1, max_length=2048)


class LauncherShortcutCreate(BaseModel):
    title: str = Field(min_length=1, max_length=128)
    url: str = Field(min_length=1, max_length=1024)
    ip_address: str = Field(default="", max_length=128)
    category: str = Field(default="General", min_length=1, max_length=64)
    icon_type: Literal["lucide", "favicon", "upload", "letter"] = "letter"
    icon_value: str = Field(default="", max_length=512)
    is_favorite: bool = True
    sort_order: int = Field(default=0, ge=0)
    open_in_new_tab: bool = True

    @field_validator("url")
    @classmethod
    def validate_shortcut_url(cls, value: str) -> str:
        from urllib.parse import urlsplit
        parsed = urlsplit(value.strip())
        if parsed.scheme.lower() not in {"http", "https", "ssh", "vnc"} or not parsed.netloc:
            raise ValueError("Shortcut URL must use http, https, ssh, or vnc")
        if parsed.username or parsed.password:
            raise ValueError("Shortcut URL must not include credentials")
        return value.strip()


class LauncherShortcutUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=128)
    url: str | None = Field(default=None, min_length=1, max_length=1024)
    ip_address: str | None = Field(default=None, max_length=128)
    category: str | None = Field(default=None, min_length=1, max_length=64)
    icon_type: Literal["lucide", "favicon", "upload", "letter"] | None = None
    icon_value: str | None = Field(default=None, max_length=512)
    is_favorite: bool | None = None
    sort_order: int | None = Field(default=None, ge=0)
    open_in_new_tab: bool | None = None

    @field_validator("url")
    @classmethod
    def validate_optional_shortcut_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return LauncherShortcutCreate(title="Shortcut", url=value).url


class LauncherShortcutOut(LauncherShortcutCreate):
    id: int
    user_id: int
