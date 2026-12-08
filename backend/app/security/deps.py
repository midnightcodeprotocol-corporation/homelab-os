"""Authentication, CSRF, origin validation, and RBAC dependencies."""
import hmac
from datetime import datetime, timezone
from urllib.parse import urlparse
from fastapi import Cookie, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.auth import User, UserSession
from app.security.crypto import hash_token

SESSION_COOKIE_NAME = "homelab_session"


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def verify_origin(request: Request) -> None:
    """Reject cross-origin state-changing requests unless explicitly allowlisted."""
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        origin = request.headers.get("origin")
        host = request.headers.get("host")
        if origin:
            origin_norm = origin.rstrip("/")
            allowed_cors = {o.rstrip("/") for o in settings.cors_origins}
            if origin_norm in allowed_cors:
                return
            if host and urlparse(origin).netloc != host:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Cross-origin request blocked",
                )


def get_current_session(
    request: Request,
    db: Session = Depends(get_db),
    session_token: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    x_csrf_token: str | None = Header(default=None, alias="X-CSRF-Token"),
) -> UserSession:
    """Authenticate session cookie and enforce CSRF on state-changing methods."""
    verify_origin(request)
    if not session_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    token_h = hash_token(session_token)
    sess = db.execute(select(UserSession).where(UserSession.token_hash == token_h)).scalar_one_or_none()
    if sess is None or _ensure_utc(sess.expires_at) <= datetime.now(timezone.utc):
        if sess is not None:
            db.delete(sess)
            db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired or invalid")

    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        if not x_csrf_token or not hmac.compare_digest(x_csrf_token, sess.csrf_token):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid CSRF token")

    return sess


def get_current_user(
    sess: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
) -> User:
    """Return active authenticated user for the current session."""
    user = db.execute(select(User).where(User.id == sess.user_id)).scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User inactive or not found")
    return user


def require_roles(*allowed_roles: str):
    """Enforce that the authenticated user holds one of the allowed roles."""

    def _checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )
        return user

    return _checker
