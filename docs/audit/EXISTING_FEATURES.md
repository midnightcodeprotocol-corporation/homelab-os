# Existing Features Inventory — Homelab OS

Every feature below is classified based on direct inspection of `apps/homelab-os/`.

| Feature | Route / Module | Status | Notes |
|---|---|---|---|
| Home Dashboard | `/` (`pages.py`, `home.js`) | Verified active | Clock, greeting, Open-Meteo weather, KPI strip, health ring, node summary cards, quick search (`/`), quick notes, grouped service tiles. |
| Service Catalog | `config/services.yaml`, `/api/services` | Verified active | YAML-driven groups & services, `planned=1` filtering, `siteMonitor` / `ping` probing. |
| Native Widget Engine | `/api/widgets`, `os/widgets/` | Verified active | 16 providers (`adguard`, `proxmox`, `proxmoxbackupserver`, `truenas`, `portainer`, `tailscale`, `jellyfin`, `immich`, `qbittorrent`, `grafana`, `uptimekuma`, `gotify`, `gitea`, `prometheus`, `glances`, `customapi`), 20s cache, `widget-stash.yaml` auto-sync. |
| Node Monitoring | `/monitor`, `os/monitor.py` | Verified active | 10s sampling, 24h history (`metrics.json`), local `/proc`+`/sys`, Proxmox API, Prometheus `node_exporter`, PVE VM/CT guest list. |
| Network Topology | `/network`, `os/topo.py` | Verified active | Interactive topology from `os-data/network.yaml` + auto-discovered service IPs, IP/port table. |
| Power Management | `/power`, `app.py` | Verified active | Wake-on-LAN UDP magic packet (ports 7/9), Proxmox node shutdown via `PVE_POWER_TOKEN_ID`. |
| Runbooks & Quick Notes | `/runbooks`, `os/notes.py` | Verified active | Markdown list, search, tag filter, editor with toolbar & live preview, interactive checkboxes, quick notes append. |
| Admin Panel | `/admin`, `admin.js` | Verified active | Service CRUD, YAML/Markdown file editor, `.env` editor, timestamped backups & restore. |
| Settings & Theme | `/settings`, `accounts.py` | Verified active | Day/night/fixed wallpaper presets + custom upload (max 8), dim/blur sliders, accent color, password change, PWA install check. |
| Kiosk Mode | `/kiosk`, `kiosk.js` | Verified active | Fullscreen read-only display rotating KPIs, nodes, topology. |
| Icon Proxy/Cache | `/icon/<name>`, `icons.py` | Verified active | Fetches and caches `@mdi/svg`, `simple-icons`, and `dashboard-icons` locally. |
| PWA Support | `/manifest.webmanifest`, `/sw.js` | Verified active | Installable manifest, offline fallback page, static asset caching. |
