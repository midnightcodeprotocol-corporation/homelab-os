# Backup & Restore Guide — Homelab OS v2

## Configuration Snapshots
- **Export:** Admin Panel -> Backup & Restore -> **Export Backup** (or `POST /api/v1/admin/backups/export`).
- Snapshots are saved as versioned JSON files in `<data_dir>/backups/backup-YYYYMMDD-HHMMSS-*.json`.
- **Restore:** Select a snapshot and click **Restore** (`POST /api/v1/admin/backups/restore`). Homelab OS automatically creates a `pre-restore-*` backup before applying changes.

## Full Volume Backup (Includes Encrypted Credentials & Users)
Back up the entire `/data` volume (`homelab_os.db` and `master.key`) together. Restoring `homelab_os.db` without its matching `master.key` will prevent decrypting stored integration credentials.
