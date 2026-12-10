"""Additional homelab service adapters preserving legacy Homelab OS widget parity."""
import base64
from app.integrations.base import AdapterContext, IntegrationAdapter
from app.schemas.integration import WidgetMetric


def _basic(user: str, pw: str) -> dict[str, str]:
    tok = base64.b64encode(f"{user}:{pw}".encode()).decode()
    return {"Authorization": f"Basic {tok}"}


def _fmt_bytes(n: float) -> str:
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if n < 1024:
            return f"{n:.1f} {unit}" if unit != "B" else f"{int(n)} B"
        n /= 1024
    return f"{n:.1f} PB"


class JellyfinAdapter(IntegrationAdapter):
    adapter_type = "jellyfin"
    display_name = "Jellyfin"
    category = "Media"
    capabilities = ("health", "widgets")
    secret_fields = ("api_key",)

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        self.fetch_json(f"{ctx.base_url.rstrip('/')}/System/Info/Public", ctx)
        return "healthy", "Jellyfin reachable"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        sess = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/Sessions",
            ctx,
            headers={"X-Emby-Token": ctx.secrets.get("api_key", "")},
        )
        playing = sum(1 for s in sess if s.get("NowPlayingItem"))
        return [
            WidgetMetric(label="Streams", value=str(playing)),
            WidgetMetric(label="Sessions", value=str(len(sess))),
        ]


class ImmichAdapter(IntegrationAdapter):
    adapter_type = "immich"
    display_name = "Immich"
    category = "Photos"
    capabilities = ("health", "widgets")
    secret_fields = ("api_key",)

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        self.fetch_json(f"{ctx.base_url.rstrip('/')}/api/server/ping", ctx)
        return "healthy", "Immich reachable"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        st = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api/server/statistics",
            ctx,
            headers={"x-api-key": ctx.secrets.get("api_key", "")},
        )
        return [
            WidgetMetric(label="Photos", value=f"{st.get('photos', 0):,}"),
            WidgetMetric(label="Videos", value=f"{st.get('videos', 0):,}"),
        ]


class QbittorrentAdapter(IntegrationAdapter):
    adapter_type = "qbittorrent"
    display_name = "qBittorrent"
    category = "Download"
    capabilities = ("health", "widgets")
    secret_fields = ("username", "password")

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        self.fetch_json(f"{ctx.base_url.rstrip('/')}/api/v2/app/version", ctx)
        return "healthy", "qBittorrent reachable"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        info = self.fetch_json(f"{ctx.base_url.rstrip('/')}/api/v2/transfer/info", ctx)
        return [
            WidgetMetric(label="DL", value=f"{_fmt_bytes(info.get('dl_info_speed', 0))}/s"),
            WidgetMetric(label="UL", value=f"{_fmt_bytes(info.get('up_info_speed', 0))}/s"),
        ]


class GrafanaAdapter(IntegrationAdapter):
    adapter_type = "grafana"
    display_name = "Grafana"
    category = "Monitoring"
    capabilities = ("health", "widgets")
    secret_fields = ("username", "password")

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        h = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api/health",
            ctx,
            headers=_basic(ctx.secrets.get("username", ""), ctx.secrets.get("password", "")),
        )
        return "healthy", f"DB: {h.get('database', 'ok')}"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        h = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api/health",
            ctx,
            headers=_basic(ctx.secrets.get("username", ""), ctx.secrets.get("password", "")),
        )
        return [WidgetMetric(label="DB", value=str(h.get("database", "ok")))]


class PrometheusAdapter(IntegrationAdapter):
    adapter_type = "prometheus"
    display_name = "Prometheus"
    category = "Monitoring"
    capabilities = ("health", "widgets")

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        self.fetch_json(f"{ctx.base_url.rstrip('/')}/api/v1/targets", ctx)
        return "healthy", "Prometheus reachable"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        targets = (
            self.fetch_json(f"{ctx.base_url.rstrip('/')}/api/v1/targets", ctx)
            .get("data", {})
            .get("activeTargets", [])
        )
        up = sum(1 for t in targets if t.get("health") == "up")
        return [WidgetMetric(label="Targets", value=f"{up}/{len(targets)} up")]


class GlancesAdapter(IntegrationAdapter):
    adapter_type = "glances"
    display_name = "Glances"
    category = "Monitoring"
    capabilities = ("health", "widgets")
    secret_fields = ("username", "password")

    def _hdr(self, ctx: AdapterContext) -> dict[str, str]:
        u = ctx.secrets.get("username", "")
        return _basic(u, ctx.secrets.get("password", "")) if u else {}

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        self.fetch_json(f"{ctx.base_url.rstrip('/')}/api/4/cpu", ctx, headers=self._hdr(ctx))
        return "healthy", "Glances reachable"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        hdr = self._hdr(ctx)
        cpu = self.fetch_json(f"{ctx.base_url.rstrip('/')}/api/4/cpu", ctx, headers=hdr)
        mem = self.fetch_json(f"{ctx.base_url.rstrip('/')}/api/4/mem", ctx, headers=hdr)
        return [
            WidgetMetric(label="CPU", value=f"{cpu.get('total', 0):.0f}%"),
            WidgetMetric(label="RAM", value=f"{mem.get('percent', 0):.0f}%"),
        ]


class UptimeKumaAdapter(IntegrationAdapter):
    adapter_type = "uptimekuma"
    display_name = "Uptime Kuma"
    category = "Availability"
    capabilities = ("health", "widgets")
    config_fields = ("slug",)

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        slug = str(ctx.config.get("slug") or "default")
        self.fetch_json(f"{ctx.base_url.rstrip('/')}/api/status-page/heartbeat/{slug}", ctx)
        return "healthy", "Status page reachable"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        slug = str(ctx.config.get("slug") or "default")
        data = self.fetch_json(f"{ctx.base_url.rstrip('/')}/api/status-page/heartbeat/{slug}", ctx)
        hb = data.get("heartbeatList", {})
        up = sum(1 for v in hb.values() if v and v[-1].get("status") == 1)
        return [WidgetMetric(label="Monitors", value=f"{up}/{len(hb)} up")]


class GotifyAdapter(IntegrationAdapter):
    adapter_type = "gotify"
    display_name = "Gotify"
    category = "Notifications"
    capabilities = ("health", "widgets")
    secret_fields = ("api_key",)

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        self.fetch_json(f"{ctx.base_url.rstrip('/')}/health", ctx)
        return "healthy", "Gotify healthy"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        m = self.fetch_json(
            f"{ctx.base_url.rstrip('/')}/message?limit=1",
            ctx,
            headers={"X-Gotify-Key": ctx.secrets.get("api_key", "")},
        )
        total = (m.get("paging") or {}).get("size", 0)
        return [WidgetMetric(label="Messages", value=str(total))]


class GiteaAdapter(IntegrationAdapter):
    adapter_type = "gitea"
    display_name = "Gitea / Forgejo"
    category = "Git"
    capabilities = ("health", "widgets")
    secret_fields = ("api_key",)

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        key = ctx.secrets.get("api_key", "")
        hdr = {"Authorization": f"token {key}"} if key else {}
        v = self.fetch_json(f"{ctx.base_url.rstrip('/')}/api/v1/version", ctx, headers=hdr)
        return "healthy", f"v{v.get('version', '?')}"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        key = ctx.secrets.get("api_key", "")
        hdr = {"Authorization": f"token {key}"} if key else {}
        v = self.fetch_json(f"{ctx.base_url.rstrip('/')}/api/v1/version", ctx, headers=hdr)
        return [WidgetMetric(label="Version", value=str(v.get("version", "-")))]


class TailscaleAdapter(IntegrationAdapter):
    adapter_type = "tailscale"
    display_name = "Tailscale"
    category = "Network"
    capabilities = ("health", "widgets")
    config_fields = ("device_id",)
    secret_fields = ("api_key",)

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        dev_id = str(ctx.config.get("device_id") or "")
        self.fetch_json(
            f"https://api.tailscale.com/api/v2/device/{dev_id}",
            ctx,
            headers={"Authorization": f"Bearer {ctx.secrets.get('api_key', '')}"},
        )
        return "healthy", "Device reachable"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        dev_id = str(ctx.config.get("device_id") or "")
        d = self.fetch_json(
            f"https://api.tailscale.com/api/v2/device/{dev_id}",
            ctx,
            headers={"Authorization": f"Bearer {ctx.secrets.get('api_key', '')}"},
        )
        return [
            WidgetMetric(label="Host", value=str(d.get("hostname", "-"))),
            WidgetMetric(label="OS", value=str(d.get("os", "-"))),
        ]
