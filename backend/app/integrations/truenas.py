"""TrueNAS integration adapter (read-only pool and dataset visibility)."""
from typing import Any
from app.integrations.base import AdapterContext, IntegrationAdapter
from app.schemas.integration import WidgetMetric


class TrueNasAdapter(IntegrationAdapter):
    """Adapter for TrueNAS SCALE / CORE REST API v2.0."""

    adapter_type = "truenas"
    display_name = "TrueNAS"
    category = "Storage"
    capabilities = ("health", "widgets", "storage")
    config_fields = ()
    secret_fields = ("api_key",)

    def _headers(self, ctx: AdapterContext) -> dict[str, str]:
        key = ctx.secrets.get("api_key", "").strip()
        if not key:
            raise ValueError("TrueNAS api_key is required")
        return {"Authorization": f"Bearer {key}"}

    def get_pools(self, ctx: AdapterContext) -> list[dict[str, Any]]:
        res = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api/v2.0/pool",
            ctx,
            headers=self._headers(ctx),
        )
        return res if isinstance(res, list) else []

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        pools = self.get_pools(ctx)
        healthy = sum(1 for p in pools if p.get("healthy"))
        return "healthy", f"{healthy}/{len(pools)} pools healthy"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        pools = self.get_pools(ctx)
        healthy = sum(1 for p in pools if p.get("healthy"))
        return [WidgetMetric(label="Pools", value=f"{healthy}/{len(pools)} healthy")]
