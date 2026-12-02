"""Network topology, IP/MAC inventory, and legacy network.yaml importer."""
import re
import socket
from concurrent.futures import ThreadPoolExecutor
from fastapi import APIRouter, Depends, HTTPException, status
import yaml
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.auth import User
from app.models.network import NetworkDevice
from app.models.service import ServiceItem
from app.schemas.network import NetworkDeviceCreate, NetworkImportYamlRequest
from app.services.audit import record_audit
from app.security.deps import get_current_user, require_roles

router = APIRouter(tags=["network"])


def _tcp_probe(ip: str, port: int | None) -> bool | None:
    if not ip or not port:
        return None
    try:
        with socket.create_connection((ip, int(port)), timeout=1.0):
            return True
    except Exception:
        return False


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

    dev = NetworkDevice(**payload.model_dump())
    db.add(dev)
    db.commit()
    db.refresh(dev)
    record_audit(db, actor=user.username, action="network.device_create", target=dev.slug)
    return {"id": dev.id, "slug": dev.slug, "name": dev.name}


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


@router.post("/network/import-yaml")
def import_network_yaml(
    payload: NetworkImportYamlRequest,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Import devices from legacy os-data/network.yaml format."""
    try:
        parsed = yaml.safe_load(payload.yaml_content)
    except yaml.YAMLError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid YAML: {exc}") from exc

    if not isinstance(parsed, list):
        raise HTTPException(status_code=400, detail="network.yaml must be a top-level list")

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

        validated = NetworkDeviceCreate(
            slug=slug,
            name=name[:128],
            ip_address=ip_raw,
            device_type=dev_type,  # type: ignore[arg-type]
            parent_slug=str(entry.get("parent") or "").strip()[:64],
            probe_port=int(entry["port"]) if entry.get("port") else None,
            is_gateway=dev_type == "router",
            is_planned=bool(entry.get("planned")),
            notes=str(entry.get("note") or "")[:512],
        )

        existing = db.execute(select(NetworkDevice).where(NetworkDevice.slug == slug)).scalar_one_or_none()
        if existing is None:
            db.add(NetworkDevice(**validated.model_dump()))
        else:
            for k, v in validated.model_dump().items():
                setattr(existing, k, v)
        imported += 1

    db.commit()
    record_audit(db, actor=user.username, action="network.import_yaml", target=f"imported={imported}")
    return {"imported": imported}
