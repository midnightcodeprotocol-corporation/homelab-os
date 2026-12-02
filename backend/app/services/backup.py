"""Configuration backup and restore service with pre-restore safety snapshots."""
import json
from datetime import datetime, timezone
from pathlib import Path
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.automation import AutomationRule
from app.models.monitoring import MonitorHost
from app.models.network import NetworkDevice, PowerNode
from app.models.operations import Runbook
from app.models.service import ServiceItem
from app.models.system import AppSetting
from app.schemas.network import NetworkDeviceCreate
from app.schemas.operations import RunbookCreate
from app.schemas.service import ServiceCreate
from app.services.catalog import apply_service_fields


def _backup_dir() -> Path:
    d = settings.data_dir / "backups"
    d.mkdir(parents=True, exist_ok=True)
    return d


def build_snapshot(db: Session) -> dict:
    """Export non-secret configuration state into a versioned JSON-serializable dict."""
    ui_pref = db.execute(select(AppSetting).where(AppSetting.key == "ui_preferences")).scalar_one_or_none()
    services = db.execute(select(ServiceItem)).scalars().all()
    devices = db.execute(select(NetworkDevice)).scalars().all()
    power_nodes = db.execute(select(PowerNode)).scalars().all()
    hosts = db.execute(select(MonitorHost)).scalars().all()
    runbooks = db.execute(select(Runbook)).scalars().all()
    rules = db.execute(select(AutomationRule)).scalars().all()

    return {
        "schema_version": 1,
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "ui_preferences": json.loads(ui_pref.value) if ui_pref else None,
        "services": [
            {
                "name": s.name,
                "description": s.description,
                "url": s.url,
                "ip_address": s.ip_address,
                "group_name": s.group_name,
                "icon": s.icon,
                "tags_json": s.tags_json,
                "is_favorite": s.is_favorite,
                "is_planned": s.is_planned,
                "probe_kind": s.probe_kind,
                "probe_target": s.probe_target,
                "verify_ssl": s.verify_ssl,
            }
            for s in services
        ],
        "network_devices": [
            {
                "slug": d.slug,
                "name": d.name,
                "ip_address": d.ip_address,
                "mac_address": d.mac_address,
                "device_type": d.device_type,
                "parent_slug": d.parent_slug,
                "probe_port": d.probe_port,
                "is_gateway": d.is_gateway,
                "is_planned": d.is_planned,
                "notes": d.notes,
            }
            for d in devices
        ],
        "power_nodes": [
            {
                "name": p.name,
                "ip_address": p.ip_address,
                "mac_address": p.mac_address,
                "broadcast_ip": p.broadcast_ip,
                "check_port": p.check_port,
                "shutdown_method": p.shutdown_method,
                "pve_node": p.pve_node,
            }
            for p in power_nodes
        ],
        "monitor_hosts": [
            {
                "name": h.name,
                "source_type": h.source_type,
                "host_address": h.host_address,
                "node_name": h.node_name,
                "prom_instance": h.prom_instance,
                "enabled": h.enabled,
            }
            for h in hosts
        ],
        "runbooks": [
            {
                "slug": r.slug,
                "title": r.title,
                "category": r.category,
                "tags_json": r.tags_json,
                "content": r.content,
                "author": r.author,
            }
            for r in runbooks
        ],
        "automation_rules": [
            {
                "name": a.name,
                "slug": a.slug,
                "enabled": a.enabled,
                "trigger_type": a.trigger_type,
                "interval_minutes": a.interval_minutes,
                "action_type": a.action_type,
                "action_config_json": a.action_config_json,
                "runbook_slug": a.runbook_slug,
            }
            for a in rules
        ],
    }


def export_backup(db: Session, prefix: str = "backup") -> str:
    """Write a timestamped configuration snapshot to backups directory."""
    snap = build_snapshot(db)
    ts = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")
    filename = f"{prefix}-{ts}.json"
    path = _backup_dir() / filename
    path.write_text(json.dumps(snap, indent=2), encoding="utf-8")
    return filename


def list_backups() -> list[dict]:
    """List available configuration backup files."""
    files = sorted(_backup_dir().glob("*.json"), reverse=True)[:50]
    return [
        {"filename": f.name, "size_bytes": f.stat().st_size}
        for f in files
    ]


def restore_backup(db: Session, filename: str) -> dict:
    """Validate and restore a configuration backup after taking a pre-restore snapshot."""
    safe_name = Path(filename).name
    if safe_name != filename or not safe_name.endswith(".json"):
        raise ValueError("Invalid backup filename")
    path = _backup_dir() / safe_name
    if not path.exists():
        raise FileNotFoundError("Backup file not found")

    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("schema_version") != 1:
        raise ValueError("Unsupported or invalid backup schema")

    pre_backup = export_backup(db, prefix="pre-restore")

    # Validate restored records via Pydantic schemas to prevent mass-assignment or invalid URLs
    restored_counts = {"services": 0, "network_devices": 0, "runbooks": 0}
    for s in data.get("services", []):
        if not isinstance(s, dict):
            continue
        tags = json.loads(s.get("tags_json", "[]")) if isinstance(s.get("tags_json"), str) else []
        validated_svc = ServiceCreate(
            name=str(s.get("name", "")),
            description=str(s.get("description", "")),
            url=str(s.get("url", "")),
            ip_address=str(s.get("ip_address", "")),
            group_name=str(s.get("group_name", "General")),
            icon=str(s.get("icon", "")),
            tags=[str(t) for t in tags] if isinstance(tags, list) else [],
            is_favorite=bool(s.get("is_favorite", False)),
            is_planned=bool(s.get("is_planned", False)),
            probe_kind=s.get("probe_kind", "http"),
            probe_target=str(s.get("probe_target", "")),
            verify_ssl=bool(s.get("verify_ssl", True)),
        )
        existing = db.execute(
            select(ServiceItem).where(
                ServiceItem.name == validated_svc.name,
                ServiceItem.group_name == validated_svc.group_name,
            )
        ).scalar_one_or_none()
        if existing is None:
            item = ServiceItem()
            apply_service_fields(item, validated_svc)
            db.add(item)
            restored_counts["services"] += 1

    for d in data.get("network_devices", []):
        if not isinstance(d, dict):
            continue
        validated_dev = NetworkDeviceCreate(
            slug=str(d.get("slug", "")),
            name=str(d.get("name", "")),
            ip_address=str(d.get("ip_address", "")),
            mac_address=str(d.get("mac_address", "")),
            device_type=d.get("device_type", "server"),
            parent_slug=str(d.get("parent_slug", "")),
            probe_port=d.get("probe_port"),
            is_gateway=bool(d.get("is_gateway", False)),
            is_planned=bool(d.get("is_planned", False)),
            notes=str(d.get("notes", "")),
        )
        existing = db.execute(
            select(NetworkDevice).where(NetworkDevice.slug == validated_dev.slug)
        ).scalar_one_or_none()
        if existing is None:
            db.add(NetworkDevice(**validated_dev.model_dump()))
            restored_counts["network_devices"] += 1

    for r in data.get("runbooks", []):
        if not isinstance(r, dict):
            continue
        slug = str(r.get("slug", "")).strip()
        if not slug:
            continue
        tags = json.loads(r.get("tags_json", "[]")) if isinstance(r.get("tags_json"), str) else []
        validated_rb = RunbookCreate(
            title=str(r.get("title", "")),
            category=str(r.get("category", "General")),
            tags=[str(t) for t in tags] if isinstance(tags, list) else [],
            content=str(r.get("content", "")),
        )
        existing = db.execute(select(Runbook).where(Runbook.slug == slug)).scalar_one_or_none()
        if existing is None:
            db.add(
                Runbook(
                    slug=slug,
                    title=validated_rb.title,
                    category=validated_rb.category,
                    tags_json=json.dumps(validated_rb.tags),
                    content=validated_rb.content,
                    author=str(r.get("author", "system"))[:64],
                )
            )
            restored_counts["runbooks"] += 1

    db.commit()
    return {"restored": restored_counts, "pre_restore_backup": pre_backup}
