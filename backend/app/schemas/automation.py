"""Pydantic schemas for Automation rules and execution history."""
import json
from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator, model_validator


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

    @field_validator("name")
    @classmethod
    def _name_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Automation name must not be blank")
        return value

    @model_validator(mode="after")
    def _validate_trigger_and_action(self) -> "AutomationRuleCreate":
        if len(json.dumps(self.action_config, separators=(",", ":"), default=str)) > 8_192:
            raise ValueError("Action configuration is too large")
        if self.trigger_type == "webhook" and len(self.webhook_secret.strip()) < 12:
            raise ValueError("Webhook rules require a secret of at least 12 characters")
        if self.trigger_type != "webhook" and self.webhook_secret.strip():
            raise ValueError("Webhook secret is only valid for webhook rules")
        allowed_keys = {
            "probe_services": set(),
            "collect_metrics": set(),
            "send_notification": {"title", "message", "severity"},
            "wake_node": {"node_name"},
        }[self.action_type]
        unknown = set(self.action_config) - allowed_keys
        if unknown:
            raise ValueError("Unsupported action configuration field")
        if self.action_type == "send_notification":
            for key in ("title", "message"):
                if key in self.action_config and not isinstance(self.action_config[key], str):
                    raise ValueError("Notification title and message must be strings")
            title = str(self.action_config.get("title") or "")
            message = str(self.action_config.get("message") or "")
            severity = str(self.action_config.get("severity") or "info")
            if len(title) > 200 or len(message) > 2000 or severity not in {"info", "warning", "critical"}:
                raise ValueError("Invalid notification action configuration")
        if self.action_type == "wake_node":
            node_name = self.action_config.get("node_name")
            if not isinstance(node_name, str) or not node_name.strip() or len(node_name.strip()) > 128:
                raise ValueError("wake_node requires a valid node_name")
        return self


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
