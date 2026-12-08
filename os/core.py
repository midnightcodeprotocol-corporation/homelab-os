"""Inti Homelab OS: konfigurasi, util berkas, login sesi, tema, dan kerangka halaman."""
import os, re, time, json, socket, hmac, ssl, threading, http.client, secrets
from urllib.parse import quote, urlparse
from flask import (Flask, request, jsonify, render_template_string, abort, make_response, redirect, session,
                   send_from_directory)
import yaml, markdown
from werkzeug.security import generate_password_hash, check_password_hash

CONF = os.environ.get("CONFIG_DIR", "/config")
DATA = os.environ.get("DATA_DIR", "/data")
IMG = os.environ.get("IMAGES_DIR", "/images")
ENVF = os.environ.get("ENV_FILE", "/env/.env")
TOKEN = os.environ.get("OS_ADMIN_TOKEN", "")
PROM = os.environ.get("PROM_URL", "").rstrip("/")
HPC = os.environ.get("HOMEPAGE_CONTAINER", "homepage")
HPURL = os.environ.get("HOMEPAGE_URL", "http://192.168.1.3:3000")
LAT, LON = os.environ.get("LAT", "-7.2575"), os.environ.get("LON", "112.7521")
for d in ("runbooks", "backups", "backgrounds", "icons"):
    os.makedirs(f"{DATA}/{d}", exist_ok=True)

app = Flask(__name__)

# ---------------------------------------------------------------- util berkas
def rd(p, d=None):
    try:
        with open(p, encoding="utf-8") as f:
            return f.read()
    except FileNotFoundError:
        return d

def ly(p, d):
    t = rd(p)
    return (yaml.safe_load(t) if t else None) or d

def dump(o):
    return yaml.safe_dump(o, allow_unicode=True, sort_keys=False, width=200)

def wr(p, t, tag):
    if os.path.exists(p):
        b = DATA + "/backups"
        with open(f"{b}/{time.strftime('%Y%m%d-%H%M%S')}__{tag}__{os.path.basename(p)}", "w", encoding="utf-8") as f:
            f.write(rd(p, ""))
        for f in sorted(os.listdir(b))[:-300]:
            os.remove(f"{b}/{f}")
    with open(p, "w", encoding="utf-8") as f:  # tulis langsung (aman untuk file bind-mount)
        f.write(t)

def parse_env():
    d = {}
    for ln in (rd(ENVF, "") or "").splitlines():
        m = re.match(r"\s*([A-Z0-9_]+)=(.*)$", ln)
        if m:
            d[m[1]] = m[2].strip().strip("\"'")
    return d

def res(s, env):
    return re.sub(r"\{\{(HOMEPAGE_VAR_[A-Z0-9_]+)\}\}", lambda m: env.get(m[1], ""), s) if isinstance(s, str) else s

# ---------------------------------------------------------------- sesi & akun
def _secret():
    p = f"{DATA}/secret.key"
    if not os.path.exists(p):
        with open(p, "w") as f:
            f.write(secrets.token_hex(32))
        os.chmod(p, 0o600)
    return rd(p).strip()

app.secret_key = _secret()
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax",
                  PERMANENT_SESSION_LIFETIME=60 * 60 * 24 * 30, MAX_CONTENT_LENGTH=9 * 1024 * 1024)
AUTHF = f"{DATA}/auth.json"

def account():
    try:
        with open(AUTHF) as f:
            return json.load(f)
    except Exception:
        return None

def authed():
    a = account()
    if a and session.get("u") == a["user"]:
        return True
    t = request.headers.get("X-Token", "")  # untuk skrip (tools/add-service.sh)
    return bool(TOKEN) and bool(t) and hmac.compare_digest(t, TOKEN)

def need():
    if not authed():
        abort(401)

@app.before_request
def _csrf_origin_check():
    if request.method in ("POST", "PUT", "PATCH", "DELETE") and request.path.startswith("/api/"):
        origin = request.headers.get("Origin")
        if origin and urlparse(origin).netloc != request.host:
            return jsonify(error="Origin tidak diizinkan"), 403

@app.errorhandler(401)
def e401(e):
    if request.path.startswith("/api/"):
        return jsonify(error="Belum login. Silakan masuk dulu.", login="/login"), 401
    return redirect("/login?next=" + quote(request.full_path.rstrip("?")))

@app.errorhandler(400)
def e400(e):
    return jsonify(error="Permintaan tidak valid"), 400

@app.errorhandler(413)
def e413(e):
    return jsonify(error="Berkas terlalu besar (maks 8 MB)"), 413

# ---------------------------------------------------------------- tema
THEMEF = f"{DATA}/theme.json"
PRESETS = [("day", "Fajar"), ("night", "Malam berbintang"), ("senja", "Senja"), ("kabut", "Kabut pagi"),
           ("aurora", "Aurora"), ("gelap", "Gelap polos")]

def theme():
    d = {"mode": "auto", "day": "day", "night": "night", "fixed": "night", "dim": 35, "blur": 0, "accent": "#c8f560"}
    try:
        with open(THEMEF) as f:
            d.update(json.load(f))
    except Exception:
        pass
    return d

# ---------------------------------------------------------------- kerangka halaman
NAV = [("/", "Beranda"), ("/monitor", "Monitor"), ("/network", "Jaringan"), ("/power", "Daya"), ("/runbooks", "Catatan"),
       ("/admin", "Admin")]

def page(title, body, cls="", nav=True, js="", head=""):
    th = theme()
    acc = th["accent"] if re.fullmatch(r"#[0-9a-fA-F]{6}", str(th["accent"])) else "#c8f560"
    right = ('<a href="/kiosk" title="Mode layar penuh">Kiosk</a><a href="/settings">Pengaturan</a><a href="#" id=logout>Keluar</a>'
             if authed() else '<a href="/kiosk">Kiosk</a><a href="/login">Masuk</a>')
    nv = ('<nav><b class=brand><svg viewBox="0 0 24 24"><path d="M12 2 21 7v10l-9 5-9-5V7z" fill="none" stroke="currentColor" stroke-width="1.8"/>'
          '<path d="M12 8v8M8 10l4 2 4-2" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>Homelab OS</b>'
          + "".join(f'<a href="{h}">{t}</a>' for h, t in NAV) + f'<span class=r>{right}</span></nav>') if nav else ""
    scripts = "".join(f'<script src="/static/{j}"></script>' for j in js.split())
    return (f'<!doctype html><html lang=id><head><meta charset=utf-8>'
            f'<meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover">'
            f'<title>{title} · Homelab OS</title><link rel=stylesheet href="/static/os.css?v=5">'
            f'<link rel=manifest href="/manifest.webmanifest"><meta name=theme-color content="#070a0f">'
            f'<link rel=apple-touch-icon href="/static/icons/apple-touch-icon.png">'
            f'<meta name=apple-mobile-web-app-capable content=yes><meta name=mobile-web-app-capable content=yes>'
            f'<style>:root{{--a:{acc};--dim:{int(th["dim"]) / 100};--blur:{int(th["blur"])}px}}</style>{head}</head>'
            f'<body class="{cls}" data-lat="{LAT}" data-lon="{LON}" data-bgmode="{th["mode"]}" data-bgday="{th["day"]}" '
            f'data-bgnight="{th["night"]}" data-bgfixed="{th["fixed"]}" data-auth="{1 if authed() else 0}"><div id=bg></div>{nv}'
            f'<main>{body}</main><script src="/static/core.js?v=5"></script>{scripts}</body></html>')
