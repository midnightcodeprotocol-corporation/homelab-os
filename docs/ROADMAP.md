# Roadmap — Homelab OS

| Phase | Scope | Status |
|---|---|---|
| **Phase 0 — Discovery** | Repository audit, feature inventory, technical debt, migration plan, architecture | **Completed** |
| **Phase 1 — Foundation** | `backend/` (FastAPI + SQLite + health/config), `frontend/` (React + TS + Vite + Tailwind + layout shell), tests | **Completed** |
| **Phase 2 — Authentication & Security** | First Boot Wizard, login/logout, HTTP-only sessions, RBAC (`owner`, `admin`, `operator`, `viewer`), rate limiting, audit log, secret encryption | **Completed** |
| **Phase 3 — Core UI & Dashboard** | Design system, responsive navigation, Home Dashboard (clock, greeting, Open-Meteo weather, KPIs, quick notes, customizable widgets) | **Completed** |
| **Phase 4 — Service Catalog** | `/services` CRUD, grouping, tags, favorites, availability probing, legacy `services.yaml` importer | **Completed** |
| **Phase 5 — Integration Framework** | Adapter base class, parallel widget runner, health checks, SSRF protection, optional feature flags | **Completed** |
| **Phase 6 — Initial Integrations** | Proxmox VE, Docker/Portainer, TrueNAS, PBS, AdGuard Home, plus legacy widget parity | **Completed** |
| **Phase 7 — Monitoring** | Real-time WebSocket stream, historical metrics, charts, alert thresholds | **Completed** |
| **Phase 8 — Network & Power** | Topology map, IP/MAC table, Wake-on-LAN, authorized Proxmox power controls with confirmation & audit | **Completed** |
| **Phase 9 — Runbooks & Notifications** | Sanitized Markdown runbooks, Gotify & Telegram notification adapters | **Completed** |
| **Phase 10 — Automation** | Scheduled tasks, event triggers, safe allowlisted actions, execution history | **Completed** |
| **Phase 11 — Administration** | Config editor, user/role management, audit log viewer, encrypted backup & restore | **Completed** |
| **Phase 12 — PWA & Kiosk** | Installable PWA, offline shell, fullscreen read-only `/kiosk` | **Completed** |
| **Phase 13 — Advanced** | Additional adapters, OIDC, AI assistant, optional node agent | **Completed** (NPM/CrowdSec adapters, read-only Assistant, optional Node Agent; OIDC future) |
| **Phase 14 — Stabilization & Release** | Full E2E/security suite, production Docker Compose, final docs & release | **Completed** |
