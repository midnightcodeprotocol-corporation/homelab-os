"""Pydantic schemas for authentication, setup wizard, and audit logs."""
from datetime import datetime
from pydantic import BaseModel, Field


class SetupRequest(BaseModel):
    """First Boot Wizard initialization payload."""

    setup_token: str = Field(min_length=6, max_length=256)
    username: str = Field(min_length=3, max_length=32, pattern=r"^[A-Za-z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)
    timezone: str = Field(default="Asia/Jakarta", min_length=2, max_length=64)
    language: str = Field(default="en", min_length=2, max_length=16)
    first_time_user: bool = True
    restore_backup_filename: str | None = Field(default=None, max_length=256)
    tutorial_enabled: bool = True


class LoginRequest(BaseModel):
    """User login payload."""

    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class UserProfile(BaseModel):
    """Authenticated user profile and CSRF token."""

    id: int
    username: str
    role: str
    csrf_token: str


class AuditLogEntry(BaseModel):
    """Audit log item."""

    id: int
    actor: str
    action: str
    target: str
    status: str
    detail: str
    created_at: datetime
