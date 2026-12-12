"""Pydantic schemas for Admin Panel (users, backups, diagnostics)."""
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class AdminUserCreate(BaseModel):
    """Create user payload."""

    username: str = Field(min_length=3, max_length=32, pattern=r"^[A-Za-z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)
    role: Literal["owner", "admin", "operator", "viewer"] = "viewer"


class AdminUserUpdate(BaseModel):
    """Update user role, active state, or reset the password."""

    role: Literal["owner", "admin", "operator", "viewer"] | None = None
    is_active: bool | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)


class AdminUserOut(BaseModel):
    """Sanitized user list entry."""

    id: int
    username: str
    role: str
    is_active: bool
    created_at: datetime
    last_login_at: datetime | None


class BackupRestoreRequest(BaseModel):
    """Restore from a saved backup filename."""

    filename: str = Field(min_length=1, max_length=256)
