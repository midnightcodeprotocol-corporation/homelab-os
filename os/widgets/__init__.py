"""Sistem plugin widget native Homelab OS."""
import time
import threading
from concurrent.futures import ThreadPoolExecutor
from core import res
from widgets.providers import PROVIDERS

_CACHE = {"ts": 0.0, "data": {}}
_LOCK = threading.Lock()
_TTL = 20.0


def _resolve_obj(obj, env: dict):
    if isinstance(obj, str):
        return res(obj, env)
    if isinstance(obj, dict):
        return {k: _resolve_obj(v, env) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_resolve_obj(v, env) for v in obj]
    return obj


def _missing_creds(raw: dict, resolved: dict) -> bool:
    """Deteksi apakah placeholder {{HOMEPAGE_VAR_...}} masih kosong di .env."""
    for k, rv in raw.items():
        if isinstance(rv, str) and "{{HOMEPAGE_VAR_" in rv and not str(resolved.get(k, "")).strip():
            return True
    return False


def _run_one(name: str, raw_widget: dict, env: dict) -> tuple[str, dict]:
    wtype = str(raw_widget.get("type", "")).lower()
    fn = PROVIDERS.get(wtype)
    if not fn:
        return name, {"type": wtype, "status": "unsupported", "metrics": []}
    cfg = _resolve_obj(raw_widget, env)
    if _missing_creds(raw_widget, cfg):
        return name, {"type": wtype, "status": "unconfigured", "metrics": []}
    try:
        metrics = fn(cfg)
        return name, {"type": wtype, "status": "ok", "metrics": metrics[:4]}
    except Exception as e:
        return name, {"type": wtype, "status": "error", "error": str(e)[:120], "metrics": []}


def collect_widgets(flat_services: list, env: dict, force: bool = False) -> dict:
    """Kumpulkan metrik widget untuk semua layanan yang memiliki blok `widget`."""
    now = time.time()
    with _LOCK:
        if not force and (now - _CACHE["ts"]) < _TTL and _CACHE["data"]:
            return _CACHE["data"]

    targets = [(n, c["widget"]) for _, n, c in flat_services if isinstance(c.get("widget"), dict)]
    out = {}
    if targets:
        with ThreadPoolExecutor(max_workers=6) as ex:
            for name, result in ex.map(lambda item: _run_one(item[0], item[1], env), targets):
                out[name] = result

    with _LOCK:
        _CACHE["ts"] = time.time()
        _CACHE["data"] = out
    return out
