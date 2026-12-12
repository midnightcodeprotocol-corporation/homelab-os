# Changelog — Homelab OS

## Versioning policy
- Follow SemVer 2.0.0 and the policy in `VERSIONING.md`.
- Bugfixes, security/UI/configuration/documentation fixes increment PATCH; backward-compatible features increment MINOR and reset PATCH; breaking changes increment MAJOR and reset MINOR/PATCH.
- The current release is `3.4.3`; release entries below are historical changelog records.

## [3.4.3] - 2026-12-12
### Added
- **Midnight Code Protocol (M.C.P) brand identity** — complete brand kit with logotype, lockup, icon, favicon family, OpenGraph social preview, and brand guidelines (`assets/branding/midnight-code-protocol/`).
- Frontend now uses M.C.P favicon (`/favicon.svg`, `/favicon-16.svg`), app icon (`/icon.svg`), PWA icons (`/icons/icon-192.png`, `/icons/icon-512.png`, `/icons/maskable-512.png`, `/icons/apple-touch-icon.png`), and social preview (`/social-og.png`).
- Manifest updated: app name "Midnight Code Protocol", short name "M.C.P", theme color `#08120F`.
- Home Assistant OS on VM204 is now listed in the Service Catalog (group `Smart Home`) and as a launcher shortcut at `http://192.168.1.14/`.
- WUD (What's Up Docker) is now registered in the Service Catalog (`Maintenance`, `http://192.168.1.21:3300`) and as a launcher shortcut, so outdated images can be inspected from the dashboard instead of only from Gotify notifications. WUD watches all Docker hosts (CT101, CT103–CT114, STB) through read-only `docker-proxy` containers; Watchtower remains the only updater, and Diun was deleted to avoid duplicate notifications.
- Community Scripts (`https://community-scripts.org/`) is saved as a launcher shortcut and bookmark reference for installing homelab services.
- Node Monitoring now renders numeric Y-axis ticks, a visible time range, and now/min/max/avg readouts for the CPU, memory and temperature history charts.
- Temperature monitoring exposes per-sensor detail: CPU package, every CPU core, storage devices, board/SoC and other hwmon/thermal readings, grouped by category in each host card.
- Network & Topology now has a searchable inventory with device-type and reachability filters plus sortable Name, Type, IP, MAC and Status columns.
- Node Monitoring accepts local hosts (used for the STB) and uses an optional Prometheus node-exporter integration to enrich Proxmox samples with CPU package, per-core and NVMe temperatures.
- Admin Panel Accounts now has an Edit action to change a user's role, active status and password. Password resets end the target account's other sessions, and an account cannot disable itself.
- Service Catalog cards now show a machine badge (STB, PVE Node 1, PVE Node 2 or External) with an icon, and the Add/Edit form lets owner/admin choose which machine hosts the service. Catalog descriptions were expanded to explain each service's purpose, and AdGuard Sync (CT102) is now listed.

### Changed
- The live Service Catalog now matches the running homelab: the removed Open WebUI entry is gone, AnythingLLM (`:3001`), LobeChat (`:3210`), OpenCode (`:4096`) and Matrix Synapse (`:8008`) are registered, and the Jellyfin URL is corrected to `192.168.1.24:8096`. Pocket-ID and Jekyll are marked as planned because they are not serving, and the launcher shortcut for Open WebUI now opens AnythingLLM.
- Home Assistant VM204 disk now lives on the TrueNAS NFS storage `truenas-ha`; a separate NFS dataset `data-2tb/homeassistant` is prepared for HA backups/media. VMs 201–204 have Proxmox `protection` enabled against accidental deletion.
- Every Docker host (STB and CT101/CT103–CT114) now runs `nickfedor/watchtower:1.25.0` on the 04:00 schedule with Gotify reporting, replacing the archived `containrrr/watchtower` image whose bundled shoutrrr rejected Gotify 3.x tokens.
- Added `scripts/provision-docker-autoupdate.sh` and `docs/02-guides/14-auto-update-watchtower.md` so future CT/VM/STB hosts get Portainer Agent and Watchtower with one idempotent command.

### Fixed
- Proxmox monitoring no longer shows an empty temperature chart when a Prometheus node-exporter integration is available.
- The network topology viewer renders as soon as the inventory has devices, and the inventory exposes labelled Edit/Delete actions for administrators.
- Portainer Agents on CT101 and CT103–CT114 were pinned to `portainer/agent:2.45.5`; the six outdated CT109–CT114 environments were upgraded from `2.45.3`, so Portainer no longer reports upgradable environments.
- Proxmox firewall rules restored `:9001` access from the Portainer host (`192.168.1.3`) for CT103–CT108; CT108 also exposes the new AI service ports (`3001`, `3210`, `4096`, `8333`) instead of the removed `3000`. Uptime Kuma on CT103 (`192.168.1.21`) is also allowed to probe `:9001` on CT101 and CT103–CT114.
- Gotify is now the central notification hub: Uptime Kuma monitors every service endpoint with 22 new HTTP/TCP monitors (AI stack, Omada, oCIS, WordPress, Umami, OnlyOffice, Kiwix, Krokiet, Gitea, BookStack, code-server, Coder, Portainer, Homelab OS, STB), and Proxmox VE has a Gotify endpoint plus a `gotify-all` matcher. Stale monitors for removed services (cAdvisor, Pocket ID, ntopng, OpenSpeedTest, VM206) were disabled, and Netdata/Glances monitors were repointed to the STB.
- Every notification source now uses its own Gotify application/token: Diun, Grafana, Uptime Kuma, Watchtower, Proxmox VE, Beszel, Speedtest Tracker, and Homelab OS. Beszel has per-system Status/CPU/Memory/Disk alerts with a Shoutrrr Gotify URL; Speedtest Tracker has the Gotify channel enabled for threshold failures; Homelab OS has a `Gotify CT103` channel used by automation notifications.

### Removed
- The VM205 k3s/Flux plan and stale VM206/VM207 service entries were removed from the seed and legacy service catalog.
- Actual Budget was uninstalled from CT112 (container removed, data kept at `/mnt/data/actual`) and removed from the Service Catalog.
- Diun was deleted from CT103 (container, `hardware_monitoring_diun_data` volume, `crazymax/diun` image, compose entry, and its Gotify application) because WUD now covers image-update detection and notifications for every Docker host.

## [3.4.2] - 2026-12-12
### Changed
- The CT108 AI Stack launcher group now lists AnythingLLM (`:3001`), LobeChat (`:3210`), and OpenCode (`:4096`) alongside 9Router, n8n, SearXNG, and Ollama. All three new services use 9Router as the model gateway and SearXNG for web search.
- Service Catalog icon mapping knows `anythingllm`/`anything llm`, `lobechat`/`lobe chat`, and `opencode`; the seed and legacy service catalogs match the new CT108 stack.

### Removed
- Open WebUI is no longer listed in the Service Catalog or launcher; it was removed from CT108 on 2026-12-12.

## [3.4.1] - 2026-12-10
### Fixed
- The TrueNAS adapter falls back to the middleware JSON-RPC WebSocket API (`/api/current`) when the legacy REST `/api/v2.0` endpoints return 404, restoring health checks, widgets and storage pool visibility on TrueNAS releases that removed the REST API.
- App Hub service tiles, Operations Console pinned services and the Favorite Shortcuts widget render real service artwork again: the cached `/api/v1/dashboard/icons` proxy serves the service `icon` value (or a known-service catalog mapping), with the initial letter only as fallback when no icon exists.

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
