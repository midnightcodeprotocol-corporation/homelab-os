"""Phase 9 tests for XSS-safe Runbooks, checklists, revisions, and Notifications."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_p9_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'p9_test.db').as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models.auth import User  # noqa: E402
from app.security.crypto import hash_password  # noqa: E402
from app.security.rate_limit import login_rate_limiter  # noqa: E402


def _auth_owner(client: TestClient) -> str:
    login_rate_limiter.reset("testclient")
    token_file = Path(_TMP_DIR) / "setup.token"
    if token_file.exists():
        tok = token_file.read_text(encoding="utf-8").strip()
        r = client.post(
            "/api/v1/auth/setup",
            json={
                "setup_token": tok,
                "username": "p9owner",
                "password": "StrongPassword123!",
                "timezone": "Asia/Jakarta",
                "language": "en",
            },
        )
        assert r.status_code == 201
        return r.json()["csrf_token"]

    with SessionLocal() as db:
        if not db.query(User).filter(User.username == "p9owner").first():
            db.add(User(username="p9owner", password_hash=hash_password("StrongPassword123!"), role="owner"))
            db.commit()
    r = client.post("/api/v1/auth/login", json={"username": "p9owner", "password": "StrongPassword123!"})
    assert r.status_code == 200
    return r.json()["csrf_token"]


def test_runbooks_xss_sanitization_checklists_and_notifications(monkeypatch):
    with TestClient(app) as client:
        assert client.get("/api/v1/runbooks").status_code == 401
        assert client.get("/api/v1/notifications/channels").status_code == 401
        csrf = _auth_owner(client)

        # XSS payload is stripped from Markdown preview
        prev = client.post(
            "/api/v1/runbooks/preview",
            json={"content": "# Safe\n<script>alert(1)</script>\n[bad](javascript:alert(2))"},
            headers={"X-CSRF-Token": csrf},
        )
        assert prev.status_code == 200
        html = prev.json()["html"]
        assert "<script" not in html
        assert "javascript:" not in html
        assert "<h1>Safe</h1>" in html

        # Runbook CRUD + checklist + revisions
        rb = client.post(
            "/api/v1/runbooks",
            json={
                "title": "Backup Verification",
                "category": "Operations",
                "tags": ["pbs", "backup"],
                "content": "# Backup Verification\n- [ ] Check PBS\n- [ ] Test restore\n",
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert rb.status_code == 201
        slug = rb.json()["slug"]
        assert rb.json()["tasks_total"] == 2
        assert rb.json()["tasks_done"] == 0

        chk = client.post(
            f"/api/v1/runbooks/{slug}/checklist",
            json={"index": 0, "checked": True},
            headers={"X-CSRF-Token": csrf},
        )
        assert chk.status_code == 200
        assert chk.json()["tasks_done"] == 1

        revs = client.get(f"/api/v1/runbooks/{slug}/revisions").json()
        assert len(revs) == 1

        # Notifications: Web + Gotify + Telegram
        client.post(
            "/api/v1/notifications/channels",
            json={"name": "Web Feed", "provider": "web"},
            headers={"X-CSRF-Token": csrf},
        )
        gotify = client.post(
            "/api/v1/notifications/channels",
            json={
                "name": "Homelab Gotify",
                "provider": "gotify",
                "config": {"url": "http://192.168.1.21:8080"},
                "secrets": {"app_token": "gotify-secret-tok"},
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert gotify.status_code == 201
        assert "gotify-secret-tok" not in gotify.text
        assert gotify.json()["secret_keys_set"] == ["app_token"]

        unsafe_channel = client.post(
            "/api/v1/notifications/channels",
            json={
                "name": "Unsafe Gotify",
                "provider": "gotify",
                "config": {"url": "http://169.254.169.254/latest"},
                "secrets": {"app_token": "not-returned"},
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert unsafe_channel.status_code == 422

        class FakePostResp:
            def raise_for_status(self):
                return None

        import app.services.notifications as notif_svc

        monkeypatch.setattr(notif_svc.httpx, "post", lambda *a, **kw: FakePostResp())
        disp = client.post(
            "/api/v1/notifications/dispatch",
            json={"title": "Backup OK", "message": "Nightly backup finished", "severity": "info"},
            headers={"X-CSRF-Token": csrf},
        )
        assert disp.status_code == 200
        assert disp.json()["dispatched"] == 2
        assert all(r["status"] == "sent" for r in disp.json()["results"])

        events = client.get("/api/v1/notifications/events").json()
        assert len(events) >= 2
        assert client.patch(
            f"/api/v1/notifications/events/{events[0]['id']}/read",
            headers={"X-CSRF-Token": csrf},
        ).status_code == 200
