"""Power management endpoints: Wake-on-LAN, authorized Proxmox node shutdown/reboot, and logs."""
import re
import socket
import ipaddress
from concurrent.futures import ThreadPoolExecutor
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.integrations.base import IntegrationAdapter
from app.integrations.registry import get_adapter
from app.models.auth import User
from app.models.integration import IntegrationConfig
from app.models.network import PowerNode, PowerOperationLog
from app.schemas.network import PowerActionRequest, PowerLogOut, PowerNodeCreate
from app.security.deps import get_current_user, require_roles
from app.services.audit import record_audit
from app.services.integrations import build_context

router = APIRouter(tags=["power"])
def _node_reachable(ip: str, port: int) -> bool:
    try:
        if ipaddress.ip_address(ip).is_global:
            return False
    except ValueError:
        return False
    try:
        with socket.create_connection((ip, int(port)), timeout=1.2):
            return True
    except Exception:
        return False


def send_wol_packet(mac_address: str, broadcast_ip: str = "255.255.255.255") -> None:
    """Send Wake-on-LAN UDP magic packet to ports 9 and 7."""
    normalized_mac = mac_address.strip().upper().replace("-", ":")
    if not re.fullmatch(r"(?:[0-9A-F]{2}:){5}[0-9A-F]{2}", normalized_mac):
        raise ValueError("Invalid MAC address format")
    mac_bytes = bytes.fromhex(normalized_mac.replace(":", ""))
    if len(mac_bytes) != 6:
        raise ValueError("Invalid MAC address length")
    address = ipaddress.IPv4Address(broadcast_ip or "255.255.255.255")
    if str(address) != "255.255.255.255" and not address.is_private:
        raise ValueError("Broadcast address must be private or 255.255.255.255")
    packet = b"\xff" * 6 + mac_bytes * 16
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    try:
        for dst in {broadcast_ip or "255.255.255.255", "255.255.255.255"}:
            for port in (9, 7):
                sock.sendto(packet, (dst, port))
    finally:
        sock.close()


@router.get("/power/nodes")
def list_power_nodes(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """List power-managed nodes with live reachability and recent power history."""
    nodes = db.execute(select(PowerNode).order_by(PowerNode.id)).scalars().all()
    with ThreadPoolExecutor(max_workers=6) as pool:
        reach = list(pool.map(lambda n: _node_reachable(n.ip_address, n.check_port), nodes))

    logs = (
        db.execute(select(PowerOperationLog).order_by(desc(PowerOperationLog.id)).limit(25))
        .scalars()
        .all()
    )

    return {
        "nodes": [
            {
                "id": n.id,
                "name": n.name,
                "ip_address": n.ip_address,
                "mac_address": n.mac_address,
                "broadcast_ip": n.broadcast_ip,
                "check_port": n.check_port,
                "shutdown_method": n.shutdown_method,
                "integration_id": n.integration_id,
                "pve_node": n.pve_node,
                "online": online,
            }
            for n, online in zip(nodes, reach)
        ],
        "history": [
            PowerLogOut(
                id=l.id,
                node_name=l.node_name,
                action=l.action,
                actor=l.actor,
                status=l.status,
                detail=l.detail,
                created_at=l.created_at,
            )
            for l in logs
        ],
    }


@router.post("/power/nodes", status_code=status.HTTP_201_CREATED)
def create_power_node(
    payload: PowerNodeCreate,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Register a host for Wake-on-LAN or Proxmox power control."""
    existing = db.execute(
        select(PowerNode).where(PowerNode.name == payload.name.strip())
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=409, detail="Power node name already exists")

    node = PowerNode(**payload.model_dump())
    if payload.shutdown_method == "none" and payload.integration_id is not None:
        raise HTTPException(status_code=422, detail="WoL-only nodes cannot reference a Proxmox integration")
    if payload.shutdown_method == "proxmox":
        if payload.integration_id is None:
            raise HTTPException(status_code=422, detail="Proxmox power nodes require an integration")
        cfg = db.execute(
            select(IntegrationConfig).where(IntegrationConfig.id == payload.integration_id)
        ).scalar_one_or_none()
        if cfg is None or not cfg.enabled or cfg.adapter_type != "proxmox":
            raise HTTPException(status_code=422, detail="Power integration must be an enabled Proxmox integration")
    db.add(node)
    db.commit()
    db.refresh(node)
    record_audit(db, actor=user.username, action="power.node_create", target=node.name)
    return {"id": node.id, "name": node.name}


@router.delete("/power/nodes/{node_id}")
def delete_power_node(
    node_id: int,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Delete a power-managed node."""
    node = db.execute(select(PowerNode).where(PowerNode.id == node_id)).scalar_one_or_none()
    if node is None:
        raise HTTPException(status_code=404, detail="Power node not found")
    name = node.name
    db.delete(node)
    db.commit()
    record_audit(db, actor=user.username, action="power.node_delete", target=name)
    return {"ok": True}


@router.post("/power/nodes/{node_id}/wake")
def wake_node(
    node_id: int,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> dict:
    """Send a Wake-on-LAN magic packet to the target node."""
    node = db.execute(select(PowerNode).where(PowerNode.id == node_id)).scalar_one_or_none()
    if node is None:
        raise HTTPException(status_code=404, detail="Power node not found")
    if not node.mac_address:
        raise HTTPException(status_code=400, detail="MAC address is not configured for this node")

    send_wol_packet(node.mac_address, node.broadcast_ip)
    db.add(
        PowerOperationLog(
            node_name=node.name,
            action="wake",
            actor=user.username,
            status="success",
            detail=f"WoL sent to {node.mac_address}",
        )
    )
    db.commit()
    record_audit(db, actor=user.username, action="power.wake", target=node.name)
    return {"ok": True, "action": "wake", "node": node.name}


@router.post("/power/nodes/{node_id}/power")
def power_action(
    node_id: int,
    payload: PowerActionRequest,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Execute an explicitly confirmed Proxmox host shutdown or reboot."""
    node = db.execute(select(PowerNode).where(PowerNode.id == node_id)).scalar_one_or_none()
    if node is None:
        raise HTTPException(status_code=404, detail="Power node not found")
    if payload.confirm_name != node.name:
        raise HTTPException(status_code=400, detail="Target confirmation name does not match")
    if node.shutdown_method != "proxmox" or not node.integration_id:
        raise HTTPException(status_code=400, detail="Proxmox power control not enabled for this node")

    cfg = db.execute(
        select(IntegrationConfig).where(
            IntegrationConfig.id == node.integration_id,
            IntegrationConfig.adapter_type == "proxmox",
            IntegrationConfig.enabled.is_(True),
        )
    ).scalar_one_or_none()
    if cfg is None:
        raise HTTPException(status_code=404, detail="Enabled Proxmox integration not found")

    adapter = get_adapter("proxmox")
    if adapter is None or "health" not in adapter.capabilities:
        raise HTTPException(status_code=404, detail="Proxmox adapter is disabled")

    ctx = build_context(cfg)
    try:
        hdr = adapter._headers(ctx)  # type: ignore[attr-defined]  # noqa: SLF001
        IntegrationAdapter.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api2/json/nodes/{node.pve_node}/status",
            ctx,
            headers=hdr,
            method="POST",
            data={"command": payload.action},
        )
        db.add(
            PowerOperationLog(
                node_name=node.name,
                action=payload.action,
                actor=user.username,
                status="success",
                detail=f"Proxmox {payload.action} issued on {node.pve_node}",
            )
        )
        db.commit()
        record_audit(db, actor=user.username, action=f"power.{payload.action}", target=node.name)
        return {"ok": True, "action": payload.action, "node": node.name}
    except Exception as exc:
        db.add(
            PowerOperationLog(
                node_name=node.name,
                action=payload.action,
                actor=user.username,
                status="failed",
                detail=str(exc)[:250],
            )
        )
        db.commit()
        record_audit(
            db,
            actor=user.username,
            action=f"power.{payload.action}",
            target=node.name,
            status="failed",
            detail=str(exc)[:200],
        )
        raise HTTPException(status_code=502, detail=f"Proxmox power action failed: {exc}") from exc
