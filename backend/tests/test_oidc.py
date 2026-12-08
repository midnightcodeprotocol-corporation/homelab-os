"""Tests for optional OIDC / Pocket ID authentication flow."""
import os
import sys
import tempfile
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_oidc_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'oidc_test.db').as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import settings  # noqa: E402
from app.core.database import SessionLocal, init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.system import AppSetting  # noqa: E402


def test_oidc_pkce_flow(monkeypatch):
    init_db()
    with SessionLocal() as db:
        row = db.query(AppSetting).filter(AppSetting.key == "setup_completed").first()
        if row is None:
            db.add(AppSetting(key="setup_completed", value="true"))
        else:
            row.value = "true"
        db.commit()
    monkeypatch.setattr(settings, "oidc_enabled", True)
    monkeypatch.setattr(settings, "oidc_provider_name", "Pocket ID")
    monkeypatch.setattr(settings, "oidc_issuer_url", "https://id.example.com")
    monkeypatch.setattr(settings, "oidc_client_id", "homelab-os")
    monkeypatch.setattr(settings, "oidc_client_secret", "oidc-secret")
    monkeypatch.setattr(settings, "oidc_redirect_uri", "http://localhost:8088/api/v1/auth/oidc/callback")

    class FakeResp:
        def __init__(self, payload):
            self._payload = payload

        def raise_for_status(self):
            return None

        def json(self):
            return self._payload

    def fake_get(url, **kw):
        if url.endswith("/.well-known/openid-configuration"):
            return FakeResp(
                {
                    "authorization_endpoint": "https://id.example.com/authorize",
                    "token_endpoint": "https://id.example.com/token",
                    "userinfo_endpoint": "https://id.example.com/userinfo",
                }
            )
        if url == "https://id.example.com/userinfo":
            return FakeResp({"preferred_username": "pocketuser", "sub": "sub-1"})
        raise AssertionError(f"Unexpected GET {url}")

    def fake_post(url, **kw):
        assert url == "https://id.example.com/token"
        return FakeResp({"access_token": "tok-123"})

    import app.api.v1.oidc as oidc_mod

    monkeypatch.setattr(oidc_mod.httpx, "get", fake_get)
    monkeypatch.setattr(oidc_mod.httpx, "post", fake_post)

    with TestClient(app) as client:
        cfg = client.get("/api/v1/auth/oidc/config").json()
        assert cfg == {"enabled": True, "provider_name": "Pocket ID"}

        login_r = client.get("/api/v1/auth/oidc/login", follow_redirects=False)
        assert login_r.status_code == 302
        loc = urlparse(login_r.headers["location"])
        state = parse_qs(loc.query)["state"][0]

        cb = client.get(
            f"/api/v1/auth/oidc/callback?code=auth-code-1&state={state}",
            follow_redirects=False,
        )
        assert cb.status_code == 302
        me = client.get("/api/v1/auth/me")
        assert me.status_code == 200
        assert me.json()["username"] == "pocketuser"
        assert me.json()["role"] == "viewer"
