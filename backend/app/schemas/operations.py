"""Pydantic schemas for Runbooks and Notifications."""
from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


class RunbookCreate(BaseModel):
    """Create runbook payload."""

    title: str = Field(min_length=1, max_length=200)
    category: str = Field(default="General", min_length=1, max_length=64)
    tags: list[str] = Field(default_factory=list)
    content: str = Field(min_length=1, max_length=200_000)


class RunbookUpdate(BaseModel):
    """Update runbook payload."""

    title: str = Field(min_length=1, max_length=200)
    category: str = Field(default="General", min_length=1, max_length=64)
    tags: list[str] = Field(default_factory=list)
    content: str = Field(min_length=1, max_length=200_000)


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


class NotificationDispatchRequest(BaseModel):
    """Send a notification to enabled channels."""

    title: str = Field(min_length=1, max_length=200)
    message: str = Field(min_length=1, max_length=2000)
    severity: Literal["info", "warning", "critical"] = "info"
