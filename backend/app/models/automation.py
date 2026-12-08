"""ORM models for safe allowlisted automation rules and execution history."""
from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


class AutomationRule(Base):
    """Configured automation workflow using allowlisted triggers and actions."""

    __tablename__ = "automation_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(96), unique=True, nullable=False, index=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    trigger_type: Mapped[str] = mapped_column(String(32), nullable=False)  # manual | schedule | webhook
    interval_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    action_type: Mapped[str] = mapped_column(String(32), nullable=False)  # probe_services | collect_metrics | send_notification | wake_node
    action_config_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    runbook_slug: Mapped[str] = mapped_column(String(96), nullable=False, default="")
    webhook_secret_hash: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    executions: Mapped[list["AutomationExecution"]] = relationship(
        back_populates="rule", cascade="all, delete-orphan"
    )


class AutomationExecution(Base):
    """Audit record of an automation rule execution."""

    __tablename__ = "automation_executions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    rule_id: Mapped[int] = mapped_column(
        ForeignKey("automation_rules.id", ondelete="CASCADE"), nullable=False, index=True
    )
    rule_name: Mapped[str] = mapped_column(String(128), nullable=False)
    trigger_source: Mapped[str] = mapped_column(String(32), nullable=False)
    actor: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="success")
    detail: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    executed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True
    )

    rule: Mapped[AutomationRule] = relationship(back_populates="executions")
