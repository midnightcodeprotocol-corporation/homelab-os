"""Import helpers for legacy Homelab OS YAML snapshots."""
import re

import yaml
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.network import NetworkDevice
from app.models.service import ServiceItem
from app.schemas.network import NetworkDeviceCreate
from app.schemas.service import ServiceCreate
from app.services.catalog import apply_service_fields
from app.security.url_policy import validate_http_url


def import_services_yaml(db: Session, yaml_content: str) -> tuple[int, int, list[str]]:
    """Import Homepage/legacy services.yaml without probing any endpoint."""
    try:
        parsed = yaml.safe_load(yaml_content)
    except yaml.YAMLError as exc:
        raise ValueError(f"Invalid YAML: {exc}") from exc

    if not isinstance(parsed, list):
        raise ValueError("Legacy services.yaml must be a top-level list of groups")

    imported = 0
    skipped = 0
    groups_seen: list[str] = []
    for group_entry in parsed:
        if not isinstance(group_entry, dict) or not group_entry:
            continue
        group_name = str(next(iter(group_entry))).strip() or "General"
        if group_name not in groups_seen:
            groups_seen.append(group_name)
        entries = group_entry[group_name] or []
        if not isinstance(entries, list):
            continue

        for svc_entry in entries:
            if not isinstance(svc_entry, dict) or not svc_entry:
                continue
            svc_name = str(next(iter(svc_entry))).strip()
            cfg = svc_entry[svc_name] or {}
            if not isinstance(cfg, dict):
                skipped += 1
                continue
            raw_href = str(cfg.get("href", "")).strip()
            is_planned = "planned=1" in raw_href
            clean_href = re.sub(r"[?&]planned=1", "", raw_href)
            if not clean_href.startswith(("http://", "https://")):
                skipped += 1
                continue
            try:
                validate_http_url(clean_href)
                probe_kind = "http"
                probe_target = ""
                if cfg.get("siteMonitor"):
                    monitor = str(cfg["siteMonitor"]).strip()
                    if monitor.startswith(("http://", "https://")):
                        validate_http_url(monitor)
                        probe_target = monitor
                elif cfg.get("ping"):
                    probe_kind = "tcp"
                    probe_target = str(cfg["ping"]).strip()
                payload = ServiceCreate(
                    name=svc_name,
                    description=str(cfg.get("description", ""))[:512],
                    url=clean_href,
                    group_name=group_name,
                    icon=str(cfg.get("icon", ""))[:128],
                    is_planned=is_planned,
                    probe_kind=probe_kind,  # type: ignore[arg-type]
                    probe_target=probe_target,
                    verify_ssl=False if clean_href.startswith("https://") else True,
                )
            except (TypeError, ValueError):
                skipped += 1
                continue

            existing = db.execute(
                select(ServiceItem).where(ServiceItem.name == svc_name, ServiceItem.group_name == group_name)
            ).scalar_one_or_none()
            if existing is None:
                existing = ServiceItem()
                db.add(existing)
            apply_service_fields(existing, payload)
            imported += 1

    db.commit()
    return imported, skipped, groups_seen


def import_network_yaml(db: Session, yaml_content: str) -> int:
    """Import legacy os-data/network.yaml without probing devices."""
    try:
        parsed = yaml.safe_load(yaml_content)
    except yaml.YAMLError as exc:
        raise ValueError(f"Invalid YAML: {exc}") from exc
    if not isinstance(parsed, list):
        raise ValueError("network.yaml must be a top-level list")

    imported = 0
    for entry in parsed:
        if not isinstance(entry, dict):
            continue
        name = str(entry.get("name") or "").strip()
        if not name:
            continue
        raw_id = str(entry.get("id") or name).lower()
        slug = re.sub(r"[^a-z0-9-]+", "-", raw_id).strip("-")[:64] or f"dev-{imported}"
        ip_raw = str(entry.get("ip") or "").strip()
        if ip_raw == "-":
            ip_raw = ""
        dev_type = str(entry.get("type") or "server").lower()
        if dev_type not in ("cloud", "router", "switch", "wifi", "server", "vm", "ct", "other"):
            dev_type = "other"
        try:
            payload = NetworkDeviceCreate(
                slug=slug,
                name=name[:128],
                ip_address=ip_raw,
                device_type=dev_type,  # type: ignore[arg-type]
                parent_slug=str(entry.get("parent") or "").strip()[:64],
                probe_port=int(entry["port"]) if entry.get("port") else None,
                is_gateway=dev_type == "router",
                is_planned=entry.get("planned", False) is True,
                notes=str(entry.get("note") or "")[:512],
            )
        except (TypeError, ValueError) as exc:
            raise ValueError(f"Invalid network entry '{name}': {exc}") from exc

        existing = db.execute(select(NetworkDevice).where(NetworkDevice.slug == slug)).scalar_one_or_none()
        if existing is None:
            values = payload.model_dump(exclude={"links"})
            values["links_json"] = "[]"
            db.add(NetworkDevice(**values))
        else:
            for key, value in payload.model_dump(exclude={"links"}).items():
                setattr(existing, key, value)
        imported += 1
    db.commit()
    return imported
