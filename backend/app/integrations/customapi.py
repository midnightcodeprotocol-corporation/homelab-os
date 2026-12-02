"""Generic REST API integration adapter."""
from app.integrations.base import AdapterContext, IntegrationAdapter
from app.schemas.integration import WidgetMetric


class CustomApiAdapter(IntegrationAdapter):
    """Adapter for arbitrary JSON REST endpoints with dot-path field mappings."""

    adapter_type = "customapi"
    display_name = "Generic REST API"
    category = "Custom"
    capabilities = ("health", "widgets")
    config_fields = ("health_path", "mappings")
    secret_fields = ("api_key", "header_name")

    def _headers(self, ctx: AdapterContext) -> dict[str, str]:
        key = ctx.secrets.get("api_key", "").strip()
        hdr_name = ctx.secrets.get("header_name", "").strip() or "Authorization"
        return {hdr_name: key} if key else {}

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        path = str(ctx.config.get("health_path") or "").strip()
        url = ctx.base_url.rstrip("/") + (f"/{path.lstrip('/')}" if path else "")
        self.fetch_json(url, ctx, headers=self._headers(ctx))
        return "healthy", "Endpoint reachable"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        path = str(ctx.config.get("health_path") or "").strip()
        url = ctx.base_url.rstrip("/") + (f"/{path.lstrip('/')}" if path else "")
        data = self.fetch_json(url, ctx, headers=self._headers(ctx))
        mappings = ctx.config.get("mappings") or []
        metrics: list[WidgetMetric] = []
        if isinstance(mappings, list):
            for m in mappings[:4]:
                if not isinstance(m, dict):
                    continue
                val = data
                for part in str(m.get("field", "")).split("."):
                    if isinstance(val, dict):
                        val = val.get(part)
                    else:
                        val = None
                        break
                if val is not None:
                    metrics.append(
                        WidgetMetric(
                            label=str(m.get("label") or m.get("field") or "Value"),
                            value=str(val),
                        )
                    )
        return metrics or [WidgetMetric(label="API", value="OK")]
