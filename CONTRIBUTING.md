# Berkontribusi ke Homelab OS

Terima kasih sudah tertarik mengembangkan **Homelab OS**!

## Menambah Widget Plugin Baru

Widget API berada di `os/widgets/`. Setiap adapter adalah fungsi Python yang menerima konfigurasi widget yang sudah di-resolve variabel `.env`-nya (`url`, `key`, `username`, `password`, dll.) dan mengembalikan daftar metrik ringkas:

```python
[
    {"label": "Containers", "value": "12"},
    {"label": "Running", "value": "10"},
]
```

Langkah menambah adapter baru:
1. Tambahkan fungsi adapter di `os/widgets/providers.py` (atau file modul baru di `os/widgets/`).
2. Daftarkan tipe widget (`type` di `config/services.yaml` atau `os-data/widget-stash.yaml`) ke dictionary `PROVIDERS`.
3. Gunakan helper `fetch_json(...)` agar timeout, SSL self-signed, dan penanganan error konsisten.
4. Pastikan tidak ada secret/token yang di-hardcode atau dicatat ke log.
5. Jalankan `python -m compileall os` sebelum membuat Pull Request.
