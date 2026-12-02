"""Dashboard, settings, weather, and quick notes API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.auth import User
from app.models.dashboard import QuickNote
from app.models.monitoring import MonitorHost
from app.models.service import ServiceItem
from app.models.system import AuditLog
from app.monitoring.collector import get_hosts_snapshot
from app.schemas.dashboard import (
    AppSettingsOut,
    AppSettingsUpdate,
    DashboardOverviewOut,
    QuickNoteCreate,
    QuickNoteOut,
    WeatherOut,
)
from app.security.deps import get_current_user, require_roles
from app.services.audit import record_audit
from app.services.dashboard import fetch_weather, get_app_settings, update_app_settings

router = APIRouter(tags=["dashboard"])


@router.get("/settings", response_model=AppSettingsOut)
def read_settings(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AppSettingsOut:
    """Return current application and dashboard settings."""
    return get_app_settings(db)


@router.put("/settings", response_model=AppSettingsOut)
def write_settings(
    payload: AppSettingsUpdate,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> AppSettingsOut:
    """Update application and dashboard settings (owner/admin only)."""
    updated = update_app_settings(db, payload)
    record_audit(db, actor=user.username, action="settings.update", target="ui_preferences")
    return updated


@router.get("/dashboard/weather", response_model=WeatherOut)
def read_weather(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WeatherOut:
    """Return configured weather or unconfigured/disabled status."""
    cfg = get_app_settings(db)
    return fetch_weather(cfg)


@router.get("/dashboard/overview", response_model=DashboardOverviewOut)
def read_overview(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardOverviewOut:
    """Return real database-backed counts for the dashboard."""
    notes_count = db.execute(select(func.count()).select_from(QuickNote)).scalar_one()
    users_count = db.execute(select(func.count()).select_from(User)).scalar_one()
    audit_count = db.execute(select(func.count()).select_from(AuditLog)).scalar_one()
    services_total = db.execute(
        select(func.count()).select_from(ServiceItem).where(ServiceItem.is_planned.is_(False))
    ).scalar_one()
    services_online = db.execute(
        select(func.count())
        .select_from(ServiceItem)
        .where(ServiceItem.is_planned.is_(False), ServiceItem.last_status == "up")
    ).scalar_one()
    hosts_snap = get_hosts_snapshot(db)
    hosts_total = len(hosts_snap)
    hosts_online = sum(1 for h in hosts_snap if h.latest and h.latest.online)
    return DashboardOverviewOut(
        services_total=services_total,
        services_online=services_online,
        hosts_total=hosts_total,
        hosts_online=hosts_online,
        notes_count=notes_count,
        users_count=users_count,
        audit_events_count=audit_count,
    )


@router.get("/quick-notes", response_model=list[QuickNoteOut])
def list_quick_notes(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[QuickNoteOut]:
    """List recent quick notes."""
    rows = db.execute(select(QuickNote).order_by(desc(QuickNote.id)).limit(20)).scalars().all()
    return [
        QuickNoteOut(id=r.id, author=r.author, content=r.content, created_at=r.created_at)
        for r in rows
    ]


@router.post("/quick-notes", response_model=QuickNoteOut, status_code=status.HTTP_201_CREATED)
def create_quick_note(
    payload: QuickNoteCreate,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> QuickNoteOut:
    """Create a new quick note."""
    note = QuickNote(author=user.username, content=payload.content.strip())
    db.add(note)
    db.commit()
    db.refresh(note)
    return QuickNoteOut(id=note.id, author=note.author, content=note.content, created_at=note.created_at)


@router.delete("/quick-notes/{note_id}")
def delete_quick_note(
    note_id: int,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> dict:
    """Delete a quick note by ID."""
    note = db.execute(select(QuickNote).where(QuickNote.id == note_id)).scalar_one_or_none()
    if note is None:
        raise HTTPException(status_code=404, detail="Quick note not found")
    db.delete(note)
    db.commit()
    record_audit(db, actor=user.username, action="quick_note.delete", target=str(note_id))
    return {"ok": True}
