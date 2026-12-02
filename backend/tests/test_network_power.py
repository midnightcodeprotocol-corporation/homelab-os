"""Phase 8 tests for Network Topology, IP/MAC validation, Wake-on-LAN, and Power Controls."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_np_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'np_test.db').as_posix()}"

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
                "username": "npowner",
                "password": "StrongPassword123!",
                "timezone": "Asia/Jakarta",
                "language": "en",
            },
        )
        assert r.status_code == 201
        return r.json()["csrf_token"]

    with SessionLocal() as db:
        if not db.query(User).filter(User.username == "npowner").first():
            db.add(User(username="npowner", password_hash=hash_password("StrongPassword123!"), role="owner"))
            db.commit()
    r = client.post("/api/v1/auth/login", json={"username": "npowner", "password": "StrongPassword123!"})
    assert r.status_code == 200
    return r.json()["csrf_token"]


def test_network_topology_and_power_controls(monkeypatch):
    with TestClient(app) as client:
        assert client.get("/api/v1/network/topology").status_code == 401
        assert client.get("/api/v1/power/nodes").status_code == 401
        csrf = _auth_owner(client)

        # Invalid MAC rejected
        bad_dev = client.post(
            "/api/v1/network/devices",
            json={"slug": "bad1", "name": "Bad", "mac_address": "not-a-mac"},
            headers={"X-CSRF-Token": csrf},
        )
        assert bad_dev.status_code == 422

        # Import legacy network.yaml
        net_yaml = """
- id: mikrotik
  name: MikroTik RB750GL
  ip: 192.168.88.1
  type: router
- id: pve
  name: Proxmox M710q
  ip: 192.168.88.10
  type: server
  parent: mikrotik
"""
        imp = client.post(
            "/api/v1/network/import-yaml",
            json={"yaml_content": net_yaml},
            headers={"X-CSRF-Token": csrf},
        )
        assert imp.status_code == 200
        assert imp.json()["imported"] == 2

        topo = client.get("/api/v1/network/topology").json()
        assert len(topo["devices"]) >= 2

        # Power node + Proxmox integration
        pve = client.post(
            "/api/v1/integrations",
            json={
                "name": "PVE Power",
                "adapter_type": "proxmox",
                "base_url": "https://192.168.88.10:8006",
                "verify_ssl": False,
                "secrets": {"token_id": "pwr@pam!os", "token_secret": "sec"},
            },
            headers={"X-CSRF-Token": csrf},
        ).json()

        pn = client.post(
            "/api/v1/power/nodes",
            json={
                "name": "Mini PC Proxmox",
                "ip_address": "192.168.88.10",
                "mac_address": "aa:bb:cc:dd:ee:ff",
                "broadcast_ip": "192.168.88.255",
                "shutdown_method": "proxmox",
                "integration_id": pve["id"],
                "pve_node": "pve",
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert pn.status_code == 201
        nid = pn.json()["id"]

        # Mock WoL and Proxmox power request
        import app.api.v1.power as pwr_mod
        import app.integrations.base as base_mod

        wol_calls = []
        monkeypatch.setattr(pwr_mod, "send_wol_packet", lambda mac, bc: wol_calls.append((mac, bc)))
        w_resp = client.post(f"/api/v1/power/nodes/{nid}/wake", headers={"X-CSRF-Token": csrf})
        assert w_resp.status_code == 200
        assert wol_calls == [("AA:BB:CC:DD:EE:FF", "192.168.88.255")]

        # Mismatched confirmation rejected
        bad_pwr = client.post(
            f"/api/v1/power/nodes/{nid}/power",
            json={"action": "shutdown", "confirm_name": "wrong-name"},
            headers={"X-CSRF-Token": csrf},
        )
        assert bad_pwr.status_code == 400

        class FakeHttp:
            content = b"{}"

            def raise_for_status(self):
                return None

            def json(self):
                return {"data": None}

        monkeypatch.setattr(base_mod.httpx, "request", lambda **kw: FakeHttp())
        ok_pwr = client.post(
            f"/api/v1/power/nodes/{nid}/power",
            json={"action": "shutdown", "confirm_name": "Mini PC Proxmox"},
            headers={"X-CSRF-Token": csrf},
        )
        assert ok_pwr.status_code == 200

        hist = client.get("/api/v1/power/nodes").json()["history"]
        assert len(hist) >= 2
        assert hist[0]["action"] == "shutdown"
