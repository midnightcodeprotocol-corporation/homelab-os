# Homelab OS Versioning

> Kebijakan yang berlaku di monorepo ditetapkan di
> [VERSIONING.md](https://github.com/midnightcodeprotocol-corporation/Homelab-Server/blob/main/VERSIONING.md).
> Dokumen ini adalah panduan rilis khusus Homelab OS dan tidak menggantikan
> kebijakan SemVer di root repository.

## Baseline

Baseline yang ditetapkan maintainer adalah **3.0.1**; rilis terbaru adalah
**3.3.1**. Versi rilis produk
mengikuti SemVer 2.0.0 (`MAJOR.MINOR.PATCH`):

- **PATCH** untuk bugfix, patch keamanan, perbaikan UI/kontras, konfigurasi, dan
  dokumentasi.
- **MINOR** untuk fitur baru yang kompatibel ke belakang; reset PATCH ke `0`.
- **MAJOR** hanya untuk breaking change atau perubahan arsitektur besar yang
  tidak kompatibel; reset MINOR dan PATCH ke `0`.

## Checklist rilis

1. Gunakan `VERSION` di root proyek Homelab OS (`apps/homelab-os/VERSION`)
   sebagai sumber kebenaran versi produk.
2. Sinkronkan `frontend/package.json` dan metadata root di
   `frontend/package-lock.json`.
3. Tambahkan entri rilis ke `CHANGELOG.md`.
4. Verifikasi versi pada `/api/v1/health`, `/api/v1/system/info`, dan Admin
   diagnostics.
5. Jangan ubah `/api/v1` atau `schema_version` backup untuk bump versi biasa.

Versi dependency dan versi skema database/backup bukan versi rilis produk.
