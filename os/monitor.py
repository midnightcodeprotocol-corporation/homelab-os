"""Pemantauan node: STB (lokal), Proxmox (API), dan node lain via Prometheus node_exporter."""
from core import *
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote as q
from urllib.request import urlopen
import glob, ipaddress

MONF = f"{DATA}/monitor.yaml"
HISTF = f"{DATA}/metrics.json"
STEP = 10            # detik antar sampel
KEEP = 8640          # 24 jam
HIST, LATEST, _lock = {}, {}, threading.Lock()
_prev = {}

# ---------------------------------------------------------------- sumber data
def sample_local(n):
    with open("/proc/stat") as f:
        v = list(map(int, f.readline().split()[1:]))
    idle, tot, now = v[3] + v[4], sum(v), time.time()
    pv = _prev.get(("cpu", n["id"]))
    _prev[("cpu", n["id"])] = (idle, tot)
    cpu = None if not pv or tot == pv[1] else max(0, min(100, 100 * (1 - (idle - pv[0]) / (tot - pv[1]))))
    mi = {}
    for l in open("/proc/meminfo"):
        k, _, rest = l.partition(":")
        mi[k] = int(rest.split()[0]) * 1024
    mt, ma = mi["MemTotal"], mi.get("MemAvailable", mi["MemFree"])
    temp = None
    for z in glob.glob("/sys/class/thermal/thermal_zone*/temp"):
        try:
            t = int(open(z).read()) / 1000
            if 0 < t < 150:
                temp = max(temp or 0, t)
        except Exception:
            pass
    rx = tx = 0
    for l in list(open("/proc/net/dev"))[2:]:
        name, _, rest = l.partition(":")
        name = name.strip()
        if name == "lo" or re.match(r"(veth|docker|br-|virbr|tap|fw)", name):
            continue
        c = rest.split()
        rx, tx = rx + int(c[0]), tx + int(c[8])
    pn = _prev.get(("net", n["id"]))
    _prev[("net", n["id"])] = (rx, tx, now)
    rrx = rtx = None
    if pn and now > pn[2]:
        rrx, rtx = max(0, (rx - pn[0]) / (now - pn[2])), max(0, (tx - pn[1]) / (now - pn[2]))
    st = os.statvfs(DATA)
    dt, du = st.f_blocks * st.f_frsize, (st.f_blocks - st.f_bfree) * st.f_frsize
    up = float(open("/proc/uptime").read().split()[0])
    return dict(cpu=cpu, mem=100 * (1 - ma / mt), mem_used=mt - ma, mem_total=mt, temp=temp, rx=rrx, tx=rtx,
                disk=100 * du / dt if dt else None, disk_used=du, disk_total=dt, uptime=up, load=os.getloadavg()[0])

def pve_get(host, path):
    e = parse_env()
    tid = e.get("PVE_MON_TOKEN_ID") or e.get("HOMEPAGE_VAR_PVE_USER")
    sec = e.get("PVE_MON_TOKEN_SECRET") or e.get("HOMEPAGE_VAR_PVE_SECRET")
    if not (tid and sec):
        raise RuntimeError("Token Proxmox belum diisi (HOMEPAGE_VAR_PVE_USER / HOMEPAGE_VAR_PVE_SECRET di .env)")
    c = http.client.HTTPSConnection(host, 8006, timeout=6, context=ssl._create_unverified_context())
    c.request("GET", "/api2/json" + path, headers={"Authorization": f"PVEAPIToken={tid}={sec}"})
    r = c.getresponse()
    b = r.read()
    if r.status >= 300:
        raise RuntimeError(f"Proxmox {r.status}: {b[:100].decode(errors='ignore')}")
    return json.loads(b)["data"]

def prom_val(expr):
    try:
        r = json.load(urlopen(f"{PROM}/api/v1/query?query={q(expr)}", timeout=4))["data"]["result"]
        return float(r[0]["value"][1]) if r else None
    except Exception:
        return None

def sample_prom(inst, n=None):
    s = f'instance=~"{re.escape(inst)}(:.*)?"'
    nd = 'device!~"lo|veth.*|docker.*|br-.*|fw.*|tap.*"'
    mt = prom_val(f"node_memory_MemTotal_bytes{{{s}}}")
    ma = prom_val(f"node_memory_MemAvailable_bytes{{{s}}}")
    ds = prom_val(f'node_filesystem_size_bytes{{{s},mountpoint="/"}}')
    da = prom_val(f'node_filesystem_avail_bytes{{{s},mountpoint="/"}}')
    temp = prom_val(f"max(node_hwmon_temp_celsius{{{s}}})")
    if temp is None:
        temp = prom_val(f"max(node_thermal_zone_temp{{{s}}})")
    return dict(cpu=prom_val(f'100-avg(rate(node_cpu_seconds_total{{mode="idle",{s}}}[2m]))*100'),
                mem=100 * (1 - ma / mt) if mt and ma is not None else None, mem_used=(mt - ma) if mt and ma is not None else None, mem_total=mt,
                temp=temp, rx=prom_val(f"sum(rate(node_network_receive_bytes_total{{{s},{nd}}}[2m]))"),
                tx=prom_val(f"sum(rate(node_network_transmit_bytes_total{{{s},{nd}}}[2m]))"),
                disk=100 * (1 - da / ds) if ds and da is not None else None, disk_used=(ds - da) if ds and da is not None else None, disk_total=ds,
                uptime=prom_val(f"time()-node_boot_time_seconds{{{s}}}"), load=prom_val(f"node_load1{{{s}}}"))

def sample_pve(n):
    host, node = n["host"], n.get("node") or "pve"
    s = pve_get(host, f"/nodes/{node}/status")
    rx = tx = None
    try:
        rr = [x for x in pve_get(host, f"/nodes/{node}/rrddata?timeframe=hour&cf=AVERAGE") if x.get("netin") is not None]
        if rr:
            rx, tx = rr[-1]["netin"], rr[-1]["netout"]
    except Exception:
        pass
    d = dict(cpu=100 * s["cpu"], mem=100 * s["memory"]["used"] / s["memory"]["total"], mem_used=s["memory"]["used"], mem_total=s["memory"]["total"],
             temp=None, rx=rx, tx=tx, disk=100 * s["rootfs"]["used"] / s["rootfs"]["total"], disk_used=s["rootfs"]["used"],
             disk_total=s["rootfs"]["total"], uptime=s.get("uptime"), load=float(s["loadavg"][0]) if s.get("loadavg") else None)
    if n.get("prom") and PROM:  # suhu (dan fallback) lewat node_exporter bila diisi
        p = sample_prom(n["prom"])
        d["temp"] = p["temp"]
        for k in d:
            if d[k] is None and p.get(k) is not None:
                d[k] = p[k]
    return d

def guests_pve(n):
    host, node, out = n["host"], n.get("node") or "pve", []
    for kind, label in (("qemu", "VM"), ("lxc", "CT")):
        try:
            for g in pve_get(host, f"/nodes/{node}/{kind}"):
                out.append(dict(vmid=g["vmid"], name=g.get("name", str(g["vmid"])), type=label, status=g.get("status"),
                                cpu=round(100 * g.get("cpu", 0), 1), mem=round(100 * g.get("mem", 0) / g["maxmem"], 1) if g.get("maxmem") else 0,
                                maxmem=g.get("maxmem", 0)))
        except Exception:
            pass
    return sorted(out, key=lambda x: x["vmid"])

# ---------------------------------------------------------------- konfigurasi
DEFAULT_NODES = [
    {"id": "stb", "name": "STB (Armbian)", "type": "local"},
    {"id": "pve", "name": "Proxmox (M710q)", "type": "proxmox", "host": "192.168.1.10", "node": "pve", "prom": ""},
]

def nodes_cfg():
    n = ly(MONF, None)
    return n if isinstance(n, list) and n else DEFAULT_NODES

def _sample_node(n):
    t = n.get("type")
    if t == "local":
        return sample_local(n)
    if t == "proxmox":
        return sample_pve(n)
    if t == "prometheus":
        if not PROM:
            raise RuntimeError("PROM_URL belum diisi di .env")
        return sample_prom(n["host"])
    raise RuntimeError("tipe node tidak dikenal")

_last_guest = {}

def tick():
    cfg = nodes_cfg()
    now = time.time()

    def work(n):
        try:
            d = _sample_node(n)
            d["online"], d["error"] = True, ""
        except Exception as e:
            d = {"online": False, "error": str(e)[:160]}
        if n.get("type") == "proxmox" and d.get("online") and now - _last_guest.get(n["id"], 0) > 30:
            _last_guest[n["id"]] = now
            d["guests"] = guests_pve(n)
        return n, d
    with ThreadPoolExecutor(6) as ex:
        results = list(ex.map(work, cfg))
    with _lock:
        for n, d in results:
            old = LATEST.get(n["id"], {})
            if "guests" not in d and old.get("guests"):
                d["guests"] = old["guests"]
            LATEST[n["id"]] = d
            if d.get("online"):
                HIST.setdefault(n["id"], deque(maxlen=KEEP)).append(
                    [int(now), d.get("cpu"), d.get("mem"), d.get("temp"), d.get("rx"), d.get("tx"), d.get("disk")])

def _save():
    with _lock:
        data = {k: list(v) for k, v in HIST.items()}
    with open(HISTF, "w") as f:
        json.dump(data, f)

def _load():
    try:
        for k, v in json.load(open(HISTF)).items():
            HIST[k] = deque(v, maxlen=KEEP)
    except Exception:
        pass

def _loop():
    _load()
    last_save = time.time()
    while True:
        t0 = time.time()
        try:
            tick()
        except Exception:
            pass
        if time.time() - last_save > 600:
            try:
                _save()
            except Exception:
                pass
            last_save = time.time()
        time.sleep(max(1, STEP - (time.time() - t0)))

threading.Thread(target=_loop, daemon=True).start()

# ---------------------------------------------------------------- API
@app.get("/api/monitor/nodes")
def api_nodes_mon():
    cfg = nodes_cfg()
    with _lock:
        out = [dict(n, now=LATEST.get(n["id"], {"online": None})) for n in cfg]
    return jsonify(nodes=out)

@app.get("/api/monitor/history")
def api_hist():
    nid, rng = request.args.get("id", ""), min(86400, max(300, int(request.args.get("range", 3600))))
    with _lock:
        pts = [p for p in HIST.get(nid, []) if p[0] >= time.time() - rng]
    if len(pts) > 240:  # rata-rata per bucket agar ringan
        k = len(pts) / 240
        out = []
        for i in range(240):
            b = pts[int(i * k):int((i + 1) * k)]
            if not b:
                continue
            row = [b[-1][0]]
            for c in range(1, 7):
                v = [x[c] for x in b if x[c] is not None]
                row.append(sum(v) / len(v) if v else None)
            out.append(row)
        pts = out
    return jsonify(points=pts)

@app.put("/api/monitor/config")
def put_mon():
    need()
    out = []
    for n in (request.get_json() or {}).get("nodes", []):
        t, name = n.get("type"), str(n.get("name", "")).strip()
        nid = re.sub(r"[^a-z0-9]+", "-", str(n.get("id") or name).lower()).strip("-")
        if not name or not nid or t not in ("local", "proxmox", "prometheus"):
            return jsonify(error="Nama dan tipe node wajib diisi"), 400
        item = {"id": nid, "name": name, "type": t}
        if t in ("proxmox", "prometheus"):
            h = str(n.get("host", "")).strip()
            try:
                ipaddress.ip_address(h)
            except ValueError:
                return jsonify(error=f"IP node '{name}' tidak valid"), 400
            item["host"] = h
        if t == "proxmox":
            item["node"] = str(n.get("node") or "pve").strip()
            item["prom"] = str(n.get("prom") or "").strip()
        out.append(item)
    if sum(1 for n in out if n["type"] == "local") > 1:
        return jsonify(error="Hanya satu node bertipe 'lokal' (mesin yang menjalankan panel ini)"), 400
    wr(MONF, dump(out), "data")
    return jsonify(ok=True)

MON = """
<h2>Monitor</h2>
<div class=seg id=rng><button data-r=3600>1 jam</button><button data-r=21600>6 jam</button><button data-r=86400>24 jam</button></div>
<div id=nodes></div>
<h3>Pengaturan node</h3>
<div id=mcfg class=glass style="padding:18px;border-radius:22px"></div>
<p class=sm>Node lain? Pilih tipe <b>Prometheus</b> (pasang <code>prometheus-node-exporter</code> di mesin itu lalu tambahkan ke Prometheus Anda) atau <b>Proxmox</b> untuk host Proxmox lain. Lihat catatan <a href="/runbooks/pantau-node-baru" style="color:var(--a)">Menambah node pantau</a>.</p>"""

@app.get("/monitor")
def monitor_page():
    return page("Monitor", MON, js="viz.js monitor.js")
