# Backport 3.0.1 — Catatan Analisis

Tanggal: 2026-12-07
Status: **selesai** (backport diterapkan dan diverifikasi pada 2026-12-08)

## Konteks

- Folder `os/` adalah aplikasi Flask legacy dan **tidak berubah** sejak commit `ceb5376` (2026-12-02). Isinya identik dengan `apps/homelab-os-3.0.1/os/`.
- Pekerjaan terbaru ada di v3: `backend/` (FastAPI) + `frontend/` (React), saat ini 119 perubahan belum di-commit.
- Snapshot `apps/homelab-os-3.0.1/` seluruhnya untracked dan **bukan** sumber fitur terbaru: 8 komponen frontend belum ada di sana.

## Item backport

### 1. SQLite: WAL + busy_timeout — prioritas tinggi

- **File:** `backend/app/core/database.py`
- **Kondisi:** tree aktif tidak menyetel `PRAGMA journal_mode=WAL` maupun `PRAGMA busy_timeout=5000` (0 hasil pencarian di seluruh `backend/`).
- **Referensi:** `apps/homelab-os-3.0.1/backend/app/core/database.py` baris 21–24 (event listener `_set_sqlite_pragmas`).
- **Alasan:** ketentuan `AGENTS.md` dan stabilitas konkurensi SQLite.

### 2. Port Docker di README

- **File:** `README.md` baris 75.
- **Kondisi:** instruksi Docker Compose v2 menyuruh membuka `http://<IP-SERVER>:8000`, padahal `Dockerfile.v2` mengekspos `8088`.
- **Perbaikan acuan:** snapshot sudah memakai `:8088`, dengan `:8000` hanya untuk dev lokal.
- **Alasan:** pengguna Docker akan membuka port yang salah.

### 3. Metadata rilis 3.0.1

- `VERSION` belum ada di tree aktif; hanya `apps/homelab-os-3.0.1/VERSION`.
- `CHANGELOG.md` tree aktif berhenti di `3.0.0`; snapshot punya entri `[3.0.1] - 2026-12-05`.
- `backend/app/core/config.py` aktif meng-hardcode `3.0.1`; snapshot membaca `VERSION` dengan fallback `3.0.1`.
- `frontend/public/sw.js` masih memakai nama cache v2; snapshot memakai `homelab-os-v3-static-1`.
- **Alasan:** `VERSIONING.md` menetapkan baseline `3.0.1`, jadi metadata rilis harus konsisten.

## Catatan tambahan

- `compose.yaml` (perintah default) masih membangun Flask legacy `os/`, bukan v3. v3 memerlukan `docker-compose.v2.yml`.
- `apps/homelab-os-3.0.1/` untracked; jangan ikutkan ke commit tanpa keputusan eksplisit.
- Item `8.` dari daftar tugas masih belum ada deskripsinya.

## Verifikasi setelah backport

1. `pytest` dari `apps/homelab-os/backend/` — **30 passed**.
2. `npm run build` dan `npm run lint` dari `apps/homelab-os/frontend/` — **lulus**.
3. Cek `/api/v1/health` bila backend dijalankan.
4. Pastikan README tetap membedakan Docker `8088` dan dev lokal `8000` — **ya**.
