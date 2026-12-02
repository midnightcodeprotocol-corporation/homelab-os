"""AdGuard Home integration adapter."""
import base64
from app.integrations.base import AdapterContext, IntegrationAdapter
from app.schemas.integration import WidgetMetric


class AdGuardAdapter(IntegrationAdapter):
    """Adapter for AdGuard Home control API."""

    adapter_type = "adguard"
    display_name = "AdGuard Home"
    category = "DNS"
    capabilities = ("health", "widgets")
    config_fields = ()
    secret_fields = ("username", "password")

    def _headers(self, ctx: AdapterContext) -> dict[str, str]:
        user = ctx.secrets.get("username", "")
        pw = ctx.secrets.get("password", "")
        tok = base64.b64encode(f"{user}:{pw}".encode()).decode()
        return {"Authorization": f"Basic {tok}"}

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        st = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/control/status",
            ctx,
            headers=self._headers(ctx),
        )
        enabled = bool(st.get("protection_enabled"))
        return "healthy", f"Protection {'enabled' if enabled else 'disabled'}"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        base = ctx.base_url.rstrip("/")
        hdr = self._headers(ctx)
        st = self.fetch_json(f"{base}/control/status", ctx, headers=hdr)
        stats = self.fetch_json(f"{base}/control/stats", ctx, headers=hdr)
        q = int(stats.get("num_dns_queries", 0))
        blk = int(stats.get("num_blocked_filtering", 0))
        pct = f"{(blk / q * 100):.1f}%" if q else "0%"
        return [
            WidgetMetric(label="Protection", value="Active" if st.get("protection_enabled") else "Off"),
            WidgetMetric(label="Queries", value=f"{q:,}"),
            WidgetMetric(label="Blocked", value=pct),
        ]
