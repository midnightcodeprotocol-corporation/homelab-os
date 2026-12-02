"""Admin Panel API endpoints: user/role management, backups, and secret-free diagnostics."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.integrations.registry import ADAPTERS
from app.models.auth import User
from app.models.integration import IntegrationConfig
from app.models.monitoring import MonitorHost
from app.models.operations import Runbook
from app.models.service import ServiceItem
from app.models.system import AuditLog
from app.schemas.admin import AdminUserCreate, AdminUserOut, AdminUserUpdate, BackupRestoreRequest
from app.security.crypto import hash_password
from app.security.deps import require_roles
from app.services.audit import record_audit
from app.services.backup import export_backup, list_backups, restore_backup

router = APIRouter(tags=["admin"])


@router.get("/admin/users", response_model=list[AdminUserOut])
def list_users(
    _user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> list[AdminUserOut]:
    """List all users (owner and admin only)."""
    rows = db.execute(select(User).order_by(User.id)).scalars().all()
    return [
        AdminUserOut(
            id=u.id,
            username=u.username,
            role=u.role,
            is_active=u.is_active,
            created_at=u.created_at,
            last_login_at=u.last_login_at,
        )
        for u in rows
    ]


@router.post("/admin/users", response_model=AdminUserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: AdminUserCreate,
    actor: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> AdminUserOut:
    """Create a new user with RBAC role."""
    if payload.role == "owner" and actor.role != "owner":
        raise HTTPException(status_code=403, detail="Only owner can create another owner")
    if db.execute(select(User).where(User.username == payload.username)).scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Username already exists")

    u = User(
        username=payload.username,
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=True,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    record_audit(db, actor=actor.username, action="admin.user_create", target=f"{u.username}:{u.role}")
    return AdminUserOut(
        id=u.id,
        username=u.username,
        role=u.role,
        is_active=u.is_active,
        created_at=u.created_at,
        last_login_at=u.last_login_at,
    )


@router.patch("/admin/users/{user_id}", response_model=AdminUserOut)
def update_user(
    user_id: int,
    payload: AdminUserUpdate,
    actor: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> AdminUserOut:
    """Update user role or active status while protecting the last active owner."""
    target = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    if target.role == "owner" and actor.role != "owner":
        raise HTTPException(status_code=403, detail="Only owner can modify an owner account")

    active_owners = db.execute(
        select(func.count()).select_from(User).where(User.role == "owner", User.is_active.is_(True))
    ).scalar_one()

    if target.role == "owner" and active_owners <= 1:
        if (payload.role and payload.role != "owner") or payload.is_active is False:
            raise HTTPException(status_code=400, detail="Cannot demote or disable the last active owner")

    if payload.role is not None:
        if payload.role == "owner" and actor.role != "owner":
            raise HTTPException(status_code=403, detail="Only owner can promote to owner")
        target.role = payload.role
    if payload.is_active is not None:
        target.is_active = payload.is_active

    db.commit()
    db.refresh(target)
    record_audit(db, actor=actor.username, action="admin.user_update", target=target.username)
    return AdminUserOut(
        id=target.id,
        username=target.username,
        role=target.role,
        is_active=target.is_active,
        created_at=target.created_at,
        last_login_at=target.last_login_at,
    )


@router.get("/admin/backups")
def get_backups(_user: User = Depends(require_roles("owner", "admin"))) -> list[dict]:
    """List available configuration backups."""
    return list_backups()


@router.post("/admin/backups/export")
def create_backup(
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Create a configuration backup snapshot."""
    filename = export_backup(db)
    record_audit(db, actor=user.username, action="admin.backup_export", target=filename)
    return {"filename": filename}


@router.post("/admin/backups/restore")
def run_restore(
    payload: BackupRestoreRequest,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Restore configuration from a validated backup snapshot."""
    try:
        result = restore_backup(db, payload.filename)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    record_audit(db, actor=user.username, action="admin.backup_restore", target=payload.filename)
    return result


@router.get("/admin/diagnostics")
def diagnostics(
    _user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Return secret-free application diagnostics."""
    return {
        "version": settings.app_version,
        "environment": settings.environment,
        "database_backend": "postgresql" if "postgresql" in settings.resolved_database_url else "sqlite",
        "registered_adapters": sorted(ADAPTERS.keys()),
        "counts": {
            "users": db.execute(select(func.count()).select_from(User)).scalar_one(),
            "services": db.execute(select(func.count()).select_from(ServiceItem)).scalar_one(),
            "integrations": db.execute(select(func.count()).select_from(IntegrationConfig)).scalar_one(),
            "monitor_hosts": db.execute(select(func.count()).select_from(MonitorHost)).scalar_one(),
            "runbooks": db.execute(select(func.count()).select_from(Runbook)).scalar_one(),
            "audit_logs": db.execute(select(func.count()).select_from(AuditLog)).scalar_one(),
        },
    }
