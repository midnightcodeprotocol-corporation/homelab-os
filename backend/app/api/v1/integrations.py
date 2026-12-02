"""Integration management and widget API endpoints."""
import json
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.integrations.registry import ADAPTERS, get_adapter
from app.models.auth import User
from app.models.integration import IntegrationConfig
from app.schemas.integration import (
    AdapterDescriptor,
    IntegrationCreate,
    IntegrationHealthOut,
    IntegrationOut,
    IntegrationUpdate,
    WidgetResult,
)
from app.security.deps import get_current_user, require_roles
from app.services.audit import record_audit
from app.services.integrations import (
    collect_all_widgets,
    invalidate_widget_cache,
    run_health_check,
    save_secrets,
    to_integration_out,
)

router = APIRouter(tags=["integrations"])


@router.get("/integrations/types", response_model=list[AdapterDescriptor])
def list_adapter_types(_user: User = Depends(get_current_user)) -> list[AdapterDescriptor]:
    """List all registered integration adapters and their capabilities."""
    return [adapter.descriptor() for adapter in ADAPTERS.values()]


@router.get("/integrations", response_model=list[IntegrationOut])
def list_integrations(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[IntegrationOut]:
    """List configured integrations with secrets masked."""
    rows = db.execute(select(IntegrationConfig).order_by(IntegrationConfig.name)).scalars().all()
    return [to_integration_out(r) for r in rows]


@router.post("/integrations", response_model=IntegrationOut, status_code=status.HTTP_201_CREATED)
def create_integration(
    payload: IntegrationCreate,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> IntegrationOut:
    """Create a new optional integration with encrypted secrets."""
    adapter = get_adapter(payload.adapter_type)
    if adapter is None:
        raise HTTPException(status_code=400, detail=f"Unsupported adapter_type '{payload.adapter_type}'")

    existing = db.execute(
        select(IntegrationConfig).where(IntegrationConfig.name == payload.name.strip())
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=409, detail="Integration name already exists")

    item = IntegrationConfig(
        name=payload.name.strip(),
        adapter_type=adapter.adapter_type,
        enabled=payload.enabled,
        base_url=payload.base_url,
        verify_ssl=payload.verify_ssl,
        timeout_seconds=payload.timeout_seconds,
        cache_ttl_seconds=payload.cache_ttl_seconds,
        config_json=json.dumps(payload.config),
        secrets_encrypted=save_secrets("", payload.secrets, merge=False),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    invalidate_widget_cache(item.id)
    record_audit(db, actor=user.username, action="integration.create", target=item.name)
    return to_integration_out(item)


@router.put("/integrations/{integration_id}", response_model=IntegrationOut)
def update_integration(
    integration_id: int,
    payload: IntegrationUpdate,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> IntegrationOut:
    """Update an existing integration configuration."""
    item = db.execute(
        select(IntegrationConfig).where(IntegrationConfig.id == integration_id)
    ).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Integration not found")

    item.name = payload.name.strip()
    item.enabled = payload.enabled
    item.base_url = payload.base_url
    item.verify_ssl = payload.verify_ssl
    item.timeout_seconds = payload.timeout_seconds
    item.cache_ttl_seconds = payload.cache_ttl_seconds
    item.config_json = json.dumps(payload.config)
    item.secrets_encrypted = save_secrets(item.secrets_encrypted, payload.secrets, merge=True)
    db.commit()
    db.refresh(item)
    invalidate_widget_cache(item.id)
    record_audit(db, actor=user.username, action="integration.update", target=item.name)
    return to_integration_out(item)


@router.patch("/integrations/{integration_id}/toggle", response_model=IntegrationOut)
def toggle_integration(
    integration_id: int,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> IntegrationOut:
    """Enable or disable an integration."""
    item = db.execute(
        select(IntegrationConfig).where(IntegrationConfig.id == integration_id)
    ).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Integration not found")
    item.enabled = not item.enabled
    db.commit()
    db.refresh(item)
    invalidate_widget_cache(item.id)
    record_audit(
        db,
        actor=user.username,
        action="integration.toggle",
        target=f"{item.name}:enabled={item.enabled}",
    )
    return to_integration_out(item)


@router.delete("/integrations/{integration_id}")
def delete_integration(
    integration_id: int,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Delete an integration configuration."""
    item = db.execute(
        select(IntegrationConfig).where(IntegrationConfig.id == integration_id)
    ).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Integration not found")
    name = item.name
    db.delete(item)
    db.commit()
    invalidate_widget_cache(integration_id)
    record_audit(db, actor=user.username, action="integration.delete", target=name)
    return {"ok": True}


@router.post("/integrations/{integration_id}/test", response_model=IntegrationHealthOut)
def test_integration(
    integration_id: int,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> IntegrationHealthOut:
    """Run a live health check on a configured integration."""
    item = db.execute(
        select(IntegrationConfig).where(IntegrationConfig.id == integration_id)
    ).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Integration not found")
    status_str, msg = run_health_check(db, item)
    record_audit(db, actor=user.username, action="integration.test", target=item.name, status=status_str)
    return IntegrationHealthOut(id=item.id, name=item.name, status=status_str, message=msg)


@router.get("/widgets", response_model=list[WidgetResult])
def list_widgets(
    force: bool = Query(default=False),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[WidgetResult]:
    """Collect widget metrics in parallel across all enabled integrations."""
    return collect_all_widgets(db, force=force)
