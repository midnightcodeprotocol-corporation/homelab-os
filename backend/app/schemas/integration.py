"""Pydantic schemas for integrations and native widgets."""
from datetime import datetime
from typing import Any
from pydantic import BaseModel, Field, field_validator
from app.security.url_policy import validate_http_url


class AdapterDescriptor(BaseModel):
    """Metadata and capability declaration for an integration adapter."""

    adapter_type: str
    display_name: str
    category: str
    capabilities: list[str]
    config_fields: list[str]
    secret_fields: list[str]


class IntegrationCreate(BaseModel):
    """Create integration payload."""

    name: str = Field(min_length=1, max_length=128)
    adapter_type: str = Field(min_length=1, max_length=64)
    enabled: bool = True
    base_url: str = Field(min_length=1, max_length=512)
    verify_ssl: bool = True
    timeout_seconds: float = Field(default=5.0, ge=1.0, le=30.0)
    cache_ttl_seconds: int = Field(default=20, ge=5, le=3600)
    poll_interval_sec: int = Field(default=30, ge=4, le=3600)
    config: dict[str, Any] = Field(default_factory=dict)
    secrets: dict[str, str | None] = Field(default_factory=dict)

    @field_validator("base_url")
    @classmethod
    def _check_url(cls, v: str) -> str:
        return validate_http_url(v)


class IntegrationUpdate(BaseModel):
    """Update integration payload (empty secret values preserve existing encrypted values)."""

    name: str = Field(min_length=1, max_length=128)
    enabled: bool = True
    base_url: str = Field(min_length=1, max_length=512)
    verify_ssl: bool = True
    timeout_seconds: float = Field(default=5.0, ge=1.0, le=30.0)
    cache_ttl_seconds: int = Field(default=20, ge=5, le=3600)
    poll_interval_sec: int = Field(default=30, ge=4, le=3600)
    config: dict[str, Any] = Field(default_factory=dict)
    secrets: dict[str, str] = Field(default_factory=dict)

    @field_validator("base_url")
    @classmethod
    def _check_url(cls, v: str) -> str:
        return validate_http_url(v)


class IntegrationPatch(BaseModel):
    """Partial integration update; blank and masked secrets mean preserve existing."""

    name: str | None = Field(default=None, min_length=1, max_length=128)
    adapter_type: str | None = Field(default=None, min_length=1, max_length=64)
    type: str | None = Field(default=None, min_length=1, max_length=64)
    base_url: str | None = Field(default=None, min_length=1, max_length=512)
    verify_ssl: bool | None = None
    poll_interval_sec: int | None = Field(default=None, ge=4, le=3600)
    timeout_seconds: float | None = Field(default=None, ge=1.0, le=30.0)
    cache_ttl_seconds: int | None = Field(default=None, ge=5, le=3600)
    enabled: bool | None = None
    config: dict[str, Any] | None = None
    secrets: dict[str, str | None] | None = None
    username: str | None = None
    password: str | None = None
    api_token: str | None = None
    api_key: str | None = None

    @field_validator("base_url")
    @classmethod
    def _check_optional_url(cls, value: str | None) -> str | None:
        return validate_http_url(value) if value is not None else None


class IntegrationOut(BaseModel):
    """Sanitized integration response (never exposes decrypted secrets)."""

    id: int
    name: str
    adapter_type: str
    enabled: bool
    base_url: str
    verify_ssl: bool
    timeout_seconds: float
    cache_ttl_seconds: int
    poll_interval_sec: int = 30
    config: dict[str, Any]
    secret_keys_set: list[str]
    last_health_status: str
    last_health_message: str
    last_checked_at: datetime | None


class IntegrationHealthOut(BaseModel):
    """Result of an integration health check."""

    id: int
    name: str
    status: str
    message: str


class WidgetMetric(BaseModel):
    """Single key-value metric rendered by a widget."""

    label: str
    value: str


class WidgetResult(BaseModel):
    """Standardized widget response for one integration."""

    integration_id: int
    name: str
    adapter_type: str
    status: str
    error: str = ""
    metrics: list[WidgetMetric] = Field(default_factory=list)
    cached: bool = False
