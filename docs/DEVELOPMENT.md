# Panduan pengembangan — Homelab OS v3

Status: 2026-12-12 · Versi: 3.4.3

Panduan lengkap gaya kode, keamanan, dan alur rilis ada di
[panduan-coding.md](https://github.com/midnightcodeprotocol-corporation/Homelab-Server/blob/main/docs/02-guides/panduan-coding.md).
Dokumen ini merangkum perintah harian dan cara menambah bagian baru pada
Homelab OS.

## Prasyarat

- Python 3.11+ (backend diuji dengan Python 3.15 di Windows)
- Node.js 20+ dan npm
- SQLite (bawaan Python) — tidak perlu server database

## Menjalankan secara lokal

**Backend (port `8000`):**

```powershell
cd apps/homelab-os/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Frontend (Vite, port `5173`, proxy ke `8000`):**

```powershell
cd apps/homelab-os/frontend
npm install
npm.cmd run dev
```

**Docker Compose (port `8088`):**

```powershell
docker compose -f apps/homelab-os/docker-compose.v2.yml up -d --build
```

Jangan menukar port: Docker memakai `8088`, pengembangan lokal memakai `8000`.

## Verifikasi wajib

```powershell
# backend
cd apps/homelab-os/backend
.\.venv\Scripts\python.exe -m pytest -q

# frontend
cd apps/homelab-os/frontend
npm.cmd run build
npm.cmd run lint
npm.cmd run check:presets
```

`check:presets` memvalidasi round-trip katalog preset, kontras WCAG AA, batas
ukuran, migrasi dokumen lama, sanitasi input berbahaya, dan perilaku performa.
Backend menambahkan test kontrak untuk batas agregat `layout_json` 4 MB.

Jika backend dapat dijalankan, pastikan juga:

```powershell
curl http://127.0.0.1:8000/api/v1/health
```

Respons harus `{"status":"ok","database":"connected","version":"3.4.3"}`.

## Struktur singkat

```text
apps/homelab-os/
├── backend/app/
│   ├── core/          # config & database (SQLite WAL, busy_timeout=5000)
│   ├── models/        # tabel SQLAlchemy
│   ├── schemas/       # kontrak Pydantic
│   ├── services/      # logika bisnis
│   ├── security/      # crypto, RBAC, CSRF, sanitasi HTML, kebijakan URL
│   └── integrations/  # adapter layanan eksternal + registry
├── frontend/src/
│   ├── config/        # modes.ts, widgets.ts (registry tetap)
│   ├── presets/       # schema, catalog, runtime, contrast
│   ├── pages/         # AppHubPage, ConsolePage, WallboardPage, SettingsPage...
│   ├── components/    # widget dan komponen UI
│   ├── layouts/       # AppLayout (shell aplikasi)
│   ├── stores/        # viewMode.ts (preset, layout, preferensi)
│   └── styles/        # launcher.css (App Hub)
└── docs/              # panduan ini, PRESETS.md, API.md, INTEGRATIONS.md
```

## Menambah adapter integrasi

1. Salin [integration-adapter.py](https://github.com/midnightcodeprotocol-corporation/Homelab-Server/blob/main/templates/integration-adapter.py)
   ke `backend/app/integrations/<nama>.py`.
2. Isi `adapter_type`, `display_name`, `category`, `config_fields`,
   `secret_fields`; implementasikan `health_check` dan `collect_widgets`.
3. Gunakan `self.fetch_json(...)`; jangan memanggil `httpx` langsung.
4. Daftarkan instance di `backend/app/integrations/registry.py`.
5. Tambahkan test dengan respons HTTP tiruan di `backend/tests/`.
6. Perbarui tabel adapter di [`INTEGRATIONS.md`](INTEGRATIONS.md).

## Menambah widget App Hub

1. Tambahkan id ke `LauncherWidgetId` **dan** `ALL_WIDGET_IDS` di
   `frontend/src/config/widgets.ts`.
2. Buat komponen di `frontend/src/components/` dan sambungkan pada pemetaan
   widget di `frontend/src/pages/AppHubPage.tsx`.
3. Perbarui `DEFAULT_WIDGET_LAYOUT` dan halaman Settings bila widget dapat
   dipilih pengguna.
4. Gunakan token `--launcher-fg` + `color-mix` untuk warna; jangan `text-white`.
5. Jalankan `npm.cmd run check:presets` karena registry widget termasuk kontrak
   preset.

## Menambah preset bawaan

1. Tambahkan entri pada `frontend/src/presets/catalog.ts` dengan id
   `<mode>:<slug>`, tema terang/gelap, shell, layout, komponen, widget, motion,
   dan aset.
2. Isi `shell.variant` secara eksplisit (`sidebar`, `command`, `editorial`,
   `immersive`) agar setiap mode punya shell sendiri.
3. Jangan menambah kode/HTML ke dokumen preset — preset hanya deklaratif.
4. Jalankan `npm.cmd run check:presets` (kontras dan enum divalidasi).
5. Perbarui [`PRESETS.md`](PRESETS.md) bila skema atau daftar preset berubah.

Untuk preset kustom pengguna, gunakan
[homelab-os-preset.json](https://github.com/midnightcodeprotocol-corporation/Homelab-Server/blob/main/templates/homelab-os-preset.json)
dan impor lewat **Settings → Presets → Import JSON**.

## Aturan UI

- Gunakan token semantik (`--color-bg`, `--color-surface`, `--color-text`,
  `--color-accent`, `--color-border`, `text-status-*-ink`). Hindari
  `text-white`, `text-rose-200`, dan sejenisnya pada halaman operasional.
- Semua kontrol harus bisa diakses keyboard, punya `focus-visible`, label ARIA
  bermakna, dan `aria-live` untuk status dinamis.
- Sediakan state loading, empty, dan error yang konsisten pada setiap data
  yang diambil dari API.
- Kontras minimal WCAG AA pada tema terang dan gelap.

## Versi dan rilis

Sumber kebenaran versi: file `VERSION` di root proyek. Saat rilis, sinkronkan
juga `frontend/package.json`, metadata root `frontend/package-lock.json`,
`CHANGELOG.md`, dan label versi di `AppLayout`, `AppHubPage`, `ConsolePage`,
serta `LoginPage`. Aturan lengkap ada di [`VERSIONING.md`](../VERSIONING.md).
Kebijakan versi tingkat repository (monorepo) ada di
[VERSIONING.md](https://github.com/midnightcodeprotocol-corporation/Homelab-Server/blob/main/VERSIONING.md).

## Dokumen terkait

- [Arsitektur](ARCHITECTURE.md)
- [API](API.md)
- [Integrasi](INTEGRATIONS.md)
- [Preset](PRESETS.md)
- [Keamanan](SECURITY.md)
- [Panduan coding repo](https://github.com/midnightcodeprotocol-corporation/Homelab-Server/blob/main/docs/02-guides/panduan-coding.md)
- [Pembuatan template](https://github.com/midnightcodeprotocol-corporation/Homelab-Server/blob/main/docs/02-guides/pembuatan-template.md)
