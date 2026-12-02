# Homelab OS

**One Interface. One Control Center. Complete Homelab Visibility.**

Homelab OS is an open-source, self-hosted, all-in-one homelab management and control center built with **FastAPI**, **React**, **TypeScript**, **Tailwind CSS v4**, and **SQLAlchemy**. It integrates with your existing infrastructure (Proxmox VE, TrueNAS, Proxmox Backup Server, Docker/Portainer, AdGuard Home, and more) rather than replacing it.

## Key Features

- **Customizable Home Dashboard (`/`)**: Timezone-aware clock & greeting, optional Open-Meteo weather, quick search (`/`), pinned favorite services, live integration widgets, and Quick Notes.
- **Service Catalog (`/services`)**: Grouped service cards, tags, favorites, parallel HTTP/TCP availability probing, and legacy Homepage `services.yaml` importer.
- **18 Optional Integrations (`/integrations`)**: Proxmox VE, Proxmox Backup Server, TrueNAS, Portainer/Docker, AdGuard Home, Nginx Proxy Manager, CrowdSec, Tailscale, Jellyfin, Immich, qBittorrent, Grafana, Prometheus, Glances, Uptime Kuma, Gotify, Gitea/Forgejo, and Generic REST API — each independently configurable with Fernet-encrypted credentials.
- **Virtualization, Docker & Storage (`/virtualization`, `/docker`, `/storage`)**: Manage Proxmox VMs/LXCs and Docker containers with explicit confirmation dialogs and audit logging, plus read-only TrueNAS pool & PBS datastore visibility.
- **Real-Time Monitoring (`/monitor`)**: 10-second background collector (`/proc`, Proxmox API, Prometheus `node_exporter`), 24-hour history charts, threshold alerts, and authenticated WebSocket live stream.
- **Network & Power (`/network`, `/power`)**: Interactive topology tree, IP/MAC inventory, `network.yaml` importer, Wake-on-LAN, and confirmed Proxmox node shutdown/reboot.
- **Runbooks & Notifications (`/runbooks`, `/notifications`)**: XSS-sanitized Markdown runbooks with checklists and revision history, plus Web, Gotify, and Telegram notification channels.
- **Automation (`/automation`)**: Allowlisted scheduled, manual, and webhook-triggered workflows with execution history.
- **Security-First & Admin (`/admin`, `/settings`)**: First Boot Wizard with 30-minute expiring setup token, PBKDF2-HMAC-SHA256 hashing, HTTP-only DB sessions, CSRF & Origin protection, RBAC (`owner`, `admin`, `operator`, `viewer`), optional OIDC/Pocket ID login, audit logs, and config backup/restore.
- **PWA & Kiosk Mode (`/kiosk`)**: Installable Progressive Web App and fullscreen read-only wall display.

## Quick Start (Docker Compose — Recommended)

1. Clone the repository and copy `.env.example` to `.env`:
   ```bash
   git clone https://github.com/midnightcodeprotocol-corporation/homelab-os.git
   cd homelab-os
   cp .env.example .env
   ```
2. Build and start the container:
   ```bash
   docker compose up -d --build
   ```
3. Retrieve the one-time First Boot setup token (valid for 30 minutes):
   ```bash
   docker exec homelab-os-v2 cat /data/setup.token
   ```
4. Open `http://<SERVER-IP>:8088` in your browser and complete the **First Boot Wizard**.

## Local Development

### Backend (Python 3.12+)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend (Node.js 20+)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` and read the setup token from `backend/data/setup.token`.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Installation Guide](docs/INSTALLATION.md)
- [Configuration](docs/CONFIGURATION.md)
- [Security](docs/SECURITY.md)
- [API Reference](docs/API.md)
- [Integrations](docs/INTEGRATIONS.md)
- [Backup & Restore](docs/BACKUP_RESTORE.md)
- [Development](docs/DEVELOPMENT.md)
- [Migration from Legacy v1](docs/MIGRATION.md)
- [Roadmap](docs/ROADMAP.md)

## License

[MIT](LICENSE)
