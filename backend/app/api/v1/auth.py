"""Authentication, First Boot Wizard, and audit log endpoints."""
import secrets
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.auth import User, UserSession
from app.models.system import AuditLog
from app.schemas.auth import AuditLogEntry, LoginRequest, SetupRequest, UserProfile
from app.security.crypto import hash_password, hash_token, verify_password
from app.security.deps import (
    SESSION_COOKIE_NAME,
    get_current_session,
    get_current_user,
    require_roles,
    verify_origin,
)
from app.security.rate_limit import login_rate_limiter, setup_rate_limiter
from app.security.setup_token import (
    is_setup_completed,
    mark_setup_completed,
    verify_setup_token,
)
from app.services.audit import record_audit

router = APIRouter(tags=["auth"])


def _create_session(db: Session, user: User, request: Request, response: Response) -> str:
    raw_token = secrets.token_urlsafe(32)
    csrf_token = secrets.token_urlsafe(24)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.session_ttl_hours)
    sess = UserSession(
        token_hash=hash_token(raw_token),
        user_id=user.id,
        csrf_token=csrf_token,
        ip_address=(request.client.host if request.client else "")[:64],
        user_agent=(request.headers.get("user-agent") or "")[:256],
        expires_at=expires_at,
    )
    db.add(sess)
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()

    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )
    return csrf_token


@router.post("/auth/setup", response_model=UserProfile, status_code=status.HTTP_201_CREATED)
def complete_setup(
    payload: SetupRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> UserProfile:
    """Complete First Boot Wizard: verify one-time token and create owner account."""
    verify_origin(request)
    client_ip = request.client.host if request.client else "unknown"
    if setup_rate_limiter.is_limited(client_ip):
        raise HTTPException(status_code=429, detail="Too many setup attempts. Try again later.")

    if is_setup_completed(db):
        raise HTTPException(status_code=403, detail="Initial setup is already completed")

    if not verify_setup_token(db, payload.setup_token):
        setup_rate_limiter.record_failure(client_ip)
        record_audit(db, actor="anonymous", action="setup.verify_token", status="failed")
        raise HTTPException(status_code=401, detail="Invalid or expired setup token")

    existing = db.execute(select(User).where(User.username == payload.username)).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=409, detail="Username already exists")

    owner = User(
        username=payload.username,
        password_hash=hash_password(payload.password),
        role="owner",
        is_active=True,
    )
    db.add(owner)
    db.commit()
    db.refresh(owner)

    mark_setup_completed(db, payload.timezone, payload.language)
    setup_rate_limiter.reset(client_ip)
    csrf_token = _create_session(db, owner, request, response)
    record_audit(db, actor=owner.username, action="setup.complete", target=owner.username)
    return UserProfile(id=owner.id, username=owner.username, role=owner.role, csrf_token=csrf_token)


@router.post("/auth/login", response_model=UserProfile)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> UserProfile:
    """Authenticate user with username and password."""
    verify_origin(request)
    client_ip = request.client.host if request.client else "unknown"
    if login_rate_limiter.is_limited(client_ip):
        raise HTTPException(status_code=429, detail="Too many failed login attempts. Try again later.")

    user = db.execute(select(User).where(User.username == payload.username.strip())).scalar_one_or_none()
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        login_rate_limiter.record_failure(client_ip)
        record_audit(db, actor=payload.username.strip() or "unknown", action="auth.login", status="failed")
        raise HTTPException(status_code=401, detail="Invalid username or password")

    login_rate_limiter.reset(client_ip)
    csrf_token = _create_session(db, user, request, response)
    record_audit(db, actor=user.username, action="auth.login", status="success")
    return UserProfile(id=user.id, username=user.username, role=user.role, csrf_token=csrf_token)


@router.post("/auth/logout")
def logout(
    response: Response,
    sess: UserSession = Depends(get_current_session),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Revoke current session and clear session cookie."""
    db.delete(sess)
    db.commit()
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    record_audit(db, actor=user.username, action="auth.logout", status="success")
    return {"ok": True}


@router.get("/auth/me", response_model=UserProfile)
def get_me(
    sess: UserSession = Depends(get_current_session),
    user: User = Depends(get_current_user),
) -> UserProfile:
    """Return current authenticated user profile and CSRF token."""
    return UserProfile(id=user.id, username=user.username, role=user.role, csrf_token=sess.csrf_token)


@router.get("/audit-logs", response_model=list[AuditLogEntry])
def list_audit_logs(
    limit: int = 100,
    _user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> list[AuditLogEntry]:
    """List recent audit log entries (owner and admin only)."""
    safe_limit = max(1, min(limit, 500))
    rows = db.execute(select(AuditLog).order_by(desc(AuditLog.id)).limit(safe_limit)).scalars().all()
    return [
        AuditLogEntry(
            id=r.id,
            actor=r.actor,
            action=r.action,
            target=r.target,
            status=r.status,
            detail=r.detail,
            created_at=r.created_at,
        )
        for r in rows
    ]
