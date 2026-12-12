"""Phase 7 tests for host monitoring, metric history, alert thresholds, and WebSocket."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_mon_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'mon_test.db').as_posix()}"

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
                "username": "monowner",
                "password": "StrongPassword123!",
                "timezone": "Asia/Jakarta",
                "language": "en",
            },
        )
        assert r.status_code == 201
        return r.json()["csrf_token"]

    with SessionLocal() as db:
        if not db.query(User).filter(User.username == "monowner").first():
            db.add(User(username="monowner", password_hash=hash_password("StrongPassword123!"), role="owner"))
            db.commit()
    r = client.post("/api/v1/auth/login", json={"username": "monowner", "password": "StrongPassword123!"})
    assert r.status_code == 200
    return r.json()["csrf_token"]


def test_monitoring_collection_alerts_history_and_ws(monkeypatch):
    with TestClient(app) as client:
        assert client.get("/api/v1/monitor/hosts").status_code == 401
        csrf = _auth_owner(client)

        # Create Proxmox integration + monitored hosts
        pve = client.post(
            "/api/v1/integrations",
            json={
                "name": "PVE Mon",
                "adapter_type": "proxmox",
                "base_url": "https://192.168.1.10:8006",
                "verify_ssl": False,
                "secrets": {"token_id": "audit@pam!os", "token_secret": "sec"},
            },
            headers={"X-CSRF-Token": csrf},
        ).json()

        local_h = client.post(
            "/api/v1/monitor/hosts",
            json={"name": "Local Server", "source_type": "local"},
            headers={"X-CSRF-Token": csrf},
        )
        assert local_h.status_code == 201

        pve_h = client.post(
            "/api/v1/monitor/hosts",
            json={
                "name": "Proxmox M710q",
                "source_type": "proxmox",
                "host_address": "192.168.1.10",
                "integration_id": pve["id"],
                "node_name": "pve",
                "cpu_alert_pct": 50.0,
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert pve_h.status_code == 201
        pve_host_id = pve_h.json()["id"]

        mismatch = client.post(
            "/api/v1/monitor/hosts",
            json={
                "name": "Invalid Prometheus Source",
                "source_type": "prometheus",
                "integration_id": pve["id"],
                "prom_instance": "192.168.1.10:9100",
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert mismatch.status_code == 422

        class FakeHttp:
            content = b"{}"

            def raise_for_status(self):
                return None

            def json(self):
                return {
                    "data": {
                        "cpu": 0.75,
                        "memory": {"used": 4_000_000_000, "total": 8_000_000_000},
                        "rootfs": {"used": 20_000_000_000, "total": 100_000_000_000},
                        "uptime": 3600,
                        "loadavg": ["1.25", "1.10", "0.95"],
                    }
                }

        import app.integrations.base as base_mod

        monkeypatch.setattr(base_mod.httpx, "request", lambda **kw: FakeHttp())

        col = client.post("/api/v1/monitor/collect", headers={"X-CSRF-Token": csrf})
        assert col.status_code == 200
        assert col.json()["collected"] >= 2

        hosts = client.get("/api/v1/monitor/hosts").json()
        pve_entry = next(h for h in hosts if h["id"] == pve_host_id)
        assert pve_entry["latest"]["online"] is True
        assert pve_entry["latest"]["cpu_pct"] == 75.0
        assert any("CPU" in a for a in pve_entry["alerts"])

        hist = client.get(f"/api/v1/monitor/hosts/{pve_host_id}/history?range_seconds=3600")
        assert hist.status_code == 200
        assert len(hist.json()) >= 1

        # Authenticated WebSocket receives live snapshot
        with client.websocket_connect("/api/v1/ws/monitor") as ws:
            msg = ws.receive_json()
            assert msg["type"] == "snapshot"
            assert len(msg["hosts"]) >= 2

        # Delete host
        assert client.delete(f"/api/v1/monitor/hosts/{pve_host_id}", headers={"X-CSRF-Token": csrf}).status_code == 200
