"""Virtualization (Proxmox VE) inventory and allowlisted lifecycle endpoints."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.integrations.proxmox import ALLOWED_ACTIONS, ALLOWED_GUEST_TYPES
from app.integrations.registry import get_adapter
from app.models.auth import User
from app.models.integration import IntegrationConfig
from app.security.deps import get_current_user, require_roles
from app.services.audit import record_audit
from app.services.integrations import build_context

router = APIRouter(tags=["virtualization"])
@router.get("/virtualization/overview")
def virtualization_overview(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    """Return Proxmox nodes, VMs, and LXCs for all enabled Proxmox integrations."""
    configs = (
        db.execute(
            select(IntegrationConfig).where(
                IntegrationConfig.adapter_type == "proxmox",
                IntegrationConfig.enabled.is_(True),
            )
        )
        .scalars()
        .all()
    )
    out: list[dict] = []
    adapter = get_adapter("proxmox")
    if adapter is None or "virtualization" not in adapter.capabilities:
        return out
    for cfg in configs:
        ctx = build_context(cfg)
        try:
            inv = adapter.get_inventory(ctx)  # type: ignore[attr-defined]
            out.append(
                {
                    "integration_id": cfg.id,
                    "name": cfg.name,
                    "status": "ok",
                    "error": "",
                    "nodes": inv["nodes"],
                    "guests": sorted(inv["guests"], key=lambda g: int(g.get("vmid", 0))),
                }
            )
        except Exception as exc:
            out.append(
                {
                    "integration_id": cfg.id,
                    "name": cfg.name,
                    "status": "error",
                    "error": str(exc)[:200],
                    "nodes": [],
                    "guests": [],
                }
            )
    return out


@router.post("/virtualization/{integration_id}/guests/{node}/{guest_type}/{vmid}/{action}")
def control_guest(
    integration_id: int,
    node: str,
    guest_type: str,
    vmid: int,
    action: str,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> dict:
    """Execute an allowlisted lifecycle action (start/shutdown/reboot) on a Proxmox VM or LXC."""
    if guest_type not in ALLOWED_GUEST_TYPES or action not in ALLOWED_ACTIONS or vmid <= 0:
        raise HTTPException(status_code=400, detail="Unsupported guest type or action")

    cfg = db.execute(
        select(IntegrationConfig).where(
            IntegrationConfig.id == integration_id,
            IntegrationConfig.adapter_type == "proxmox",
            IntegrationConfig.enabled.is_(True),
        )
    ).scalar_one_or_none()
    if cfg is None:
        raise HTTPException(status_code=404, detail="Enabled Proxmox integration not found")

    adapter = get_adapter("proxmox")
    if adapter is None or "virtualization" not in adapter.capabilities:
        raise HTTPException(status_code=404, detail="Proxmox adapter is disabled")

    ctx = build_context(cfg)
    target = f"{cfg.name}:{node}/{guest_type}/{vmid}"
    try:
        adapter.guest_action(ctx, node, guest_type, vmid, action)  # type: ignore[attr-defined]
        record_audit(db, actor=user.username, action=f"proxmox.{action}", target=target)
        return {"ok": True, "action": action, "target": target}
    except Exception as exc:
        record_audit(
            db,
            actor=user.username,
            action=f"proxmox.{action}",
            target=target,
            status="failed",
            detail=str(exc)[:200],
        )
        raise HTTPException(status_code=502, detail=f"Proxmox action failed: {exc}") from exc
