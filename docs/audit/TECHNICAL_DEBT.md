# Technical Debt & Security Findings — Homelab OS

## Critical & High Security Findings

1. **Unauthenticated Sensitive Read Endpoints (`app.py`, `notes.py`, `monitor.py`)**
   - `GET /api/env` has no `need()` check, exposing all `.env` variable names, non-secret values, and secret-presence flags to unauthenticated callers.
   - `GET /api/files`, `GET /api/file`, `GET /api/backups`, `GET /api/monitor/nodes`, `GET /api/monitor/history`, `GET /api/topology`, `GET /api/nodes`, `GET /api/notes`, `GET /api/note` are also publicly readable without authentication.
2. **Single-User Auth Without RBAC or Setup Token Expiry (`accounts.py`, `core.py`)**
   - Only one user in `auth.json`; no roles (`owner`, `admin`, `operator`, `viewer`).
   - `OS_ADMIN_TOKEN` never expires and doubles as a permanent `X-Token` header bypass.
   - In-memory `_tries` rate-limit dict resets on restart and has no bounding/cleanup.
3. **Stored XSS in Markdown Preview (`notes.py`, `notes.js`)**
   - `POST /api/preview` returns unsanitized HTML from `markdown.markdown()`, rendered via `innerHTML`.
4. **Global SSL Verification Disabled (`providers.py`, `monitor.py`, `app.py`)**
   - `ssl._create_unverified_context()` and `ssl.CERT_NONE` are hardcoded globally instead of per-integration `verify_ssl` configuration.
5. **SSRF Risk in URL Fetching (`providers.py`, `app.py`, `icons.py`)**
   - `w_customapi`, `probe()`, and `icons.py` accept arbitrary URLs without scheme/host validation or SSRF policy.
6. **Unrestricted Docker Socket Coupling (`app.py`)**
   - `/api/apply` connects to `/var/run/docker.sock` to stop/delete/recreate containers.
7. **Container Runs as Root (`Dockerfile`)**
   - No `USER` directive; gunicorn runs as `root`.
8. **No Audit Log**
   - Privileged actions (node shutdown, WoL, service delete, `.env` edits, backup restore) leave no structured audit trail.

## Architectural & Maintainability Debt

1. **Flask + Server-Rendered HTML Strings + Vanilla JS Monolith**
   - HTML templates are embedded as Python string literals in `core.py`, `accounts.py`, `monitor.py`, `notes.py`, `pages.py`, `app.py`.
   - 13 separate vanilla JS files + 65 KB of unlayered CSS (`os.css` + `custom.css`) with no TypeScript, no build pipeline, and no reusable UI component library.
2. **Flat File Persistence Without Schema Migrations**
   - State is scattered across `auth.json`, `theme.json`, `metrics.json`, `widget-stash.yaml`, `nodes.yaml`, `monitor.yaml`, and `.env` without transactional integrity or schema versioning.
3. **No WebSocket / Real-Time Push**
   - Dashboard polls `/api/status`, `/api/kpi`, `/api/monitor/nodes`, and `/api/widgets` on fixed intervals.
4. **No Dependency Pinning**
   - `os/requirements.txt` has unpinned `flask>=3`, `pyyaml`, `markdown`, `gunicorn`.
