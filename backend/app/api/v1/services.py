"""Service Catalog API endpoints."""
import json
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.auth import User
from app.models.service import ServiceItem
from app.schemas.service import (
    ServiceCreate,
    ServiceImportYamlRequest,
    ServiceImportYamlResponse,
    ServiceOut,
    ServicePatch,
    ServiceUpdate,
)
from app.security.deps import get_current_user, require_roles
from app.services.audit import record_audit
from app.services.catalog import (
    apply_service_fields,
    probe_all_services,
    to_service_out,
)
from app.services.legacy_import import import_services_yaml

router = APIRouter(tags=["services"])


@router.get("/services", response_model=list[ServiceOut])
def list_services(
    q: str = Query(default=""),
    group: str = Query(default=""),
    favorite: bool | None = Query(default=None),
    tag: str = Query(default=""),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ServiceOut]:
    """List services with optional search, group, favorite, and tag filters."""
    stmt = select(ServiceItem).order_by(ServiceItem.group_name, ServiceItem.name)
    if group.strip():
        stmt = stmt.where(ServiceItem.group_name == group.strip())
    if favorite is not None:
        stmt = stmt.where(ServiceItem.is_favorite.is_(favorite))

    rows = [to_service_out(item) for item in db.execute(stmt).scalars().all()]
    if q.strip():
        needle = q.strip().lower()
        rows = [
            r
            for r in rows
            if needle in r.name.lower()
            or needle in r.description.lower()
            or needle in r.url.lower()
            or needle in r.ip_address.lower()
        ]
    if tag.strip():
        t_needle = tag.strip().lower()
        rows = [r for r in rows if any(t.lower() == t_needle for t in r.tags)]
    return rows


@router.post("/services", response_model=ServiceOut, status_code=status.HTTP_201_CREATED)
def create_service(
    payload: ServiceCreate,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> ServiceOut:
    """Create a new service catalog entry."""
    item = ServiceItem()
    apply_service_fields(item, payload)
    db.add(item)
    db.commit()
    db.refresh(item)
    record_audit(db, actor=user.username, action="service.create", target=item.name)
    return to_service_out(item)


@router.put("/services/{service_id}", response_model=ServiceOut)
def update_service(
    service_id: int,
    payload: ServiceUpdate,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> ServiceOut:
    """Update an existing service catalog entry."""
    item = db.execute(select(ServiceItem).where(ServiceItem.id == service_id)).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Service not found")
    apply_service_fields(item, payload)
    db.commit()
    db.refresh(item)
    record_audit(db, actor=user.username, action="service.update", target=item.name)
    return to_service_out(item)


@router.patch("/services/{service_id}", response_model=ServiceOut)
def patch_service(
    service_id: int,
    payload: ServicePatch,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> ServiceOut:
    """Partially edit service metadata without replacing unspecified fields."""
    item = db.execute(select(ServiceItem).where(ServiceItem.id == service_id)).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Service not found")
    values = payload.model_dump(exclude_unset=True)
    for key, value in values.items():
        if value is None:
            continue
        if key == "tags":
            item.tags_json = json.dumps([tag.strip() for tag in value if tag.strip()])
        elif key == "metadata":
            item.metadata_json = json.dumps(value)
        elif isinstance(value, str):
            setattr(item, key, value.strip())
        else:
            setattr(item, key, value)
    db.commit()
    db.refresh(item)
    record_audit(db, actor=user.username, action="service.patch", target=item.name)
    return to_service_out(item)


@router.patch("/services/{service_id}/favorite", response_model=ServiceOut)
def toggle_favorite(
    service_id: int,
    _user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> ServiceOut:
    """Toggle favorite status for a service."""
    item = db.execute(select(ServiceItem).where(ServiceItem.id == service_id)).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Service not found")
    item.is_favorite = not item.is_favorite
    db.commit()
    db.refresh(item)
    return to_service_out(item)


@router.delete("/services/{service_id}")
def delete_service(
    service_id: int,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Delete a service catalog entry."""
    item = db.execute(select(ServiceItem).where(ServiceItem.id == service_id)).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Service not found")
    name = item.name
    db.delete(item)
    db.commit()
    record_audit(db, actor=user.username, action="service.delete", target=name)
    return {"ok": True}


@router.post("/services/probe", response_model=list[ServiceOut])
def probe_services(
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> list[ServiceOut]:
    """Run availability checks against all non-planned services."""
    items = probe_all_services(db)
    record_audit(db, actor=user.username, action="service.probe_all", target=str(len(items)))
    return [to_service_out(it) for it in items]


@router.post("/services/import-yaml", response_model=ServiceImportYamlResponse)
def import_yaml(
    payload: ServiceImportYamlRequest,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> ServiceImportYamlResponse:
    """Import services from legacy services.yaml format."""
    try:
        imported, skipped, groups = import_services_yaml(db, payload.yaml_content)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    record_audit(
        db,
        actor=user.username,
        action="service.import_yaml",
        target=f"imported={imported},skipped={skipped}",
    )
    return ServiceImportYamlResponse(imported=imported, skipped=skipped, groups=groups)
