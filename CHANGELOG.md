# Changelog — Homelab OS

## [2.0.0-alpha.1] - 2026-12-03
### Added
- Modular FastAPI + SQLAlchemy (SQLite/PostgreSQL) backend in `backend/` and React + TypeScript + Tailwind CSS v4 frontend in `frontend/`.
- First Boot Wizard with expiring one-time setup token, PBKDF2-HMAC-SHA256 password hashing, HTTP-only DB sessions, CSRF/Origin validation, rate limiting, RBAC (`owner`, `admin`, `operator`, `viewer`), Fernet secret vault, and audit logging.
- Customizable Home Dashboard with timezone-aware clock/greeting, optional Open-Meteo weather, quick search, favorites, integration widgets, and Quick Notes.
- Service Catalog with parallel HTTP/TCP availability probing, SSRF guardrails, and legacy `services.yaml` importer.
- Integration Framework with 18 registered adapters (Proxmox VE, PBS, TrueNAS, Portainer, AdGuard Home, NPM, CrowdSec, Tailscale, Jellyfin, Immich, qBittorrent, Grafana, Prometheus, Glances, Uptime Kuma, Gotify, Gitea, Generic REST API).
- Virtualization (`/virtualization`), Docker (`/docker`), and read-only Storage (`/storage`) control centers with confirmation prompts and audit trails.
- Real-time Monitoring (`/monitor`) with 10s background collector, 24h history, alert thresholds, SVG charts, and authenticated WebSocket stream.
- Network Topology (`/network`) with legacy `network.yaml` importer and Power Management (`/power`) with Wake-on-LAN and confirmed Proxmox power actions.
- XSS-sanitized Markdown Runbooks (`/runbooks`) with revision history, and Notifications (`/notifications`) for Web, Gotify, and Telegram.
- Allowlisted Automation workflows (`/automation`) with webhook secret triggers and execution history.
- Admin Panel (`/admin`) for user/role management, configuration backup/restore, audit logs, and secret-free diagnostics.
- PWA manifest, safe non-API-caching Service Worker, fullscreen Kiosk Mode (`/kiosk`), read-only Infrastructure Assistant (`/assistant`), optional Node Agent, and non-root multi-stage `Dockerfile.v2`.
