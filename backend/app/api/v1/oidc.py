"""Optional OIDC / Pocket ID authentication endpoints (Authorization Code + PKCE)."""
import base64
import hashlib
import secrets
import threading
import time
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.auth import _create_session
from app.core.config import settings
from app.core.database import get_db
from app.models.auth import User
from app.security.crypto import hash_password
from app.security.setup_token import is_setup_completed
from app.security.url_policy import validate_http_url
from app.services.audit import record_audit

router = APIRouter(tags=["oidc"])

_OIDC_STATES: dict[str, tuple[str, float]] = {}  # state -> (code_verifier, expires_monotonic)
_OIDC_LOCK = threading.Lock()
_MAX_OIDC_STATES = 512


def _prune_oidc_states(now: float) -> None:
    """Remove expired OIDC state tokens and cap map size against memory DoS."""
    expired = [k for k, (_, exp) in _OIDC_STATES.items() if exp <= now]
    for k in expired:
        del _OIDC_STATES[k]
    while len(_OIDC_STATES) >= _MAX_OIDC_STATES:
        oldest = next(iter(_OIDC_STATES))
        del _OIDC_STATES[oldest]


def _pkce_challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def _discover(issuer_url: str) -> dict:
    base = validate_http_url(issuer_url).rstrip("/")
    resp = httpx.get(f"{base}/.well-known/openid-configuration", timeout=5.0)
    resp.raise_for_status()
    return resp.json()


@router.get("/auth/oidc/config")
def oidc_public_config() -> dict:
    """Return non-secret OIDC availability for the login screen."""
    enabled = bool(
        settings.oidc_enabled
        and settings.oidc_issuer_url
        and settings.oidc_client_id
        and settings.oidc_redirect_uri
    )
    return {"enabled": enabled, "provider_name": settings.oidc_provider_name}


@router.get("/auth/oidc/login")
def oidc_login() -> RedirectResponse:
    """Initiate OIDC Authorization Code flow with PKCE."""
    if not (settings.oidc_enabled and settings.oidc_issuer_url and settings.oidc_client_id):
        raise HTTPException(status_code=404, detail="OIDC is not enabled")

    meta = _discover(settings.oidc_issuer_url)
    auth_ep = meta.get("authorization_endpoint")
    if not auth_ep:
        raise HTTPException(status_code=502, detail="OIDC discovery missing authorization_endpoint")
    validate_http_url(auth_ep)

    state = secrets.token_urlsafe(24)
    verifier = secrets.token_urlsafe(48)
    now = time.monotonic()
    with _OIDC_LOCK:
        _prune_oidc_states(now)
        _OIDC_STATES[state] = (verifier, now + 300.0)

    params = urlencode(
        {
            "response_type": "code",
            "client_id": settings.oidc_client_id,
            "redirect_uri": settings.oidc_redirect_uri,
            "scope": "openid profile email",
            "state": state,
            "code_challenge": _pkce_challenge(verifier),
            "code_challenge_method": "S256",
        }
    )
    return RedirectResponse(url=f"{auth_ep}?{params}", status_code=302)


@router.get("/auth/oidc/callback")
def oidc_callback(
    code: str,
    state: str,
    request: Request,
    db: Session = Depends(get_db),
) -> Response:
    """Handle OIDC callback, verify state, exchange code, and issue session cookie."""
    if not is_setup_completed(db):
        raise HTTPException(status_code=403, detail="Complete First Boot setup before using OIDC")
    with _OIDC_LOCK:
        entry = _OIDC_STATES.pop(state, None)
    if not entry or time.monotonic() > entry[1]:
        raise HTTPException(status_code=400, detail="Invalid or expired OIDC state")
    verifier = entry[0]

    meta = _discover(settings.oidc_issuer_url)
    token_ep = meta.get("token_endpoint")
    userinfo_ep = meta.get("userinfo_endpoint")
    if not token_ep or not userinfo_ep:
        raise HTTPException(status_code=502, detail="OIDC discovery incomplete")
    validate_http_url(token_ep)
    validate_http_url(userinfo_ep)

    tok_resp = httpx.post(
        token_ep,
        data={
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": settings.oidc_redirect_uri,
            "client_id": settings.oidc_client_id,
            "client_secret": settings.oidc_client_secret,
            "code_verifier": verifier,
        },
        timeout=8.0,
    )
    tok_resp.raise_for_status()
    access_token = tok_resp.json().get("access_token")
    if not access_token:
        raise HTTPException(status_code=401, detail="OIDC token exchange failed")

    ui_resp = httpx.get(
        userinfo_ep,
        headers={"Authorization": f"Bearer {access_token}"},
        timeout=5.0,
    )
    ui_resp.raise_for_status()
    claims = ui_resp.json()
    raw_user = str(claims.get("preferred_username") or claims.get("email") or claims.get("sub") or "").strip()
    if not raw_user:
        raise HTTPException(status_code=400, detail="OIDC userinfo missing username")
    username = raw_user.split("@")[0][:32]

    user = db.execute(select(User).where(User.username == username)).scalar_one_or_none()
    if user is None:
        role = settings.oidc_auto_create_role if settings.oidc_auto_create_role in ("viewer", "operator") else "viewer"
        user = User(
            username=username,
            password_hash=hash_password(secrets.token_urlsafe(32)),
            role=role,
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    elif not user.is_active:
        raise HTTPException(status_code=403, detail="User account is disabled")

    redirect = RedirectResponse(url="/", status_code=302)
    _create_session(db, user, request, redirect)
    record_audit(db, actor=user.username, action="auth.oidc_login", status="success")
    return redirect
