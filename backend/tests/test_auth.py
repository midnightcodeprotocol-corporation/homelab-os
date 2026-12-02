"""Phase 2 authentication, First Boot Wizard, RBAC, CSRF, rate-limit, and vault tests."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_auth_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'auth_test.db').as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import settings  # noqa: E402
from app.core.database import SessionLocal, init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.auth import User  # noqa: E402
from app.models.system import AppSetting  # noqa: E402
from app.security.crypto import decrypt_secret, encrypt_secret, hash_password  # noqa: E402
from app.security.rate_limit import login_rate_limiter, setup_rate_limiter  # noqa: E402


def test_vault_roundtrip():
    secret = "pve-api-token-super-secret"
    encrypted = encrypt_secret(secret)
    assert encrypted != secret
    assert decrypt_secret(encrypted) == secret


def test_first_boot_wizard_auth_csrf_and_rbac():
    login_rate_limiter.reset("testclient")
    setup_rate_limiter.reset("testclient")

    init_db()
    with SessionLocal() as db:
        db.query(AppSetting).filter(AppSetting.key == "setup_completed").delete()
        db.query(User).filter(User.username.in_(["owner1", "viewer1"])).delete()
        db.commit()

    with TestClient(app) as client:
        token_file = settings.data_dir / "setup.token"
        assert token_file.exists()
        raw_setup_token = token_file.read_text(encoding="utf-8").strip()

        # 1. Invalid setup token is rejected
        bad_setup = client.post(
            "/api/v1/auth/setup",
            json={
                "setup_token": "wrong-token-value",
                "username": "admin",
                "password": "StrongPassword123!",
                "timezone": "Asia/Jakarta",
                "language": "en",
            },
        )
        assert bad_setup.status_code == 401

        # 2. Valid setup token creates owner and removes setup.token
        ok_setup = client.post(
            "/api/v1/auth/setup",
            json={
                "setup_token": raw_setup_token,
                "username": "owner1",
                "password": "StrongPassword123!",
                "timezone": "Asia/Jakarta",
                "language": "en",
            },
        )
        assert ok_setup.status_code == 201
        profile = ok_setup.json()
        assert profile["username"] == "owner1"
        assert profile["role"] == "owner"
        assert not token_file.exists()
        csrf = profile["csrf_token"]

        # 3. Setup endpoint cannot be called again after completion
        repeat_setup = client.post(
            "/api/v1/auth/setup",
            json={
                "setup_token": raw_setup_token,
                "username": "attacker",
                "password": "StrongPassword123!",
            },
        )
        assert repeat_setup.status_code == 403

        # 4. Owner can read audit logs
        logs_resp = client.get("/api/v1/audit-logs")
        assert logs_resp.status_code == 200
        assert len(logs_resp.json()) >= 1

        # 5. Logout without CSRF token is blocked (403)
        no_csrf_logout = client.post("/api/v1/auth/logout")
        assert no_csrf_logout.status_code == 403

        # 6. Cross-origin POST is blocked (403)
        evil_origin = client.post(
            "/api/v1/auth/logout",
            headers={"Origin": "https://evil.example", "X-CSRF-Token": csrf},
        )
        assert evil_origin.status_code == 403

        # 7. Valid CSRF logout succeeds and invalidates session
        ok_logout = client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf})
        assert ok_logout.status_code == 200
        assert client.get("/api/v1/auth/me").status_code == 401

        # 8. Create a viewer user and verify RBAC blocks /api/v1/audit-logs
        with SessionLocal() as db:
            db.add(
                User(
                    username="viewer1",
                    password_hash=hash_password("ViewerPass123!"),
                    role="viewer",
                    is_active=True,
                )
            )
            db.commit()

        login_ok = client.post(
            "/api/v1/auth/login",
            json={"username": "viewer1", "password": "ViewerPass123!"},
        )
        assert login_ok.status_code == 200
        assert login_ok.json()["role"] == "viewer"
        assert client.get("/api/v1/audit-logs").status_code == 403
        viewer_csrf = login_ok.json()["csrf_token"]
        assert client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": viewer_csrf}).status_code == 200

        # 9. Rate limiting triggers 429 after 8 failed login attempts
        for _ in range(8):
            r = client.post(
                "/api/v1/auth/login",
                json={"username": "owner1", "password": "wrong-password"},
            )
            assert r.status_code == 401
        blocked = client.post(
            "/api/v1/auth/login",
            json={"username": "owner1", "password": "wrong-password"},
        )
        assert blocked.status_code == 429
