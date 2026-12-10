"""Portainer / Docker Engine integration adapter."""
from typing import Any
from app.integrations.base import AdapterContext, IntegrationAdapter
from app.schemas.integration import WidgetMetric

ALLOWED_CONTAINER_ACTIONS = {"start", "stop", "restart"}


class PortainerAdapter(IntegrationAdapter):
    """Adapter for Portainer API (endpoints and container lifecycle)."""

    adapter_type = "portainer"
    display_name = "Portainer / Docker"
    category = "Containers"
    capabilities = ("health", "widgets", "docker")
    config_fields = ()
    secret_fields = ("api_key",)

    def _headers(self, ctx: AdapterContext) -> dict[str, str]:
        key = ctx.secrets.get("api_key", "").strip()
        if not key:
            raise ValueError("Portainer api_key is required")
        return {"X-API-Key": key}

    def get_endpoints(self, ctx: AdapterContext) -> list[dict[str, Any]]:
        res = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api/endpoints",
            ctx,
            headers=self._headers(ctx),
        )
        return res if isinstance(res, list) else []

    def get_containers(self, ctx: AdapterContext, endpoint_id: int) -> list[dict[str, Any]]:
        res = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api/endpoints/{endpoint_id}/docker/containers/json?all=1",
            ctx,
            headers=self._headers(ctx),
        )
        return res if isinstance(res, list) else []

    def container_action(
        self,
        ctx: AdapterContext,
        endpoint_id: int,
        container_id: str,
        action: str,
    ) -> Any:
        if action not in ALLOWED_CONTAINER_ACTIONS:
            raise ValueError(f"Unsupported container action '{action}'")
        if not container_id.replace("-", "").replace("_", "").isalnum():
            raise ValueError("Invalid container ID")
        url = (
            f"{ctx.base_url.rstrip('/')}/api/endpoints/{endpoint_id}"
            f"/docker/containers/{container_id}/{action}"
        )
        return self.fetch_json(url, ctx, headers=self._headers(ctx), method="POST")

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        eps = self.get_endpoints(ctx)
        return "healthy", f"Connected ({len(eps)} endpoint(s))"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        eps = self.get_endpoints(ctx)
        running = 0
        for ep in eps:
            for snap in ep.get("Snapshots") or []:
                running += int(snap.get("RunningContainerCount", 0))
        return [
            WidgetMetric(label="Envs", value=str(len(eps))),
            WidgetMetric(label="Running", value=str(running)),
        ]
