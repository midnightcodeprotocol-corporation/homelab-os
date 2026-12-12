"""Configuration backup and restore service with pre-restore safety snapshots."""
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.automation import AutomationRule
from app.models.monitoring import MonitorHost
from app.models.network import NetworkDevice, PowerNode
from app.models.operations import Runbook
from app.models.planner import PlannerTask
from app.models.service import ServiceItem
from app.models.system import AppSetting
from app.models.dashboard import UserPreference
from app.schemas.network import NetworkDeviceCreate
from app.schemas.operations import RunbookCreate
from app.schemas.service import ServiceCreate
from app.services.catalog import apply_service_fields


def _backup_dir() -> Path:
    d = settings.data_dir / "backups"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _safe_field_definitions(value: object) -> list[dict]:
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except (TypeError, ValueError):
            return []
    if not isinstance(value, list):
        return []
    definitions: list[dict] = []
    seen_ids: set[str] = set()
    seen_keys: set[str] = set()
    for item in value[:50]:
        if not isinstance(item, dict):
            continue
        field_id = item.get("id")
        key = item.get("key")
        label = item.get("label")
        target = item.get("target")
        if (
            not isinstance(field_id, str)
            or not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", field_id)
            or field_id in seen_ids
            or not isinstance(key, str)
            or not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", key)
            or key in seen_keys
            or not isinstance(label, str)
            or not label.strip()
            or len(label) > 64
            or target not in {"service", "device", "widget"}
        ):
            continue
        definitions.append({
            "id": field_id,
            "key": key,
            "label": label.strip(),
            "target": target,
            "order": len(definitions),
        })
        seen_ids.add(field_id)
        seen_keys.add(key)
    return definitions


def _safe_links(value: str) -> list[str]:
    try:
        parsed = json.loads(value or "[]")
    except (TypeError, ValueError):
        return []
    if not isinstance(parsed, list):
        return []
    return [item for item in parsed if isinstance(item, str)][:64]


def build_snapshot(db: Session) -> dict:
    """Export non-secret configuration state into a versioned JSON-serializable dict."""
    ui_pref = db.execute(select(AppSetting).where(AppSetting.key == "ui_preferences")).scalar_one_or_none()
    custom_fields_pref = db.execute(
        select(AppSetting).where(AppSetting.key == "custom_field_definitions")
    ).scalar_one_or_none()
    launcher_preferences = db.execute(select(UserPreference)).scalars().all()
    services = db.execute(select(ServiceItem)).scalars().all()
    devices = db.execute(select(NetworkDevice)).scalars().all()
    power_nodes = db.execute(select(PowerNode)).scalars().all()
    hosts = db.execute(select(MonitorHost)).scalars().all()
    runbooks = db.execute(select(Runbook)).scalars().all()
    rules = db.execute(select(AutomationRule)).scalars().all()
    planner_tasks = db.execute(select(PlannerTask)).scalars().all()

    return {
        "schema_version": 1,
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "ui_preferences": json.loads(ui_pref.value) if ui_pref else None,
        "custom_field_definitions": _safe_field_definitions(
            custom_fields_pref.value if custom_fields_pref else []
        ),
        "launcher_preferences": [
            {
                "user_id": item.user_id,
                "background_type": item.background_type,
                "background_url": item.background_url,
                "preset_id": item.preset_id,
                "blur_px": item.blur_px,
                "dim_opacity": item.dim_opacity,
                "card_opacity": item.card_opacity,
                "tile_opacity": item.tile_opacity,
                "layout_json": item.layout_json,
            }
            for item in launcher_preferences
        ],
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
                "links": _safe_links(d.links_json),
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
        "planner_tasks": [
            {
                "user_id": t.user_id,
                "title": t.title,
                "notes": t.notes,
                "status": t.status,
                "priority": t.priority,
                "due_date": t.due_date.isoformat() if t.due_date else None,
                "sort_order": t.sort_order,
                "completed_at": t.completed_at.isoformat() if t.completed_at else None,
            }
            for t in planner_tasks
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


def restore_backup(db: Session, filename: str, target_user_id: int | None = None) -> dict:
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

    restored_settings = 0
    if isinstance(data.get("ui_preferences"), dict):
        setting = db.execute(select(AppSetting).where(AppSetting.key == "ui_preferences")).scalar_one_or_none()
        encoded = json.dumps(data["ui_preferences"])
        if setting is None:
            db.add(AppSetting(key="ui_preferences", value=encoded))
        else:
            setting.value = encoded
        restored_settings = 1

    if "custom_field_definitions" in data:
        definitions = _safe_field_definitions(data.get("custom_field_definitions"))
        encoded = json.dumps(definitions, separators=(",", ":"))
        setting = db.execute(
            select(AppSetting).where(AppSetting.key == "custom_field_definitions")
        ).scalar_one_or_none()
        if setting is None:
            db.add(AppSetting(key="custom_field_definitions", value=encoded))
        else:
            setting.value = encoded
        restored_settings += 1

    target_id = target_user_id
    if target_id is None:
        from app.models.auth import User

        owner = db.execute(select(User).where(User.role == "owner").order_by(User.id)).scalars().first()
        target_id = owner.id if owner else None
    launcher_rows = data.get("launcher_preferences")
    if target_id is not None and isinstance(launcher_rows, list) and launcher_rows:
        values = next(
            (item for item in launcher_rows if isinstance(item, dict) and item.get("user_id") == target_id),
            launcher_rows[0],
        )
        if isinstance(values, dict):
            allowed = {
                "background_type", "background_url", "preset_id", "blur_px",
                "dim_opacity", "card_opacity", "tile_opacity", "layout_json",
            }
            safe_values = {key: value for key, value in values.items() if key in allowed}
            pref = db.execute(select(UserPreference).where(UserPreference.user_id == target_id)).scalar_one_or_none()
            if pref is None:
                pref = UserPreference(user_id=target_id)
                db.add(pref)
            for key, value in safe_values.items():
                setattr(pref, key, value)
            restored_settings += 1

    restored_tasks = 0
    task_rows = data.get("planner_tasks")
    if isinstance(task_rows, list):
        from app.models.auth import User as UserModel
        from app.schemas.planner import PlannerTaskCreate
        from pydantic import ValidationError

        known_users = set(db.execute(select(UserModel.id)).scalars().all())
        for item in task_rows[:500]:
            if not isinstance(item, dict) or item.get("user_id") not in known_users:
                continue
            try:
                validated_task = PlannerTaskCreate(
                    title=str(item.get("title", "")),
                    notes=str(item.get("notes", "")),
                    status=item.get("status", "todo"),
                    priority=item.get("priority", "medium"),
                    due_date=item.get("due_date"),
                    sort_order=int(item.get("sort_order", 0)),
                )
            except (ValidationError, TypeError, ValueError):
                continue
            duplicate = db.execute(
                select(PlannerTask).where(
                    PlannerTask.user_id == item["user_id"],
                    PlannerTask.title == validated_task.title,
                    PlannerTask.due_date == validated_task.due_date,
                )
            ).scalar_one_or_none()
            if duplicate is not None:
                continue
            db.add(
                PlannerTask(
                    user_id=int(item["user_id"]),
                    title=validated_task.title,
                    notes=validated_task.notes,
                    status=validated_task.status,
                    priority=validated_task.priority,
                    due_date=validated_task.due_date,
                    sort_order=validated_task.sort_order,
                    completed_at=datetime.now(timezone.utc) if validated_task.status == "done" else None,
                )
            )
            restored_tasks += 1

    # Validate restored records via Pydantic schemas to prevent mass-assignment or invalid URLs
    restored_counts = {
        "services": 0,
        "network_devices": 0,
        "runbooks": 0,
        "planner_tasks": restored_tasks,
        "settings": restored_settings,
    }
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
            links=d.get("links", []) if isinstance(d.get("links", []), list) else [],
            probe_port=d.get("probe_port"),
            is_gateway=bool(d.get("is_gateway", False)),
            is_planned=bool(d.get("is_planned", False)),
            notes=str(d.get("notes", "")),
        )
        existing = db.execute(
            select(NetworkDevice).where(NetworkDevice.slug == validated_dev.slug)
        ).scalar_one_or_none()
        if existing is None:
            values = validated_dev.model_dump(exclude={"links"})
            values["links_json"] = json.dumps(validated_dev.links, separators=(",", ":"))
            db.add(NetworkDevice(**values))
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
