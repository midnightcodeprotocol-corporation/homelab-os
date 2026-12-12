"""Phase 6 tests for Proxmox, PBS, TrueNAS, Portainer, AdGuard, and control endpoints."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_p6_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'p6_test.db').as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal  # noqa: E402
from app.integrations.registry import ADAPTERS, list_adapters  # noqa: E402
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
                "username": "p6owner",
                "password": "StrongPassword123!",
                "timezone": "Asia/Jakarta",
                "language": "en",
            },
        )
        assert r.status_code == 201
        return r.json()["csrf_token"]

    with SessionLocal() as db:
        if not db.query(User).filter(User.username == "p6owner").first():
            db.add(User(username="p6owner", password_hash=hash_password("StrongPassword123!"), role="owner"))
            db.commit()
    r = client.post("/api/v1/auth/login", json={"username": "p6owner", "password": "StrongPassword123!"})
    assert r.status_code == 200
    return r.json()["csrf_token"]


def test_registered_adapters_expose_unique_capability_descriptors():
    for key in (
        "proxmox",
        "proxmoxbackupserver",
        "truenas",
        "portainer",
        "adguard",
        "jellyfin",
        "immich",
        "qbittorrent",
        "grafana",
        "prometheus",
        "glances",
        "uptimekuma",
        "gotify",
        "gitea",
        "tailscale",
        "customapi",
    ):
        assert key in ADAPTERS
    descriptors = [adapter.descriptor() for adapter in list_adapters()]
    assert len({item.adapter_type for item in descriptors}) == len(descriptors)
    assert all(item.capabilities for item in descriptors)
    assert all("health" in item.capabilities for item in descriptors)


def test_virtualization_storage_and_docker_endpoints(monkeypatch):
    with TestClient(app) as client:
        csrf = _auth_owner(client)

        # Register Proxmox, TrueNAS, PBS, Portainer, AdGuard
        pve = client.post(
            "/api/v1/integrations",
            json={
                "name": "PVE Main",
                "adapter_type": "proxmox",
                "base_url": "https://192.168.1.10:8006",
                "verify_ssl": False,
                "secrets": {"token_id": "audit@pam!os", "token_secret": "sec1"},
            },
            headers={"X-CSRF-Token": csrf},
        ).json()

        client.post(
            "/api/v1/integrations",
            json={
                "name": "TrueNAS Main",
                "adapter_type": "truenas",
                "base_url": "http://192.168.1.11",
                "secrets": {"api_key": "tn-key"},
            },
            headers={"X-CSRF-Token": csrf},
        )

        client.post(
            "/api/v1/integrations",
            json={
                "name": "PBS Main",
                "adapter_type": "proxmoxbackupserver",
                "base_url": "https://192.168.1.13:8007",
                "verify_ssl": False,
                "secrets": {"token_id": "os@pbs!tok", "token_secret": "sec2"},
            },
            headers={"X-CSRF-Token": csrf},
        )

        port = client.post(
            "/api/v1/integrations",
            json={
                "name": "Portainer STB",
                "adapter_type": "portainer",
                "base_url": "http://192.168.1.3:9000",
                "secrets": {"api_key": "ptr-key"},
            },
            headers={"X-CSRF-Token": csrf},
        ).json()

        client.post(
            "/api/v1/integrations",
            json={
                "name": "AdGuard Main",
                "adapter_type": "adguard",
                "base_url": "http://192.168.1.3",
                "secrets": {"username": "admin", "password": "pw"},
            },
            headers={"X-CSRF-Token": csrf},
        )

        class FakeHttp:
            def __init__(self, payload):
                self._payload = payload
                self.content = b"{}"

            def raise_for_status(self):
                return None

            def json(self):
                return self._payload

        def fake_request(method="GET", url="", **kwargs):
            if "/api2/json/cluster/resources" in url:
                return FakeHttp(
                    {
                        "data": [
                            {"type": "node", "node": "pve", "status": "online", "cpu": 0.25, "mem": 4_000, "maxmem": 8_000},
                            {"type": "qemu", "vmid": 201, "name": "truenas", "node": "pve", "status": "running"},
                            {"type": "lxc", "vmid": 101, "name": "omada", "node": "pve", "status": "stopped"},
                        ]
                    }
                )
            if "/status/start" in url:
                return FakeHttp({"data": "UPID:pve:1"})
            if "/api/v2.0/pool" in url:
                return FakeHttp([{"name": "tank", "healthy": True, "status": "ONLINE"}])
            if "/api2/json/status/datastore-usage" in url:
                return FakeHttp({"data": [{"store": "backup", "used": 100, "total": 1000}]})
            if url.endswith("/api/endpoints"):
                return FakeHttp([{"Id": 1, "Name": "local", "Snapshots": [{"RunningContainerCount": 3}]}])
            if "/docker/containers/json" in url:
                return FakeHttp([{"Id": "abc123def456", "Names": ["/caddy"], "Image": "caddy:2", "State": "running"}])
            if "/docker/containers/abc123def456/restart" in url:
                return FakeHttp({})
            if "/control/status" in url:
                return FakeHttp({"protection_enabled": True})
            if "/control/stats" in url:
                return FakeHttp({"num_dns_queries": 1000, "num_blocked_filtering": 250})
            return FakeHttp({})

        import app.integrations.base as base_mod

        monkeypatch.setattr(base_mod.httpx, "request", fake_request)

        # Virtualization overview & allowlisted start action
        viz = client.get("/api/v1/virtualization/overview")
        assert viz.status_code == 200
        assert viz.json()[0]["guests"][0]["name"] == "omada"

        act = client.post(
            f"/api/v1/virtualization/{pve['id']}/guests/pve/lxc/101/start",
            headers={"X-CSRF-Token": csrf},
        )
        assert act.status_code == 200
        assert act.json()["ok"] is True

        # Disallowed action rejected
        bad_act = client.post(
            f"/api/v1/virtualization/{pve['id']}/guests/pve/lxc/101/destroy",
            headers={"X-CSRF-Token": csrf},
        )
        assert bad_act.status_code == 400

        bad_vmid = client.post(
            f"/api/v1/virtualization/{pve['id']}/guests/pve/lxc/0/start",
            headers={"X-CSRF-Token": csrf},
        )
        assert bad_vmid.status_code == 400

        # Storage overview
        st = client.get("/api/v1/storage/overview").json()
        assert st["truenas"][0]["pools"][0]["name"] == "tank"
        assert st["pbs"][0]["datastores"][0]["store"] == "backup"

        # Docker overview & restart action
        dk = client.get("/api/v1/docker/overview").json()
        assert dk[0]["endpoints"][0]["containers"][0]["Image"] == "caddy:2"
        dk_act = client.post(
            f"/api/v1/docker/{port['id']}/containers/1/abc123def456/restart",
            headers={"X-CSRF-Token": csrf},
        )
        assert dk_act.status_code == 200

        # Widgets across all 5 integrations
        w = client.get("/api/v1/widgets?force=true").json()
        by_type = {x["adapter_type"]: x for x in w}
        assert by_type["adguard"]["metrics"][2]["value"] == "25.0%"
        assert by_type["proxmox"]["metrics"][0]["value"] == "1/1"
