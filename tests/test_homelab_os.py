"""Unit tests untuk Homelab OS dan sistem plugin widget."""
import os
import sys
import tempfile

# Siapkan direktori test terisolasi sebelum mengimpor core/app
_TMP = tempfile.mkdtemp(prefix="homelab_os_test_")
os.environ["CONFIG_DIR"] = os.path.join(os.path.dirname(__file__), "..", "examples")
os.environ["DATA_DIR"] = _TMP
os.environ["IMAGES_DIR"] = os.path.join(os.path.dirname(__file__), "..", "images")
os.environ["ENV_FILE"] = os.path.join(os.path.dirname(__file__), "..", ".env.example")

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "os")))

import app  # noqa: E402
from widgets import _missing_creds, _resolve_obj, PROVIDERS  # noqa: E402


def test_health_endpoint():
    client = app.app.test_client()
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.get_json() == {"ok": True}


def test_widgets_endpoint():
    client = app.app.test_client()
    resp = client.get("/api/widgets")
    assert resp.status_code == 200
    data = resp.get_json()
    assert isinstance(data, dict)


def test_home_page_renders():
    client = app.app.test_client()
    resp = client.get("/")
    assert resp.status_code == 200
    assert b"Homelab OS" in resp.data


def test_widget_env_resolution_and_missing_creds():
    raw = {"type": "adguard", "url": "http://10.0.0.2", "username": "{{HOMEPAGE_VAR_USER}}", "password": "{{HOMEPAGE_VAR_PASS}}"}
    resolved_empty = _resolve_obj(raw, {})
    assert _missing_creds(raw, resolved_empty) is True

    resolved_ok = _resolve_obj(raw, {"HOMEPAGE_VAR_USER": "admin", "HOMEPAGE_VAR_PASS": "secret"})
    assert _missing_creds(raw, resolved_ok) is False
    assert resolved_ok["username"] == "admin"


def test_builtin_providers_registered():
    for name in ("adguard", "proxmox", "proxmoxbackupserver", "truenas", "portainer", "jellyfin", "immich", "qbittorrent", "prometheus", "glances"):
        assert name in PROVIDERS


def test_prometheus_and_glances_widgets(monkeypatch):
    import widgets.providers as P

    def fake_fetch(url, headers=None, timeout=3.0, data=None):
        if "/api/v1/targets" in url:
            return {"data": {"activeTargets": [{"health": "up"}, {"health": "down"}]}}
        if "/api/4/cpu" in url:
            return {"total": 24.4}
        if "/api/4/mem" in url:
            return {"percent": 61.2}
        return {}

    monkeypatch.setattr(P, "fetch_json", fake_fetch)
    assert P.w_prometheus({"url": "http://127.0.0.1:9090"}) == [{"label": "Targets", "value": "1/2 up"}]
    assert P.w_glances({"url": "http://127.0.0.1:61208"}) == [{"label": "CPU", "value": "24%"}, {"label": "RAM", "value": "61%"}]


def test_csrf_origin_blocks_cross_origin_post():
    client = app.app.test_client()
    resp = client.post("/api/logout", headers={"Origin": "https://evil.example"})
    assert resp.status_code == 403
