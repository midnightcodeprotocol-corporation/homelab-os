"""Phase 3 tests for settings, weather, quick notes, and dashboard overview."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_dash_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'dash_test.db').as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models.auth import User  # noqa: E402
from app.security.crypto import hash_password  # noqa: E402
from app.security.rate_limit import login_rate_limiter  # noqa: E402


def test_dashboard_settings_weather_and_quick_notes(monkeypatch):
    login_rate_limiter.reset("testclient")
    with TestClient(app) as client:
        # Unauthenticated requests are blocked
        assert client.get("/api/v1/settings").status_code == 401
        assert client.get("/api/v1/quick-notes").status_code == 401
        assert client.get("/api/v1/dashboard/overview").status_code == 401

        # Complete setup as owner if needed
        token_file = Path(_TMP_DIR) / "setup.token"
        if token_file.exists():
            tok = token_file.read_text(encoding="utf-8").strip()
            r = client.post(
                "/api/v1/auth/setup",
                json={
                    "setup_token": tok,
                    "username": "dashowner",
                    "password": "StrongPassword123!",
                    "timezone": "Asia/Jakarta",
                    "language": "en",
                },
            )
            assert r.status_code == 201
            csrf = r.json()["csrf_token"]
        else:
            with SessionLocal() as db:
                if not db.query(User).filter(User.username == "dashowner").first():
                    db.add(User(username="dashowner", password_hash=hash_password("StrongPassword123!"), role="owner"))
                    db.commit()
            r = client.post("/api/v1/auth/login", json={"username": "dashowner", "password": "StrongPassword123!"})
            assert r.status_code == 200
            csrf = r.json()["csrf_token"]

        # Read default settings & disabled weather
        s_resp = client.get("/api/v1/settings")
        assert s_resp.status_code == 200
        assert s_resp.json()["weather_enabled"] is False
        assert client.get("/api/v1/dashboard/weather").json()["status"] == "disabled"

        # Enable weather without coordinates -> unconfigured
        u1 = client.put(
            "/api/v1/settings",
            json={"weather_enabled": True, "weather_location": "Surabaya"},
            headers={"X-CSRF-Token": csrf},
        )
        assert u1.status_code == 200
        assert client.get("/api/v1/dashboard/weather").json()["status"] == "unconfigured"

        # Configure coordinates & mock Open-Meteo
        class FakeResp:
            def raise_for_status(self):
                return None

            def json(self):
                return {"current": {"temperature_2m": 31.4, "weather_code": 2}}

        import app.services.dashboard as dash_svc

        monkeypatch.setattr(dash_svc.httpx, "get", lambda *a, **kw: FakeResp())
        u2 = client.put(
            "/api/v1/settings",
            json={"weather_lat": -7.2575, "weather_lon": 112.7521, "theme": "light"},
            headers={"X-CSRF-Token": csrf},
        )
        assert u2.status_code == 200
        assert u2.json()["theme"] == "light"
        wx = client.get("/api/v1/dashboard/weather").json()
        assert wx["status"] == "ok"
        assert wx["temperature_c"] == 31.4
        assert wx["condition"] == "Partly cloudy"

        # Quick notes CRUD
        note_create = client.post(
            "/api/v1/quick-notes",
            json={"content": "Check Proxmox backup status"},
            headers={"X-CSRF-Token": csrf},
        )
        assert note_create.status_code == 201
        note_id = note_create.json()["id"]

        notes_list = client.get("/api/v1/quick-notes").json()
        assert any(n["id"] == note_id for n in notes_list)

        ov = client.get("/api/v1/dashboard/overview").json()
        assert ov["notes_count"] >= 1

        del_resp = client.delete(f"/api/v1/quick-notes/{note_id}", headers={"X-CSRF-Token": csrf})
        assert del_resp.status_code == 200
