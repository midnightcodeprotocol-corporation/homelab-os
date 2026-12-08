"""3.2.0 topology editor: PATCH validation for parent/links and editable fields."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_editor_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'editor_test.db').as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models.auth import User  # noqa: E402
from app.security.crypto import hash_password  # noqa: E402
from app.security.rate_limit import login_rate_limiter  # noqa: E402


def _login(client: TestClient, username: str, role: str) -> str:
    login_rate_limiter.reset("testclient")
    with SessionLocal() as db:
        if not db.query(User).filter(User.username == username).first():
            db.add(User(username=username, password_hash=hash_password("StrongPassword123!"), role=role))
            db.commit()
    r = client.post("/api/v1/auth/login", json={"username": username, "password": "StrongPassword123!"})
    assert r.status_code == 200
    return r.json()["csrf_token"]


def _create(client: TestClient, csrf: str, **body) -> dict:
    r = client.post("/api/v1/network/devices", json=body, headers={"X-CSRF-Token": csrf})
    assert r.status_code == 201, r.text
    return r.json()


def test_patch_device_topology_fields():
    with TestClient(app) as client:
        csrf = _login(client, "editorowner", "owner")
        h = {"X-CSRF-Token": csrf}

        gw = _create(client, csrf, slug="ed-gw", name="Gateway", device_type="router")
        sw = _create(client, csrf, slug="ed-sw", name="Switch", device_type="switch", parent_slug="ed-gw")
        srv = _create(client, csrf, slug="ed-srv", name="Server", parent_slug="ed-sw")

        ok = client.patch(
            f"/api/v1/network/devices/{srv['id']}",
            json={"name": "Server A", "device_type": "vm", "links": ["ed-gw"], "notes": "rack 1"},
            headers=h,
        )
        assert ok.status_code == 200, ok.text
        body = ok.json()
        assert body["name"] == "Server A"
        assert body["device_type"] == "vm"
        assert body["links"] == ["ed-gw"]
        assert body["parent_slug"] == "ed-sw"
        assert body["notes"] == "rack 1"

        # Omitting links keeps them; IP-only patch still works.
        ip_only = client.patch(f"/api/v1/network/devices/{srv['id']}", json={"ip_address": "10.0.0.5"}, headers=h)
        assert ip_only.status_code == 200
        assert ip_only.json()["links"] == ["ed-gw"]

        assert client.patch(
            f"/api/v1/network/devices/{srv['id']}", json={"parent_slug": "ed-srv"}, headers=h
        ).status_code == 422
        assert client.patch(
            f"/api/v1/network/devices/{srv['id']}", json={"links": ["ed-srv"]}, headers=h
        ).status_code == 422
        assert client.patch(
            f"/api/v1/network/devices/{srv['id']}", json={"links": ["nope"]}, headers=h
        ).status_code == 422
        assert client.patch(
            f"/api/v1/network/devices/{srv['id']}", json={"links": ["ed-gw", "ed-gw"]}, headers=h
        ).status_code == 422
        assert client.patch(
            f"/api/v1/network/devices/{srv['id']}", json={"name": "   "}, headers=h
        ).status_code == 422
        # gw -> srv would close the loop gw <- sw <- srv.
        cycle = client.patch(f"/api/v1/network/devices/{gw['id']}", json={"parent_slug": "ed-srv"}, headers=h)
        assert cycle.status_code == 422
        assert "cycle" in cycle.json()["detail"]

        # Re-parent and clear links / parent.
        moved = client.patch(
            f"/api/v1/network/devices/{srv['id']}", json={"parent_slug": "ed-gw", "links": []}, headers=h
        )
        assert moved.status_code == 200
        assert moved.json()["parent_slug"] == "ed-gw"
        assert moved.json()["links"] == []
        cleared = client.patch(f"/api/v1/network/devices/{sw['id']}", json={"parent_slug": ""}, headers=h)
        assert cleared.status_code == 200
        assert cleared.json()["parent_slug"] == ""

        topo = client.get("/api/v1/network/topology").json()["devices"]
        by_slug = {d["slug"]: d for d in topo}
        assert by_slug["ed-srv"]["parent_slug"] == "ed-gw"
        assert by_slug["ed-srv"]["device_type"] == "vm"
        assert by_slug["ed-sw"]["parent_slug"] == ""

    with TestClient(app) as viewer_client:
        viewer_csrf = _login(viewer_client, "editorviewer", "viewer")
        denied = viewer_client.patch(
            f"/api/v1/network/devices/{srv['id']}",
            json={"links": ["ed-sw"]},
            headers={"X-CSRF-Token": viewer_csrf},
        )
        assert denied.status_code == 403
