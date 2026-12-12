"""FastAPI application entrypoint for Homelab OS."""
from contextlib import asynccontextmanager
from pathlib import Path
from starlette.responses import Response as StarletteResponse
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.v1.admin import router as admin_router
from app.api.v1.assistant import router as assistant_router
from app.api.v1.auth import router as auth_router
from app.api.v1.automation import router as automation_router
from app.api.v1.dashboard import router as dashboard_router
from app.api.v1.docker import router as docker_router
from app.api.v1.health import router as health_router
from app.api.v1.integrations import router as integrations_router
from app.api.v1.monitoring import router as monitoring_router
from app.api.v1.network import router as network_router
from app.api.v1.notifications import router as notifications_router
from app.api.v1.oidc import router as oidc_router
from app.api.v1.planner import router as planner_router
from app.api.v1.power import router as power_router
from app.api.v1.runbooks import router as runbooks_router
from app.api.v1.services import router as services_router
from app.api.v1.storage import router as storage_router
from app.api.v1.virtualization import router as virtualization_router
from app.core.config import settings
from app.core.database import SessionLocal, engine, init_db
from app.monitoring.collector import MonitorWorker
from app.services.automation import AutomationWorker
from app.security.setup_token import ensure_setup_token

_monitor_worker = MonitorWorker(interval_seconds=10.0)
_automation_worker = AutomationWorker(interval_seconds=15.0)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize database and background resources on startup."""
    init_db()
    with SessionLocal() as db:
        ensure_setup_token(db)
    _monitor_worker.start()
    _automation_worker.start()
    yield
    _automation_worker.stop()
    _monitor_worker.stop()
    engine.dispose()


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application."""
    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    @application.middleware("http")
    async def security_headers_middleware(request: Request, call_next) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

    application.include_router(health_router, prefix="/api/v1")
    application.include_router(auth_router, prefix="/api/v1")
    application.include_router(oidc_router, prefix="/api/v1")
    application.include_router(dashboard_router, prefix="/api/v1")
    application.include_router(services_router, prefix="/api/v1")
    application.include_router(integrations_router, prefix="/api/v1")
    application.include_router(virtualization_router, prefix="/api/v1")
    application.include_router(storage_router, prefix="/api/v1")
    application.include_router(docker_router, prefix="/api/v1")
    application.include_router(monitoring_router, prefix="/api/v1")
    application.include_router(network_router, prefix="/api/v1")
    application.include_router(power_router, prefix="/api/v1")
    application.include_router(runbooks_router, prefix="/api/v1")
    application.include_router(notifications_router, prefix="/api/v1")
    application.include_router(automation_router, prefix="/api/v1")
    application.include_router(admin_router, prefix="/api/v1")
    application.include_router(assistant_router, prefix="/api/v1")
    application.include_router(planner_router, prefix="/api/v1")

    backgrounds_dir = settings.data_dir / "backgrounds"
    backgrounds_dir.mkdir(parents=True, exist_ok=True)

    class BackgroundStaticFiles(StaticFiles):
        async def get_response(self, path: str, scope) -> StarletteResponse:
            response = await super().get_response(path, scope)
            response.headers["Cache-Control"] = "public, max-age=86400"
            response.headers["X-Content-Type-Options"] = "nosniff"
            return response

    application.mount(
        "/static/backgrounds",
        BackgroundStaticFiles(directory=backgrounds_dir, check_dir=True),
        name="backgrounds",
    )

    if settings.static_dir and Path(settings.static_dir).is_dir():
        static_root = Path(settings.static_dir).resolve()
        assets_dir = static_root / "assets"
        if assets_dir.is_dir():
            application.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

        @application.get("/{full_path:path}")
        def serve_spa(full_path: str):
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = (static_root / full_path).resolve()
            if full_path and candidate.is_file() and static_root in candidate.parents:
                return FileResponse(candidate)
            return FileResponse(static_root / "index.html")

    return application


app = create_app()
