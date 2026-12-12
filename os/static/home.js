/* Beranda: jam, cuaca, status layanan, ringkasan node, pencarian, catatan cepat */
const QUOTES = ['Langkah kecil setiap hari, perubahan besar seiring waktu.', 'Uptime adalah kebiasaan, bukan keberuntungan.',
  'Backup yang belum diuji bukan backup.', 'Sederhana dulu, rapikan kemudian.', 'Satu layanan stabil lebih baik dari sepuluh yang setengah jadi.',
  'Catat apa yang Anda ubah; Anda di masa depan akan berterima kasih.', 'Disiplin adalah jembatan antara tujuan dan pencapaian.'];
const hr = () => new Date().getHours();

if ($('#clock')) {
  const tick = () => {
    const d = new Date(), h = hr();
    $('#clock').textContent = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    $('#date').textContent = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    $('#greet').textContent = h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
  };
  tick(); setInterval(tick, 1000);
  $('#quote').textContent = QUOTES[Math.floor(Date.now() / 864e5) % QUOTES.length];
  const wmo = c => c == 0 ? 'Cerah' : c < 4 ? 'Berawan' : c < 50 ? 'Berkabut' : c < 70 ? 'Hujan' : c < 85 ? 'Hujan lebat' : 'Badai petir';
  const wx = () => fetch(`https://api.open-meteo.com/v1/forecast?latitude=${document.body.dataset.lat}&longitude=${document.body.dataset.lon}&current=temperature_2m,weather_code&timezone=auto`)
    .then(r => r.json()).then(j => { $('#wx').textContent = Math.round(j.current.temperature_2m) + '°'; $('#wxt').textContent = wmo(j.current.weather_code) + ' · Surabaya'; })
    .catch(() => { $('#wxt').textContent = 'cuaca tidak tersedia'; });
  wx(); setInterval(wx, 600000);
}

async function refresh() {
  try {
    const s = await (await fetch('/api/status')).json();
    $$('.tile[data-n],tr[data-n]').forEach(e => {
      const v = s[e.dataset.n]; if (!v) return;
      e.querySelector('.dot').className = 'dot ' + (v.up ? 'up' : 'down');
      const ms = e.querySelector('.ms'); if (ms) ms.textContent = v.up ? v.ms + ' ms' : 'down';
      e.title = v.up ? v.ms + ' ms' : 'tidak merespons';
    });
    if ($('#k_online')) {
      const k = await (await fetch('/api/kpi')).json();
      for (const x of ['online', 'down', 'latency', 'cpu', 'ram']) $('#k_' + x).textContent = k[x];
      const p = k.total ? Math.round(k.online / k.total * 100) : 0;
      $('#rp').textContent = p + '%'; $('#rg').style.strokeDashoffset = 326.7 * (1 - p / 100); $('.ring').classList.toggle('warn', p < 90);
    }
  } catch (e) { }
}
async function nodesNow() {
  const box = $('#hnodes'); if (!box) return;
  try {
    const j = await (await fetch('/api/monitor/nodes')).json();
    box.innerHTML = j.nodes.map(n => { const d = n.now || {}, on = d.online;
      return `<a class="hn glass" href="/monitor"><div class=hh><b>${H(n.name)}</b><span class="pill ${on ? 'on' : on === false ? 'off' : 'wait'}">${on ? 'online' : on === false ? 'offline' : '…'}</span></div>
      ${on ? `<div class=hg>${gauge(d.cpu, 'CPU', '%', '')}${gauge(d.mem, 'RAM', '%', '')}${d.temp != null ? gauge(d.temp, 'Suhu', '°', '', [65, 80]) : gauge(d.disk, 'Disk', '%', '', [80, 92])}</div>
      <div class=hs><span>↓ ${fmtB(d.rx)}</span><span>↑ ${fmtB(d.tx)}</span><span>${fmtUp(d.uptime)}</span></div>` : `<p class=sm style="margin:10px 0 0">${H(d.error || 'Belum ada data')}</p>`}</a>`; }).join('');
  } catch (e) { }
}
async function widgetsNow() {
  if (!$$('.tile[data-n]').length) return;
  try {
    const w = await (await fetch('/api/widgets')).json();
    $$('.tile[data-n]').forEach(el => {
      const info = w[el.dataset.n];
      let box = el.querySelector('.wmetrics');
      if (!info || info.status !== 'ok' || !info.metrics || !info.metrics.length) {
        if (box) box.remove();
        return;
      }
      if (!box) {
        box = document.createElement('div');
        box.className = 'wmetrics';
        el.querySelector('.tx')?.appendChild(box);
      }
      box.innerHTML = info.metrics.map(m => `<span class="wm"><em>${H(m.label)}</em><b>${H(m.value)}</b></span>`).join('');
    });
  } catch (e) { }
}
refresh(); setInterval(refresh, 30000); nodesNow(); setInterval(nodesNow, 10000); widgetsNow(); setInterval(widgetsNow, 30000);

// pencarian cepat: tekan "/" lalu ketik
if ($('#q')) {
  const filt = () => {
    const q = $('#q').value.trim().toLowerCase(); let n = 0;
    $$('.tile').forEach(t => { const ok = !q || (t.dataset.s || '').includes(q); t.style.display = ok ? '' : 'none'; n += ok; });
    $$('.grp').forEach(g => g.style.display = [...g.querySelectorAll('.tile')].some(t => t.style.display !== 'none') ? '' : 'none');
    $('#qc').textContent = q ? n + ' hasil' : '';
  };
  addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); $('#q').focus(); } if (e.key === 'Escape') { $('#q').value = ''; $('#q').blur(); filt(); } });
  $('#q').addEventListener('input', filt);
  $('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { const t = $$('.tile').find(t => t.style.display !== 'none'); if (t) open(t.href, '_blank'); } });
}

// catatan cepat
if ($('#qt')) {
  const ld = async () => { try { const j = await (await fetch('/api/quicknotes')).json(); $('#ql').innerHTML = j.notes.map(n => `<li>${H(n)}</li>`).join('') || '<li class=sm>Belum ada catatan cepat.</li>'; } catch (e) { } };
  const sv = run(async () => {
    const t = $('#qt').value.trim(); if (!t) return;
    await api('/api/quicknote', 'POST', { text: t }); $('#qt').value = ''; $('#qm').textContent = 'Tersimpan ✓'; ld();
  });
  $('#qs').onclick = sv; $('#qt').addEventListener('keydown', e => { if (e.key === 'Enter') sv(); }); ld();
}
