"""Automation rules, webhook triggers, and execution history API endpoints."""
import hmac
import json
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.auth import User
from app.models.automation import AutomationExecution, AutomationRule
from app.models.operations import Runbook
from app.schemas.automation import (
    AutomationExecutionOut,
    AutomationRuleCreate,
    AutomationRuleOut,
)
from app.security.crypto import hash_token
from app.security.deps import get_current_user, require_roles
from app.services.audit import record_audit
from app.services.automation import execute_rule, to_rule_out
from app.services.runbooks import slugify_title
from app.security.rate_limit import RateLimiter

router = APIRouter(tags=["automation"])
webhook_rate_limiter = RateLimiter(max_attempts=30, window_seconds=60, max_keys=4096)


@router.get("/automation/rules", response_model=list[AutomationRuleOut])
def list_rules(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AutomationRuleOut]:
    """List configured automation rules."""
    rows = db.execute(select(AutomationRule).order_by(AutomationRule.id)).scalars().all()
    return [to_rule_out(r) for r in rows]


@router.post("/automation/rules", response_model=AutomationRuleOut, status_code=status.HTTP_201_CREATED)
def create_rule(
    payload: AutomationRuleCreate,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> AutomationRuleOut:
    """Create a new allowlisted automation rule."""
    if payload.trigger_type == "webhook" and not payload.webhook_secret.strip():
        raise HTTPException(status_code=422, detail="Webhook secret is required")
    if payload.trigger_type != "webhook" and payload.webhook_secret.strip():
        raise HTTPException(status_code=422, detail="Webhook secret is only valid for webhook rules")
    if payload.runbook_slug.strip():
        runbook = db.execute(select(Runbook).where(Runbook.slug == payload.runbook_slug.strip())).scalar_one_or_none()
        if runbook is None:
            raise HTTPException(status_code=422, detail="Referenced runbook not found")
    if db.execute(select(AutomationRule).where(AutomationRule.name == payload.name.strip())).scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Automation rule name already exists")

    base = slugify_title(payload.name)
    slug = base
    idx = 2
    while db.execute(select(AutomationRule).where(AutomationRule.slug == slug)).scalar_one_or_none() is not None:
        slug = f"{base}-{idx}"
        idx += 1

    rule = AutomationRule(
        name=payload.name.strip(),
        slug=slug,
        enabled=payload.enabled,
        trigger_type=payload.trigger_type,
        interval_minutes=payload.interval_minutes,
        action_type=payload.action_type,
        action_config_json=json.dumps(payload.action_config),
        runbook_slug=payload.runbook_slug.strip(),
        webhook_secret_hash=hash_token(payload.webhook_secret.strip()) if payload.webhook_secret.strip() else "",
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)
    record_audit(db, actor=user.username, action="automation.rule_create", target=rule.slug)
    return to_rule_out(rule)


@router.patch("/automation/rules/{rule_id}/toggle", response_model=AutomationRuleOut)
def toggle_rule(
    rule_id: int,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> AutomationRuleOut:
    """Enable or disable an automation rule."""
    rule = db.execute(select(AutomationRule).where(AutomationRule.id == rule_id)).scalar_one_or_none()
    if rule is None:
        raise HTTPException(status_code=404, detail="Rule not found")
    rule.enabled = not rule.enabled
    db.commit()
    db.refresh(rule)
    record_audit(db, actor=user.username, action="automation.rule_toggle", target=rule.slug)
    return to_rule_out(rule)


@router.delete("/automation/rules/{rule_id}")
def delete_rule(
    rule_id: int,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Delete an automation rule."""
    rule = db.execute(select(AutomationRule).where(AutomationRule.id == rule_id)).scalar_one_or_none()
    if rule is None:
        raise HTTPException(status_code=404, detail="Rule not found")
    slug = rule.slug
    db.delete(rule)
    db.commit()
    record_audit(db, actor=user.username, action="automation.rule_delete", target=slug)
    return {"ok": True}


@router.post("/automation/rules/{rule_id}/run", response_model=AutomationExecutionOut)
def run_rule_manually(
    rule_id: int,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> AutomationExecutionOut:
    """Execute an automation rule manually."""
    rule = db.execute(select(AutomationRule).where(AutomationRule.id == rule_id)).scalar_one_or_none()
    if rule is None:
        raise HTTPException(status_code=404, detail="Rule not found")
    if not rule.enabled:
        raise HTTPException(status_code=400, detail="Rule is disabled")

    ev = execute_rule(db, rule, trigger_source="manual", actor=user.username)
    record_audit(db, actor=user.username, action="automation.run", target=rule.slug, status=ev.status)
    return AutomationExecutionOut(
        id=ev.id,
        rule_id=ev.rule_id,
        rule_name=ev.rule_name,
        trigger_source=ev.trigger_source,
        actor=ev.actor,
        status=ev.status,
        detail=ev.detail,
        executed_at=ev.executed_at,
    )


@router.post("/automation/webhook/{slug}", response_model=AutomationExecutionOut)
def trigger_webhook(
    slug: str,
    x_webhook_secret: str | None = Header(default=None, alias="X-Webhook-Secret"),
    db: Session = Depends(get_db),
) -> AutomationExecutionOut:
    """Trigger a webhook-enabled automation rule using X-Webhook-Secret."""
    # Look up the rule before selecting the limiter key. Valid rules are
    # limited per rule, not per source address, so rotating proxy addresses
    # cannot bypass the replay/request-flood limit. All unknown/disabled slugs
    # share one bounded bucket and cannot create an unbounded key spray.
    rule = db.execute(select(AutomationRule).where(AutomationRule.slug == slug)).scalar_one_or_none()
    rate_key = f"rule:{rule.id}" if rule and rule.trigger_type == "webhook" and rule.enabled else "unknown"
    if webhook_rate_limiter.is_limited(rate_key):
        raise HTTPException(status_code=429, detail="Webhook rate limit exceeded")
    # Count all attempts, including valid ones, to prevent replay floods.
    webhook_rate_limiter.record_failure(rate_key)
    if rule is None or rule.trigger_type != "webhook" or not rule.enabled:
        raise HTTPException(status_code=404, detail="Enabled webhook rule not found")
    if not rule.webhook_secret_hash or not x_webhook_secret:
        raise HTTPException(status_code=401, detail="Webhook secret required")
    if not hmac.compare_digest(hash_token(x_webhook_secret.strip()), rule.webhook_secret_hash):
        raise HTTPException(status_code=401, detail="Invalid webhook secret")

    ev = execute_rule(db, rule, trigger_source="webhook", actor="webhook")
    record_audit(db, actor="webhook", action="automation.webhook", target=rule.slug, status=ev.status)
    return AutomationExecutionOut(
        id=ev.id,
        rule_id=ev.rule_id,
        rule_name=ev.rule_name,
        trigger_source=ev.trigger_source,
        actor=ev.actor,
        status=ev.status,
        detail=ev.detail,
        executed_at=ev.executed_at,
    )


@router.get("/automation/executions", response_model=list[AutomationExecutionOut])
def list_executions(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AutomationExecutionOut]:
    """List recent automation execution history."""
    rows = (
        db.execute(select(AutomationExecution).order_by(desc(AutomationExecution.id)).limit(50))
        .scalars()
        .all()
    )
    return [
        AutomationExecutionOut(
            id=r.id,
            rule_id=r.rule_id,
            rule_name=r.rule_name,
            trigger_source=r.trigger_source,
            actor=r.actor,
            status=r.status,
            detail=r.detail,
            executed_at=r.executed_at,
        )
        for r in rows
    ]
