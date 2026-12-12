# Mirror publik Homelab OS

Status: 2026-12-12

Kode sumber utama berada di monorepo privat (`apps/homelab-os/`). Salinan publik
dipublikasikan ke
[`midnightcodeprotocol-corporation/homelab-os`](https://github.com/midnightcodeprotocol-corporation/homelab-os).
Dokumen ini mencatat apa yang disertakan dan bagaimana melakukannya dengan aman.

## Yang tidak dipublikasikan

- `os-data/`: data runtime / ekspor aplikasi legacy (catatan, runbook, snapshot
  jaringan). Ini data lokal, bukan bagian kode aplikasi.
- `.env`, `*.db`, `*.key`, `setup.token`, `backend/data/`, `data-local/`.
- Artefak build dan cache: `frontend/dist/`, `node_modules/`, `__pycache__/`,
  `*.pyc`.

## Sanitasi

- Alamat LAN nyata diganti contoh generik `192.168.1.0/24` sebelum publikasi
  (berlaku untuk seed `config/`, tes, dan placeholder UI).
- `examples/` memang sudah generik dan aman dipublikasikan.
- Jangan pernah menambahkan kredensial, token, atau kunci ke file yang akan
  dipublikasikan.

## Prosedur publikasi

1. Commit dan push perubahan di monorepo terlebih dahulu.
2. Buat snapshot konten aplikasi:
   ```bash
   git subtree split -P apps/homelab-os -b homelab-os-standalone
   git worktree add ../homelab-os-publish homelab-os-standalone
   ```
3. Di worktree publikasi:
   - hapus `os-data/` dan file `*.pyc`;
   - ganti subnet LAN internal Anda (mis. `10.0.0.x` atau `192.168.x.x`) menjadi
     `192.168.1.x` pada seluruh file teks;
   - pastikan `.env` tidak ada.
4. Buat commit snapshot (root commit) agar riwayat lama yang memuat data lokal
   tidak ikut terbawa:
   ```bash
   git checkout --orphan public-snapshot
   git add -A
   git commit -m "release: Homelab OS <versi> (public snapshot)"
   ```
5. Push dan perbarui tag rilis:
   ```bash
   git push --force homelab-os public-snapshot:main
   git push --force homelab-os public-snapshot:refs/tags/v<versi>
   ```
6. Verifikasi sebelum selesai: cari sisa alamat LAN internal Anda di snapshot
   (tidak boleh ada) dan pastikan `os-data` tidak muncul:
   ```bash
   git grep -n -E '192\.168\.[0-9]+\.' public-snapshot
   git ls-tree --name-only public-snapshot | findstr os-data
   ```
   Alamat `192.168.1.x` yang generik boleh tersisa; yang dilarang adalah subnet
   rumah Anda yang sebenarnya.

Jika data sensitif pernah terlanjur ter-push, hapus ref/tag terkait, force push
snapshot bersih, lalu minta GitHub mem-purge objek tak terjangkau atau jadikan
repositori privat.
