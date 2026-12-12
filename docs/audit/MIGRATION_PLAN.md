# Migration Plan — Legacy Flask Monolith to Homelab OS v2

## Strategy

Preserve all working concepts, configuration compatibility (`services.yaml`, `settings.yaml`, `network.yaml`, `nodes.yaml`, `runbooks/*.md`), and 16 native widget integrations while rebuilding on a modular FastAPI + React/TypeScript/Tailwind architecture.

**Safety Rule:** Legacy `apps/homelab-os/os/` remains intact until the new `backend/` and `frontend/` pass parity, security, and deployment verification.

## Feature Disposition Matrix

| Legacy Feature | Decision | Target Module |
|---|---|---|
| Service Catalog (`services.yaml`) | Refactor & Import | `backend/app/services/` + `/services` + import tool |
| 16 Widget Providers (`os/widgets/`) | Refactor to Integration Adapters | `backend/app/integrations/` (typed, SSRF-safe, configurable `verify_ssl`) |
| Home Dashboard (`/`) | Rebuild in React + Tailwind | `frontend/src/pages/DashboardPage.tsx` |
| Node Monitor (`os/monitor.py`) | Refactor to Async Collector + SQLite | `backend/app/monitoring/` + `/monitor` |
| Network Topology (`os/topo.py`) | Refactor & Enhance | `backend/app/api/network.py` + `/network` |
| Power / WoL (`app.py`) | Refactor with RBAC + Audit Log | `backend/app/api/power.py` + `/power` |
| Runbooks & Quick Notes (`os/notes.py`) | Refactor with XSS Sanitization | `backend/app/api/runbooks.py` + `/runbooks` |
| Admin & Backups (`app.py`, `admin.js`) | Rebuild with Role Guards & Encrypted Secrets | `backend/app/api/admin.py` + `/admin` |
| Auth & Setup (`accounts.py`) | Replace with Multi-User RBAC + First Boot Wizard | `backend/app/security/` + `/setup` + `/login` |
| Kiosk & PWA (`kiosk.js`, `sw.js`) | Rebuild in React + Vite PWA | `frontend/src/pages/KioskPage.tsx` + PWA manifest |
| `HOMEPAGE_CONTAINER` Docker recreate | Deprecate | Replace with safe, explicit Docker Engine read/lifecycle adapter |
