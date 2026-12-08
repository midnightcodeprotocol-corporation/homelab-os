"""Storage overview endpoints (TrueNAS + Proxmox Backup Server, read-only)."""
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.integrations.registry import get_adapter
from app.models.auth import User
from app.models.integration import IntegrationConfig
from app.security.deps import get_current_user
from app.services.integrations import build_context

router = APIRouter(tags=["storage"])
@router.get("/storage/overview")
def storage_overview(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Return read-only storage pool and backup datastore status."""
    tn_configs = (
        db.execute(
            select(IntegrationConfig).where(
                IntegrationConfig.adapter_type == "truenas",
                IntegrationConfig.enabled.is_(True),
            )
        )
        .scalars()
        .all()
    )
    pbs_configs = (
        db.execute(
            select(IntegrationConfig).where(
                IntegrationConfig.adapter_type == "proxmoxbackupserver",
                IntegrationConfig.enabled.is_(True),
            )
        )
        .scalars()
        .all()
    )

    truenas_items = []
    truenas = get_adapter("truenas")
    for cfg in tn_configs:
        if truenas is None or "storage" not in truenas.capabilities:
            break
        try:
            pools = truenas.get_pools(build_context(cfg))  # type: ignore[attr-defined]
            truenas_items.append(
                {"integration_id": cfg.id, "name": cfg.name, "status": "ok", "error": "", "pools": pools}
            )
        except Exception as exc:
            truenas_items.append(
                {"integration_id": cfg.id, "name": cfg.name, "status": "error", "error": str(exc)[:200], "pools": []}
            )

    pbs_items = []
    pbs = get_adapter("proxmoxbackupserver")
    for cfg in pbs_configs:
        if pbs is None or "storage" not in pbs.capabilities:
            break
        try:
            ds = pbs.get_datastores(build_context(cfg))  # type: ignore[attr-defined]
            pbs_items.append(
                {"integration_id": cfg.id, "name": cfg.name, "status": "ok", "error": "", "datastores": ds}
            )
        except Exception as exc:
            pbs_items.append(
                {"integration_id": cfg.id, "name": cfg.name, "status": "error", "error": str(exc)[:200], "datastores": []}
            )

    return {"truenas": truenas_items, "pbs": pbs_items}
