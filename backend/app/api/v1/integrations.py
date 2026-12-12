"""Integration management and widget API endpoints."""
import json
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.integrations.registry import get_adapter, list_adapters
from app.models.auth import User
from app.models.integration import IntegrationConfig
from app.schemas.integration import (
    AdapterDescriptor,
    IntegrationCreate,
    IntegrationHealthOut,
    IntegrationOut,
    IntegrationPatch,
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
    return [adapter.descriptor() for adapter in list_adapters()]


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
        poll_interval_sec=payload.poll_interval_sec,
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
    if payload.poll_interval_sec is not None:
        item.poll_interval_sec = payload.poll_interval_sec
    item.config_json = json.dumps(payload.config)
    item.secrets_encrypted = save_secrets(item.secrets_encrypted, payload.secrets, merge=True)
    db.commit()
    db.refresh(item)
    invalidate_widget_cache(item.id)
    record_audit(db, actor=user.username, action="integration.update", target=item.name)
    return to_integration_out(item)


@router.patch("/integrations/{integration_id}", response_model=IntegrationOut)
def patch_integration(
    integration_id: int,
    payload: IntegrationPatch,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> IntegrationOut:
    """Apply only supplied configuration fields and preserve blank/masked secrets."""
    item = db.execute(select(IntegrationConfig).where(IntegrationConfig.id == integration_id)).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Integration not found")
    values = payload.model_dump(exclude_unset=True)
    adapter_type = values.pop("type", None) or values.pop("adapter_type", None)
    if adapter_type is not None:
        adapter = get_adapter(adapter_type)
        if adapter is None:
            raise HTTPException(status_code=400, detail="Unsupported adapter type")
        item.adapter_type = adapter.adapter_type
    if "name" in values and values["name"] is not None:
        new_name = values["name"].strip()
        duplicate = db.execute(select(IntegrationConfig).where(IntegrationConfig.name == new_name, IntegrationConfig.id != item.id)).scalar_one_or_none()
        if duplicate:
            raise HTTPException(status_code=409, detail="Integration name already exists")
        item.name = new_name
    for key in ("base_url", "verify_ssl", "poll_interval_sec", "timeout_seconds", "cache_ttl_seconds", "enabled"):
        if key in values and values[key] is not None:
            setattr(item, key, values[key])
    if values.get("config") is not None:
        item.config_json = json.dumps(values["config"])
    secret_values = values.get("secrets") or {}
    for key in ("username", "password", "api_token", "api_key"):
        if key in values:
            secret_values[key] = values[key]
    preserved_updates = {
        key: value for key, value in secret_values.items()
        if value is not None and str(value).strip() not in {"", "********", "••••••••"}
    }
    if preserved_updates:
        item.secrets_encrypted = save_secrets(item.secrets_encrypted, preserved_updates, merge=True)
    db.commit()
    db.refresh(item)
    invalidate_widget_cache(item.id)
    record_audit(db, actor=user.username, action="integration.patch", target=item.name)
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
    payload: IntegrationPatch | None = None,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> IntegrationHealthOut:
    """Run a live health check on a configured integration."""
    item = db.execute(
        select(IntegrationConfig).where(IntegrationConfig.id == integration_id)
    ).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Integration not found")
    if payload is None or not payload.model_dump(exclude_unset=True):
        status_str, msg = run_health_check(db, item)
    else:
        from app.services.integrations import build_context
        from app.integrations.registry import get_adapter
        import json as json_module
        from app.models.integration import IntegrationConfig as IntegrationModel
        draft = IntegrationModel(
            id=item.id,
            name=payload.name or item.name,
            adapter_type=payload.type or payload.adapter_type or item.adapter_type,
            enabled=payload.enabled if payload.enabled is not None else item.enabled,
            base_url=payload.base_url or item.base_url,
            verify_ssl=payload.verify_ssl if payload.verify_ssl is not None else item.verify_ssl,
            timeout_seconds=payload.timeout_seconds if payload.timeout_seconds is not None else item.timeout_seconds,
            cache_ttl_seconds=payload.cache_ttl_seconds if payload.cache_ttl_seconds is not None else item.cache_ttl_seconds,
            poll_interval_sec=payload.poll_interval_sec if payload.poll_interval_sec is not None else item.poll_interval_sec,
            config_json=json_module.dumps(payload.config if payload.config is not None else json.loads(item.config_json or "{}")),
            secrets_encrypted=item.secrets_encrypted,
        )
        incoming = dict(payload.secrets or {})
        incoming.update({key: getattr(payload, key) for key in ("username", "password", "api_token", "api_key") if getattr(payload, key) is not None})
        incoming = {key: value for key, value in incoming.items() if value and value not in {"********", "••••••••"}}
        if incoming:
            draft.secrets_encrypted = save_secrets(item.secrets_encrypted, incoming, merge=True)
        adapter = get_adapter(draft.adapter_type)
        if adapter is None:
            raise HTTPException(status_code=400, detail="Unsupported adapter type")
        try:
            status_str, msg = adapter.health_check(build_context(draft))
        except Exception:
            status_str, msg = "unhealthy", "Connection test failed"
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
