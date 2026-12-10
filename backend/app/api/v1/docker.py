"""Docker / Portainer container inventory and allowlisted lifecycle endpoints."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.integrations.portainer import ALLOWED_CONTAINER_ACTIONS
from app.integrations.registry import get_adapter
from app.models.auth import User
from app.models.integration import IntegrationConfig
from app.security.deps import get_current_user, require_roles
from app.services.audit import record_audit
from app.services.integrations import build_context

router = APIRouter(tags=["docker"])
@router.get("/docker/overview")
def docker_overview(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    """Return endpoints and container inventories for enabled Portainer integrations."""
    configs = (
        db.execute(
            select(IntegrationConfig).where(
                IntegrationConfig.adapter_type == "portainer",
                IntegrationConfig.enabled.is_(True),
            )
        )
        .scalars()
        .all()
    )
    out: list[dict] = []
    adapter = get_adapter("portainer")
    if adapter is None or "docker" not in adapter.capabilities:
        return out
    for cfg in configs:
        ctx = build_context(cfg)
        try:
            endpoints = adapter.get_endpoints(ctx)  # type: ignore[attr-defined]
            ep_list = []
            for ep in endpoints:
                eid = int(ep["Id"])
                containers = adapter.get_containers(ctx, eid)  # type: ignore[attr-defined]
                ep_list.append(
                    {
                        "endpoint_id": eid,
                        "name": ep.get("Name", f"Endpoint {eid}"),
                        "containers": containers,
                    }
                )
            out.append(
                {
                    "integration_id": cfg.id,
                    "name": cfg.name,
                    "status": "ok",
                    "error": "",
                    "endpoints": ep_list,
                }
            )
        except Exception as exc:
            out.append(
                {
                    "integration_id": cfg.id,
                    "name": cfg.name,
                    "status": "error",
                    "error": str(exc)[:200],
                    "endpoints": [],
                }
            )
    return out


@router.post("/docker/{integration_id}/containers/{endpoint_id}/{container_id}/{action}")
def control_container(
    integration_id: int,
    endpoint_id: int,
    container_id: str,
    action: str,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> dict:
    """Execute an allowlisted lifecycle action (start/stop/restart) on a container."""
    if action not in ALLOWED_CONTAINER_ACTIONS or endpoint_id <= 0:
        raise HTTPException(status_code=400, detail="Unsupported container action")

    cfg = db.execute(
        select(IntegrationConfig).where(
            IntegrationConfig.id == integration_id,
            IntegrationConfig.adapter_type == "portainer",
            IntegrationConfig.enabled.is_(True),
        )
    ).scalar_one_or_none()
    if cfg is None:
        raise HTTPException(status_code=404, detail="Enabled Portainer integration not found")

    adapter = get_adapter("portainer")
    if adapter is None or "docker" not in adapter.capabilities:
        raise HTTPException(status_code=404, detail="Portainer adapter is disabled")

    ctx = build_context(cfg)
    target = f"{cfg.name}:ep={endpoint_id}/{container_id[:12]}"
    try:
        adapter.container_action(ctx, endpoint_id, container_id, action)  # type: ignore[attr-defined]
        record_audit(db, actor=user.username, action=f"docker.{action}", target=target)
        return {"ok": True, "action": action, "target": target}
    except Exception as exc:
        record_audit(
            db,
            actor=user.username,
            action=f"docker.{action}",
            target=target,
            status="failed",
            detail=str(exc)[:200],
        )
        raise HTTPException(status_code=502, detail=f"Docker action failed: {exc}") from exc
