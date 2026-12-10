"""Schemas for personal planner tasks and focus sessions."""
from datetime import date, datetime
from typing import Literal
from pydantic import BaseModel, Field, field_validator

TASK_STATUS = Literal["todo", "doing", "done"]
TASK_PRIORITY = Literal["low", "medium", "high"]


def _clean_title(value: str) -> str:
    cleaned = " ".join(value.split())
    if not cleaned:
        raise ValueError("Task title must not be empty")
    return cleaned


class PlannerTaskCreate(BaseModel):
    """Create a personal planner task."""

    title: str = Field(min_length=1, max_length=200)
    notes: str = Field(default="", max_length=2000)
    status: TASK_STATUS = "todo"
    priority: TASK_PRIORITY = "medium"
    due_date: date | None = None
    sort_order: int = Field(default=0, ge=-10_000, le=10_000)

    @field_validator("title")
    @classmethod
    def _title(cls, value: str) -> str:
        return _clean_title(value)

    @field_validator("notes")
    @classmethod
    def _notes(cls, value: str) -> str:
        return value.strip()


class PlannerTaskUpdate(BaseModel):
    """Partially update a personal planner task."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    notes: str | None = Field(default=None, max_length=2000)
    status: TASK_STATUS | None = None
    priority: TASK_PRIORITY | None = None
    due_date: date | None = None
    sort_order: int | None = Field(default=None, ge=-10_000, le=10_000)

    @field_validator("title")
    @classmethod
    def _title(cls, value: str | None) -> str | None:
        return None if value is None else _clean_title(value)

    @field_validator("notes")
    @classmethod
    def _notes(cls, value: str | None) -> str | None:
        return None if value is None else value.strip()


class PlannerTaskOut(BaseModel):
    """Serialized planner task."""

    id: int
    title: str
    notes: str
    status: TASK_STATUS
    priority: TASK_PRIORITY
    due_date: date | None
    sort_order: int
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class FocusSessionCreate(BaseModel):
    """Log a completed focus interval."""

    minutes: int = Field(default=25, ge=1, le=600)


class FocusSessionOut(BaseModel):
    """Serialized focus session."""

    id: int
    minutes: int
    created_at: datetime

    model_config = {"from_attributes": True}
