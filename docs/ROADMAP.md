# Roadmap — Homelab OS

| Phase | Scope | Status |
|---|---|---|
| **Phase 0 — Discovery & Compatibility Baseline** | Repository audit, feature inventory, technical debt, migration plan, architecture, legacy database/API compatibility tests | **Completed** |
| **Phase 1 — Durable Dashboard Core** | Phase 0-gated additive migration, persisted dashboard preferences/background assets, SSRF policy, shortcut CRUD, integration/service PATCH, secret preservation, bounded monitoring, backend tests | **Completed locally; pending user acceptance** |
| **Phase 2 — Authentication & Security** | First Boot Wizard, login/logout, HTTP-only sessions, RBAC (`owner`, `admin`, `operator`, `viewer`), rate limiting, audit log, secret encryption | **Completed** |
| **Phase 3 — Core UI & Dashboard** | Design system, responsive navigation, Home Dashboard, Background Studio, shortcut manager, favorite shortcuts, integration editor, draft connection testing | **Completed locally; pending user acceptance** |
| **Phase 4 — Service Catalog** | `/services` CRUD, grouping, tags, favorites, planned/status filters, partial PATCH editing, availability probing, legacy `services.yaml` importer | **Completed locally; pending user acceptance** |
| **Phase 5 — Integration Framework** | Adapter contract, capability registry, bounded HTTP/redirect policy, parallel widget runner, health checks, SSRF protection, optional feature flags | **Completed locally; pending user acceptance** |
| **Phase 6 — Initial Integrations** | Proxmox VE, Docker/Portainer, TrueNAS, PBS, AdGuard Home, capability-aware inventory/control routes, plus legacy widget parity | **Completed locally; pending user acceptance** |
| **Phase 7 — Monitoring** | Real-time authenticated WebSocket stream, bounded historical metrics, charts, alert thresholds, polling fallback | **Completed locally; pending user acceptance** |
| **Phase 8 — Network & Power** | Topology map, validated IP/MAC table, private-boundary reachability probes, Wake-on-LAN, registry-aware Proxmox power controls with confirmation & audit | **Completed locally; pending user acceptance** |
| **Phase 9 — Runbooks & Notifications** | Sanitized Markdown runbooks, role-aware CRUD/revisions, encrypted channels, validated Gotify & Telegram delivery, isolated failure history | **Completed locally; pending user acceptance** |
| **Phase 10 — Automation** | Bounded scheduled worker, secret-protected webhook triggers, safe allowlisted actions, concurrency guard, sanitized execution history | **Completed locally; pending user acceptance** |
| **Phase 11 — Administration** | Config editor, user/role management, audit log viewer, encrypted backup & restore | **Completed** |
| **Phase 12 — PWA & Kiosk** | Installable PWA, offline shell, fullscreen read-only `/kiosk` | **Completed** |
| **Phase 13 — Advanced** | Additional adapters, OIDC, AI assistant, optional node agent | **Completed** (NPM/CrowdSec adapters, read-only Assistant, optional Node Agent; OIDC future) |
| **Phase 14 — Stabilization & Release** | Full E2E/security suite, production Docker Compose, final docs & release | **Completed** |
