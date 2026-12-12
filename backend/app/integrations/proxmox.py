"""Proxmox VE integration adapter (read-only metrics + allowlisted guest power actions)."""
from typing import Any
from app.integrations.base import AdapterContext, IntegrationAdapter
from app.schemas.integration import WidgetMetric

ALLOWED_GUEST_TYPES = {"qemu", "lxc"}
ALLOWED_ACTIONS = {"start", "shutdown", "reboot"}


class ProxmoxAdapter(IntegrationAdapter):
    """Adapter for Proxmox VE API v2."""

    adapter_type = "proxmox"
    display_name = "Proxmox VE"
    category = "Virtualization"
    capabilities = ("health", "widgets", "virtualization", "storage")
    config_fields = ()
    secret_fields = ("token_id", "token_secret")

    def _headers(self, ctx: AdapterContext) -> dict[str, str]:
        tid = ctx.secrets.get("token_id", "").strip()
        sec = ctx.secrets.get("token_secret", "").strip()
        if not tid or not sec:
            raise ValueError("Proxmox token_id and token_secret are required")
        return {"Authorization": f"PVEAPIToken={tid}={sec}"}

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        res = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api2/json/cluster/resources",
            ctx,
            headers=self._headers(ctx),
        )
        items = res.get("data", []) if isinstance(res, dict) else []
        return "healthy", f"Connected ({len(items)} cluster resources)"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        res = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api2/json/cluster/resources",
            ctx,
            headers=self._headers(ctx),
        ).get("data", [])
        vms = [r for r in res if r.get("type") == "qemu"]
        cts = [r for r in res if r.get("type") == "lxc"]
        vms_up = sum(1 for r in vms if r.get("status") == "running")
        cts_up = sum(1 for r in cts if r.get("status") == "running")
        return [
            WidgetMetric(label="VMs", value=f"{vms_up}/{len(vms)}"),
            WidgetMetric(label="LXC", value=f"{cts_up}/{len(cts)}"),
        ]

    def get_inventory(self, ctx: AdapterContext) -> dict[str, list[dict[str, Any]]]:
        """Return nodes, guests (qemu/lxc), and storage resources."""
        res = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api2/json/cluster/resources",
            ctx,
            headers=self._headers(ctx),
        ).get("data", [])
        nodes = [r for r in res if r.get("type") == "node"]
        guests = [r for r in res if r.get("type") in ALLOWED_GUEST_TYPES]
        storage = [r for r in res if r.get("type") == "storage"]
        return {"nodes": nodes, "guests": guests, "storage": storage}

    def guest_action(
        self,
        ctx: AdapterContext,
        node: str,
        guest_type: str,
        vmid: int,
        action: str,
    ) -> Any:
        """Execute an allowlisted lifecycle action on a VM or LXC."""
        if guest_type not in ALLOWED_GUEST_TYPES:
            raise ValueError(f"Unsupported guest_type '{guest_type}'")
        if action not in ALLOWED_ACTIONS:
            raise ValueError(f"Unsupported action '{action}'")
        if not node.replace("-", "").replace("_", "").isalnum():
            raise ValueError("Invalid node name")
        url = f"{ctx.base_url.rstrip('/')}/api2/json/nodes/{node}/{guest_type}/{vmid}/status/{action}"
        return self.fetch_json(url, ctx, headers=self._headers(ctx), method="POST")
