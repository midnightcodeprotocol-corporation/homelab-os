"""Phase-one regression checks for legacy and new API contracts."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_phase1_contract_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'contract.db').as_posix()}"
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal
from app.main import app
from app.models.auth import User
from app.models.system import AppSetting
from app.security.crypto import hash_password
from app.security.rate_limit import login_rate_limiter


def test_legacy_settings_and_phase1_preferences_are_independent():
    login_rate_limiter.reset("testclient")
    with TestClient(app) as client:
        with SessionLocal() as db:
            user = db.query(User).filter(User.username == "phase1-contract-owner").first()
            if user is None:
                user = User(username="phase1-contract-owner", password_hash=hash_password("StrongPassword123!"), role="owner")
                db.add(user)
            setting = db.get(AppSetting, "ui_preferences")
            if setting is None:
                db.add(AppSetting(key="ui_preferences", value='{"theme":"dark","accent_color":"#123456"}'))
            else:
                setting.value = '{"theme":"dark","accent_color":"#123456"}'
            db.commit()
        login = client.post("/api/v1/auth/login", json={"username": "phase1-contract-owner", "password": "StrongPassword123!"})
        assert login.status_code == 200
        csrf = login.json()["csrf_token"]
        headers = {"X-CSRF-Token": csrf}

        legacy = client.get("/api/v1/settings")
        assert legacy.status_code == 200
        assert legacy.json()["theme"] == "dark"

        updated = client.put("/api/v1/dashboard/preferences", json={"preset_id": "ocean", "blur_px": 22}, headers=headers)
        assert updated.status_code == 200
        assert updated.json()["preset_id"] == "ocean"
        assert client.get("/api/v1/settings").json()["theme"] == "dark"
        assert client.get("/api/v1/dashboard/preferences").json()["preset_id"] == "ocean"


def test_custom_field_definitions_are_role_controlled_but_visibility_is_personal():
    def login_user(client, username):
        login_rate_limiter.reset("testclient")
        response = client.post("/api/v1/auth/login", json={"username": username, "password": "StrongPassword123!"})
        assert response.status_code == 200
        return {"X-CSRF-Token": response.json()["csrf_token"]}

    with TestClient(app) as client:
        with SessionLocal() as db:
            for username, role in (("phase1-viewer-fields", "viewer"), ("phase1-admin-fields", "admin")):
                user = db.query(User).filter(User.username == username).first()
                if user is None:
                    db.add(User(username=username, password_hash=hash_password("StrongPassword123!"), role=role))
                else:
                    user.role = role
            db.commit()
        viewer_headers = login_user(client, "phase1-viewer-fields")
        denied_definition = client.put(
            "/api/v1/dashboard/preferences",
            json={"layout": {"customFields": [{"id": "custom-forged", "key": "admin_flag", "label": "Forged", "target": "device", "visible": True, "order": 99}]}},
            headers=viewer_headers,
        )
        assert denied_definition.status_code == 200
        denied_ids = [field["id"] for field in denied_definition.json()["layout"]["customFields"]]
        assert "custom-forged" not in denied_ids
        assert "s-ip" in denied_ids

        personal = client.put(
            "/api/v1/dashboard/preferences",
            json={"layout": {"customFields": [{"id": "s-ip", "key": "renamed", "label": "Forged label", "target": "widget", "visible": False, "order": 4}]}},
            headers=viewer_headers,
        )
        assert personal.status_code == 200
        personal_field = next(field for field in personal.json()["layout"]["customFields"] if field["id"] == "s-ip")
        assert (personal_field["key"], personal_field["label"], personal_field["target"]) == ("ip_address", "IP Address", "service")
        assert personal_field["visible"] is False
        assert personal_field["order"] == 4

        admin_headers = login_user(client, "phase1-admin-fields")
        allowed_definition = client.put(
            "/api/v1/dashboard/preferences",
            json={"layout": {"customFields": [{"id": "custom-approved", "key": "rack", "label": "Rack", "target": "device", "visible": True, "order": 0}]}},
            headers=admin_headers,
        )
        assert allowed_definition.status_code == 200
        admin_fields = allowed_definition.json()["layout"]["customFields"]
        assert "custom-approved" in [field["id"] for field in admin_fields]
        assert "w-summary" in [field["id"] for field in admin_fields]

        viewer_headers = login_user(client, "phase1-viewer-fields")
        viewer_view = client.get("/api/v1/dashboard/preferences", headers=viewer_headers)
        viewer_fields = {
            field["id"]: field for field in viewer_view.json()["layout"]["customFields"]
        }
        assert viewer_fields["custom-approved"]["label"] == "Rack"
        assert viewer_fields["s-ip"]["visible"] is False

        viewer_rename = client.put(
            "/api/v1/dashboard/preferences",
            json={"layout": {"customFields": [
                {"id": "custom-approved", "key": "forged_key", "label": "Forged Rack", "target": "service", "visible": True, "order": 0},
                {"id": "s-ip", "visible": True, "order": 2},
            ]}},
            headers=viewer_headers,
        )
        assert viewer_rename.status_code == 200
        renamed_fields = {
            field["id"]: field for field in viewer_rename.json()["layout"]["customFields"]
        }
        assert renamed_fields["custom-approved"]["label"] == "Rack"
        assert renamed_fields["custom-approved"]["key"] == "rack"
        assert renamed_fields["custom-approved"]["target"] == "device"
        assert renamed_fields["s-ip"]["visible"] is True
