"""Pydantic schemas for Runbooks and Notifications."""
from datetime import datetime
from typing import Any, Literal
import re
from pydantic import BaseModel, Field, field_validator, model_validator
from app.security.url_policy import validate_http_url


class RunbookCreate(BaseModel):
    """Create runbook payload."""

    title: str = Field(min_length=1, max_length=200)
    category: str = Field(default="General", min_length=1, max_length=64)
    tags: list[str] = Field(default_factory=list)
    content: str = Field(min_length=1, max_length=200_000)

    @field_validator("title", "category", "content")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Value must not be blank")
        return value


class RunbookUpdate(BaseModel):
    """Update runbook payload."""

    title: str = Field(min_length=1, max_length=200)
    category: str = Field(default="General", min_length=1, max_length=64)
    tags: list[str] = Field(default_factory=list)
    content: str = Field(min_length=1, max_length=200_000)

    @field_validator("title", "category", "content")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Value must not be blank")
        return value


class ChecklistToggleRequest(BaseModel):
    """Toggle a Markdown task list checkbox."""

    index: int = Field(ge=0)
    checked: bool


class RunbookPreviewRequest(BaseModel):
    """Render Markdown to sanitized HTML."""

    content: str = Field(max_length=200_000)


class RunbookRevisionOut(BaseModel):
    """Historical runbook revision."""

    id: int
    edited_by: str
    content: str
    created_at: datetime


class RunbookOut(BaseModel):
    """Runbook response."""

    id: int
    slug: str
    title: str
    category: str
    tags: list[str]
    content: str
    html: str
    tasks_total: int
    tasks_done: int
    author: str
    updated_at: datetime


class NotificationChannelCreate(BaseModel):
    """Create notification channel payload."""

    name: str = Field(min_length=1, max_length=128)
    provider: Literal["gotify", "telegram", "web"]
    enabled: bool = True
    config: dict[str, Any] = Field(default_factory=dict)
    secrets: dict[str, str] = Field(default_factory=dict)

    @field_validator("name")
    @classmethod
    def _channel_name_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Channel name must not be blank")
        return value

    @model_validator(mode="after")
    def _validate_provider_config(self) -> "NotificationChannelCreate":
        if any(len(str(key)) > 64 or len(str(value)) > 2048 for key, value in self.config.items()):
            raise ValueError("Notification configuration values are too long")
        if any(len(str(key)) > 64 or len(value) > 512 for key, value in self.secrets.items()):
            raise ValueError("Notification secret values are too long")
        if self.provider == "gotify":
            url = str(self.config.get("url") or "").strip()
            if not url:
                raise ValueError("Gotify URL is required")
            validate_http_url(url)
            if not str(self.secrets.get("app_token") or "").strip():
                raise ValueError("Gotify app_token is required")
        elif self.provider == "telegram":
            token = str(self.secrets.get("bot_token") or "").strip()
            chat_id = str(self.config.get("chat_id") or "").strip()
            if not re.fullmatch(r"\d+:[A-Za-z0-9_-]+", token):
                raise ValueError("Telegram bot_token format is invalid")
            if not re.fullmatch(r"[-A-Za-z0-9_:@.]{1,128}", chat_id):
                raise ValueError("Telegram chat_id format is invalid")
        return self


class NotificationDispatchRequest(BaseModel):
    """Send a notification to enabled channels."""

    title: str = Field(min_length=1, max_length=200)
    message: str = Field(min_length=1, max_length=2000)
    severity: Literal["info", "warning", "critical"] = "info"
