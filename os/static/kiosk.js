/* Mode Kiosk: layar tampilan penuh (4 adegan bergilir, tanpa scroll) */
const SCENES = ['Ringkasan', 'Monitoring', 'Jaringan', 'Operasional'], DUR = 22000;
let cur = 0, paused = false, timer, DATA = { svc: [], status: {}, kpi: {}, nodes: [], topo: null, notes: [], power: [] };
const st = $('#stage'), cc = { cpu: '#c8f560', mem: '#7ee2b8', temp: '#ff8a3d', rx: '#7cc4ff', tx: '#ff9bd2' };
st.innerHTML = `<header class=kh><div class=kb><svg viewBox="0 0 24 24"><path d="M12 2 21 7v10l-9 5-9-5V7z" fill=none stroke=currentColor stroke-width=1.8 /><path d="M12 8v8M8 10l4 2 4-2" stroke=currentColor stroke-width=1.6 fill=none /></svg><b>Homelab OS</b><span id=kt></span></div>
  <div class=kr><span id=kclock></span><span id=kdots class=kdots>${SCENES.map((s, i) => `<i data-i=${i}></i>`).join('')}</span></div></header>
  <div class=kscenes>${SCENES.map((s, i) => `<section class=scene id=s${i}></section>`).join('')}</div><div id=kprog></div>`;
const wmo = c => c == 0 ? 'Cerah' : c < 4 ? 'Berawan' : c < 50 ? 'Berkabut' : c < 70 ? 'Hujan' : c < 85 ? 'Hujan lebat' : 'Badai';
let WX = '';
const wxf = () => fetch(`https://api.open-meteo.com/v1/forecast?latitude=${document.body.dataset.lat}&longitude=${document.body.dataset.lon}&current=temperature_2m,weather_code&timezone=auto`).then(r => r.json()).then(j => WX = { t: Math.round(j.current.temperature_2m), d: wmo(j.current.weather_code) }).catch(() => { });
wxf(); setInterval(wxf, 600000);

function clock() { const d = new Date(); $('#kclock').textContent = pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
clock(); setInterval(clock, 1000);

const nodeG = n => { const d = n.now || {}; return `<div class=kn><div class=knh><b>${H(n.name)}</b><span class="pill ${d.online ? 'on' : 'off'}">${d.online ? 'online' : 'offline'}</span></div>` +
  (d.online ? `<div class=kg>${gauge(d.cpu, 'CPU', '%', '')}${gauge(d.mem, 'RAM', '%', '')}${d.temp != null ? gauge(d.temp, 'Suhu', '°', '', [65, 80]) : gauge(d.disk, 'Disk', '%', '', [80, 92])}</div><div class=kns><span>↓ ${fmtB(d.rx)}</span><span>↑ ${fmtB(d.tx)}</span><span>${fmtUp(d.uptime)}</span></div>` : `<p class=sm>${H(d.error || '')}</p>`) + '</div>'; };

function s0() {
  const k = DATA.kpi, t = new Date(), up = DATA.svc.filter(x => !x.planned && DATA.status[x.name]);
  const groups = {}; up.forEach(x => (groups[x.group] = groups[x.group] || []).push(x));
  const pct = k.total ? Math.round(k.online / k.total * 100) : 0;
  $('#s0').innerHTML = `<div class=col1><div class="glass kp clockp"><div class=eyebrow>${t.getHours() < 11 ? 'Selamat pagi' : t.getHours() < 15 ? 'Selamat siang' : t.getHours() < 18 ? 'Selamat sore' : 'Selamat malam'}</div>
    <div class=bigclk>${pad2(t.getHours())}:${pad2(t.getMinutes())}</div><div class=sm>${t.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
    <div class=kwx>${WX ? `<b>${WX.t}°</b><span>${WX.d} · Surabaya</span>` : ''}</div></div>
    <div class="glass kp"><h4>Node</h4>${DATA.nodes.map(nodeG).join('')}</div></div>
   <div class=col2><div class=kkpi><div class="glass"><span>Sehat</span><b>${pct}<u>%</u></b></div><div class="glass"><span>Online</span><b>${k.online ?? '–'}</b></div><div class="glass"><span>Down</span><b class=o>${k.down ?? '–'}</b></div><div class="glass"><span>Latensi</span><b>${k.latency ?? '–'}<u>ms</u></b></div></div>
    <div class="glass kp wall"><h4>Layanan</h4><div class=wallg>${Object.entries(groups).map(([g, l]) => `<div class=wg><h5>${H(g)}</h5><div class=wc>${l.map(x => { const v = DATA.status[x.name]; return `<span class="wchip ${v.up ? '' : 'dn'}" data-n="${H(x.name)}"><i class="dot ${v.up ? 'up' : 'down'}"></i>${H(x.name)}</span>`; }).join('')}</div></div>`).join('')}</div></div></div>`;
}
async function s1() {
  const el = $('#s1'); if (!el.dataset.b || el.dataset.n != DATA.nodes.length) { el.dataset.b = 1; el.dataset.n = DATA.nodes.length;
    el.innerHTML = DATA.nodes.map(n => `<div class="glass krow"><div class=krh>${nodeG(n)}</div><div class=krc>${['cpu', 'mem', 'temp', 'net'].map(m => `<div class=cbox><h4>${{ cpu: 'CPU', mem: 'RAM', temp: 'Suhu', net: 'Jaringan' }[m]}</h4><div class=ch id="k-${n.id}-${m}"></div></div>`).join('')}</div></div>`).join(''); }
  else DATA.nodes.forEach(n => { const r = $(`#k-${n.id}-cpu`)?.closest('.krow'); if (r) $('.krh', r).innerHTML = nodeG(n); });
  for (const n of DATA.nodes) { try {
    const h = (await (await fetch(`/api/monitor/history?id=${n.id}&range=3600`)).json()).points, col = i => h.map(p => [p[0], p[i]]);
    chart($(`#k-${n.id}-cpu`), [{ name: 'CPU', color: cc.cpu, data: col(1) }], { min: 0, max: 100, unit: '%' }); chart($(`#k-${n.id}-mem`), [{ name: 'RAM', color: cc.mem, data: col(2) }], { min: 0, max: 100, unit: '%' });
    if (h.some(p => p[3] != null)) chart($(`#k-${n.id}-temp`), [{ name: 'Suhu', color: cc.temp, data: col(3) }], { min: 20, unit: '°' }); else $(`#k-${n.id}-temp`).innerHTML = '<div class=nodata>Suhu tidak tersedia</div>';
    chart($(`#k-${n.id}-net`), [{ name: '↓', color: cc.rx, data: col(4) }, { name: '↑', color: cc.tx, data: col(5) }], { min: 0, fmt: v => fmtB(v).replace('/s', '') }); } catch (e) { } }
}
function s2() { const el = $('#s2'); if (!el.firstChild) el.innerHTML = '<div class="glass ktopo"><div id=kt2 class=topo></div></div>'; if (DATA.topo) drawTopo($('#kt2'), DATA.topo, { fit: true }); }
function s3() {
  const down = DATA.svc.filter(x => !x.planned && DATA.status[x.name] && !DATA.status[x.name].up);
  $('#s3').innerHTML = `<div class="glass kp"><h4>Perlu perhatian</h4>${down.length ? `<ul class=kl>${down.map(x => `<li><i class="dot down"></i><b>${H(x.name)}</b><small>${H(x.group)}</small></li>`).join('')}</ul>` : '<div class=allok><b>✓</b><span>Semua layanan berjalan normal</span></div>'}</div>
   <div class="glass kp"><h4>Daya</h4><ul class=kl>${DATA.power.map(n => `<li><i class="dot ${n.up ? 'up' : 'down'}"></i><b>${H(n.name)}</b><small>${n.up ? 'menyala' : 'mati'} · ${H(n.ip)}</small></li>`).join('') || '<li class=sm>Belum ada node daya</li>'}</ul>
   <h4 style="margin-top:1.2em">VM &amp; CT</h4><ul class=kl>${DATA.nodes.flatMap(n => (n.now && n.now.guests) || []).slice(0, 14).map(g => `<li><i class="dot ${g.status === 'running' ? 'up' : ''}"></i><b>${H(g.name)}</b><small>${g.type} ${g.vmid} · CPU ${g.cpu}%</small></li>`).join('') || '<li class=sm>—</li>'}</ul></div>
   <div class="glass kp"><h4>Catatan cepat</h4><ul class="kl notes">${DATA.notes.map(n => `<li>${H(n)}</li>`).join('') || '<li class=sm>Belum ada catatan.</li>'}</ul></div>`;
}
const draw = [s0, s1, s2, s3];
async function load(all) {
  const g = async u => (await fetch(u)).json();
  try {
    const [sv, s, k, n, no, pw] = await Promise.all([g('/api/services'), g('/api/status'), g('/api/kpi'), g('/api/monitor/nodes'), g('/api/quicknotes'), g('/api/nodes')]);
    DATA.svc = sv.items; DATA.status = s; DATA.kpi = k; DATA.nodes = n.nodes; DATA.notes = no.notes; DATA.power = pw.nodes;
    if (all || cur === 2) DATA.topo = await g('/api/topology');
  } catch (e) { }
  draw[cur]();
}
function show(i) {
  cur = (i + SCENES.length) % SCENES.length; $$('.scene').forEach((s, k) => s.classList.toggle('on', k === cur)); $$('#kdots i').forEach((d, k) => d.classList.toggle('on', k === cur));
  $('#kt').textContent = '· ' + SCENES[cur]; const p = $('#kprog'); p.style.animation = 'none'; void p.offsetWidth; p.style.animation = paused ? 'none' : `kfill ${DUR}ms linear`;
  load(true); clearTimeout(timer); if (!paused) timer = setTimeout(() => show(cur + 1), DUR);
}
$$('#kdots i').forEach(d => d.onclick = () => show(+d.dataset.i));
addEventListener('keydown', e => { if (e.key === 'ArrowRight') show(cur + 1); else if (e.key === 'ArrowLeft') show(cur - 1); else if (e.key === ' ') { paused = !paused; show(cur); e.preventDefault(); } else if (/^[1-4]$/.test(e.key)) show(+e.key - 1); else if (e.key === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); else if (e.key === 'Escape' && !document.fullscreenElement) location.href = '/'; });
let sx = 0; addEventListener('touchstart', e => sx = e.touches[0].clientX); addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 60) show(cur + (d < 0 ? 1 : -1)); });
let idle; addEventListener('mousemove', () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 3000); });
addEventListener('dblclick', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
addEventListener('resize', () => { clearTimeout(window._rz); window._rz = setTimeout(() => draw[cur](), 250); });
setInterval(() => load(false), 10000); show(0); setTimeout(() => location.reload(), 36e5);
