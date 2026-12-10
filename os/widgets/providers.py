"""Adapter widget API native untuk layanan homelab."""
import base64
import json
import ssl
from urllib.parse import urlencode
from urllib.request import Request, urlopen

_SSL_CTX = ssl.create_default_context()
_SSL_CTX.check_hostname = False
_SSL_CTX.verify_mode = ssl.CERT_NONE


def fetch_json(url: str, headers: dict | None = None, timeout: float = 3.0, data: bytes | None = None):
    """Ambil JSON dari endpoint layanan dengan dukungan SSL self-signed."""
    req = Request(url, data=data, headers={"Accept": "application/json", **(headers or {})})
    with urlopen(req, timeout=timeout, context=_SSL_CTX) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
        return json.loads(raw) if raw else {}


def _basic(user: str, password: str) -> dict:
    tok = base64.b64encode(f"{user}:{password}".encode()).decode()
    return {"Authorization": f"Basic {tok}"}


def _fmt_bytes(n: float) -> str:
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if n < 1024:
            return f"{n:.1f} {unit}" if unit != "B" else f"{int(n)} B"
        n /= 1024
    return f"{n:.1f} PB"


def w_adguard(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    hdr = _basic(cfg.get("username", ""), cfg.get("password", ""))
    st = fetch_json(f"{base}/control/status", hdr)
    stats = fetch_json(f"{base}/control/stats", hdr)
    q = stats.get("num_dns_queries", 0)
    blk = stats.get("num_blocked_filtering", 0)
    pct = f"{(blk / q * 100):.1f}%" if q else "0%"
    return [
        {"label": "Proteksi", "value": "Aktif" if st.get("protection_enabled") else "Mati"},
        {"label": "Query", "value": f"{q:,}"},
        {"label": "Diblokir", "value": pct},
    ]


def w_proxmox(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    hdr = {"Authorization": f"PVEAPIToken={cfg['username']}={cfg['password']}"}
    res = fetch_json(f"{base}/api2/json/cluster/resources", hdr).get("data", [])
    vms = [r for r in res if r.get("type") == "qemu"]
    cts = [r for r in res if r.get("type") == "lxc"]
    vms_up = sum(1 for r in vms if r.get("status") == "running")
    cts_up = sum(1 for r in cts if r.get("status") == "running")
    return [
        {"label": "VM", "value": f"{vms_up}/{len(vms)}"},
        {"label": "LXC", "value": f"{cts_up}/{len(cts)}"},
    ]


def w_pbs(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    hdr = {"Authorization": f"PBSAPIToken={cfg['username']}:{cfg['password']}"}
    ds = fetch_json(f"{base}/api2/json/status/datastore-usage", hdr).get("data", [])
    used = sum(d.get("used", 0) for d in ds)
    total = sum(d.get("total", 0) for d in ds)
    pct = f"{(used / total * 100):.0f}%" if total else "0%"
    return [
        {"label": "Datastore", "value": str(len(ds))},
        {"label": "Terpakai", "value": pct},
    ]


def w_truenas(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    hdr = {"Authorization": f"Bearer {cfg['key']}"}
    pools = fetch_json(f"{base}/api/v2.0/pool", hdr)
    healthy = sum(1 for p in pools if p.get("healthy"))
    return [
        {"label": "Pool", "value": f"{healthy}/{len(pools)} sehat"},
    ]


def w_portainer(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    hdr = {"X-API-Key": cfg["key"]}
    eps = fetch_json(f"{base}/api/endpoints", hdr)
    running = 0
    for ep in eps:
        for snap in ep.get("Snapshots") or []:
            running += snap.get("RunningContainerCount", 0)
    return [
        {"label": "Env", "value": str(len(eps))},
        {"label": "Running", "value": str(running)},
    ]


def w_tailscale(cfg: dict) -> list[dict]:
    hdr = {"Authorization": f"Bearer {cfg['key']}"}
    d = fetch_json(f"https://api.tailscale.com/api/v2/device/{cfg['deviceid']}", hdr)
    return [
        {"label": "Host", "value": d.get("hostname", "-")},
        {"label": "OS", "value": d.get("os", "-")},
    ]


def w_jellyfin(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    hdr = {"X-Emby-Token": cfg["key"]}
    sess = fetch_json(f"{base}/Sessions", hdr)
    playing = sum(1 for s in sess if s.get("NowPlayingItem"))
    return [
        {"label": "Stream", "value": str(playing)},
        {"label": "Sesi", "value": str(len(sess))},
    ]


def w_immich(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    hdr = {"x-api-key": cfg["key"]}
    st = fetch_json(f"{base}/api/server/statistics", hdr)
    return [
        {"label": "Foto", "value": f"{st.get('photos', 0):,}"},
        {"label": "Video", "value": f"{st.get('videos', 0):,}"},
    ]


def w_qbittorrent(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    headers = {}
    if cfg.get("username") and cfg.get("password"):
        body = urlencode({"username": cfg["username"], "password": cfg["password"]}).encode()
        req = Request(f"{base}/api/v2/auth/login", data=body)
        with urlopen(req, timeout=3.0, context=_SSL_CTX) as r:
            cookie = r.headers.get("Set-Cookie", "").split(";", 1)[0]
            if cookie:
                headers["Cookie"] = cookie
    info = fetch_json(f"{base}/api/v2/transfer/info", headers)
    return [
        {"label": "DL", "value": f"{_fmt_bytes(info.get('dl_info_speed', 0))}/s"},
        {"label": "UL", "value": f"{_fmt_bytes(info.get('up_info_speed', 0))}/s"},
    ]


def w_grafana(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    hdr = _basic(cfg.get("username", ""), cfg.get("password", ""))
    h = fetch_json(f"{base}/api/health", hdr)
    return [{"label": "DB", "value": h.get("database", "ok")}]


def w_uptimekuma(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    slug = cfg.get("slug") or "default"
    data = fetch_json(f"{base}/api/status-page/heartbeat/{slug}")
    hb = data.get("heartbeatList", {})
    up = sum(1 for v in hb.values() if v and v[-1].get("status") == 1)
    return [{"label": "Monitor", "value": f"{up}/{len(hb)} up"}]


def w_gotify(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    hdr = {"X-Gotify-Key": cfg["key"]}
    m = fetch_json(f"{base}/message?limit=1", hdr)
    total = (m.get("paging") or {}).get("size", 0)
    return [{"label": "Pesan", "value": str(total)}]


def w_gitea(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    hdr = {"Authorization": f"token {cfg['key']}"} if cfg.get("key") else {}
    v = fetch_json(f"{base}/api/v1/version", hdr)
    return [{"label": "Versi", "value": v.get("version", "-")}]


def w_prometheus(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    targets = fetch_json(f"{base}/api/v1/targets").get("data", {}).get("activeTargets", [])
    up = sum(1 for t in targets if t.get("health") == "up")
    return [
        {"label": "Targets", "value": f"{up}/{len(targets)} up"},
    ]


def w_glances(cfg: dict) -> list[dict]:
    base = cfg["url"].rstrip("/")
    hdr = _basic(cfg["username"], cfg.get("password", "")) if cfg.get("username") else {}
    cpu = fetch_json(f"{base}/api/4/cpu", hdr)
    mem = fetch_json(f"{base}/api/4/mem", hdr)
    return [
        {"label": "CPU", "value": f"{cpu.get('total', 0):.0f}%"},
        {"label": "RAM", "value": f"{mem.get('percent', 0):.0f}%"},
    ]


def w_customapi(cfg: dict) -> list[dict]:
    data = fetch_json(cfg["url"], cfg.get("headers") or {})
    mappings = cfg.get("mappings") or []
    out = []
    for m in mappings[:3]:
        val = data
        for part in str(m.get("field", "")).split("."):
            if isinstance(val, dict):
                val = val.get(part)
            else:
                val = None
                break
        if val is not None:
            out.append({"label": m.get("label", m.get("field", "")), "value": str(val)})
    return out or [{"label": "API", "value": "OK"}]


PROVIDERS = {
    "adguard": w_adguard,
    "proxmox": w_proxmox,
    "proxmoxbackupserver": w_pbs,
    "truenas": w_truenas,
    "portainer": w_portainer,
    "tailscale": w_tailscale,
    "jellyfin": w_jellyfin,
    "immich": w_immich,
    "qbittorrent": w_qbittorrent,
    "grafana": w_grafana,
    "uptimekuma": w_uptimekuma,
    "gotify": w_gotify,
    "gitea": w_gitea,
    "prometheus": w_prometheus,
    "glances": w_glances,
    "customapi": w_customapi,
}
