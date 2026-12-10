"""Phase 4 tests for Service Catalog CRUD, SSRF policy, probing, and YAML import."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_svc_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'svc_test.db').as_posix()}"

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
                "username": "svcowner",
                "password": "StrongPassword123!",
                "timezone": "Asia/Jakarta",
                "language": "en",
            },
        )
        assert r.status_code == 201
        return r.json()["csrf_token"]

    with SessionLocal() as db:
        if not db.query(User).filter(User.username == "svcowner").first():
            db.add(User(username="svcowner", password_hash=hash_password("StrongPassword123!"), role="owner"))
            db.commit()
    r = client.post("/api/v1/auth/login", json={"username": "svcowner", "password": "StrongPassword123!"})
    assert r.status_code == 200
    return r.json()["csrf_token"]


def test_service_catalog_crud_ssrf_probe_and_yaml_import(monkeypatch):
    with TestClient(app) as client:
        assert client.get("/api/v1/services").status_code == 401
        csrf = _auth_owner(client)

        # SSRF / invalid scheme rejected
        bad_url = client.post(
            "/api/v1/services",
            json={"name": "Meta", "url": "http://169.254.169.254/latest/meta-data"},
            headers={"X-CSRF-Token": csrf},
        )
        assert bad_url.status_code == 422

        bad_scheme = client.post(
            "/api/v1/services",
            json={"name": "File", "url": "file:///etc/passwd"},
            headers={"X-CSRF-Token": csrf},
        )
        assert bad_scheme.status_code == 422

        # Create valid service
        c_resp = client.post(
            "/api/v1/services",
            json={
                "name": "Proxmox VE",
                "description": "Primary hypervisor",
                "url": "https://192.168.1.10:8006",
                "group_name": "Infrastructure",
                "tags": ["hypervisor", "core"],
                "probe_kind": "http",
                "verify_ssl": False,
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert c_resp.status_code == 201
        svc = c_resp.json()
        sid = svc["id"]
        assert svc["ip_address"] == "192.168.1.10"
        assert svc["tags"] == ["hypervisor", "core"]

        # Phase 1 PATCH contract: unspecified catalog fields survive partial edits.
        partial = client.patch(
            f"/api/v1/services/{sid}",
            json={"description": "Primary hypervisor cluster", "metadata": {"owner": "infra"}},
            headers={"X-CSRF-Token": csrf},
        )
        assert partial.status_code == 200
        assert partial.json()["description"] == "Primary hypervisor cluster"
        assert partial.json()["url"] == "https://192.168.1.10:8006"
        assert partial.json()["metadata"] == {"owner": "infra"}

        # Toggle favorite & filter
        fav_resp = client.patch(f"/api/v1/services/{sid}/favorite", headers={"X-CSRF-Token": csrf})
        assert fav_resp.status_code == 200
        assert fav_resp.json()["is_favorite"] is True

        favs = client.get("/api/v1/services?favorite=true&tag=core").json()
        assert len(favs) == 1
        assert favs[0]["id"] == sid

        # Legacy YAML import
        sample_yaml = """
- Media:
  - Jellyfin:
      icon: jellyfin.png
      href: http://192.168.1.111:8096/
      description: Media server
      siteMonitor: http://192.168.1.111:8096/
  - FutureApp:
      href: http://192.168.1.99:9000/?planned=1
      description: Planned service
"""
        imp = client.post(
            "/api/v1/services/import-yaml",
            json={"yaml_content": sample_yaml},
            headers={"X-CSRF-Token": csrf},
        )
        assert imp.status_code == 200
        assert imp.json()["imported"] == 2
        assert "Media" in imp.json()["groups"]

        # Probe all non-planned services (mock httpx.get)
        class FakeProbeResp:
            def __init__(self, code: int):
                self.status_code = code

        import app.services.catalog as cat_svc

        monkeypatch.setattr(
            cat_svc.httpx,
            "get",
            lambda url, **kw: FakeProbeResp(200 if "8006" in url else 503),
        )
        probed = client.post("/api/v1/services/probe", headers={"X-CSRF-Token": csrf})
        assert probed.status_code == 200
        statuses = {s["name"]: s["last_status"] for s in probed.json()}
        assert statuses["Proxmox VE"] == "up"
        assert statuses["Jellyfin"] == "down"

        ov = client.get("/api/v1/dashboard/overview").json()
        assert ov["services_total"] == 2
        assert ov["services_online"] == 1

        # Delete service
        del_r = client.delete(f"/api/v1/services/{sid}", headers={"X-CSRF-Token": csrf})
        assert del_r.status_code == 200
