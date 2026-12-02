"""Health and system metadata endpoints."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.system import AppSetting
from app.schemas.system import HealthResponse, SystemInfoResponse

router = APIRouter(tags=["system"])


@router.get("/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    """Verify API responsiveness and database connectivity."""
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    return HealthResponse(status="ok", database="connected", version=settings.app_version)


@router.get("/system/info", response_model=SystemInfoResponse)
def system_info(db: Session = Depends(get_db)) -> SystemInfoResponse:
    """Return non-secret application metadata and initialization state."""
    row = db.execute(select(AppSetting).where(AppSetting.key == "setup_completed")).scalar_one_or_none()
    setup_required = row is None or row.value != "true"
    backend = "postgresql" if "postgresql" in settings.resolved_database_url else "sqlite"
    return SystemInfoResponse(
        name=settings.app_name,
        version=settings.app_version,
        timezone=settings.timezone,
        database_backend=backend,
        setup_required=setup_required,
    )
