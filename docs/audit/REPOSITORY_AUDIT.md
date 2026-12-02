# Repository Audit — Homelab OS

**Audit Date:** 2026-12-02  
**Scope:** `apps/homelab-os/` (primary) and `Homelab MCP/homelab-os/` (secondary snapshot) within `Home-Server-Lab-Integrated`.

## 1. Repository Inventory & Classification

| Path | Classification | Notes |
|---|---|---|
| `apps/homelab-os/os/app.py` | Verified active | Flask monolith: `/api/env`, `/api/apply`, `/api/services`, `/api/service`, `/api/files`, `/api/backups`, `/api/status`, `/api/kpi`, `/api/nodes`, `/api/wake`, `/api/shutdown`, `/api/health`, `/api/widgets`. |
| `apps/homelab-os/os/core.py` | Verified active | File/YAML helpers, backup-on-write (`wr`), `.env` parser, session secret, `authed()`, CSRF `Origin` check, theme/page HTML shell. |
| `apps/homelab-os/os/accounts.py` | Verified active | Single-user `auth.json` login/setup/password, rate-limit dict `_tries`, theme & background upload, PWA manifest & `sw.js`. |
| `apps/homelab-os/os/monitor.py` | Verified active | Background daemon thread (10s interval, 24h deque + `metrics.json`) polling local `/proc`+`/sys`, Proxmox API, and Prometheus `node_exporter`. |
| `apps/homelab-os/os/notes.py` | Verified active | Markdown runbooks & quick notes CRUD, checklist toggle, `/api/preview`. |
| `apps/homelab-os/os/pages.py` | Verified active | Server-rendered HTML templates for `/`, `/network`, `/admin`, `/kiosk`. |
| `apps/homelab-os/os/topo.py` | Verified active | `/api/topology` combining `os-data/network.yaml` and `services.yaml` private IPs. |
| `apps/homelab-os/os/icons.py` | Verified active | `/icon/<name>` proxy/cache from jsDelivr (`@mdi/svg`, `simple-icons`, `dashboard-icons`). |
| `apps/homelab-os/os/widgets/` | Verified active | Native widget engine (`__init__.py`, `providers.py`) with 16 providers, 20s TTL cache, `ThreadPoolExecutor(6)`. |
| `apps/homelab-os/os/static/` | Verified active | 13 vanilla JS files, `os.css` (26 KB), `sw.js`, PWA icons. |
| `apps/homelab-os/config/` | Verified active | `services.yaml`, `settings.yaml`, `widgets.yaml`, `bookmarks.yaml`, `docker.yaml`, `proxmox.yaml`, `custom.css`, `custom.js`. |
| `apps/homelab-os/os-data/` | Verified active | Runtime data: `network.yaml`, `nodes.yaml`, `monitor.yaml`, `widget-stash.yaml`, `runbooks/*.md`. |
| `apps/homelab-os/tests/test_homelab_os.py` | Verified active | 7 pytest unit tests (health, widgets, home render, env resolution, providers, prom/glances mock, CSRF). |
| `Homelab MCP/homelab-os/` | Verified historical | Earlier snapshot (2026-11-30 to 2026-12-01) lacking `os/widgets/` and `tests/`. |
| `stacks/homepage-lab-os/` | Deprecated | Noted in `platforms/homelab-os/README.md` as superseded by `apps/homelab-os/`. |

## 2. Environment & Tooling Findings

- **Runtime available on dev host:** Python 3.15.2, Node.js v26.13.1, `npm.cmd` 12.2.2.
- **Python packages:** `pytest` is not installed globally in `C:\Python315`; an isolated `.venv` should be used for backend development and testing.
- **Production container:** `Dockerfile` uses `python:3.12-slim` + `gunicorn` (1 worker, 8 threads) on port `8088`, `compose.yaml` uses `network_mode: host` for Wake-on-LAN broadcast and LAN probing.

## 3. Infrastructure Protection Summary

No live infrastructure (Proxmox `192.168.88.10`, TrueNAS `192.168.88.11`, PBS `192.168.88.13`, STB `192.168.88.3`, Omada `192.168.88.5`) was modified during this audit. All development and test runs will use isolated local data directories and mock adapters.
