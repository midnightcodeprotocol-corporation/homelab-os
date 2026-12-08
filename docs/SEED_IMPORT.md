# Seed Import untuk Pengujian Lokal

`config/homelab-seed.yaml` adalah satu file preset data deklaratif untuk pengujian
Homelab OS. File ini memuat katalog service legacy, topology network, setting
launcher, shortcut, dan quick note. Credential, token, password, dan API key
tidak diimpor.

## Import

Pastikan backend virtual environment sudah dibuat. Dari folder `apps/homelab-os`,
set environment lokal lalu jalankan:

```powershell
$env:HOMELAB_DATA_DIR = Join-Path (Get-Location) "data-local"
$env:HOMELAB_ENVIRONMENT = "development"
$env:HOMELAB_COOKIE_SECURE = "false"
$env:HOMELAB_BOOTSTRAP_TOKEN = "local-dev-setup-token-2026"
$env:HOMELAB_CORS_ORIGINS = '["http://localhost:5173","http://127.0.0.1:5173"]'
cd backend
.\.venv\Scripts\python.exe ..\tools\load_seed.py ..\config\homelab-seed.yaml
```

Atau buat file `.env` berisi variabel di atas sebagai pengaturan lokal.

Output normalnya menunjukkan sekitar 87 service dan 8 network device.
Perintah aman dijalankan berulang kali: service/device di-upsert berdasarkan
nama/group atau slug, shortcut berdasarkan owner/title, dan note tidak digandakan.

Setelah First Boot Setup selesai, file YAML yang sama dapat dipakai lagi untuk
memulihkan tampilan data demo pada database lokal baru. Tidak perlu memasukkan
service atau perangkat satu per satu melalui UI.

## Batasan keamanan

- Loader hanya menulis database lokal.
- Loader tidak melakukan HTTP request, TCP probe, monitoring collection,
  integrasi, Wake-on-LAN, shutdown, atau reboot.
- Setelah import, jangan klik **Probe Services**, **Refresh monitoring**, atau
  aksi power jika PC tidak sedang berada di jaringan homelab yang dimaksud.
- File ini tidak berisi secret aktif. Secret integration harus diisi manual
  melalui halaman Integrations saat memang diperlukan.

## Mengulang dari database kosong

Hentikan backend, hapus `data-local`, buat database baru dengan menjalankan
backend, selesaikan First Boot Setup, lalu jalankan perintah import di atas.
