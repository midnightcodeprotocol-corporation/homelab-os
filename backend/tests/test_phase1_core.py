"""Regression coverage for phase-one URL policy and durable dashboard APIs."""
import os
import sys
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_phase1_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'phase1.db').as_posix()}"
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal
from app.main import app
from app.models.auth import User
from app.security.crypto import hash_password
from app.security.rate_limit import login_rate_limiter
from app.security.url_policy import validate_url
from app.services.integrations import _decrypt_secrets, save_secrets


def _login(client: TestClient) -> str:
    login_rate_limiter.reset("testclient")
    with SessionLocal() as db:
        user = db.query(User).filter(User.username == "phase1owner").first()
        if user is None:
            db.add(User(username="phase1owner", password_hash=hash_password("StrongPassword123!"), role="owner"))
            db.commit()
    response = client.post("/api/v1/auth/login", json={"username": "phase1owner", "password": "StrongPassword123!"})
    assert response.status_code == 200
    return response.json()["csrf_token"]


def test_contextual_url_policy_allows_internal_but_blocks_unsafe_targets(monkeypatch):
    assert validate_url("https://192.168.1.10", "INTERNAL_INTEGRATION") == "https://192.168.1.10"
    with pytest.raises(ValueError):
        validate_url("http://127.0.0.1", "INTERNAL_INTEGRATION")
    with pytest.raises(ValueError):
        validate_url("http://169.254.169.254/latest/meta-data", "INTERNAL_INTEGRATION")
    with pytest.raises(ValueError):
        validate_url("file:///etc/passwd", "EXTERNAL_MEDIA_FEED")
    with pytest.raises(ValueError):
        validate_url("http://192.168.1.10/image.png", "EXTERNAL_MEDIA_FEED")
    with pytest.raises(ValueError):
        validate_url("http://router.local/image.png", "EXTERNAL_MEDIA_FEED")


def test_masked_or_blank_secret_values_preserve_existing_secret():
    original = save_secrets("", {"token": "real-secret"})
    for masked in (None, "", "********", "••••••••"):
        updated = save_secrets(original, {"token": masked}, merge=True)
        assert _decrypt_secrets(updated) == {"token": "real-secret"}


def test_dashboard_preferences_upload_shortcut_and_static_persistence():
    # Minimal valid PNG signature; the endpoint intentionally validates signatures only.
    png = b"\x89PNG\r\n\x1a\n" + b"phase1-test-payload"
    with TestClient(app) as client:
        csrf = _login(client)
        headers = {"X-CSRF-Token": csrf}

        preferences = client.put(
            "/api/v1/dashboard/preferences",
            json={"background_type": "image", "background_url": "/static/backgrounds/test.png", "blur_px": 18},
            headers=headers,
        )
        assert preferences.status_code == 200, preferences.text
        assert preferences.json()["blur_px"] == 18
        assert client.get("/api/v1/dashboard/preferences").json()["background_url"] == "/static/backgrounds/test.png"

        upload = client.post("/api/v1/dashboard/background/upload", files={"file": ("fake.svg", png, "image/svg+xml")}, headers=headers)
        assert upload.status_code == 201, upload.text
        asset = upload.json()
        assert asset["filename"].endswith(".png")
        served = client.get(asset["url_path"])
        assert served.status_code == 200
        assert served.headers["X-Content-Type-Options"] == "nosniff"

        rejected = client.post("/api/v1/dashboard/background/upload", files={"file": ("image.png", b"<svg/>", "image/png")}, headers=headers)
        assert rejected.status_code == 415

        created = client.post(
            "/api/v1/dashboard/shortcuts",
            json={"title": "NAS", "url": "https://192.168.1.11", "category": "Storage"},
            headers=headers,
        )
        assert created.status_code == 201, created.text
        shortcut_id = created.json()["id"]
        patched = client.patch(f"/api/v1/dashboard/shortcuts/{shortcut_id}", json={"is_favorite": False}, headers=headers)
        assert patched.status_code == 200
        assert patched.json()["is_favorite"] is False
        assert client.post("/api/v1/dashboard/shortcuts/reorder", json=[shortcut_id], headers=headers).status_code == 200
        assert client.delete(f"/api/v1/dashboard/shortcuts/{shortcut_id}", headers=headers).status_code == 200
        assert client.delete(f"/api/v1/dashboard/background/recent/{asset['id']}", headers=headers).status_code == 200

