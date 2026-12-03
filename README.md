<p align="center">
  <img src="docs/images/homelab-os-banner.jpg" alt="Homelab OS v3 Hero Banner" width="100%" />
</p>

<h1 align="center">Homelab OS v3</h1>

<p align="center">
  <strong>Self-hosted Homelab Launcher, Dashboard &amp; Operations Control Plane</strong><br/>
  FastAPI + React 19 + TypeScript + Tailwind CSS v4 · Single-Container Ready
</p>

---

## Pengenalan

**Homelab OS v3** adalah portal homelab terpadu (*all-in-one*) yang menggabungkan **app launcher bergaya Dashwise**, **dashboard operasional bento**, **NOC wallboard mode kiosk**, serta **manajemen infrastruktur homelab** (Proxmox VE, Docker, TrueNAS/PBS, jaringan, daya WoL, runbook, otomasi, dan AI assistant) dalam satu aplikasi web modern.

Dibangun dengan backend **FastAPI** (`/api/v1/*`) dan frontend **React 19 + Vite + Tailwind CSS v4**, Homelab OS dirancang ringan, aman, responsif hingga mobile, dan mudah disesuaikan langsung dari browser.

---

## 3 Tampilan Utama (Satu Backend, Satu Data Layer)

<p align="center">
  <img src="docs/images/launcher-preview.jpg" alt="Homelab OS v3 Launcher View" width="100%" />
</p>

| Mode | Route | Deskripsi |
|---|---|---|
| **Launcher** | `/` | Layar utama bergaya Dashwise dengan wallpaper blur, jam dot-matrix (`DotGothic16`), tanggal `DD-MM-YYYY`, search bar glassmorphism (filter layanan + fallback DuckDuckGo), tab kategori, grid tile 4x3 dengan status dot real-time, serta panel widget kiri & kanan. |
| **Classic** | `/dashboard` | Dashboard operasional bento lengkap dengan hero banner status sistem, KPI strip, *Pinned Services*, *Node Telemetry*, *Integration Widgets*, *Quick Notes*, dan *Quick Navigation* beserta sidebar navigasi penuh. |
| **Kiosk** | `/kiosk` | Tampilan *NOC wallboard* layar penuh (*read-only*, auto-refresh 15 detik) dengan jam live, cuaca, KPI infrastruktur, progress bar CPU/Memory/Storage per node, dan matriks status layanan. |

Pengguna dapat berpindah antar ketiga mode melalui tombol pengaturan (*gear*) di pojok kanan bawah Launcher atau melalui menu sidebar, dan mode terakhir otomatis diingat di `localStorage`.

---

## Widget Drag & Drop dan Kustomisasi Tampilan

Homelab OS v3 menyediakan **12 widget** yang dapat dipasang, dipindahkan antar **Left Panel**, **Right Panel**, atau disembunyikan melalui **Drag & Drop** di halaman **Settings → Launcher Widgets**:

* **Core:** *Today Date*, *Favorite Bookmarks*, *Weather Detail* (Open-Meteo), *Week Strip* (Senin–Minggu), *Year Progress*.
* **Infrastructure:** *Server Stats* (CPU, Memory, Storage), *Homelab Summary*, *Docker Containers*, *Virtualization* (Proxmox Nodes & VMs/LXC), *Integration Metrics*.
* **Activity:** *Quick Notes*, *Recent Notifications*.

### Pengaturan Terpisah per Sub-Fitur (`/settings`)
Halaman Settings dibagi menjadi tab modular agar rapi dan mudah digunakan:
1. **General & Theme** — Mode Dark/Light, pilihan warna aksen (*CSS `--color-accent`*), timezone, dan bahasa.
2. **Launcher Background** — Pilihan 5 preset gradien (*Aurora*, *Deep Ocean*, *Midnight Slate*, *Forest Matrix*, *Warm Dusk*) atau URL wallpaper kustom, plus slider **Background Blur** (`0–24px`), **Dark Overlay Opacity**, **Widget & Search Opacity**, dan **Service Tile Opacity**.
3. **Launcher Widgets** — Pengaturan tata letak widget dengan **Drag & Drop**.
4. **Weather & Classic** — Konfigurasi koordinat Open-Meteo dan visibilitas widget pada Classic Dashboard.

---

## Modul Operasional Lengkap

* **Service Catalog (`/services`)** — Inventaris aplikasi, grup, tag, favorit, import YAML, dan probe HTTP/TCP.
* **Node Monitor (`/monitor`)** — Pemantauan CPU, Memory, Storage, serta metrik host secara berkala.
* **Virtualization (`/virtualization`)** — Ringkasan node Proxmox VE serta kontrol VM/LXC (`start`, `shutdown`, `reboot`).
* **Docker (`/docker`)** — Status endpoint dan container Docker dengan kontrol `start`, `stop`, `restart`.
* **Storage (`/storage`)** — Ringkasan pool TrueNAS dan datastore Proxmox Backup Server (PBS).
* **Network (`/network`) & Power (`/power`)** — Topologi jaringan serta Wake-on-LAN / aksi daya node.
* **Runbooks (`/runbooks`), Notifications (`/notifications`), Automation (`/automation`), Assistant (`/assistant`), & Admin (`/admin`)** — Dokumentasi operasional, channel notifikasi, aturan otomasi, asisten AI, manajemen user, backup/restore, dan audit log.

---

## Mulai Cepat

### 1. Menjalankan via Docker Compose
```bash
cp .env.v2.example .env
# Edit .env sesuai kebutuhan (timezone, secret key, dll.)
docker compose -f docker-compose.v2.yml up -d --build
```
Buka `http://<IP-SERVER>:8000` (atau port sesuai konfigurasi container Anda) untuk menyelesaikan **Setup Wizard** awal.

### 2. Menjalankan Mode Pengembangan (Lokal)

**Backend (FastAPI):**
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Frontend (React 19 + Vite):**
```bash
cd frontend
npm install
# Windows PowerShell (jika npm.ps1 diblokir ExecutionPolicy, gunakan npm.cmd):
npm.cmd run dev
```

---

## Struktur Proyek

```text
apps/homelab-os/
├── backend/              # FastAPI API (/api/v1/*), auth, collector, adapters & tests
├── frontend/             # React 19 + TypeScript + Vite + Tailwind CSS v4
│   └── src/
│       ├── components/   # ViewSwitcher, LauncherWidgetOrganizer, LauncherBackgroundSettings, ui/
│       ├── hooks/        # useLauncherData.ts
│       ├── layouts/      # AppLayout.tsx
│       ├── pages/        # LauncherPage, DashboardPage, KioskPage, SettingsPage, dll.
│       ├── stores/       # viewMode.ts (state mode, wallpaper, opacity, widget layout)
│       └── styles/       # launcher.css
├── agent/                # Node telemetry agent
├── docs/                 # Dokumentasi arsitektur, API, integrasi & aset gambar
├── docker-compose.v2.yml # Docker Compose deployment
└── Dockerfile.v2         # Multi-stage build (Frontend + FastAPI)
```

---

## Lisensi

[MIT](LICENSE)
