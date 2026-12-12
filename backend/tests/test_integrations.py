"""Phase 5 tests for Integration Framework, encrypted secrets, health checks, and widget caching."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_int_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'int_test.db').as_posix()}"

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
                "username": "intowner",
                "password": "StrongPassword123!",
                "timezone": "Asia/Jakarta",
                "language": "en",
            },
        )
        assert r.status_code == 201
        return r.json()["csrf_token"]

    with SessionLocal() as db:
        if not db.query(User).filter(User.username == "intowner").first():
            db.add(User(username="intowner", password_hash=hash_password("StrongPassword123!"), role="owner"))
            db.commit()
    r = client.post("/api/v1/auth/login", json={"username": "intowner", "password": "StrongPassword123!"})
    assert r.status_code == 200
    return r.json()["csrf_token"]


def test_integration_framework_secrets_health_and_widgets(monkeypatch):
    with TestClient(app) as client:
        assert client.get("/api/v1/integrations").status_code == 401
        csrf = _auth_owner(client)

        types_resp = client.get("/api/v1/integrations/types")
        assert types_resp.status_code == 200
        assert any(t["adapter_type"] == "customapi" for t in types_resp.json())

        # Create customapi integration with secret
        c_resp = client.post(
            "/api/v1/integrations",
            json={
                "name": "Local Metrics API",
                "adapter_type": "customapi",
                "base_url": "http://192.168.1.50:9000",
                "config": {
                    "health_path": "/status",
                    "mappings": [{"field": "stats.active", "label": "Active"}],
                },
                "secrets": {"api_key": "super-secret-token-999"},
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert c_resp.status_code == 201
        item = c_resp.json()
        iid = item["id"]
        assert "secrets" not in item
        assert item["secret_keys_set"] == ["api_key"]
        assert "super-secret-token-999" not in c_resp.text

        # Mock HTTP response for health & widget collection
        class FakeHttpResp:
            content = b'{"stats": {"active": 42}}'

            def raise_for_status(self):
                return None

            def json(self):
                return {"stats": {"active": 42}}

        import app.integrations.base as base_mod

        monkeypatch.setattr(base_mod.httpx, "request", lambda **kw: FakeHttpResp())

        test_resp = client.post(f"/api/v1/integrations/{iid}/test", headers={"X-CSRF-Token": csrf})
        assert test_resp.status_code == 200
        assert test_resp.json()["status"] == "healthy"

        # First widget call (uncached) -> second call (cached)
        w1 = client.get("/api/v1/widgets").json()
        assert len(w1) == 1
        assert w1[0]["status"] == "ok"
        assert w1[0]["metrics"] == [{"label": "Active", "value": "42"}]
        assert w1[0]["cached"] is False

        w2 = client.get("/api/v1/widgets").json()
        assert w2[0]["cached"] is True

        # Toggle disabled -> excluded from widgets
        tog = client.patch(f"/api/v1/integrations/{iid}/toggle", headers={"X-CSRF-Token": csrf})
        assert tog.status_code == 200
        assert tog.json()["enabled"] is False
        assert client.get("/api/v1/widgets").json() == []

        # Delete integration
        assert client.delete(f"/api/v1/integrations/{iid}", headers={"X-CSRF-Token": csrf}).status_code == 200


def test_adapter_feature_flag_and_redirect_policy(monkeypatch):
    from app.core.config import settings
    from app.integrations.base import AdapterContext, IntegrationAdapter
    from app.integrations.registry import get_adapter

    monkeypatch.setattr(settings, "disabled_integration_adapters", "customapi")
    assert get_adapter("customapi") is None
    assert get_adapter("proxmox") is not None

    class RedirectResponse:
        status_code = 302
        content = b""
        headers = {"location": "http://169.254.169.254/latest/meta-data"}

        def raise_for_status(self):
            raise AssertionError("redirect response should be validated before status handling")

    import app.integrations.base as base_mod
    monkeypatch.setattr(base_mod.httpx, "request", lambda **_kwargs: RedirectResponse())
    ctx = AdapterContext(
        base_url="http://192.168.1.50:9000",
        verify_ssl=False,
        timeout_seconds=5,
        config={},
        secrets={},
    )
    try:
        IntegrationAdapter.fetch_json("http://192.168.1.50:9000/status", ctx)
    except ValueError as exc:
        assert "Metadata" in str(exc)
    else:
        raise AssertionError("unsafe redirect was not rejected")
