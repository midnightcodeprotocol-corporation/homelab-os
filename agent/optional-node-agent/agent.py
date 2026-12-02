"""Optional lightweight read-only Node Agent for remote Linux hosts."""
import os
import platform
import secrets
import shutil
from pathlib import Path
from fastapi import FastAPI, Header, HTTPException

AGENT_TOKEN = os.environ.get("HOMELAB_AGENT_TOKEN", "")
app = FastAPI(title="Homelab OS Optional Node Agent", version="1.0.0")


def _verify_token(authorization: str | None) -> None:
    if not AGENT_TOKEN:
        raise HTTPException(status_code=503, detail="HOMELAB_AGENT_TOKEN not configured")
    expected = f"Bearer {AGENT_TOKEN}"
    if not authorization or not secrets.compare_digest(authorization, expected):
        raise HTTPException(status_code=401, detail="Unauthorized")


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/metrics")
def metrics(authorization: str | None = Header(default=None)) -> dict:
    """Return read-only host resource summary."""
    _verify_token(authorization)
    du = shutil.disk_usage("/")
    uptime = None
    if Path("/proc/uptime").exists():
        uptime = float(Path("/proc/uptime").read_text(encoding="utf-8").split()[0])
    return {
        "hostname": platform.node(),
        "os": platform.system(),
        "disk_total_bytes": du.total,
        "disk_used_bytes": du.used,
        "disk_pct": round(100.0 * du.used / du.total, 2) if du.total else None,
        "uptime_seconds": uptime,
    }
