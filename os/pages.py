"""Halaman: beranda, jaringan, admin, kiosk."""
from core import *
from urllib.parse import urlparse
import app as A

HOME = """
<section class=hero>
 <div class=hl><div id=greet class=eyebrow>Selamat datang</div><div id=clock class=clk>--:--</div><div id=date class=sm></div></div>
 <div class=hr>
  <div class=ring title="Layanan yang online"><svg viewBox="0 0 120 120"><circle class=rt cx=60 cy=60 r=52 /><circle id=rg class=rf cx=60 cy=60 r=52 /></svg>
   <div class=rc><b id=rp>–</b><span>sehat</span></div></div>
  <div class=wx><div id=wx class=big>–°</div><div id=wxt class=sm>memuat cuaca…</div></div>
 </div>
</section>
<section class=kpi>
 <div><span>Online</span><b id=k_online>–</b></div><div><span>Down</span><b id=k_down>–</b></div>
 <div><span>Latensi</span><b id=k_latency>–</b><u>ms</u></div><div><span>CPU</span><b id=k_cpu>–</b><u>%</u></div><div><span>RAM</span><b id=k_ram>–</b><u>%</u></div>
</section>
<section id=hnodes class=hnodes></section>
<div class=bar><input id=q placeholder="Cari layanan…   tekan  /" autocomplete=off><span id=qc class=sm></span></div>
<p id=quote class=quote></p>
<section class="qn glass"><div class=qh><b>Catatan cepat</b><a href="/runbooks/catatan-cepat">Lihat semua →</a></div>
<div class=qr><input id=qt placeholder="Tulis catatan singkat lalu tekan Enter…" autocomplete=off maxlength=500><button id=qs class=go>Simpan</button></div>
<ul id=ql class=ql></ul><div id=qm class=sm></div></section>
{% for g,items in groups %}<section class=grp><h3>{{g}}</h3><div class=tiles>
{% for i in items %}<a class=tile href="{{i.href}}" target=_blank rel=noopener data-n="{{i.name}}" data-s="{{(i.name ~ ' ' ~ i.description)|lower}}">
<span class=ic data-icon="{{i.icon}}"></span><span class=tx><b>{{i.name}}</b><small>{{i.description}}</small></span><span class=st><i class=dot></i><em class=ms></em></span></a>{% endfor %}
</div></section>{% endfor %}"""

def groups():
    d = {}
    for g, n, c in A.flat():
        if c.get("href", "").startswith("http") and "planned=1" not in c["href"]:
            d.setdefault(g, []).append(dict(name=n, href=c["href"], description=c.get("description", ""), icon=c.get("icon", "")))
    return list(d.items())

@app.get("/")
def home():
    return page("Beranda", render_template_string(HOME, groups=groups()), js="viz.js home.js")

NET = """
<h2>Peta Jaringan</h2>
<div class="glass topo-wrap"><div id=topo class=topo>Memuat diagram…</div></div>
<p class=sm>Klik perangkat untuk membuka alamatnya. Ubah susunan di Admin → Berkas → <code>network.yaml</code> (kolom <code>parent</code> menentukan sambungan).</p>
<h3>Daftar IP &amp; port</h3>
<table><tr><th>IP<th>Port<th>Nama<th>Grup / peran<th>Catatan<th></tr>
{% for r in rows %}<tr data-n="{{r.name}}"><td class=mono>{{r.ip}}<td class=mono>{{r.port}}<td>{{r.name}}<td>{{r.group}}<td>{{r.note}}<td><i class=dot></i></tr>{% endfor %}</table>"""

@app.get("/network")
def network():
    rows = []
    for d in ly(f"{DATA}/network.yaml", []):
        if d.get("ip") and d["ip"] != "-":
            rows.append(dict(ip=d["ip"], port="", name=d["name"], group=d.get("type", ""), note=d.get("note", "")))
    for g, n, c in A.flat():
        p = urlparse(c.get("href", ""))
        if p.hostname:
            rows.append(dict(ip=p.hostname, port=p.port or "", name=n, group=g, note="rencana" if "planned=1" in c["href"] else ""))
    key = lambda r: [int(x) if x.isdigit() else 0 for x in str(r["ip"]).split(".")] + [int(r["port"] or 0)]
    return page("Jaringan", render_template_string(NET, rows=sorted(rows, key=key)), js="topo.js network.js")

@app.get("/admin")
def admin():
    need()
    shell = ('<div id=msg></div><div class=tabs><button data-t=svc>Layanan</button><button data-t=files>Berkas</button>'
             '<button data-t=env>.env</button><button data-t=bak>Backup</button></div>'
             '<section class=tab id=svc></section><section class=tab id=files hidden></section>'
             '<section class=tab id=env hidden></section><section class=tab id=bak hidden></section>')
    return page("Admin", shell, js="admin.js")

@app.get("/kiosk")
def kiosk():
    return page("Kiosk", '<div id=stage></div>', cls="kiosk", nav=False, js="viz.js topo.js kiosk.js")

@app.get("/images/<path:f>")
def images(f):
    return send_from_directory(IMG, f)
