/* Grafik garis SVG, indikator lingkar, dan format angka (tanpa pustaka luar) */
function fmtB(n) { if (n == null) return '—'; const u = ['B/s', 'KB/s', 'MB/s', 'GB/s']; let i = 0; while (n >= 1024 && i < 3) { n /= 1024; i++; } return (n >= 100 ? n.toFixed(0) : n.toFixed(1)) + ' ' + u[i]; }
function fmtSize(n) { if (n == null) return '—'; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return n.toFixed(i > 2 ? 1 : 0) + ' ' + u[i]; }
function fmtUp(s) { if (s == null) return '—'; const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d}h ${h}j` : h ? `${h}j ${m}m` : `${m}m`; }
const pad2 = n => String(n).padStart(2, '0'), hhmm = t => { const d = new Date(t * 1000); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };

function gauge(v, label, unit, sub, warn = [70, 90], scale = 100) {
  const p = v == null ? 0 : Math.max(0, Math.min(100, v / scale * 100)), c = 2 * Math.PI * 34;
  const col = v == null ? '#64748b' : p >= warn[1] ? 'var(--o)' : p >= warn[0] ? '#ffd24a' : 'var(--a)';
  return `<div class=gauge><svg viewBox="0 0 80 80"><circle class=gt cx=40 cy=40 r=34 /><circle class=gf cx=40 cy=40 r=34 stroke="${col}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - p / 100)).toFixed(1)}"/></svg>
  <div class=gv><b>${v == null ? '—' : Math.round(v)}</b><u>${unit}</u></div><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
}

/* series: [{name,color,data:[[t,v],...]}]  opt: {min,max,unit,fmt,title} */
function chart(el, series, o = {}) {
  const w = el.clientWidth || 420, h = el.clientHeight || 190, pl = 44, pr = 12, pt = 10, pb = 22;
  const all = series.flatMap(s => s.data.filter(p => p[1] != null)); const fmt = o.fmt || (v => Math.round(v) + (o.unit || ''));
  if (!all.length) { el.innerHTML = '<div class=nodata>Belum ada data</div>'; return; }
  const t0 = Math.min(...all.map(p => p[0])), t1 = Math.max(...all.map(p => p[0])) || t0 + 1;
  let lo = o.min ?? 0, hi = o.max ?? Math.max(...all.map(p => p[1])) * 1.15; if (hi <= lo) hi = lo + 1;
  const X = t => pl + (t - t0) / Math.max(1, t1 - t0) * (w - pl - pr), Y = v => pt + (1 - (v - lo) / (hi - lo)) * (h - pt - pb);
  let g = ''; for (let i = 0; i <= 3; i++) { const v = lo + (hi - lo) * i / 3, y = Y(v); g += `<line x1=${pl} x2=${w - pr} y1=${y} y2=${y} class=grid /><text x=${pl - 6} y=${y + 3.5} class=ax text-anchor=end>${fmt(v)}</text>`; }
  for (let i = 0; i <= 3; i++) { const t = t0 + (t1 - t0) * i / 3; g += `<text x=${X(t)} y=${h - 6} class=ax text-anchor=${i == 0 ? 'start' : i == 3 ? 'end' : 'middle'}>${hhmm(t)}</text>`; }
  let paths = '', defs = '';
  series.forEach((s, k) => {
    let d = '', area = '', open = false, first = 0, last = 0;
    s.data.forEach(p => { if (p[1] == null) { open = false; return; } const x = X(p[0]).toFixed(1), y = Y(Math.max(lo, Math.min(hi, p[1]))).toFixed(1); d += (open ? 'L' : 'M') + x + ' ' + y; if (!open) first = x; last = x; open = true; });
    if (series.length === 1 && d) { area = d + `L${last} ${h - pb}L${first} ${h - pb}Z`; defs += `<linearGradient id=gr${el.id || 'x'}${k} x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="${s.color}" stop-opacity=.35 /><stop offset=1 stop-color="${s.color}" stop-opacity=0 /></linearGradient>`; paths += `<path d="${area}" fill="url(#gr${el.id || 'x'}${k})" />`; }
    paths += `<path d="${d}" fill=none stroke="${s.color}" stroke-width=2 stroke-linejoin=round stroke-linecap=round />`;
  });
  el.innerHTML = `<svg width=${w} height=${h}><defs>${defs}</defs>${g}${paths}<line id=cl x1=0 x2=0 y1=${pt} y2=${h - pb} class=cur hidden /><rect x=${pl} y=${pt} width=${w - pl - pr} height=${h - pt - pb} fill=transparent /></svg><div class=tip hidden></div>`;
  const svg = el.firstChild, tip = $('.tip', el), cl = $('#cl', el);
  svg.onmousemove = svg.ontouchmove = ev => {
    const r = svg.getBoundingClientRect(), cx = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left; if (cx < pl || cx > w - pr) return;
    const t = t0 + (cx - pl) / (w - pl - pr) * (t1 - t0); const rows = series.map(s => { let b = null; s.data.forEach(p => { if (p[1] != null && (b == null || Math.abs(p[0] - t) < Math.abs(b[0] - t))) b = p; }); return b && `<i style="background:${s.color}"></i>${H(s.name)} <b>${fmt(b[1])}</b>`; }).filter(Boolean);
    cl.removeAttribute('hidden'); cl.setAttribute('x1', cx); cl.setAttribute('x2', cx); tip.hidden = false; tip.innerHTML = `<small>${hhmm(t)}</small>` + rows.join('<br>'); tip.style.left = Math.min(cx + 12, w - 150) + 'px';
  };
  svg.onmouseleave = () => { cl.setAttribute('hidden', ''); tip.hidden = true; };
}
