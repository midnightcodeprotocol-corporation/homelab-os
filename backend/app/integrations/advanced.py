"""Nginx Proxy Manager and CrowdSec integration adapters."""
from app.integrations.base import AdapterContext, IntegrationAdapter
from app.schemas.integration import WidgetMetric


class NpmAdapter(IntegrationAdapter):
    """Adapter for Nginx Proxy Manager API."""

    adapter_type = "npm"
    display_name = "Nginx Proxy Manager"
    category = "Reverse Proxy"
    capabilities = ("health", "widgets")
    secret_fields = ("identity", "secret")

    def _token(self, ctx: AdapterContext) -> str:
        res = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api/tokens",
            ctx,
            method="POST",
            data={"identity": ctx.secrets.get("identity", ""), "secret": ctx.secrets.get("secret", "")},
        )
        tok = res.get("token", "")
        if not tok:
            raise ValueError("NPM authentication failed")
        return str(tok)

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        self._token(ctx)
        return "healthy", "NPM API authenticated"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        tok = self._token(ctx)
        hosts = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api/nginx/proxy-hosts",
            ctx,
            headers={"Authorization": f"Bearer {tok}"},
        )
        enabled = sum(1 for h in hosts if h.get("enabled"))
        return [
            WidgetMetric(label="Proxy Hosts", value=str(len(hosts))),
            WidgetMetric(label="Enabled", value=str(enabled)),
        ]


class CrowdSecAdapter(IntegrationAdapter):
    """Adapter for CrowdSec Local API (LAPI)."""

    adapter_type = "crowdsec"
    display_name = "CrowdSec"
    category = "Security"
    capabilities = ("health", "widgets")
    secret_fields = ("api_key",)

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/v1/alerts?limit=1",
            ctx,
            headers={"X-Api-Key": ctx.secrets.get("api_key", "")},
        )
        return "healthy", "CrowdSec LAPI reachable"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        alerts = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/v1/alerts?limit=50",
            ctx,
            headers={"X-Api-Key": ctx.secrets.get("api_key", "")},
        )
        count = len(alerts) if isinstance(alerts, list) else 0
        return [WidgetMetric(label="Recent Alerts", value=str(count))]
