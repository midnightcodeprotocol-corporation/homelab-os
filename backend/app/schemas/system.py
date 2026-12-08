"""Pydantic schemas for system health and metadata."""
from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Health check response."""

    status: str
    database: str
    version: str


class SystemInfoResponse(BaseModel):
    """Non-secret system metadata for the UI."""

    name: str
    version: str
    timezone: str
    database_backend: str
    setup_required: bool
