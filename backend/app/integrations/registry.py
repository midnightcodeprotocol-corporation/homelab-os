"""Integration adapter registry."""
from app.integrations.adguard import AdGuardAdapter
from app.integrations.advanced import CrowdSecAdapter, NpmAdapter
from app.integrations.base import IntegrationAdapter
from app.integrations.customapi import CustomApiAdapter
from app.integrations.legacy_widgets import (
    GiteaAdapter,
    GlancesAdapter,
    GotifyAdapter,
    ImmichAdapter,
    JellyfinAdapter,
    PrometheusAdapter,
    QbittorrentAdapter,
    TailscaleAdapter,
    UptimeKumaAdapter,
    GrafanaAdapter,
)
from app.integrations.pbs import PbsAdapter
from app.integrations.portainer import PortainerAdapter
from app.integrations.proxmox import ProxmoxAdapter
from app.integrations.truenas import TrueNasAdapter
from app.core.config import settings

ADAPTERS: dict[str, IntegrationAdapter] = {
    "proxmox": ProxmoxAdapter(),
    "proxmoxbackupserver": PbsAdapter(),
    "truenas": TrueNasAdapter(),
    "portainer": PortainerAdapter(),
    "adguard": AdGuardAdapter(),
    "jellyfin": JellyfinAdapter(),
    "immich": ImmichAdapter(),
    "qbittorrent": QbittorrentAdapter(),
    "grafana": GrafanaAdapter(),
    "prometheus": PrometheusAdapter(),
    "glances": GlancesAdapter(),
    "uptimekuma": UptimeKumaAdapter(),
    "gotify": GotifyAdapter(),
    "gitea": GiteaAdapter(),
    "tailscale": TailscaleAdapter(),
    "npm": NpmAdapter(),
    "crowdsec": CrowdSecAdapter(),
    "customapi": CustomApiAdapter(),
}


def register_adapter(adapter: IntegrationAdapter) -> None:
    """Register an integration adapter instance."""
    ADAPTERS[adapter.adapter_type] = adapter


def get_adapter(adapter_type: str) -> IntegrationAdapter | None:
    """Look up an adapter by type name."""
    normalized = adapter_type.strip().lower()
    if normalized in settings.disabled_adapter_types:
        return None
    return ADAPTERS.get(normalized)


def list_adapters() -> list[IntegrationAdapter]:
    """Return adapters enabled by the deployment feature flags."""
    return [adapter for adapter in ADAPTERS.values() if adapter.adapter_type not in settings.disabled_adapter_types]
