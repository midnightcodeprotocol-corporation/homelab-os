"""Safe allowlisted automation rule executor."""
import json
import threading
from dataclasses import dataclass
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
from app.core.database import SessionLocal

@dataclass
class _RuleLockState:
    """A rule lock plus references held by callers waiting to acquire it."""

    lock: threading.Lock
    users: int = 0


_RULE_LOCKS: dict[int, _RuleLockState] = {}
_RULE_LOCKS_GUARD = threading.Lock()


def _acquire_rule_lock_state(rule_id: int) -> _RuleLockState:
    with _RULE_LOCKS_GUARD:
        state = _RULE_LOCKS.get(rule_id)
        if state is None:
            state = _RuleLockState(lock=threading.Lock())
            _RULE_LOCKS[rule_id] = state
        state.users += 1
        return state


def _release_rule_lock_state(rule_id: int, state: _RuleLockState) -> None:
    """Drop an idle lock without racing callers that already obtained it."""
    with _RULE_LOCKS_GUARD:
        state.users -= 1
        if state.users <= 0 and _RULE_LOCKS.get(rule_id) is state:
            _RULE_LOCKS.pop(rule_id, None)


class AutomationWorker:
    """Bounded background worker for interval-based schedule rules."""

    def __init__(self, interval_seconds: float = 15.0) -> None:
        self.interval_seconds = interval_seconds
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, daemon=True, name="automation-worker")
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread and self._thread.is_alive():
            # Do not dispose the SQLAlchemy engine while a rule still owns a
            # session. Actions use bounded network timeouts, so waiting here
            # provides a clean application-lifecycle boundary rather than
            # leaving a daemon thread operating after shutdown.
            self._thread.join()

    def _run(self) -> None:
        while not self._stop.is_set():
            self._run_once()
            self._stop.wait(self.interval_seconds)

    def _run_once(self) -> None:
        """Run one schedule poll with an isolated session for every rule."""
        try:
            now = datetime.now(timezone.utc)
            # Only retain scalar IDs from this query. ORM instances must not be
            # reused across per-rule sessions, especially after an action commits.
            with SessionLocal() as db:
                rule_ids = db.execute(
                    select(AutomationRule.id).where(
                        AutomationRule.enabled.is_(True),
                        AutomationRule.trigger_type == "schedule",
                    )
                ).scalars().all()

            for rule_id in rule_ids:
                try:
                    with SessionLocal() as db:
                        rule = db.get(AutomationRule, rule_id)
                        if rule is None or not rule.enabled or rule.trigger_type != "schedule":
                            continue
                        last = rule.last_run_at
                        if last is not None and last.tzinfo is None:
                            last = last.replace(tzinfo=timezone.utc)
                        if last is None or (now - last).total_seconds() >= rule.interval_minutes * 60:
                            execute_rule(db, rule, trigger_source="schedule", actor="scheduler")
                except Exception:
                    # A malformed rule, failed transaction, or failed action
                    # must not prevent later rules from running this cycle.
                    continue
        except Exception:
            # Database/listing failures are retried on the next polling cycle.
            pass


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
    lock_state = _acquire_rule_lock_state(rule.id)
    if not lock_state.lock.acquire(blocking=False):
        try:
            now = datetime.now(timezone.utc)
            event = AutomationExecution(
                rule_id=rule.id,
                rule_name=rule.name,
                trigger_source=trigger_source,
                actor=actor,
                status="skipped",
                detail="Rule is already running",
                executed_at=now,
            )
            db.add(event)
            db.commit()
            db.refresh(event)
            return event
        finally:
            _release_rule_lock_state(rule.id, lock_state)

    try:
        try:
            cfg = _load_cfg(rule.action_config_json)
            status_str = "success"
            detail = ""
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
                    raise ValueError("Power node not found or missing MAC")
                send_wol_packet(node.mac_address, node.broadcast_ip)
                detail = f"Sent WoL to {node.name}"
            else:
                raise ValueError("Unsupported action type")
        except Exception:
            # Action helpers may have executed several ORM operations before
            # failing. Clear the failed transaction before recording the
            # durable, generic failure event.
            db.rollback()
            status_str = "failed"
            detail = "Automation action failed; inspect server logs"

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
    finally:
        # A database failure must not permanently suppress future executions
        # for this rule in the current process. Reference counting prevents a
        # waiting caller from racing lock cleanup and creating a second lock.
        lock_state.lock.release()
        _release_rule_lock_state(rule.id, lock_state)
