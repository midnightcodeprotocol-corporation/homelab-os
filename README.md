# Homelab OS

Open-source, self-hosted, all-in-one homelab management and control center built with **FastAPI**, **React**, **TypeScript**, **Tailwind CSS v4**, and **SQLAlchemy**.

**One Interface. One Control Center. Complete Homelab Visibility.**

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Build and start:
   ```bash
   docker compose up -d --build
   ```
3. Retrieve the one-time First Boot setup token (valid 30 minutes):
   ```bash
   docker exec homelab-os-v2 cat /data/setup.token
   ```
4. Open `http://<SERVER-IP>:8088` and complete the First Boot Wizard.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Installation Guide](docs/INSTALLATION.md)
- [Configuration](docs/CONFIGURATION.md)
- [Security](docs/SECURITY.md)
- [API Reference](docs/API.md)
- [Integrations](docs/INTEGRATIONS.md)
- [Backup & Restore](docs/BACKUP_RESTORE.md)
- [Development](docs/DEVELOPMENT.md)
- [Roadmap](docs/ROADMAP.md)

## License

[MIT](LICENSE)
