"""Data diagram topologi jaringan (dari os-data/network.yaml + layanan)."""
from core import *
import ipaddress
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse
import app as A

def _tcp(ip, port):
    try:
        socket.create_connection((ip, int(port)), 1.2).close()
        return True
    except Exception:
        return False

def _private(h):
    try:
        return ipaddress.ip_address(h).is_private
    except ValueError:
        return False

@app.get("/api/topology")
def topology():
    devs = ly(f"{DATA}/network.yaml", [])
    st = A.status()
    ipup, svc = {}, {}
    for g, n, c in A.flat():
        h = urlparse(c.get("href", "")).hostname
        if not h or not _private(h) or "planned=1" in c.get("href", ""):
            continue
        svc.setdefault(h, []).append(n)
        if n in st:
            ipup[h] = ipup.get(h, False) or st[n]["up"]
    known = {str(d.get("ip")) for d in devs if d.get("ip")}

    def one(d):
        ip = str(d.get("ip") or "")
        up = ipup.get(ip)
        if up is None and d.get("port") and ip and _private(ip):
            up = _tcp(ip, d["port"])
        nm = d.get("name", "?")
        return dict(id=d.get("id") or re.sub(r"[^a-z0-9]+", "-", nm.lower()).strip("-"), name=nm, ip=ip if ip != "-" else "",
                    type=d.get("type", "server"), parent=d.get("parent"), planned=bool(d.get("planned")), note=d.get("note", ""),
                    guests=bool(d.get("guests")), up=up, services=svc.get(ip, []))
    with ThreadPoolExecutor(8) as ex:
        out = list(ex.map(one, devs))
    key = lambda ip: [int(x) for x in ip.split(".")]
    guests = [dict(ip=ip, name=names[0], names=names, up=ipup.get(ip)) for ip, names in sorted(svc.items(), key=lambda x: key(x[0])) if ip not in known]
    return jsonify(devices=out, guests=guests)
