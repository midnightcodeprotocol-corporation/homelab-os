"""Monitoring REST and WebSocket endpoints."""
import asyncio
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse
from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, get_db
from app.models.auth import User, UserSession
from app.models.integration import IntegrationConfig
from app.models.monitoring import MetricSample, MonitorHost
from app.monitoring.collector import collect_all_hosts, get_hosts_snapshot, parse_temp_sensors
from app.schemas.monitoring import MetricSampleOut, MonitorHostCreate, MonitorHostOut
from app.security.crypto import hash_token
from app.security.deps import SESSION_COOKIE_NAME, get_current_user, require_roles
from app.core.config import settings
from app.services.audit import record_audit

router = APIRouter(tags=["monitoring"])


@router.get("/monitor/hosts", response_model=list[MonitorHostOut])
def list_hosts(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MonitorHostOut]:
    """List monitored hosts with their latest sample and alerts."""
    return get_hosts_snapshot(db)


@router.post("/monitor/hosts", response_model=MonitorHostOut, status_code=status.HTTP_201_CREATED)
def create_host(
    payload: MonitorHostCreate,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> MonitorHostOut:
    """Register a host for monitoring."""
    expected_adapter = {"proxmox": "proxmox", "prometheus": "prometheus"}.get(payload.source_type)
    if expected_adapter is None and payload.integration_id is not None:
        raise HTTPException(status_code=422, detail="Local hosts cannot reference an integration")
    if expected_adapter is not None:
        if payload.integration_id is None:
            raise HTTPException(status_code=422, detail="This data source requires an integration")
        integration = db.execute(
            select(IntegrationConfig).where(IntegrationConfig.id == payload.integration_id)
        ).scalar_one_or_none()
        if integration is None or not integration.enabled or integration.adapter_type != expected_adapter:
            raise HTTPException(status_code=422, detail="Integration does not match the selected data source")

    existing = db.execute(
        select(MonitorHost).where(MonitorHost.name == payload.name.strip())
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=409, detail="Host name already exists")

    host = MonitorHost(
        name=payload.name.strip(),
        source_type=payload.source_type,
        host_address=payload.host_address.strip(),
        integration_id=payload.integration_id,
        node_name=payload.node_name.strip() or "pve",
        prom_instance=payload.prom_instance.strip(),
        cpu_alert_pct=payload.cpu_alert_pct,
        mem_alert_pct=payload.mem_alert_pct,
        disk_alert_pct=payload.disk_alert_pct,
    )
    db.add(host)
    db.commit()
    db.refresh(host)
    record_audit(db, actor=user.username, action="monitor.host_create", target=host.name)
    return MonitorHostOut(
        id=host.id,
        name=host.name,
        source_type=host.source_type,
        host_address=host.host_address,
        integration_id=host.integration_id,
        node_name=host.node_name,
        prom_instance=host.prom_instance,
        enabled=host.enabled,
        cpu_alert_pct=host.cpu_alert_pct,
        mem_alert_pct=host.mem_alert_pct,
        disk_alert_pct=host.disk_alert_pct,
    )


@router.delete("/monitor/hosts/{host_id}")
def delete_host(
    host_id: int,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Delete a monitored host and its historical samples."""
    host = db.execute(select(MonitorHost).where(MonitorHost.id == host_id)).scalar_one_or_none()
    if host is None:
        raise HTTPException(status_code=404, detail="Host not found")
    name = host.name
    db.delete(host)
    db.commit()
    record_audit(db, actor=user.username, action="monitor.host_delete", target=name)
    return {"ok": True}


@router.post("/monitor/collect")
def trigger_collect(
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> dict:
    """Trigger an immediate metric collection cycle."""
    count = collect_all_hosts(db)
    record_audit(db, actor=user.username, action="monitor.collect", target=f"hosts={count}")
    return {"collected": count}


@router.get("/monitor/hosts/{host_id}/history", response_model=list[MetricSampleOut])
def host_history(
    host_id: int,
    range_seconds: int = Query(default=3600, ge=300, le=86400),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MetricSampleOut]:
    """Return historical metric samples for a host within range_seconds."""
    host = db.execute(select(MonitorHost).where(MonitorHost.id == host_id)).scalar_one_or_none()
    if host is None:
        raise HTTPException(status_code=404, detail="Host not found")

    cutoff = datetime.now(timezone.utc) - timedelta(seconds=range_seconds)
    rows = (
        db.execute(
            select(MetricSample)
            .where(MetricSample.host_id == host_id, MetricSample.timestamp >= cutoff)
            .order_by(MetricSample.timestamp)
        )
        .scalars()
        .all()
    )

    if len(rows) > 240:
        # Keep both boundaries so a spike or recovery at the edge of the
        # selected range is not lost during chart downsampling.
        last_index = len(rows) - 1
        rows = [rows[round(i * last_index / 239)] for i in range(240)]

    return [
        MetricSampleOut(
            timestamp=r.timestamp,
            online=r.online,
            cpu_pct=r.cpu_pct,
            mem_pct=r.mem_pct,
            mem_used_bytes=r.mem_used_bytes,
            mem_total_bytes=r.mem_total_bytes,
            disk_pct=r.disk_pct,
            temp_c=r.temp_c,
            temp_sensors=parse_temp_sensors(r.temp_sensors_json),
            net_rx_bps=r.net_rx_bps,
            net_tx_bps=r.net_tx_bps,
            uptime_seconds=r.uptime_seconds,
            load_1m=r.load_1m,
            error=r.error,
        )
        for r in rows
    ]


@router.websocket("/ws/monitor")
async def monitor_ws(websocket: WebSocket) -> None:
    """Push real-time host monitoring snapshots over WebSocket to authenticated clients."""
    raw_token = websocket.cookies.get(SESSION_COOKIE_NAME)
    if not raw_token:
        await websocket.close(code=1008)
        return

    origin = websocket.headers.get("origin")
    host = websocket.headers.get("host")
    if origin:
        origin_norm = origin.rstrip("/")
        allowed_origins = {item.rstrip("/") for item in settings.cors_origins}
        if origin_norm not in allowed_origins and urlparse(origin).netloc != host:
            await websocket.close(code=1008)
            return

    with SessionLocal() as db:
        sess = db.execute(
            select(UserSession).where(UserSession.token_hash == hash_token(raw_token))
        ).scalar_one_or_none()
        if sess is None:
            await websocket.close(code=1008)
            return
        user = db.execute(
            select(User).where(User.id == sess.user_id, User.is_active.is_(True))
        ).scalar_one_or_none()
        if user is None:
            await websocket.close(code=1008)
            return
        exp = sess.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp <= datetime.now(timezone.utc):
            await websocket.close(code=1008)
            return

    await websocket.accept()
    try:
        while True:
            with SessionLocal() as db:
                snap = [h.model_dump(mode="json") for h in get_hosts_snapshot(db)]
            await websocket.send_json({"type": "snapshot", "hosts": snap})
            await asyncio.sleep(10)
    except WebSocketDisconnect:
        return
