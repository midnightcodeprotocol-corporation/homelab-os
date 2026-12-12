"""Network topology, IP/MAC inventory, and legacy network.yaml importer."""
import json
import socket
import ipaddress
from concurrent.futures import ThreadPoolExecutor
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.auth import User
from app.models.network import NetworkDevice
from app.models.service import ServiceItem
from app.schemas.network import NetworkDeviceCreate, NetworkDevicePatch, NetworkImportYamlRequest
from app.services.audit import record_audit
from app.security.deps import get_current_user, require_roles
from app.services.legacy_import import import_network_yaml as import_legacy_network_yaml

router = APIRouter(tags=["network"])


def _tcp_probe(ip: str, port: int | None) -> bool | None:
    if not ip or not port:
        return None
    try:
        # Network inventory is intended for the homelab. Do not turn the
        # topology refresh endpoint into a public-network port scanner.
        parsed = ipaddress.ip_address(ip)
        if parsed.is_global:
            return None
    except (OSError, ValueError):
        return None
    try:
        with socket.create_connection((ip, int(port)), timeout=1.0):
            return True
    except Exception:
        return False


def _parse_links(value: str) -> list[str]:
    try:
        raw = json.loads(value or "[]")
    except (TypeError, ValueError):
        return []
    if not isinstance(raw, list):
        return []
    return [item for item in raw if isinstance(item, str)][:64]


@router.get("/network/topology")
def get_topology(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Return configured network devices with reachability and discovered service IPs."""
    devices = db.execute(select(NetworkDevice).order_by(NetworkDevice.id)).scalars().all()
    services = db.execute(select(ServiceItem)).scalars().all()

    svc_by_ip: dict[str, list[dict]] = {}
    for s in services:
        if s.ip_address:
            svc_by_ip.setdefault(s.ip_address, []).append(
                {"name": s.name, "url": s.url, "status": s.last_status, "planned": s.is_planned}
            )

    def _enrich(d: NetworkDevice) -> dict:
        online = None if d.is_planned else _tcp_probe(d.ip_address, d.probe_port)
        return {
            "id": d.id,
            "slug": d.slug,
            "name": d.name,
            "ip_address": d.ip_address,
            "mac_address": d.mac_address,
            "device_type": d.device_type,
            "parent_slug": d.parent_slug,
            "links": _parse_links(d.links_json),
            "probe_port": d.probe_port,
            "is_gateway": d.is_gateway,
            "is_planned": d.is_planned,
            "dns_server": d.dns_server,
            "notes": d.notes,
            "online": online,
            "services": svc_by_ip.get(d.ip_address, []),
        }

    with ThreadPoolExecutor(max_workers=8) as pool:
        enriched = list(pool.map(_enrich, devices))

    known_ips = {d.ip_address for d in devices if d.ip_address}
    discovered_hosts = [
        {"ip_address": ip, "services": svcs}
        for ip, svcs in sorted(svc_by_ip.items())
        if ip not in known_ips
    ]

    return {"devices": enriched, "discovered_hosts": discovered_hosts}


@router.post("/network/devices", status_code=status.HTTP_201_CREATED)
def create_device(
    payload: NetworkDeviceCreate,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Add a device to the network inventory."""
    existing = db.execute(
        select(NetworkDevice).where(NetworkDevice.slug == payload.slug)
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=409, detail="Device slug already exists")
    if payload.parent_slug and payload.parent_slug == payload.slug:
        raise HTTPException(status_code=422, detail="A device cannot be its own parent")
    link_targets = set(payload.links)
    if payload.parent_slug:
        link_targets.add(payload.parent_slug)
    if link_targets:
        existing_slugs = set(
            db.execute(select(NetworkDevice.slug).where(NetworkDevice.slug.in_(link_targets))).scalars().all()
        )
        missing = sorted(link_targets - existing_slugs)
        if missing:
            raise HTTPException(status_code=422, detail=f"Unknown topology link target(s): {', '.join(missing)}")

    values = payload.model_dump(exclude={"links"})
    values["links_json"] = json.dumps(payload.links, separators=(",", ":"))
    dev = NetworkDevice(**values)
    db.add(dev)
    db.commit()
    db.refresh(dev)
    record_audit(db, actor=user.username, action="network.device_create", target=dev.slug)
    return {"id": dev.id, "slug": dev.slug, "name": dev.name, "links": _parse_links(dev.links_json)}


@router.delete("/network/devices/{device_id}")
def delete_device(
    device_id: int,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Remove a device from the network inventory."""
    dev = db.execute(select(NetworkDevice).where(NetworkDevice.id == device_id)).scalar_one_or_none()
    if dev is None:
        raise HTTPException(status_code=404, detail="Device not found")
    slug = dev.slug
    db.delete(dev)
    db.commit()
    record_audit(db, actor=user.username, action="network.device_delete", target=slug)
    return {"ok": True}


@router.patch("/network/devices/{device_id}")
def patch_device(
    device_id: int,
    payload: NetworkDevicePatch,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Update inventory fields and topology connections for a device."""
    dev = db.execute(select(NetworkDevice).where(NetworkDevice.id == device_id)).scalar_one_or_none()
    if dev is None:
        raise HTTPException(status_code=404, detail="Device not found")
    changes = {key: value for key, value in payload.model_dump(exclude_unset=True).items() if value is not None}
    links = changes.pop("links", None)

    parent_slug = changes.get("parent_slug")
    if parent_slug == dev.slug:
        raise HTTPException(status_code=422, detail="A device cannot be its own parent")
    if links is not None and dev.slug in links:
        raise HTTPException(status_code=422, detail="A device cannot link to itself")

    link_targets = set(links or [])
    if parent_slug:
        link_targets.add(parent_slug)
    if link_targets:
        existing_slugs = set(
            db.execute(select(NetworkDevice.slug).where(NetworkDevice.slug.in_(link_targets))).scalars().all()
        )
        missing = sorted(link_targets - existing_slugs)
        if missing:
            raise HTTPException(status_code=422, detail=f"Unknown topology link target(s): {', '.join(missing)}")

    if parent_slug:
        parents = dict(db.execute(select(NetworkDevice.slug, NetworkDevice.parent_slug)).all())
        seen = {dev.slug}
        cursor = parent_slug
        while cursor:
            if cursor in seen:
                raise HTTPException(status_code=422, detail="Parent change would create a cycle")
            seen.add(cursor)
            cursor = parents.get(cursor) or ""

    for field, value in changes.items():
        setattr(dev, field, value)
    if links is not None:
        dev.links_json = json.dumps(links, separators=(",", ":"))
    db.commit()
    db.refresh(dev)
    record_audit(db, actor=user.username, action="network.device_update", target=dev.slug)
    return {
        "id": dev.id,
        "slug": dev.slug,
        "name": dev.name,
        "device_type": dev.device_type,
        "ip_address": dev.ip_address,
        "mac_address": dev.mac_address,
        "parent_slug": dev.parent_slug,
        "links": _parse_links(dev.links_json),
        "notes": dev.notes,
    }


@router.post("/network/import-yaml")
def import_network_yaml(
    payload: NetworkImportYamlRequest,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Import devices from legacy os-data/network.yaml format."""
    try:
        imported = import_legacy_network_yaml(db, payload.yaml_content)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    record_audit(db, actor=user.username, action="network.import_yaml", target=f"imported={imported}")
    return {"imported": imported}
