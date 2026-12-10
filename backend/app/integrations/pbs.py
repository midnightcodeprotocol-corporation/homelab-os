"""Proxmox Backup Server (PBS) integration adapter."""
from typing import Any
from app.integrations.base import AdapterContext, IntegrationAdapter
from app.schemas.integration import WidgetMetric


class PbsAdapter(IntegrationAdapter):
    """Adapter for Proxmox Backup Server API."""

    adapter_type = "proxmoxbackupserver"
    display_name = "Proxmox Backup Server"
    category = "Backup"
    capabilities = ("health", "widgets", "storage")
    config_fields = ()
    secret_fields = ("token_id", "token_secret")

    def _headers(self, ctx: AdapterContext) -> dict[str, str]:
        tid = ctx.secrets.get("token_id", "").strip()
        sec = ctx.secrets.get("token_secret", "").strip()
        if not tid or not sec:
            raise ValueError("PBS token_id and token_secret are required")
        return {"Authorization": f"PBSAPIToken={tid}:{sec}"}

    def get_datastores(self, ctx: AdapterContext) -> list[dict[str, Any]]:
        res = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api2/json/status/datastore-usage",
            ctx,
            headers=self._headers(ctx),
        )
        data = res.get("data", []) if isinstance(res, dict) else []
        return data if isinstance(data, list) else []

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        ds = self.get_datastores(ctx)
        return "healthy", f"Connected ({len(ds)} datastore(s))"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        ds = self.get_datastores(ctx)
        used = sum(d.get("used", 0) for d in ds)
        total = sum(d.get("total", 0) for d in ds)
        pct = f"{(used / total * 100):.0f}%" if total else "0%"
        return [
            WidgetMetric(label="Datastores", value=str(len(ds))),
            WidgetMetric(label="Used", value=pct),
        ]
