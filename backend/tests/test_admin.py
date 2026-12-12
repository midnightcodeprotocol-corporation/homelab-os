"""Phase 11 tests for Admin user/role management, backup/restore, and diagnostics."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_p11_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'p11_test.db').as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models.auth import User  # noqa: E402
from app.security.crypto import hash_password  # noqa: E402
from app.security.rate_limit import login_rate_limiter  # noqa: E402


def _auth_owner(client: TestClient) -> tuple[str, int]:
    login_rate_limiter.reset("testclient")
    token_file = Path(_TMP_DIR) / "setup.token"
    if token_file.exists():
        tok = token_file.read_text(encoding="utf-8").strip()
        r = client.post(
            "/api/v1/auth/setup",
            json={
                "setup_token": tok,
                "username": "p11owner",
                "password": "StrongPassword123!",
                "timezone": "Asia/Jakarta",
                "language": "en",
            },
        )
        assert r.status_code == 201
        return r.json()["csrf_token"], r.json()["id"]

    with SessionLocal() as db:
        u = db.query(User).filter(User.username == "p11owner").first()
        if not u:
            u = User(username="p11owner", password_hash=hash_password("StrongPassword123!"), role="owner")
            db.add(u)
            db.commit()
            db.refresh(u)
    r = client.post("/api/v1/auth/login", json={"username": "p11owner", "password": "StrongPassword123!"})
    assert r.status_code == 200
    return r.json()["csrf_token"], r.json()["id"]


def test_admin_users_backup_restore_and_diagnostics():
    with TestClient(app) as client:
        assert client.get("/api/v1/admin/users").status_code == 401
        csrf, owner_id = _auth_owner(client)

        # Last active owner cannot be demoted and nobody can disable themselves
        demote = client.patch(
            f"/api/v1/admin/users/{owner_id}",
            json={"role": "viewer"},
            headers={"X-CSRF-Token": csrf},
        )
        assert demote.status_code == 400
        self_disable = client.patch(
            f"/api/v1/admin/users/{owner_id}",
            json={"is_active": False},
            headers={"X-CSRF-Token": csrf},
        )
        assert self_disable.status_code == 400

        # Create operator user
        u = client.post(
            "/api/v1/admin/users",
            json={"username": "op1", "password": "OperatorPassword123!", "role": "operator"},
            headers={"X-CSRF-Token": csrf},
        )
        assert u.status_code == 201
        op_id = u.json()["id"]

        assert (
            client.patch(
                f"/api/v1/admin/users/{op_id}",
                json={"role": "admin"},
                headers={"X-CSRF-Token": csrf},
            ).json()["role"]
            == "admin"
        )

        # Create a service, export backup, delete service, then restore
        svc = client.post(
            "/api/v1/services",
            json={"name": "BackupTestSvc", "url": "http://192.168.1.55:8080", "group_name": "Test"},
            headers={"X-CSRF-Token": csrf},
        ).json()
        root_dev = client.post(
            "/api/v1/network/devices",
            json={"slug": "backup-router", "name": "Backup Router", "device_type": "router"},
            headers={"X-CSRF-Token": csrf},
        ).json()
        child_dev = client.post(
            "/api/v1/network/devices",
            json={
                "slug": "backup-node",
                "name": "Backup Node",
                "device_type": "server",
                "parent_slug": "backup-router",
                "links": ["backup-router"],
            },
            headers={"X-CSRF-Token": csrf},
        ).json()
        assert child_dev["links"] == ["backup-router"]
        field_def = client.put(
            "/api/v1/dashboard/preferences",
            json={"layout": {"customFields": [
                {"id": "custom-backup-field", "key": "rack", "label": "Rack", "target": "device", "visible": True, "order": 0},
            ]}},
            headers={"X-CSRF-Token": csrf},
        )
        assert field_def.status_code == 200

        exp = client.post("/api/v1/admin/backups/export", headers={"X-CSRF-Token": csrf})
        assert exp.status_code == 200
        fname = exp.json()["filename"]

        download = client.get(f"/api/v1/admin/backups/{fname}/download")
        assert download.status_code == 200
        assert download.headers["content-type"].startswith("application/json")

        upload = client.post(
            "/api/v1/admin/backups/upload",
            files={"file": ("local-copy.json", download.content, "application/json")},
            headers={"X-CSRF-Token": csrf},
        )
        assert upload.status_code == 201
        assert upload.json()["filename"].startswith("uploaded-")

        invalid_upload = client.post(
            "/api/v1/admin/backups/upload",
            files={"file": ("invalid.json", b'{"schema_version": 99}', "application/json")},
            headers={"X-CSRF-Token": csrf},
        )
        assert invalid_upload.status_code == 400

        client.delete(f"/api/v1/services/{svc['id']}", headers={"X-CSRF-Token": csrf})
        assert len(client.get("/api/v1/services").json()) == 0
        client.delete(f"/api/v1/network/devices/{child_dev['id']}", headers={"X-CSRF-Token": csrf})
        client.delete(f"/api/v1/network/devices/{root_dev['id']}", headers={"X-CSRF-Token": csrf})

        rest = client.post(
            "/api/v1/admin/backups/restore",
            json={"filename": fname},
            headers={"X-CSRF-Token": csrf},
        )
        assert rest.status_code == 200
        assert rest.json()["restored"]["services"] == 1
        assert len(client.get("/api/v1/services").json()) == 1
        restored_devices = {
            device["slug"]: device for device in client.get("/api/v1/network/topology").json()["devices"]
        }
        assert restored_devices["backup-node"]["parent_slug"] == "backup-router"
        assert restored_devices["backup-node"]["links"] == ["backup-router"]
        restored_fields = client.get("/api/v1/dashboard/preferences").json()["layout"]["customFields"]
        assert "custom-backup-field" in [field["id"] for field in restored_fields]

        # Diagnostics
        diag = client.get("/api/v1/admin/diagnostics")
        assert diag.status_code == 200
        assert diag.json()["counts"]["users"] >= 2
        assert "proxmox" in diag.json()["registered_adapters"]

        # Clean up restored test service so subsequent tests see clean catalog
        for item in client.get("/api/v1/services").json():
            if item["name"] == "BackupTestSvc":
                client.delete(f"/api/v1/services/{item['id']}", headers={"X-CSRF-Token": csrf})

        # Account edit can reset a password; old credentials stop working.
        reset = client.patch(
            f"/api/v1/admin/users/{op_id}",
            json={"password": "ResetOperatorPassword456!"},
            headers={"X-CSRF-Token": csrf},
        )
        assert reset.status_code == 200
        assert (
            client.post(
                "/api/v1/auth/login",
                json={"username": "op1", "password": "OperatorPassword123!"},
            ).status_code
            == 401
        )
        login_new = client.post(
            "/api/v1/auth/login",
            json={"username": "op1", "password": "ResetOperatorPassword456!"},
        )
        assert login_new.status_code == 200
