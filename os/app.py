"""Homelab OS: layanan, berkas, status, daya. Modul lain: accounts, icons, monitor, topo, notes, pages."""
from core import *
import ipaddress
from urllib.parse import urlencode, urlparse
from urllib.request import urlopen
from urllib.error import HTTPError
from concurrent.futures import ThreadPoolExecutor

# ---------------------------------------------------------------- env
@app.get("/api/env")
def env_list():
    e = parse_env()
    for k in ("PVE_POWER_TOKEN_ID", "PVE_POWER_TOKEN_SECRET"):
        e.setdefault(k, "")
    return jsonify([dict(key=k, set=bool(v), secret=bool(re.search(r"KEY|PASS|SECRET|TOKEN", k)),
                         value="" if re.search(r"KEY|PASS|SECRET|TOKEN", k) else v) for k, v in e.items()])

@app.post("/api/env")
def env_set():
    need()
    j = request.get_json()
    k, v = j["key"], str(j["value"])
    if not re.fullmatch(r"[A-Z0-9_]+", k) or "\n" in v:
        abort(400)
    lines, done = (rd(ENVF, "") or "").splitlines(), False
    for i, ln in enumerate(lines):
        if re.match(rf"\s*{k}=", ln):
            lines[i], done = f"{k}={v}", True
    if not done:
        lines.append(f"{k}={v}")
    wr(ENVF, "\n".join(lines) + "\n", "env")
    return jsonify(ok=True)

class UConn(http.client.HTTPConnection):
    def __init__(self, path):
        super().__init__("localhost")
        self.p = path
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX)
        self.sock.connect(self.p)

def dapi(m, path, body=None):
    c = UConn("/var/run/docker.sock")
    c.request(m, path, json.dumps(body) if body is not None else None, {"Content-Type": "application/json"})
    r = c.getresponse()
    d = r.read()
    if r.status >= 300:
        raise RuntimeError(f"{m} {path} -> {r.status} {d[:160].decode(errors='ignore')}")
    return json.loads(d) if d and "json" in (r.getheader("Content-Type") or "") else None

@app.post("/api/apply")
def apply_env():
    """Segarkan cache widget Homelab OS (dan recreate container Homepage bila ada)."""
    need()
    collect_widgets(flat(True), parse_env(), force=True)
    if not os.path.exists("/var/run/docker.sock"):
        return jsonify(ok=True, mode="standalone")
    try:
        i = dapi("GET", f"/containers/{HPC}/json")
        cfg, env = i["Config"], {k: v for k, v in parse_env().items() if k.startswith("HOMEPAGE_")}
        cfg["Env"] = [e for e in cfg["Env"] if e.split("=", 1)[0] not in env] + [f"{k}={v}" for k, v in env.items()]
        cfg["HostConfig"] = i["HostConfig"]
        dapi("POST", f"/containers/create?name={HPC}-new", cfg)
        dapi("POST", f"/containers/{HPC}/stop?t=5")
        dapi("DELETE", f"/containers/{HPC}")
        dapi("POST", f"/containers/{HPC}-new/rename?name={HPC}")
        dapi("POST", f"/containers/{HPC}/start")
        return jsonify(ok=True, mode="homepage")
    except Exception:
        return jsonify(ok=True, mode="standalone")

# ---------------------------------------------------------------- services
def sv():
    return ly(f"{CONF}/services.yaml", [])

def stash():
    return ly(f"{DATA}/widget-stash.yaml", {})

def save_sv(l):
    wr(f"{CONF}/services.yaml", "# Dikelola Homelab OS (/admin). Komentar tidak dipertahankan.\n" + dump(l), "config")

def save_st(d):
    wr(f"{DATA}/widget-stash.yaml", dump(d), "stash")

def flat(resolve=True):
    e = parse_env() if resolve else {}
    out = []
    for g in sv():
        gn = next(iter(g))
        for it in g[gn] or []:
            n = next(iter(it))
            c = dict(it[n])
            if resolve:
                for k in ("href", "siteMonitor", "ping"):
                    if k in c:
                        c[k] = res(c[k], e)
            out.append((gn, n, c))
    return out

def view(g, n, c, st):
    kind = "siteMonitor" if "siteMonitor" in c else "ping" if "ping" in c else "none"
    return dict(group=g, name=n, icon=c.get("icon", ""), href=re.sub(r"[?&]planned=1", "", c.get("href", "")),
                description=c.get("description", ""), kind=kind, target=str(c.get(kind, "")) if kind != "none" else "",
                planned="planned=1" in c.get("href", ""),
                widget="on" if "widget" in c else "off" if n in st else "none")

@app.get("/api/services")
def services():
    st = stash()
    lay = ly(f"{CONF}/settings.yaml", {}).get("layout", {})
    tabs = list(dict.fromkeys(v.get("tab") for v in lay.values() if v.get("tab")))
    return jsonify(items=[view(g, n, c, st) for g, n, c in flat(False)], groups=[next(iter(g)) for g in sv()], tabs=tabs)

@app.post("/api/service")
def upsert():
    need()
    j, l = request.get_json(), sv()
    og, on, cur = j.get("orig_group"), j.get("orig_name"), {}
    if on:
        for g in l:
            if og in g:
                g[og] = g[og] or []
                for it in list(g[og]):
                    if on in it:
                        cur = it[on]
                        g[og].remove(it)
    c = dict(cur)
    c["icon"], c["description"] = j.get("icon", ""), j.get("description", "")
    href = j["href"]
    if j.get("planned"):
        href += ("&" if "?" in href else "?") + "planned=1"
    c["href"] = href
    c.pop("siteMonitor", None)
    c.pop("ping", None)
    if j.get("kind") in ("siteMonitor", "ping") and j.get("target"):
        c[j["kind"]] = j["target"]
    grp = next((g for g in l if j["group"] in g), None)
    if not grp:
        grp = {j["group"]: []}
        l.append(grp)
    grp[j["group"]] = grp[j["group"]] or []
    grp[j["group"]].append({j["name"]: c})
    if on and on != j["name"]:
        s = stash()
        if on in s:
            s[j["name"]] = s.pop(on)
            save_st(s)
    save_sv(l)
    s = ly(f"{CONF}/settings.yaml", {})
    lay = s.setdefault("layout", {})
    if j["group"] not in lay:
        lay[j["group"]] = {"tab": j.get("tab") or next(iter(lay.values()), {}).get("tab", "Beranda"), "style": "row", "columns": 4}
        wr(f"{CONF}/settings.yaml", dump(s), "config")
    return jsonify(ok=True)

@app.delete("/api/service")
def delete_service():
    need()
    g, n, l = request.args["group"], request.args["name"], sv()
    for grp in l:
        if g in grp:
            grp[g] = [i for i in (grp[g] or []) if n not in i]
    save_sv(l)
    s = stash()
    if s.pop(n, None) is not None:
        save_st(s)
    return jsonify(ok=True)

def set_widget(name, state):
    l, s, ch = sv(), stash(), False
    for g in l:
        for it in g[next(iter(g))] or []:
            if name in it:
                c = it[name]
                if state == "off" and "widget" in c:
                    s[name], ch = c.pop("widget"), True
                elif state == "on" and name in s and "widget" not in c:
                    c["widget"], ch = s.pop(name), True
    if ch:
        save_sv(l)
        save_st(s)
    return ch

@app.post("/api/widget")
def widget():
    need()
    j = request.get_json()
    return jsonify(changed=set_widget(j["name"], j["state"]))

def do_sync():
    env, changes = parse_env(), []
    for _, n, c in flat(False):
        w = c.get("widget") or stash().get(n)
        if not w:
            continue
        refs = set(re.findall(r"HOMEPAGE_VAR_[A-Z0-9_]+", json.dumps(w)))
        ready = all(env.get(r) for r in refs)
        if set_widget(n, "on" if ready else "off"):
            changes.append(f"{n}: {'ON' if ready else 'OFF'}")
    return changes

@app.post("/api/sync")
def sync():
    need()
    return jsonify(changes=do_sync())

def _boot():
    try:
        do_sync()
    except Exception:
        pass
threading.Timer(4, _boot).start()

# ---------------------------------------------------------------- files / backups
EDIT = {"services.yaml", "settings.yaml", "widgets.yaml", "bookmarks.yaml", "docker.yaml", "proxmox.yaml", "custom.css", "custom.js"}

def fpath(area, name):
    if area == "config" and name in EDIT:
        return f"{CONF}/{name}"
    if area == "runbooks" and re.fullmatch(r"[a-z0-9-]+\.md", name or ""):
        return f"{DATA}/runbooks/{name}"
    if area == "data" and name in ("network.yaml", "nodes.yaml"):
        return f"{DATA}/{name}"
    abort(400)

@app.get("/api/files")
def files():
    return jsonify(config=sorted(EDIT), runbooks=sorted(os.listdir(DATA + "/runbooks")), data=["network.yaml", "nodes.yaml"])

@app.get("/api/file")
def getfile():
    return jsonify(content=rd(fpath(request.args.get("area"), request.args.get("name")), ""))

@app.put("/api/file")
def putfile():
    need()
    j = request.get_json()
    p, t = fpath(j["area"], j["name"]), j["content"]
    if p.endswith(".yaml"):
        try:
            yaml.safe_load(t)
        except yaml.YAMLError as e:
            return jsonify(error=f"YAML tidak valid: {e}"), 400
    wr(p, t, j["area"])
    return jsonify(ok=True)

@app.delete("/api/file")
def delfile():
    need()
    if request.args.get("area") != "runbooks":
        abort(400)
    p = fpath("runbooks", request.args.get("name"))
    if os.path.exists(p):
        wr(p, rd(p, ""), "runbooks")  # simpan cadangan sebelum dihapus
        os.remove(p)
    return jsonify(ok=True)

@app.get("/api/backups")
def backups():
    return jsonify(sorted(os.listdir(DATA + "/backups"), reverse=True)[:100])

@app.post("/api/restore")
def restore():
    need()
    f = os.path.basename(request.get_json()["file"])
    _, tag, name = f.split("__", 2)
    dst = {"env": ENVF, "stash": f"{DATA}/widget-stash.yaml"}.get(tag) or fpath(tag, name)
    wr(dst, rd(f"{DATA}/backups/{f}", ""), tag)
    return jsonify(ok=True)

# ---------------------------------------------------------------- status & KPI
_cache = {"t": 0, "d": {}}

def probe(n, c):
    t0, h = time.time(), c.get("href", "")
    try:
        u = c.get("siteMonitor")
        if u and u.startswith("http"):
            try:
                urlopen(u, timeout=3, context=ssl._create_unverified_context())
            except HTTPError as e:
                if e.code >= 500:
                    raise
        else:
            p = urlparse(h)
            socket.create_connection((c.get("ping") or p.hostname, p.port or (443 if p.scheme == "https" else 80)), 3).close()
        return True, int((time.time() - t0) * 1000)
    except Exception:
        return False, None

def status():
    if time.time() - _cache["t"] < 25:
        return _cache["d"]
    items = [(n, c) for _, n, c in flat() if c.get("href", "").startswith("http") and "planned=1" not in c["href"]]
    with ThreadPoolExecutor(24) as ex:
        r = list(ex.map(lambda x: probe(*x), items))
    _cache.update(t=time.time(), d={n: {"up": u, "ms": ms} for (n, _), (u, ms) in zip(items, r)})
    return _cache["d"]

def prom(q):
    try:
        v = json.load(urlopen(f"{PROM}/api/v1/query?query={quote(q)}", timeout=3))["data"]["result"][0]["value"][1]
        return round(float(v))
    except Exception:
        return "—"

@app.get("/api/status")
def api_status():
    return jsonify(status())

@app.get("/api/kpi")
def kpi():
    s = status()
    up = sum(v["up"] for v in s.values())
    ms = [v["ms"] for v in s.values() if v["ms"] is not None]
    cpu = ram = "—"
    try:
        import monitor as M
        with M._lock:
            cands = [(n, M.LATEST.get(n["id"], {})) for n in M.nodes_cfg()]
        cands = [d for n, d in sorted(cands, key=lambda x: x[0]["type"] == "local") if d.get("online")]  # utamakan node non-lokal (Proxmox)
        if cands and cands[0].get("cpu") is not None:
            cpu, ram = round(cands[0]["cpu"]), round(cands[0]["mem"])
    except Exception:
        pass
    return jsonify(online=up, down=len(s) - up, total=len(s), latency=round(sum(ms) / len(ms)) if ms else "—", cpu=cpu, ram=ram)

# ---------------------------------------------------------------- daya / Wake-on-LAN
import ipaddress
from urllib.parse import urlencode
MAC_RE = re.compile(r"^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$")
NODES = f"{DATA}/nodes.yaml"

def nodes():
    n = ly(NODES, [])
    return n if isinstance(n, list) else []

def find_node(name):
    n = next((x for x in nodes() if x.get("name") == name), None)
    if not n:
        abort(404)
    return n

def ok4(x):
    try:
        ipaddress.IPv4Address(str(x))
        return True
    except ValueError:
        return False

def node_up(n):
    try:
        socket.create_connection((n["ip"], int(n.get("port") or 8006)), 1.5).close()
        return True
    except Exception:
        return False

def magic(n):
    b = bytes.fromhex(re.sub(r"[:-]", "", n["mac"]))
    pkt = b"\xff" * 6 + b * 16
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    try:
        for dst in {n.get("broadcast") or "255.255.255.255", "255.255.255.255"}:
            for p in (9, 7):
                s.sendto(pkt, (dst, p))
    finally:
        s.close()

@app.get("/api/nodes")
def api_nodes():
    l = nodes()
    with ThreadPoolExecutor(8) as ex:
        up = list(ex.map(node_up, l))
    e = parse_env()
    return jsonify(nodes=[dict(n, up=u) for n, u in zip(l, up)],
                   power_token=bool(e.get("PVE_POWER_TOKEN_ID") and e.get("PVE_POWER_TOKEN_SECRET")), authed=authed())

@app.put("/api/nodes")
def put_nodes():
    need()
    out = []
    for n in request.get_json()["nodes"]:
        name = str(n.get("name", "")).strip()
        mac = str(n.get("mac", "")).strip().upper().replace("-", ":")
        bc = str(n.get("broadcast") or "").strip()
        if not name:
            return jsonify(error="Nama node wajib diisi"), 400
        if mac and not MAC_RE.match(mac):
            return jsonify(error=f"MAC '{mac}' tidak valid (contoh: AA:BB:CC:DD:EE:FF)"), 400
        if not ok4(n.get("ip", "")) or (bc and not ok4(bc)):
            return jsonify(error=f"IP/broadcast node '{name}' tidak valid"), 400
        out.append(dict(name=name, mac=mac, ip=str(n["ip"]).strip(), broadcast=bc or "255.255.255.255",
                        port=int(n.get("port") or 8006), shutdown="proxmox" if n.get("shutdown") else "",
                        pve_node=str(n.get("pve_node") or "pve").strip()))
    wr(NODES, dump(out), "data")
    return jsonify(ok=True)

@app.post("/api/wake")
def wake():
    need()
    n = find_node(request.get_json()["name"])
    if not n.get("mac"):
        return jsonify(error="MAC belum diisi, isi di bagian Pengaturan node"), 400
    magic(n)
    return jsonify(ok=True)

@app.post("/api/shutdown")
def shutdown():
    need()
    j = request.get_json()
    n = find_node(j["name"])
    if n.get("shutdown") != "proxmox":
        return jsonify(error="Matikan lewat Proxmox belum diaktifkan untuk node ini"), 400
    if j.get("confirm") != n["name"]:
        abort(400)
    e = parse_env()
    tid, sec = e.get("PVE_POWER_TOKEN_ID"), e.get("PVE_POWER_TOKEN_SECRET")
    if not (tid and sec):
        return jsonify(error="Isi PVE_POWER_TOKEN_ID dan PVE_POWER_TOKEN_SECRET di Admin > .env"), 400
    try:
        c = http.client.HTTPSConnection(n["ip"], 8006, timeout=10, context=ssl._create_unverified_context())
        c.request("POST", f"/api2/json/nodes/{n.get('pve_node') or 'pve'}/status", urlencode({"command": "shutdown"}),
                  {"Authorization": f"PVEAPIToken={tid}={sec}", "Content-Type": "application/x-www-form-urlencoded"})
        r = c.getresponse()
        d = r.read()
        if r.status >= 300:
            return jsonify(error=f"Proxmox menjawab {r.status}: {d[:140].decode(errors='ignore')}"), 502
    except Exception as ex:
        return jsonify(error=f"Tidak bisa menghubungi Proxmox: {ex}"), 502
    return jsonify(ok=True)

POWER = """
<h2>Daya &amp; Wake-on-LAN</h2>
<section id=cards class=pgrid></section>
<h3>Pengaturan node</h3>
<div id=cfg></div>
<p class=sm>Belum bisa dibangunkan? Ikuti panduan <a href="/runbooks/wol-mini-pc" style="color:var(--a)">Wake-on-LAN mini PC</a> (BIOS + Proxmox).</p>"""

@app.get("/power")
def power():
    return page("Daya", POWER, js="power.js")


from widgets import collect_widgets

@app.get("/api/health")
def api_health():
    return jsonify(ok=True)

@app.get("/api/widgets")
def api_widgets():
    force = request.args.get("force") == "1"
    return jsonify(collect_widgets(flat(True), parse_env(), force=force))

# halaman-halaman ada di pages.py, notes.py, dst.
import accounts, icons, monitor, topo, notes, pages  # noqa: E402,F401
