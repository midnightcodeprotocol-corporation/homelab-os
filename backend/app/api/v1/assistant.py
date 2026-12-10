"""Read-only AI Assistant endpoint for summarizing homelab status and troubleshooting."""
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.auth import User
from app.models.operations import Runbook
from app.models.service import ServiceItem
from app.monitoring.collector import get_hosts_snapshot
from app.security.deps import get_current_user
from app.services.audit import record_audit

router = APIRouter(tags=["assistant"])


class AssistantQuery(BaseModel):
    """User question for the read-only infrastructure assistant."""

    question: str = Field(min_length=1, max_length=1000)


class AssistantResponse(BaseModel):
    """Grounded read-only assistant response."""

    answer: str
    sources: list[str]
    privileged_actions_blocked: bool = True


@router.post("/assistant/ask", response_model=AssistantResponse)
def ask_assistant(
    payload: AssistantQuery,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AssistantResponse:
    """Answer questions using live read-only infrastructure state (never executes mutations)."""
    q = payload.question.strip().lower()
    hosts = get_hosts_snapshot(db)
    services = db.execute(select(ServiceItem)).scalars().all()
    runbooks = db.execute(select(Runbook)).scalars().all()

    sources: list[str] = []
    lines: list[str] = []

    hosts_online = sum(1 for h in hosts if h.latest and h.latest.online)
    alerts = [f"{h.name}: {', '.join(h.alerts)}" for h in hosts if h.alerts]
    if hosts:
        sources.append("monitor_hosts")
        lines.append(f"Hosts: {hosts_online}/{len(hosts)} online.")
    if alerts:
        lines.append("Active host alerts: " + "; ".join(alerts))

    active_svcs = [s for s in services if not s.is_planned]
    svcs_up = sum(1 for s in active_svcs if s.last_status == "up")
    svcs_down = [s.name for s in active_svcs if s.last_status == "down"]
    if active_svcs:
        sources.append("service_catalog")
        lines.append(f"Services: {svcs_up}/{len(active_svcs)} up.")
    if svcs_down:
        lines.append("Down services: " + ", ".join(svcs_down))

    matching_rbs = [
        rb for rb in runbooks if any(tok in rb.title.lower() or tok in rb.content.lower() for tok in q.split() if len(tok) > 2)
    ]
    if matching_rbs:
        sources.append("runbooks")
        lines.append("Related runbooks: " + ", ".join(r.title for r in matching_rbs[:3]))

    if not lines:
        lines.append(
            "No hosts, services, or matching runbooks are currently configured. "
            "Configure integrations, services, or monitored hosts to get live summaries."
        )

    lines.append("Note: Assistant is strictly read-only and never executes privileged operations.")
    record_audit(db, actor=user.username, action="assistant.ask", target=payload.question[:80])
    return AssistantResponse(answer="\n".join(lines), sources=sources)
