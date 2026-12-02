"""Phase 10 tests for allowlisted automation rules, manual execution, and webhook triggers."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_p10_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'p10_test.db').as_posix()}"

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
                "username": "p10owner",
                "password": "StrongPassword123!",
                "timezone": "Asia/Jakarta",
                "language": "en",
            },
        )
        assert r.status_code == 201
        return r.json()["csrf_token"]

    with SessionLocal() as db:
        if not db.query(User).filter(User.username == "p10owner").first():
            db.add(User(username="p10owner", password_hash=hash_password("StrongPassword123!"), role="owner"))
            db.commit()
    r = client.post("/api/v1/auth/login", json={"username": "p10owner", "password": "StrongPassword123!"})
    assert r.status_code == 200
    return r.json()["csrf_token"]


def test_automation_allowlist_manual_run_and_webhook():
    with TestClient(app) as client:
        assert client.get("/api/v1/automation/rules").status_code == 401
        csrf = _auth_owner(client)

        # Arbitrary / unsupported action is rejected
        bad = client.post(
            "/api/v1/automation/rules",
            json={"name": "Bad", "trigger_type": "manual", "action_type": "shell_exec"},
            headers={"X-CSRF-Token": csrf},
        )
        assert bad.status_code == 422

        # Create webhook rule for collect_metrics
        rule = client.post(
            "/api/v1/automation/rules",
            json={
                "name": "Webhook Collect Metrics",
                "trigger_type": "webhook",
                "action_type": "collect_metrics",
                "webhook_secret": "hook-secret-123",
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert rule.status_code == 201
        rid = rule.json()["id"]
        slug = rule.json()["slug"]
        assert rule.json()["has_webhook_secret"] is True

        # Wrong webhook secret rejected
        assert (
            client.post(
                f"/api/v1/automation/webhook/{slug}",
                headers={"X-Webhook-Secret": "wrong"},
            ).status_code
            == 401
        )

        # Valid webhook secret executes
        ok_hook = client.post(
            f"/api/v1/automation/webhook/{slug}",
            headers={"X-Webhook-Secret": "hook-secret-123"},
        )
        assert ok_hook.status_code == 200
        assert ok_hook.json()["status"] == "success"
        assert ok_hook.json()["trigger_source"] == "webhook"

        # Manual run
        ok_man = client.post(
            f"/api/v1/automation/rules/{rid}/run",
            headers={"X-CSRF-Token": csrf},
        )
        assert ok_man.status_code == 200
        assert ok_man.json()["trigger_source"] == "manual"

        execs = client.get("/api/v1/automation/executions").json()
        assert len(execs) >= 2
