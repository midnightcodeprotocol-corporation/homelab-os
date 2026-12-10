# Panduan Instalasi — Homelab OS v3

Status: 2026-12-10 · Versi: 3.4.0

Dua cara instalasi yang didukung: **Docker Compose** (rekomendasi) dan **mode
pengembangan lokal**. Ringkasan cepat juga tersedia di
[README](../README.md#instalasi).

## Kebutuhan

- Docker Engine 24+ dengan Compose v2, **atau** Python 3.11+ dan Node.js 20+
  untuk mode pengembangan.
- Minimal 1 vCPU, 512 MB RAM, dan sekitar 1 GB disk.
- Port yang dipakai: **`8088`** untuk Docker, **`8000`** untuk backend dev, dan
  **`5173`** untuk Vite.

## Docker Compose (rekomendasi)

1. Clone repositori dan masuk ke direktorinya:

   ```bash
   git clone https://github.com/midnightcodeprotocol-corporation/homelab-os.git
   cd homelab-os
   ```

2. Salin environment dan sesuaikan:

   ```bash
   cp .env.example .env
   ```

   Minimal ubah `TZ`/`HOMELAB_TIMEZONE`. Set `HOMELAB_COOKIE_SECURE=true` bila
   diakses lewat HTTPS.

3. Build dan jalankan:

   ```bash
   docker compose -f docker-compose.v2.yml up -d --build
   ```

4. Ambil token First Boot (berlaku 30 menit):

   ```bash
   docker exec homelab-os-v2 cat /data/setup.token
   ```

   Atau set `HOMELAB_BOOTSTRAP_TOKEN` di `.env` sebelum start.

5. Buka `http://<IP-SERVER>:8088` dan selesaikan **First Boot Wizard** (akun
   owner, timezone, bahasa).

Compose memakai `network_mode: host` agar Wake-on-LAN dan probe layanan LAN
bekerja. Di Docker Desktop (Windows/macOS) mode host terbatas; gunakan host
Linux untuk fitur WoL penuh.

### Update

```bash
git pull
docker compose -f docker-compose.v2.yml up -d --build
```

### Verifikasi

```bash
curl http://127.0.0.1:8088/api/v1/health
```

## Mode pengembangan lokal

### Backend (port 8000)

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Token setup tertulis di `backend/data/setup.token` (atau set
`HOMELAB_BOOTSTRAP_TOKEN`).

### Frontend (port 5173)

```bash
cd frontend
npm install
# Windows PowerShell: gunakan npm.cmd bila npm.ps1 diblokir ExecutionPolicy
npm.cmd run dev
```

Buka `http://localhost:5173`. Vite mem-proxy `/api` ke backend `8000`.

## Data dan keamanan

- Data persisten berada di direktori data (`homelab_os.db`, `master.key`,
  `backups/`). Pada Docker, data disimpan di volume `homelab_os_data`.
- Jangan menghapus `master.key`; kredensial integrasi terenkripsi dengannya.
- Jangan commit `.env` atau direktori data ke Git.
- Prosedur backup/restore: [BACKUP_RESTORE.md](BACKUP_RESTORE.md).
- Opsi konfigurasi lain: [CONFIGURATION.md](CONFIGURATION.md).
