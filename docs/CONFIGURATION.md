# Configuration Guide — Homelab OS v2

## Environment Variables (`HOMELAB_*`)

| Variable | Default | Description |
|---|---|---|
| `HOMELAB_ENVIRONMENT` | `development` | Runtime environment (`development` / `production`) |
| `HOMELAB_TIMEZONE` | `Asia/Jakarta` | Default timezone |
| `HOMELAB_DATA_DIR` | `./data` | Persistent storage for SQLite DB, master key, backups |
| `HOMELAB_DATABASE_URL` | `sqlite:///.../homelab_os.db` | Optional PostgreSQL URL |
| `HOMELAB_SECRET_KEY` | Auto-generated `master.key` | Secret key for Fernet credential encryption |
| `HOMELAB_BOOTSTRAP_TOKEN` | Auto-generated `setup.token` | Optional explicit one-time First Boot token |
| `HOMELAB_COOKIE_SECURE` | `false` | Set `true` behind HTTPS reverse proxy |
| `HOMELAB_STATIC_DIR` | `None` | Path to built frontend `dist/` in production |

## UI & Dashboard Preferences
Configured in `/settings` (stored in `app_settings`):
- Theme (`dark` / `light`) and accent color (`#RRGGBB`)
- Timezone and language (`en` / `id`)
- Optional Open-Meteo weather coordinates
- Dashboard widget visibility toggles
