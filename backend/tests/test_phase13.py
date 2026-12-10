"""Phase 13 tests for NPM/CrowdSec adapters, read-only AI Assistant, and Node Agent."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_p13_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'p13_test.db').as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal  # noqa: E402
from app.integrations.registry import ADAPTERS  # noqa: E402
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
                "username": "p13owner",
                "password": "StrongPassword123!",
                "timezone": "Asia/Jakarta",
                "language": "en",
            },
        )
        assert r.status_code == 201
        return r.json()["csrf_token"]

    with SessionLocal() as db:
        if not db.query(User).filter(User.username == "p13owner").first():
            db.add(User(username="p13owner", password_hash=hash_password("StrongPassword123!"), role="owner"))
            db.commit()
    r = client.post("/api/v1/auth/login", json={"username": "p13owner", "password": "StrongPassword123!"})
    assert r.status_code == 200
    return r.json()["csrf_token"]


def test_npm_crowdsec_adapters_and_assistant():
    assert "npm" in ADAPTERS
    assert "crowdsec" in ADAPTERS

    with TestClient(app) as client:
        assert client.post("/api/v1/assistant/ask", json={"question": "status"}).status_code == 401
        csrf = _auth_owner(client)

        resp = client.post(
            "/api/v1/assistant/ask",
            json={"question": "What is the current host and service status?"},
            headers={"X-CSRF-Token": csrf},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["privileged_actions_blocked"] is True
        assert "read-only" in data["answer"].lower()
