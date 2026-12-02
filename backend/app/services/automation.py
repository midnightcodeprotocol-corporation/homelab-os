"""Safe allowlisted automation rule executor."""
import json
from datetime import datetime, timezone
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.power import send_wol_packet
from app.models.automation import AutomationExecution, AutomationRule
from app.models.network import PowerNode
from app.monitoring.collector import collect_all_hosts
from app.schemas.automation import AutomationRuleOut
from app.services.catalog import probe_all_services
from app.services.notifications import dispatch_notification


def _load_cfg(raw: str) -> dict:
    try:
        p = json.loads(raw) if raw else {}
        return p if isinstance(p, dict) else {}
    except json.JSONDecodeError:
        return {}


def to_rule_out(rule: AutomationRule) -> AutomationRuleOut:
    return AutomationRuleOut(
        id=rule.id,
        name=rule.name,
        slug=rule.slug,
        enabled=rule.enabled,
        trigger_type=rule.trigger_type,
        interval_minutes=rule.interval_minutes,
        action_type=rule.action_type,
        action_config=_load_cfg(rule.action_config_json),
        runbook_slug=rule.runbook_slug,
        has_webhook_secret=bool(rule.webhook_secret_hash),
        last_run_at=rule.last_run_at,
        created_at=rule.created_at,
    )


def execute_rule(
    db: Session,
    rule: AutomationRule,
    trigger_source: str,
    actor: str,
) -> AutomationExecution:
    """Execute an allowlisted automation action and record AutomationExecution."""
    cfg = _load_cfg(rule.action_config_json)
    status_str = "success"
    detail = ""

    try:
        if rule.action_type == "probe_services":
            probed = probe_all_services(db)
            detail = f"Probed {len(probed)} service(s)"
        elif rule.action_type == "collect_metrics":
            count = collect_all_hosts(db)
            detail = f"Collected metrics for {count} host(s)"
        elif rule.action_type == "send_notification":
            title = str(cfg.get("title") or rule.name)
            msg = str(cfg.get("message") or f"Automation '{rule.name}' triggered.")
            sev = str(cfg.get("severity") or "info")
            if sev not in ("info", "warning", "critical"):
                sev = "info"
            events = dispatch_notification(db, title, msg, sev)
            detail = f"Dispatched to {len(events)} channel(s)"
        elif rule.action_type == "wake_node":
            node_name = str(cfg.get("node_name") or "").strip()
            node = db.execute(select(PowerNode).where(PowerNode.name == node_name)).scalar_one_or_none()
            if node is None or not node.mac_address:
                raise ValueError(f"Power node '{node_name}' not found or missing MAC")
            send_wol_packet(node.mac_address, node.broadcast_ip)
            detail = f"Sent WoL to {node.name}"
        else:
            raise ValueError(f"Unsupported action_type '{rule.action_type}'")
    except Exception as exc:
        status_str = "failed"
        detail = str(exc)[:400]

    now = datetime.now(timezone.utc)
    rule.last_run_at = now
    ev = AutomationExecution(
        rule_id=rule.id,
        rule_name=rule.name,
        trigger_source=trigger_source,
        actor=actor,
        status=status_str,
        detail=detail,
        executed_at=now,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return ev
