"""Pydantic schemas for application settings, weather, quick notes, and dashboard."""
from datetime import datetime
from pydantic import BaseModel, Field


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
