"""Akun (login), pengaturan tampilan, latar belakang, dan berkas PWA."""
from core import *

_tries = {}  # ip -> [waktu gagal]

def _limited(ip):
    now = time.time()
    _tries[ip] = [t for t in _tries.get(ip, []) if now - t < 300]
    return len(_tries[ip]) >= 8

def _safe_next(n):
    return n if n and n.startswith("/") and not n.startswith("//") else "/"

# ---------------------------------------------------------------- login
LOGIN = """
<div class="loginbox glass">
  <div class=lg><svg viewBox="0 0 24 24"><path d="M12 2 21 7v10l-9 5-9-5V7z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 8v8M8 10l4 2 4-2" stroke="currentColor" stroke-width="1.5" fill="none"/></svg></div>
  <h2>{{ 'Buat akun admin' if setup else 'Masuk' }}</h2>
  <p class=sm>{{ 'Pertama kali: buat nama pengguna dan kata sandi. Kode pengaturan adalah OS_ADMIN_TOKEN di file .env.' if setup else 'Masuk untuk mengubah layanan, catatan, daya, dan pengaturan.' }}</p>
  <div id=msg></div>
  <form id=lf data-setup="{{1 if setup else 0}}" data-next="{{nxt}}">
    <label>Nama pengguna<input name=user autocomplete=username required></label>
    <label>Kata sandi<input name=password type=password autocomplete="{{ 'new-password' if setup else 'current-password' }}" required minlength=8></label>
    {% if setup %}<label>Ulangi kata sandi<input name=password2 type=password autocomplete=new-password required minlength=8></label>
    <label>Kode pengaturan (OS_ADMIN_TOKEN)<input name=code type=password required></label>{% endif %}
    <button class=go>{{ 'Buat akun' if setup else 'Masuk' }}</button>
  </form>
</div>"""

@app.get("/login")
def login_page():
    if authed():
        return redirect(_safe_next(request.args.get("next")))
    return page("Masuk", render_template_string(LOGIN, setup=account() is None, nxt=_safe_next(request.args.get("next"))),
                cls="auth", js="login.js")

@app.post("/api/login")
def api_login():
    ip = request.remote_addr or "?"
    if _limited(ip):
        return jsonify(error="Terlalu banyak percobaan. Coba lagi 5 menit lagi."), 429
    j = request.get_json() or {}
    a = account()
    if not a or j.get("user", "").strip() != a["user"] or not check_password_hash(a["hash"], j.get("password", "")):
        _tries.setdefault(ip, []).append(time.time())
        return jsonify(error="Nama pengguna atau kata sandi salah"), 401
    session.permanent = True
    session["u"] = a["user"]
    return jsonify(ok=True)

@app.post("/api/setup")
def api_setup():
    if account() is not None:
        abort(400)
    j = request.get_json() or {}
    if not TOKEN:
        return jsonify(error="OS_ADMIN_TOKEN belum diisi di .env (dipakai sebagai kode pengaturan awal)"), 400
    if not hmac.compare_digest(str(j.get("code", "")), TOKEN):
        return jsonify(error="Kode pengaturan salah"), 401
    u, p = str(j.get("user", "")).strip(), str(j.get("password", ""))
    if not re.fullmatch(r"[A-Za-z0-9_.-]{3,32}", u):
        return jsonify(error="Nama pengguna 3-32 karakter (huruf, angka, _ . -)"), 400
    if len(p) < 8:
        return jsonify(error="Kata sandi minimal 8 karakter"), 400
    with open(AUTHF, "w") as f:
        json.dump({"user": u, "hash": generate_password_hash(p)}, f)
    os.chmod(AUTHF, 0o600)
    session.permanent = True
    session["u"] = u
    return jsonify(ok=True)

@app.post("/api/logout")
def api_logout():
    session.clear()
    return jsonify(ok=True)

@app.post("/api/password")
def api_password():
    need()
    j, a = request.get_json() or {}, account()
    if not a or not check_password_hash(a["hash"], j.get("old", "")):
        return jsonify(error="Kata sandi lama salah"), 400
    n = str(j.get("new", ""))
    if len(n) < 8:
        return jsonify(error="Kata sandi baru minimal 8 karakter"), 400
    a["hash"] = generate_password_hash(n)
    with open(AUTHF, "w") as f:
        json.dump(a, f)
    return jsonify(ok=True)

# ---------------------------------------------------------------- tema & latar
def _customs():
    return sorted(f for f in os.listdir(f"{DATA}/backgrounds") if re.fullmatch(r"custom-[a-z0-9]+\.(jpg|png|webp)", f))

@app.get("/api/theme")
def api_theme():
    return jsonify(theme=theme(), presets=[dict(id=i, name=n) for i, n in PRESETS],
                   customs=[f.rsplit(".", 1)[0] for f in _customs()])

@app.put("/api/theme")
def put_theme():
    need()
    j, t = request.get_json() or {}, theme()
    ok = {i for i, _ in PRESETS} | {f.rsplit(".", 1)[0] for f in _customs()}
    for k in ("day", "night", "fixed"):
        if j.get(k) in ok:
            t[k] = j[k]
    if j.get("mode") in ("auto", "fixed"):
        t["mode"] = j["mode"]
    t["dim"] = max(0, min(90, int(j.get("dim", t["dim"]))))
    t["blur"] = max(0, min(24, int(j.get("blur", t["blur"]))))
    if re.fullmatch(r"#[0-9a-fA-F]{6}", str(j.get("accent", ""))):
        t["accent"] = j["accent"]
    with open(THEMEF, "w") as f:
        json.dump(t, f)
    return jsonify(ok=True)

def _bgfile(name):
    if name in {i for i, _ in PRESETS}:
        return IMG, f"bg-{name}.webp"
    for f in _customs():
        if f.rsplit(".", 1)[0] == name:
            return f"{DATA}/backgrounds", f
    return None, None

@app.get("/bg/<name>")
def bg_img(name):
    if name == "current":  # dipakai Homepage (custom.css): ikuti pilihan tema + jam server
        t = theme()
        name = t["fixed"] if t["mode"] == "fixed" else (t["day"] if 6 <= int(time.strftime("%H")) < 18 else t["night"])
    d, f = _bgfile(name)
    if not d:
        abort(404)
    r = send_from_directory(d, f, max_age=3600)
    r.headers["Cache-Control"] = "public, max-age=3600"
    return r

@app.post("/api/bg")
def upload_bg():
    need()
    f = request.files.get("file")
    if not f:
        abort(400)
    b = f.read(9 * 1024 * 1024)
    ext = "jpg" if b[:3] == b"\xff\xd8\xff" else "png" if b[:8] == b"\x89PNG\r\n\x1a\n" else "webp" if b[:4] == b"RIFF" and b[8:12] == b"WEBP" else None
    if not ext:
        return jsonify(error="Format harus JPG, PNG, atau WebP"), 400
    if len(_customs()) >= 8:
        return jsonify(error="Maksimal 8 latar kustom, hapus salah satu dulu"), 400
    name = "custom-" + secrets.token_hex(4)
    with open(f"{DATA}/backgrounds/{name}.{ext}", "wb") as o:
        o.write(b)
    return jsonify(ok=True, id=name)

@app.delete("/api/bg")
def del_bg():
    need()
    n = request.args.get("id", "")
    d, f = _bgfile(n)
    if not d or d == IMG:
        abort(400)
    os.remove(f"{d}/{f}")
    t = theme()
    for k in ("day", "night", "fixed"):
        if t[k] == n:
            t[k] = "day" if k == "day" else "night"
    with open(THEMEF, "w") as fh:
        json.dump(t, fh)
    return jsonify(ok=True)

# ---------------------------------------------------------------- halaman pengaturan
SETTINGS = """
<h2>Pengaturan</h2><div id=msg></div>
<section class="glass pane"><h3>Latar belakang</h3>
  <div class=seg id=mode><button data-m=auto>Otomatis siang / malam</button><button data-m=fixed>Tetap</button></div>
  <div id=bgsel class=bgsel></div>
  <div id=bggrid class=bggrid></div>
  <p><label class=btn>+ Unggah gambar sendiri<input id=up type=file accept="image/jpeg,image/png,image/webp" hidden></label>
  <span class=sm> JPG / PNG / WebP, maks 8 MB. Resolusi 1920×1080 atau lebih besar paling bagus.</span></p>
</section>
<section class="glass pane"><h3>Tampilan</h3>
  <div class=sliders>
    <label>Peredupan latar <b id=dimv></b><input id=dim type=range min=0 max=90></label>
    <label>Blur latar <b id=blurv></b><input id=blur type=range min=0 max=24></label>
  </div>
  <div class=sw id=acc></div>
  <p><button id=savetheme class=go>Simpan tampilan</button></p>
</section>
<section class="glass pane"><h3>Akun</h3>
  <p class=sm>Masuk sebagai <b>{{user}}</b>.</p>
  <form id=pf class=f><label>Kata sandi lama<input name=old type=password autocomplete=current-password required></label>
  <label>Kata sandi baru (min. 8)<input name=new type=password autocomplete=new-password minlength=8 required></label>
  <div><button class=go>Ganti kata sandi</button></div></form>
</section>
<section class="glass pane"><h3>Pasang sebagai aplikasi</h3>
  <div id=pwa class=sm>Memeriksa…</div>
  <p class=sm>Panduan lengkap (HTTPS lewat Tailscale): <a href="/runbooks/pasang-sebagai-aplikasi" style="color:var(--a)">Pasang sebagai aplikasi</a>.</p>
</section>"""

@app.get("/settings")
def settings():
    need()
    return page("Pengaturan", render_template_string(SETTINGS, user=account()["user"] if account() else "admin"), js="settings.js")

# ---------------------------------------------------------------- PWA
@app.get("/manifest.webmanifest")
def manifest():
    m = {"name": "Homelab OS", "short_name": "Homelab", "description": "Pusat kendali homelab", "start_url": "/",
         "scope": "/", "display": "standalone", "orientation": "any", "background_color": "#070a0f", "theme_color": "#070a0f",
         "icons": [{"src": "/static/icons/icon-192.png", "sizes": "192x192", "type": "image/png"},
                   {"src": "/static/icons/icon-512.png", "sizes": "512x512", "type": "image/png"},
                   {"src": "/static/icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}],
         "shortcuts": [{"name": "Monitor", "url": "/monitor"}, {"name": "Daya", "url": "/power"}, {"name": "Catatan", "url": "/runbooks"},
                       {"name": "Kiosk", "url": "/kiosk"}]}
    r = make_response(json.dumps(m))
    r.headers["Content-Type"] = "application/manifest+json"
    return r

@app.get("/sw.js")
def sw():
    r = send_from_directory(os.path.join(os.path.dirname(__file__), "static"), "sw.js")
    r.headers["Service-Worker-Allowed"] = "/"
    r.headers["Cache-Control"] = "no-cache"
    return r

@app.get("/offline")
def offline():
    return page("Offline", '<div class="glass pane" style="text-align:center;padding:60px"><h2>Tidak ada koneksi</h2>'
                '<p class=sm>Homelab OS tidak dapat dijangkau. Pastikan Anda berada di jaringan rumah atau terhubung ke Tailscale.</p>'
                '<p><a class=btn href="/">Coba lagi</a></p></div>', nav=False)
