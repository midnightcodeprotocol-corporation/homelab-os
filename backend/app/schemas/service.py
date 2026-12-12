"""Pydantic schemas for the Service Catalog."""
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, field_validator
from app.security.url_policy import validate_http_url


class ServiceBase(BaseModel):
    """Shared fields for creating/updating a service."""

    name: str = Field(min_length=1, max_length=128)
    description: str = Field(default="", max_length=512)
    url: str = Field(min_length=1, max_length=512)
    ip_address: str = Field(default="", max_length=64)
    group_name: str = Field(default="General", min_length=1, max_length=64)
    icon: str = Field(default="", max_length=128)
    tags: list[str] = Field(default_factory=list)
    is_favorite: bool = False
    is_planned: bool = False
    probe_kind: Literal["none", "http", "tcp"] = "http"
    probe_target: str = Field(default="", max_length=512)
    verify_ssl: bool = True
    metadata: dict[str, str] = Field(default_factory=dict)

    @field_validator("url")
    @classmethod
    def _check_url(cls, v: str) -> str:
        return validate_http_url(v)

    @field_validator("probe_target")
    @classmethod
    def _check_probe_target(cls, v: str) -> str:
        cleaned = v.strip()
        if cleaned.startswith(("http://", "https://")):
            return validate_http_url(cleaned)
        return cleaned


class ServiceCreate(ServiceBase):
    """Create service payload."""


class ServiceUpdate(ServiceBase):
    """Update service payload."""


class ServicePatch(BaseModel):
    """Partial service catalog update."""

    name: str | None = Field(default=None, min_length=1, max_length=128)
    description: str | None = Field(default=None, max_length=512)
    url: str | None = Field(default=None, min_length=1, max_length=512)
    ip_address: str | None = Field(default=None, max_length=64)
    group_name: str | None = Field(default=None, min_length=1, max_length=64)
    icon: str | None = Field(default=None, max_length=128)
    tags: list[str] | None = None
    is_favorite: bool | None = None
    is_planned: bool | None = None
    probe_kind: Literal["none", "http", "tcp"] | None = None
    probe_target: str | None = Field(default=None, max_length=512)
    verify_ssl: bool | None = None
    metadata: dict[str, str] | None = None

    @field_validator("url")
    @classmethod
    def _check_optional_url(cls, value: str | None) -> str | None:
        return validate_http_url(value) if value is not None else None

    @field_validator("probe_target")
    @classmethod
    def _check_optional_probe_target(cls, value: str | None) -> str | None:
        cleaned = value.strip() if value else value
        if cleaned and cleaned.startswith(("http://", "https://")):
            return validate_http_url(cleaned)
        return cleaned


class ServiceOut(BaseModel):
    """Service catalog response item."""

    id: int
    name: str
    description: str
    url: str
    ip_address: str
    group_name: str
    icon: str
    tags: list[str]
    is_favorite: bool
    is_planned: bool
    probe_kind: str
    probe_target: str
    verify_ssl: bool
    metadata: dict[str, str]
    last_status: str
    last_latency_ms: int | None
    last_checked_at: datetime | None


class ServiceImportYamlRequest(BaseModel):
    """Legacy services.yaml import payload."""

    yaml_content: str = Field(min_length=1, max_length=200_000)


class ServiceImportYamlResponse(BaseModel):
    """Result summary of YAML import."""

    imported: int
    skipped: int
    groups: list[str]
