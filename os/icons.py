"""Ikon layanan: diambil dari pustaka ikon (CDN) oleh server lalu disimpan lokal, jadi browser/PWA tidak perlu akses CDN."""
from core import *
from urllib.request import urlopen, Request
import hashlib

ICON_DIR = f"{DATA}/icons"
_neg = {}  # nama -> waktu gagal terakhir (hindari mencoba terus)

def _sources(name):
    n = name.strip()
    if n.startswith("mdi-"):
        k = re.sub(r"-#[0-9a-fA-F]{3,8}$", "", n[4:])
        return [f"https://cdn.jsdelivr.net/npm/@mdi/svg@7/svg/{k}.svg"], "svg"
    if n.startswith("si-"):
        k = re.sub(r"-#[0-9a-fA-F]{3,8}$", "", n[3:])
        return [f"https://cdn.jsdelivr.net/npm/simple-icons@13/icons/{k}.svg"], "svg"
    base, _, ext = n.rpartition(".")
    if not base or ext not in ("png", "svg", "webp"):
        base, ext = n, "png"
    out = []
    for repo in ("homarr-labs", "walkxcode"):
        out.append(f"https://cdn.jsdelivr.net/gh/{repo}/dashboard-icons/{ext}/{base}.{ext}")
    return out, ext

@app.get("/icon/<path:name>")
def icon(name):
    if not re.fullmatch(r"[A-Za-z0-9._#-]{1,80}", name):
        abort(404)
    srcs, ext = _sources(name)
    f = f"{ICON_DIR}/{hashlib.sha1(name.encode()).hexdigest()[:16]}.{ext}"
    if not os.path.exists(f):
        if time.time() - _neg.get(name, 0) < 3600:
            abort(404)
        data = None
        for u in srcs:
            try:
                data = urlopen(Request(u, headers={"User-Agent": "homelab-os"}), timeout=6).read(400_000)
                if data:
                    break
            except Exception:
                continue
        if not data:
            _neg[name] = time.time()
            abort(404)
        with open(f, "wb") as o:
            o.write(data)
    r = send_from_directory(ICON_DIR, os.path.basename(f), mimetype={"svg": "image/svg+xml", "png": "image/png", "webp": "image/webp"}[ext])
    r.headers["Cache-Control"] = "public, max-age=604800"
    return r
