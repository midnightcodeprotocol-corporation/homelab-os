"""Catatan & runbook: API dan halaman (daftar + editor dalam satu layar)."""
from core import *
import unicodedata

RB = f"{DATA}/runbooks"
META = re.compile(r"^\s*(kategori|tags?)\s*:\s*(.+)$", re.I)

def _slug(t):
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")[:60] or "catatan"

def _path(slug):
    if not re.fullmatch(r"[a-z0-9-]+", slug or ""):
        abort(400)
    return f"{RB}/{slug}.md"

def meta(slug):
    p = _path(slug)
    t = rd(p, "") or ""
    lines = t.splitlines()
    title = next((l.lstrip("# ").strip() for l in lines if l.startswith("#")), slug)
    tags = []
    for l in lines[:8]:
        m = META.match(l)
        if m:
            tags = [x.strip() for x in m[2].split(",") if x.strip()]
    snip = next((l.strip() for l in lines if l.strip() and not l.startswith("#") and not META.match(l)), "")
    tasks = len(re.findall(r"^\s*[-*+]\s+\[[ xX]\]", t, flags=re.M))
    done = len(re.findall(r"^\s*[-*+]\s+\[[xX]\]", t, flags=re.M))
    return dict(slug=slug, title=title, tags=tags, snip=re.sub(r"[*_`#>\[\]]", "", snip)[:120], mt=int(os.path.getmtime(p)), tasks=tasks, done=done)

@app.get("/api/notes")
def api_notes():
    ns = [meta(f[:-3]) for f in os.listdir(RB) if f.endswith(".md")]
    return jsonify(notes=sorted(ns, key=lambda n: -n["mt"]))

@app.get("/api/note")
def api_note():
    s = request.args.get("slug", "")
    t = rd(_path(s))
    if t is None:
        abort(404)
    return jsonify(slug=s, content=t, meta=meta(s))

@app.post("/api/note")
def api_note_new():
    need()
    c = (request.get_json() or {}).get("content", "")
    if not c.strip():
        abort(400)
    title = next((l.lstrip("# ").strip() for l in c.splitlines() if l.startswith("#")), "catatan")
    base = _slug(title)
    s, i = base, 2
    while os.path.exists(_path(s)):
        s, i = f"{base}-{i}", i + 1
    wr(_path(s), c, "runbooks")
    return jsonify(ok=True, slug=s)

@app.put("/api/note")
def api_note_save():
    need()
    j = request.get_json() or {}
    p = _path(j.get("slug", ""))
    if not os.path.exists(p):
        abort(404)
    wr(p, j.get("content", ""), "runbooks")
    return jsonify(ok=True, meta=meta(j["slug"]))

@app.delete("/api/note")
def api_note_del():
    need()
    p = _path(request.args.get("slug", ""))
    if os.path.exists(p):
        wr(p, rd(p, ""), "runbooks")  # cadangan sebelum dihapus
        os.remove(p)
    return jsonify(ok=True)

@app.post("/api/preview")
def preview():
    return jsonify(html=markdown.markdown((request.get_json() or {}).get("text", ""), extensions=["fenced_code", "tables", "sane_lists"]))

@app.post("/api/task")
def task():
    need()
    j = request.get_json() or {}
    p = _path(str(j.get("name", "")).removesuffix(".md"))
    i = [0]
    def f(m):
        k, i[0] = i[0], i[0] + 1
        return m[1] + ("[x]" if j["checked"] else "[ ]") if k == j["index"] else m[0]
    wr(p, re.sub(r"^(\s*[-*+]\s+)\[[ xX]\]", f, rd(p, ""), flags=re.M), "runbooks")
    return jsonify(ok=True)

@app.get("/api/quicknotes")
def quicknotes():
    t = rd(f"{RB}/catatan-cepat.md", "") or ""
    ls = [l[2:].strip() for l in t.splitlines() if l.startswith("- ") and not l.startswith("- [")]
    return jsonify(notes=ls[-5:][::-1])

@app.post("/api/quicknote")
def quicknote():
    need()
    tx = " ".join(str((request.get_json() or {}).get("text", "")).split())[:500]
    if not tx:
        abort(400)
    p = f"{RB}/catatan-cepat.md"
    cur = rd(p)
    if cur is None:
        cur = "# Catatan Cepat\nKategori: Catatan\n\nCatatan singkat dari layar utama (terbaru di bagian bawah).\n\n"
    wr(p, cur.rstrip("\n") + f"\n- {time.strftime('%Y-%m-%d %H:%M')} — {tx}\n", "runbooks")
    return jsonify(ok=True)

NOTES = """
<div id=notes class=nt data-open="{{slug}}">
 <aside class=nside id=nside>
  <div class=nsh><input id=nq placeholder="Cari catatan…" autocomplete=off><button id=nnew class=go title="Catatan baru">+ Baru</button></div>
  <div id=ntags class=chips></div>
  <div id=nlist class=nlist></div>
 </aside>
 <section class=nmain id=nmain><div class=nempty><h2>Catatan &amp; Runbook</h2><p class=sm>Pilih catatan di kiri, atau buat yang baru.</p></div></section>
</div>"""

@app.get("/runbooks")
def runbooks():
    return page("Catatan", render_template_string(NOTES, slug=""), cls="notes-page", js="notes.js")

@app.get("/runbooks/new")
def runbook_new():
    return page("Catatan baru", render_template_string(NOTES, slug="__new__"), cls="notes-page", js="notes.js")

@app.get("/runbooks/<slug>")
def runbook(slug):
    if rd(_path(slug)) is None:
        abort(404)
    return page("Catatan", render_template_string(NOTES, slug=slug), cls="notes-page", js="notes.js")
