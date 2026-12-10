# Changelog — Homelab OS

## Versioning policy
- Follow SemVer 2.0.0 and the policy in `VERSIONING.md`.
- Bugfixes, security/UI/configuration/documentation fixes increment PATCH; backward-compatible features increment MINOR and reset PATCH; breaking changes increment MAJOR and reset MINOR/PATCH.
- The current release is `3.4.0`; release entries below are historical changelog records.

## [Unreleased]
### Fixed
- The TrueNAS adapter falls back to the middleware JSON-RPC WebSocket API (`/api/current`) when the legacy REST `/api/v2.0` endpoints return 404, restoring health checks, widgets and storage pool visibility on TrueNAS releases that removed the REST API.

## [3.4.0] - 2026-12-10
### Added
- Node Monitoring history is now chart-only with a `Realtime` and `Per minute` toggle: CPU, memory and temperature render as clean lines without legends, numeric readouts, axis labels or point markers.
- Settings → Presets now uses one dropdown per mode (App Hub, Operations Console, Wallboard). Each dropdown lists the built-in presets plus every custom preset that applies to that mode, with a delete action for the selected custom preset.

### Changed
- App Hub service tiles and Operations Console favorites use the original catalog initial-letter icon again instead of resolving favicons or remote catalog images; launcher shortcuts show an image only when the user explicitly chose the favicon or upload icon type.
- Preset dropdown changes and active-preset deletion persist through the existing per-user launcher preference sync, and deleting an active custom preset falls back to that mode's default built-in preset.

## [3.3.1] - 2026-12-08
### Fixed
- Presets now change the whole mode instead of only colours and wallpaper. The App Hub reads a preset-derived foreground token for its header, cards, tiles and widgets, so light presets stay legible and no longer inherit hardcoded white text.
- Each App Hub preset drives its own shell: header shape, layout width, micro-label tracking and navigation/density change between `command`, `editorial`, `sidebar`, and `immersive`.
- Preset component variants now reach the App Hub: `card` shapes every glass widget, `tile` shapes service tiles, and `radius`/`type` override the Tailwind radius scale and heading font.
- Per-preset surface rules are keyed on the runtime preset id, so custom presets no longer inherit a previously selected built-in preset's cards, borders, or radius.
- Operations Console shell variants keep the fixed rail clear of content, and immersive mode keeps the topbar so navigation remains reachable.
- Wallboard texture and strong-glow effects now target `.wallboard-root` and its header instead of selectors that never matched.
- Status readouts in the App Hub, Operations Console, Wallboard and planner widgets use preset status text tokens rather than fixed amber/sky/emerald/rose shades; calendar weekday labels are no longer announced twice by screen readers.

## [3.3.0] - 2026-12-08
### Added
- Data-backed App Hub widgets: the **Planner Calendar**, **Task List**, **Kanban Board**, and **Focus Timer** now read and write real per-user records through `/api/v1/planner` instead of being display-only decoration.
- Personal planner tasks with title, notes, status (`todo`/`doing`/`done`), priority, optional due date, and manual ordering, exposed through authenticated CRUD endpoints with CSRF and `Origin` validation.
- Focus sessions recorded when a timer interval completes, with a daily focus total and session count shown in the timer widget.
- `task-list` and `kanban` join the fixed widget registry, the App Hub organizer, and preset layout sanitization; all planner widgets keep loading, empty, and error states with `aria-live`/`alert` announcements and keyboard-operable controls.
- Planner tasks are included in configuration backups and restored additively (backup `schema_version` stays `1`).

## [3.2.0] - 2026-12-08
### Added
- Topology editor on the Network page: owner/admin can rename devices, change type and notes, re-parent a device, and toggle additional secondary links from an explicit device editor with keyboard-accessible controls; the diagram nodes and hierarchy list open the same editor.
- `PATCH /api/v1/network/devices/{id}` now accepts `name`, `device_type`, `parent_slug`, `links`, and `notes` in addition to the IP/MAC inventory fields, rejecting self-references, unknown slugs, and parent cycles.
- Inventory table now shows each device's parent and secondary links, and the parent picker excludes descendant devices to prevent hierarchy cycles before the request is sent.

### Fixed
- Topology viewer refits reliably after node measurement and after topology changes, so newly re-parented devices no longer fall outside the visible canvas.

## [3.1.0] - 2026-12-08
### Added
- Preset engine foundation: a validated v1 preset document schema with theme packs, shell variants, per-mode layouts, component variants, widget placement, motion profiles, local assets, and topology presentation.
- Thirteen built-in presets (five App Hub, four Operations Console, four Wallboard) and a per-user preset gallery with import, export, template download, and delete flows.
- Per-mode, per-preset, per-theme colour overrides with WCAG AA correction, 18 saved swatches, and token/preset/global reset levels.
- Performance controls now support a synced account default plus a local-only “This device only” override, individual blur/transition/pulse toggles, and `prefers-reduced-motion` handling.
- `frontend/scripts/check-presets.ts` (`npm run check:presets`) covering catalog integrity, contrast, limits, legacy migration, hostile input sanitisation, colour correction, and runtime behaviour.
- Backend aggregate `layout_json` size guard (4 MB) with contract tests.
- Read-only network topology viewer with five layouts (top-down, flow canvas, radial, clean tree, service mesh), a Neon skin, and a text hierarchy fallback for accessibility.
- Topology display preferences (layout and skin) in Settings and on the Network page; presets can supply a default layout/skin.
- Multiple configured topology links per device alongside the primary `parent_slug`, validated against existing device slugs and stored in `links_json`.
- Owner/admin-controlled custom-field definitions shared across users, with personal visibility and ordering for every role.
- App Hub *Homelab Summary* widget renders a compact mini topology diagram when the active preset uses `widgetDisplay: "mini-diagram"`, falling back to KPI counts otherwise.
- Backup/restore now carries topology links and shared custom-field definitions (backup `schema_version` stays `1`).

### Changed
- Canonical presentation-mode vocabulary: **App Hub** (`/`), **Operations Console** (`/console`), and **Wallboard** (`/wallboard`), with legacy `/launcher`, `/dashboard`, and `/kiosk` URLs redirecting while preserving query strings and hashes.
- Canonical internal mode identifiers are now `app-hub`, `console`, and `wallboard`; legacy `launcher`, `classic`, and `kiosk` values are handled only by the migration layer.
- Theme tokens are applied at runtime from the active preset, including typography, status colours, shell geometry, component variants, texture, glow, and motion.
- Legacy snake_case preset scopes and global colour preferences are migrated automatically on load.
- Inter, JetBrains Mono, and DotGothic16 are now self-hosted Latin subsets under `frontend/public/fonts/` (OFL licences included); the UI no longer contacts Google Fonts.

### Fixed
- Topology viewer fits the whole diagram on first render and after layout changes, uses valid React Flow edge types, keeps the React Flow attribution, and only shows the MiniMap for larger graphs.

## [3.0.1] - 2026-12-05
### Fixed
- Enabled SQLite WAL mode (`PRAGMA journal_mode=WAL`), `busy_timeout=5000`, and a 15-second connection timeout in `backend/app/core/database.py` to prevent `database is locked` errors.
- Fixed Light Theme contrast across badges, buttons, and alert banners using theme-aware CSS status text variables in `frontend/src/index.css`.
- Aligned the Docker Compose access port (`8088`) in `README.md` and excluded `data-local/` in `.gitignore` and `.dockerignore`.
- Switched to Semantic Versioning 2.0.0 (`MAJOR.MINOR.PATCH`) with `apps/homelab-os/VERSION` as the single source of truth, and aligned the Service Worker cache name to v3.

## [3.0.0] - 2026-12-05
### Changed
- Promoted the integrated launcher, backup/restore, wallpaper, first-boot, and tutorial revisions to the first macro release under the new versioning policy.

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
