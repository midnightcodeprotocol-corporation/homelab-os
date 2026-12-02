"""Service Catalog business logic: serialization, availability probing, and YAML import."""
import json
import re
import socket
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from urllib.parse import urlparse

import httpx
import yaml
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.service import ServiceItem
from app.schemas.service import ServiceCreate, ServiceOut, ServiceUpdate
from app.security.url_policy import validate_http_url


def to_service_out(item: ServiceItem) -> ServiceOut:
    """Convert ORM ServiceItem into API response schema."""
    try:
        tags = json.loads(item.tags_json)
        if not isinstance(tags, list):
            tags = []
    except json.JSONDecodeError:
        tags = []

    try:
        meta = json.loads(item.metadata_json)
        if not isinstance(meta, dict):
            meta = {}
    except json.JSONDecodeError:
        meta = {}

    return ServiceOut(
        id=item.id,
        name=item.name,
        description=item.description,
        url=item.url,
        ip_address=item.ip_address,
        group_name=item.group_name,
        icon=item.icon,
        tags=[str(t) for t in tags],
        is_favorite=item.is_favorite,
        is_planned=item.is_planned,
        probe_kind=item.probe_kind,
        probe_target=item.probe_target,
        verify_ssl=item.verify_ssl,
        metadata={str(k): str(v) for k, v in meta.items()},
        last_status=item.last_status,
        last_latency_ms=item.last_latency_ms,
        last_checked_at=item.last_checked_at,
    )


def apply_service_fields(item: ServiceItem, data: ServiceCreate | ServiceUpdate) -> None:
    """Populate ORM fields from validated schema."""
    parsed = urlparse(data.url)
    inferred_ip = data.ip_address.strip() or (parsed.hostname or "")

    item.name = data.name.strip()
    item.description = data.description.strip()
    item.url = data.url
    item.ip_address = inferred_ip[:64]
    item.group_name = data.group_name.strip()
    item.icon = data.icon.strip()
    item.tags_json = json.dumps([t.strip() for t in data.tags if t.strip()])
    item.is_favorite = data.is_favorite
    item.is_planned = data.is_planned
    item.probe_kind = data.probe_kind
    item.probe_target = data.probe_target
    item.verify_ssl = data.verify_ssl
    item.metadata_json = json.dumps(data.metadata)


def _probe_one(
    service_id: int,
    url: str,
    probe_kind: str,
    probe_target: str,
    verify_ssl: bool,
) -> tuple[int, str, int | None]:
    if probe_kind == "none":
        return service_id, "unknown", None

    t0 = time.monotonic()
    try:
        if probe_kind == "http":
            target = probe_target or url
            validate_http_url(target)
            resp = httpx.get(target, timeout=3.0, verify=verify_ssl, follow_redirects=True)
            if resp.status_code >= 500:
                return service_id, "down", None
            return service_id, "up", int((time.monotonic() - t0) * 1000)

        if probe_kind == "tcp":
            target = probe_target or url
            if "://" in target:
                p = urlparse(target)
                host = p.hostname or ""
                port = p.port or (443 if p.scheme == "https" else 80)
            elif ":" in target:
                host, port_s = target.rsplit(":", 1)
                port = int(port_s)
            else:
                host, port = target, 80
            with socket.create_connection((host, port), timeout=3.0):
                pass
            return service_id, "up", int((time.monotonic() - t0) * 1000)
    except Exception:
        return service_id, "down", None

    return service_id, "unknown", None


def probe_all_services(db: Session) -> list[ServiceItem]:
    """Probe all non-planned services in parallel and persist results."""
    items = db.execute(select(ServiceItem).where(ServiceItem.is_planned.is_(False))).scalars().all()
    if not items:
        return []

    jobs = [
        (it.id, it.url, it.probe_kind, it.probe_target, it.verify_ssl)
        for it in items
        if it.probe_kind != "none"
    ]
    results: dict[int, tuple[str, int | None]] = {}
    if jobs:
        with ThreadPoolExecutor(max_workers=12) as pool:
            for sid, st, ms in pool.map(lambda j: _probe_one(*j), jobs):
                results[sid] = (st, ms)

    now = datetime.now(timezone.utc)
    for it in items:
        if it.id in results:
            st, ms = results[it.id]
            it.last_status = st
            it.last_latency_ms = ms
            it.last_checked_at = now
    db.commit()
    return items


def import_legacy_services_yaml(db: Session, yaml_content: str) -> tuple[int, int, list[str]]:
    """Parse Homepage/legacy Homelab OS services.yaml and import valid services."""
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
            except ValueError:
                skipped += 1
                continue

            probe_kind: str = "http"
            probe_target = ""
            if cfg.get("siteMonitor"):
                sm = str(cfg["siteMonitor"]).strip()
                if sm.startswith(("http://", "https://")):
                    probe_kind = "http"
                    probe_target = sm
            elif cfg.get("ping"):
                probe_kind = "tcp"
                probe_target = str(cfg["ping"]).strip()

            existing = db.execute(
                select(ServiceItem).where(
                    ServiceItem.name == svc_name,
                    ServiceItem.group_name == group_name,
                )
            ).scalar_one_or_none()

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

            if existing is None:
                item = ServiceItem()
                apply_service_fields(item, payload)
                db.add(item)
            else:
                apply_service_fields(existing, payload)
            imported += 1

    db.commit()
    return imported, skipped, groups_seen
