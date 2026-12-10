"""Notifications API endpoints (channels, dispatch, and event history)."""
import json
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.auth import User
from app.models.operations import NotificationChannel, NotificationEvent
from app.schemas.operations import NotificationChannelCreate, NotificationDispatchRequest
from app.security.deps import get_current_user, require_roles
from app.services.audit import record_audit
from app.services.notifications import (
    channel_to_dict,
    dispatch_notification,
    encrypt_channel_secrets,
)

router = APIRouter(tags=["notifications"])


@router.get("/notifications/channels")
def list_channels(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    """List configured notification channels (secrets masked)."""
    rows = db.execute(select(NotificationChannel).order_by(NotificationChannel.name)).scalars().all()
    return [channel_to_dict(c) for c in rows]


@router.post("/notifications/channels", status_code=status.HTTP_201_CREATED)
def create_channel(
    payload: NotificationChannelCreate,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Create a notification channel (Gotify, Telegram, or Web)."""
    existing = db.execute(
        select(NotificationChannel).where(NotificationChannel.name == payload.name.strip())
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=409, detail="Channel name already exists")

    ch = NotificationChannel(
        name=payload.name.strip(),
        provider=payload.provider,
        enabled=payload.enabled,
        config_json=json.dumps(payload.config),
        secrets_encrypted=encrypt_channel_secrets(payload.secrets),
    )
    db.add(ch)
    db.commit()
    db.refresh(ch)
    record_audit(db, actor=user.username, action="notification.channel_create", target=ch.name)
    return channel_to_dict(ch)


@router.patch("/notifications/channels/{channel_id}/toggle")
def toggle_channel(
    channel_id: int,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Enable or disable a notification channel."""
    ch = db.execute(
        select(NotificationChannel).where(NotificationChannel.id == channel_id)
    ).scalar_one_or_none()
    if ch is None:
        raise HTTPException(status_code=404, detail="Channel not found")
    ch.enabled = not ch.enabled
    db.commit()
    db.refresh(ch)
    record_audit(db, actor=user.username, action="notification.channel_toggle", target=ch.name)
    return channel_to_dict(ch)


@router.delete("/notifications/channels/{channel_id}")
def delete_channel(
    channel_id: int,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Delete a notification channel."""
    ch = db.execute(
        select(NotificationChannel).where(NotificationChannel.id == channel_id)
    ).scalar_one_or_none()
    if ch is None:
        raise HTTPException(status_code=404, detail="Channel not found")
    name = ch.name
    db.delete(ch)
    db.commit()
    record_audit(db, actor=user.username, action="notification.channel_delete", target=name)
    return {"ok": True}


@router.post("/notifications/dispatch")
def send_notification(
    payload: NotificationDispatchRequest,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> dict:
    """Dispatch a notification across all enabled channels."""
    events = dispatch_notification(db, payload.title, payload.message, payload.severity)
    record_audit(db, actor=user.username, action="notification.dispatch", target=payload.title)
    return {
        "dispatched": len(events),
        "results": [
            {"id": e.id, "channel": e.channel_name, "status": e.status, "detail": e.detail}
            for e in events
        ],
    }


@router.get("/notifications/events")
def list_events(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    """List recent notification events."""
    rows = db.execute(select(NotificationEvent).order_by(desc(NotificationEvent.id)).limit(50)).scalars().all()
    return [
        {
            "id": e.id,
            "channel_name": e.channel_name,
            "provider": e.provider,
            "severity": e.severity,
            "title": e.title,
            "message": e.message,
            "status": e.status,
            "is_read": e.is_read,
            "detail": e.detail,
            "created_at": e.created_at,
        }
        for e in rows
    ]


@router.patch("/notifications/events/{event_id}/read")
def mark_event_read(
    event_id: int,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Mark a notification event as read."""
    ev = db.execute(
        select(NotificationEvent).where(NotificationEvent.id == event_id)
    ).scalar_one_or_none()
    if ev is None:
        raise HTTPException(status_code=404, detail="Notification event not found")
    ev.is_read = True
    db.commit()
    return {"ok": True}
