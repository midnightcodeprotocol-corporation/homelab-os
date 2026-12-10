"""Audit logging service."""
from sqlalchemy.orm import Session
from app.models.system import AuditLog


def record_audit(
    db: Session,
    actor: str,
    action: str,
    target: str = "",
    status: str = "success",
    detail: str = "",
) -> AuditLog:
    """Persist an audit log entry."""
    entry = AuditLog(
        actor=actor[:64],
        action=action[:128],
        target=target[:256],
        status=status[:32],
        detail=detail[:2000],
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry
