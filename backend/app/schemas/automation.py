"""Pydantic schemas for Automation rules and execution history."""
from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


class AutomationRuleCreate(BaseModel):
    """Create an allowlisted automation rule."""

    name: str = Field(min_length=1, max_length=128)
    enabled: bool = True
    trigger_type: Literal["manual", "schedule", "webhook"]
    interval_minutes: int = Field(default=60, ge=1, le=10080)
    action_type: Literal["probe_services", "collect_metrics", "send_notification", "wake_node"]
    action_config: dict[str, Any] = Field(default_factory=dict)
    runbook_slug: str = Field(default="", max_length=96)
    webhook_secret: str = Field(default="", max_length=256)


class AutomationRuleOut(BaseModel):
    """Sanitized automation rule response."""

    id: int
    name: str
    slug: str
    enabled: bool
    trigger_type: str
    interval_minutes: int
    action_type: str
    action_config: dict[str, Any]
    runbook_slug: str
    has_webhook_secret: bool
    last_run_at: datetime | None
    created_at: datetime


class AutomationExecutionOut(BaseModel):
    """Automation execution history item."""

    id: int
    rule_id: int
    rule_name: str
    trigger_source: str
    actor: str
    status: str
    detail: str
    executed_at: datetime
