<p align="center">
  <img src="docs/images/homelab-os-banner.jpg" alt="Homelab OS v3 Hero Banner" width="100%" />
</p>

<h1 align="center">Homelab OS v3</h1>

<p align="center">
  <strong>Self-hosted App Hub, Operations Console &amp; Wallboard Control Plane</strong><br/>
  FastAPI + React 19 + TypeScript + Tailwind CSS v4 · Single-Container Ready
</p>

---

## Pengenalan

**Homelab OS v3** adalah portal homelab terpadu (*all-in-one*) yang menggabungkan **App Hub bergaya Dashwise**, **Operations Console bento**, **Wallboard NOC layar penuh**, serta **manajemen infrastruktur homelab** (Proxmox VE, Docker, TrueNAS/PBS, jaringan, daya WoL, runbook, otomasi, dan AI assistant) dalam satu aplikasi web modern.

Dibangun dengan backend **FastAPI** (`/api/v1/*`) dan frontend **React 19 + Vite + Tailwind CSS v4**, Homelab OS dirancang ringan, aman, responsif hingga mobile, dan mudah disesuaikan langsung dari browser.

---

## 3 Tampilan Utama (Satu Backend, Satu Data Layer)

<p align="center">
  <img src="docs/images/launcher-preview.jpg" alt="Homelab OS v3 App Hub" width="100%" />
</p>

| Mode | Route | Deskripsi |
|---|---|---|
| **App Hub** | `/` | Layar utama bergaya Dashwise dengan wallpaper blur, jam dot-matrix (`DotGothic16`), tanggal `DD-MM-YYYY`, search bar glassmorphism (filter layanan + fallback DuckDuckGo), tab kategori, grid tile 4x3 dengan status dot real-time, serta panel widget kiri & kanan. |
| **Operations Console** | `/console` | Dashboard operasional bento lengkap dengan hero banner status sistem, KPI strip, *Pinned Services*, *Node Telemetry*, *Integration Widgets*, *Quick Notes*, dan *Quick Navigation* beserta sidebar navigasi penuh. |
| **Wallboard** | `/wallboard` | Tampilan *NOC wallboard* layar penuh (*read-only*, auto-refresh 15 detik) dengan jam live, cuaca, KPI infrastruktur, progress bar CPU/Memory/Storage per node, dan matriks status layanan. |

Pengguna dapat berpindah antar ketiga mode melalui tombol pengaturan (*gear*) di pojok kanan bawah App Hub atau melalui menu sidebar, dan mode terakhir otomatis diingat di `localStorage`. URL lama `/launcher`, `/dashboard`, dan `/kiosk` tetap diarahkan ke rute kanonik dengan query dan hash dipertahankan.

---

## Widget Drag & Drop dan Kustomisasi Tampilan

Homelab OS v3 menyediakan **20 widget** yang dapat dipasang, dipindahkan antar **Left Panel**, **Center Panel**, **Right Panel**, atau disembunyikan melalui **Drag & Drop** di halaman **Settings → App Hub Widgets**:

* **Core:** *Today Date*, *Planner Calendar*, *Favorite Bookmarks*, *Service Shortcuts*, *Weather Detail* (Open-Meteo), *Week Strip* (Senin–Minggu), *Year Progress*.
* **Infrastructure:** *Server Stats* (CPU, Memory, Storage), *Homelab Summary*, *Docker Containers*, *Virtualization* (Proxmox Nodes & VMs/LXC), *Storage Pools*, *Integration Metrics*, *API Latency*.
* **Activity:** *Task List*, *Kanban Board*, *Quick Notes*, *Recent Notifications*.
* **News & Focus:** *Focus Timer*, *Tech & Homelab News*.

Widget *Planner Calendar*, *Task List*, *Kanban Board*, dan *Focus Timer* menggunakan data tersimpan milik pengguna melalui `/api/v1/planner` (bukan sekadar tampilan): judul, catatan, status, prioritas, tanggal jatuh tempo, urutan, dan sesi fokus harian dapat dibuat, diubah, dan dihapus langsung dari App Hub.

### Pengaturan Terpisah per Sub-Fitur (`/settings`)
Halaman Settings dibagi menjadi tab modular agar rapi dan mudah digunakan:
1. **General & Theme** — Mode Dark/Light, pilihan warna aksen (*CSS `--color-accent`*), timezone, dan bahasa.
2. **App Hub Background** — Pilihan 5 preset gradien (*Aurora*, *Deep Ocean*, *Midnight Slate*, *Forest Matrix*, *Warm Dusk*) atau URL wallpaper kustom, plus slider **Background Blur** (`0–24px`), **Dark Overlay Opacity**, **Widget & Search Opacity**, dan **Service Tile Opacity**.
3. **App Hub Widgets** — Pengaturan tata letak widget dengan **Drag & Drop**.
4. **Weather & Operations Console** — Konfigurasi koordinat Open-Meteo dan visibilitas widget pada Operations Console.

---

## Modul Operasional Lengkap

* **Service Catalog (`/services`)** — Inventaris aplikasi, grup, tag, favorit, import YAML, dan probe HTTP/TCP.
* **Node Monitor (`/monitor`)** - Pemantauan CPU, Memory, Storage, suhu host, grafik realtime/per menit, serta metrik host secara berkala.
* **Virtualization (`/virtualization`)** — Ringkasan node Proxmox VE serta kontrol VM/LXC (`start`, `shutdown`, `reboot`).
* **Docker (`/docker`)** — Status endpoint dan container Docker dengan kontrol `start`, `stop`, `restart`.
* **Storage (`/storage`)** — Ringkasan pool TrueNAS dan datastore Proxmox Backup Server (PBS).
* **Network (`/network`) & Power (`/power`)** — Editor topologi jaringan (5 layout: Top-down, Flow canvas, Radial, Clean tree, Service mesh, plus skin Neon dan daftar hierarki teks yang aksesibel), penambahan/pengubahan parent dan link tambahan antarperangkat oleh owner/admin, serta Wake-on-LAN / aksi daya node.

### Preset Tampilan (v3.1.0+)
Setiap mode memiliki preset bawaan (5 App Hub, 4 Operations Console, 4 Wallboard) yang mengubah token tema, shell, layout, varian komponen, widget, motion, dan tampilan topologi. Preset dapat diimpor/ekspor sebagai JSON, warna dapat disesuaikan per mode dengan koreksi kontras WCAG AA otomatis, dan tersedia mode *low-performance*. Detail skema: [`docs/PRESETS.md`](docs/PRESETS.md). Font (Inter, JetBrains Mono, DotGothic16) di-*bundle* lokal sehingga UI tidak memerlukan akses internet.
* **Runbooks (`/runbooks`), Notifications (`/notifications`), Automation (`/automation`), Assistant (`/assistant`), & Admin (`/admin`)** — Dokumentasi operasional, channel notifikasi, aturan otomasi, asisten AI, manajemen user, backup/restore, dan audit log.

---

## Instalasi

### Kebutuhan sistem

| Komponen | Minimum |
|---|---|
| Docker Engine + Compose v2 | Docker 24+ / Compose 2.20+ (rekomendasi) |
| Mode pengembangan | Python 3.11+, Node.js 20+, npm |
| Resource | 1 vCPU, 512 MB RAM, ±1 GB disk |
| Port | `8088` (Docker) · `8000` backend dev · `5173` Vite |

> **Penting:** Docker memakai port **`8088`**, sedangkan pengembangan lokal memakai **`8000`** (backend) dan **`5173`** (frontend). Jangan tertukar saat mengatur reverse proxy, firewall, atau URL akses.

Panduan langkah demi langkah ada di [`docs/INSTALLATION.md`](docs/INSTALLATION.md).

### Opsi A — Docker Compose (rekomendasi)

1. Clone repositori dan masuk ke direktorinya:
   ```bash
   git clone https://github.com/midnightcodeprotocol-corporation/homelab-os.git
   cd homelab-os
   ```
2. Siapkan environment:
   ```bash
   cp .env.example .env
   ```
   Sesuaikan minimal `TZ`/`HOMELAB_TIMEZONE`, dan set
   `HOMELAB_COOKIE_SECURE=true` bila dilayani lewat HTTPS. **Jangan commit `.env`.**
3. Build dan jalankan container:
   ```bash
   docker compose -f docker-compose.v2.yml up -d --build
   ```
4. Ambil token **First Boot** (berlaku 30 menit):
   ```bash
   docker exec homelab-os-v2 cat /data/setup.token
   ```
   Alternatif yang lebih terkontrol: set `HOMELAB_BOOTSTRAP_TOKEN=<token-pilihan-anda>` di `.env` sebelum container dijalankan.
5. Buka `http://<IP-SERVER>:8088`, tempel token, lalu selesaikan **First Boot Wizard**: buat akun `owner` pertama, pilih timezone, dan bahasa.

Compose memakai `network_mode: host` agar Wake-on-LAN (UDP broadcast) dan probe layanan LAN berfungsi. Mode host di Docker Desktop (Windows/macOS) terbatas; untuk fitur WoL penuh gunakan host Linux (mis. Proxmox LXC/VM).

**Perintah harian:**

```bash
docker compose -f docker-compose.v2.yml ps
docker compose -f docker-compose.v2.yml logs -f
docker compose -f docker-compose.v2.yml restart
docker compose -f docker-compose.v2.yml down   # data tetap tersimpan di volume homelab_os_data
```

**Update ke versi terbaru:**

```bash
git pull
docker compose -f docker-compose.v2.yml up -d --build
```

**Verifikasi:**

```bash
curl http://127.0.0.1:8088/api/v1/health
# {"status":"ok","database":"connected","version":"3.4.0"}
```

### Opsi B — Mode pengembangan lokal

**Backend (FastAPI, port `8000`):**

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Token setup dev tertulis di `backend/data/setup.token` (atau set
`HOMELAB_BOOTSTRAP_TOKEN` lewat environment/`.env`).

**Frontend (React 19 + Vite, port `5173`, proxy `/api` ke `8000`):**

```bash
cd frontend
npm install
# Windows PowerShell (jika npm.ps1 diblokir ExecutionPolicy, gunakan npm.cmd):
npm.cmd run dev
```

Buka `http://localhost:5173`, lalu selesaikan First Boot Wizard seperti pada Docker.

### Setelah instalasi

- **Kredensial integrasi dienkripsi.** `master.key` (atau `HOMELAB_SECRET_KEY`) di direktori data dipakai untuk membuka kredensial tersimpan. Jangan menghapusnya; kehilangan kunci berarti kredensial integrasi tidak dapat dipulihkan.
- **Backup.** Gunakan menu Admin → Backup, atau salin isi direktori data (`homelab_os.db`, `master.key`, `backups/`). Prosedur lengkap: [`docs/BACKUP_RESTORE.md`](docs/BACKUP_RESTORE.md).
- **HTTPS / reverse proxy.** Set `HOMELAB_COOKIE_SECURE=true`, arahkan proxy ke `http://<IP-SERVER>:8088`, dan pastikan header `X-Forwarded-*` diteruskan. Untuk akses jarak jauh, Tailscale lebih sederhana daripada membuka port ke internet.

### Pemecahan masalah singkat

| Gejala | Penyebab umum | Tindakan |
|---|---|---|
| `address already in use` saat start | Port `8088` dipakai layanan lain | Hentikan layanan tersebut atau ubah port di `docker-compose.v2.yml` |
| Container `unhealthy` | Data dir tidak bisa ditulis / DB rusak | Cek `docker compose logs`, izin volume `homelab_os_data` |
| Token setup kedaluwarsa | TTL 30 menit habis | `docker compose -f docker-compose.v2.yml restart`, lalu baca ulang `/data/setup.token` |
| WoL tidak berfungsi | Container bukan host network / host Windows | Jalankan di host Linux dengan `network_mode: host` |
| Login gagal setelah pindah domain | Cookie `Secure`/origin tidak cocok | Samakan `HOMELAB_COOKIE_SECURE` dan URL akses |

---

## Struktur Proyek

```text
homelab-os/               # root repo standalone (di monorepo: apps/homelab-os/)
├── backend/              # FastAPI API (/api/v1/*), auth, collector, adapters & tests
├── frontend/             # React 19 + TypeScript + Vite + Tailwind CSS v4
│   └── src/
│       ├── components/   # ViewSwitcher, App Hub settings components, ui/
│       ├── hooks/        # useLauncherData.ts
│       ├── layouts/      # AppLayout.tsx
│       ├── pages/        # AppHubPage, ConsolePage, WallboardPage, SettingsPage, dll.
│       ├── stores/       # viewMode.ts (state mode, wallpaper, opacity, widget layout)
│       └── styles/       # launcher.css
├── agent/                # Node telemetry agent
├── docs/                 # Dokumentasi arsitektur, API, integrasi & aset gambar
├── docker-compose.v2.yml # Docker Compose deployment
└── Dockerfile.v2         # Multi-stage build (Frontend + FastAPI)
```

`os-data/` menyimpan data runtime lokal (catatan/ekspor aplikasi legacy) dan
tidak disertakan pada mirror publik; gunakan `examples/` untuk data contoh.
Detail proses publikasi: [`docs/PUBLIC_MIRROR.md`](docs/PUBLIC_MIRROR.md).

---

## Dokumentasi

- [Panduan pengembangan](docs/DEVELOPMENT.md) — menjalankan lokal, test, build, lint, dan `check:presets`.
- [Arsitektur](docs/ARCHITECTURE.md) dan [API](docs/API.md).
- [Preset](docs/PRESETS.md) — skema deklaratif, batas, kontras WCAG AA, dan sinkronisasi.
- [Integrasi](docs/INTEGRATIONS.md) — daftar adapter dan kredensial yang dibutuhkan.
- [Keamanan](docs/SECURITY.md).
- Panduan coding repository: [panduan-coding.md](https://github.com/midnightcodeprotocol-corporation/Homelab-Server/blob/main/docs/02-guides/panduan-coding.md).
- Pembuatan template (preset, adapter, Compose): [pembuatan-template.md](https://github.com/midnightcodeprotocol-corporation/Homelab-Server/blob/main/docs/02-guides/pembuatan-template.md).

## Lisensi

[MIT](LICENSE)
