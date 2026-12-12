/* Pengaturan: latar belakang, tampilan, akun, pasang aplikasi */
const ACC = ['#c8f560', '#7ee2b8', '#7cc4ff', '#ff8a3d', '#ff9bd2', '#b69cff'];
let T, PRE = [], CUS = [];
const dset = () => Object.assign(document.body.dataset, { bgmode: T.mode, bgday: T.day, bgnight: T.night, bgfixed: T.fixed });
function live() { dset(); applyBg(); const r = document.documentElement.style; r.setProperty('--dim', T.dim / 100); r.setProperty('--blur', T.blur + 'px'); r.setProperty('--a', T.accent); }
async function load() { const j = await api('/api/theme'); T = j.theme; PRE = j.presets; CUS = j.customs; draw(); live(); }
function draw() {
  $$('#mode button').forEach(b => b.classList.toggle('on', b.dataset.m === T.mode));
  const opts = [...PRE.map(p => [p.id, p.name]), ...CUS.map((c, i) => [c, 'Kustom ' + (i + 1)])];
  const sel = (k, label) => `<label>${label}<select data-k=${k}>${opts.map(([v, n]) => `<option value=${v} ${v === T[k] ? 'selected' : ''}>${H(n)}`).join('')}</select></label>`;
  $('#bgsel').innerHTML = T.mode === 'auto' ? sel('day', 'Siang (06.00–18.00)') + sel('night', 'Malam') : sel('fixed', 'Latar');
  $$('#bgsel select').forEach(s => s.onchange = () => { T[s.dataset.k] = s.value; live(); draw(); });
  $('#bggrid').innerHTML = opts.map(([v, n]) => { const on = T.mode === 'fixed' ? T.fixed === v : (T.day === v || T.night === v);
    return `<div class="bgc ${on ? 'on' : ''}" data-id="${v}" style="background-image:url(/bg/${v})"><span>${H(n)}</span>${v.startsWith('custom') ? `<button class=x data-del="${v}" title="Hapus">✕</button>` : ''}
    ${T.mode === 'auto' ? `<div class=ab><button data-a=day data-id="${v}" class="${T.day === v ? 'on' : ''}">☀ Siang</button><button data-a=night data-id="${v}" class="${T.night === v ? 'on' : ''}">☾ Malam</button></div>` : ''}</div>`; }).join('');
  $$('#bggrid .bgc').forEach(c => c.onclick = e => { if (e.target.closest('[data-a],[data-del]')) return; if (T.mode === 'fixed') { T.fixed = c.dataset.id; live(); draw(); } });
  $$('#bggrid [data-a]').forEach(b => b.onclick = () => { T[b.dataset.a] = b.dataset.id; live(); draw(); });
  $$('#bggrid [data-del]').forEach(b => b.onclick = run(async e => { if (!confirm('Hapus latar ini?')) return; await api('/api/bg?id=' + b.dataset.del, 'DELETE'); await load(); }));
  $('#dim').value = T.dim; $('#blur').value = T.blur; $('#dimv').textContent = T.dim + '%'; $('#blurv').textContent = T.blur + ' px';
  $('#acc').innerHTML = ACC.map(c => `<button data-c="${c}" class="${c === T.accent ? 'on' : ''}" style="background:${c}" title="${c}"></button>`).join('') + `<label class=cpk>Warna lain <input type=color id=cpk value="${T.accent}"></label>`;
  $$('#acc [data-c]').forEach(b => b.onclick = () => { T.accent = b.dataset.c; live(); draw(); }); $('#cpk').oninput = e => { T.accent = e.target.value; live(); };
}
$$('#mode button').forEach(b => b.onclick = () => { T.mode = b.dataset.m; live(); draw(); });
$('#dim').oninput = e => { T.dim = +e.target.value; live(); $('#dimv').textContent = T.dim + '%'; };
$('#blur').oninput = e => { T.blur = +e.target.value; live(); $('#blurv').textContent = T.blur + ' px'; };
$('#savetheme').onclick = run(async () => { await api('/api/theme', 'PUT', T); toast('Tampilan tersimpan'); });
$('#up').onchange = run(async e => { const f = e.target.files[0]; if (!f) return; const fd = new FormData(); fd.append('file', f); await api('/api/bg', 'POST', fd); toast('Gambar diunggah'); await load(); e.target.value = ''; });
$('#pf').onsubmit = run(async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); await api('/api/password', 'POST', d); toast('Kata sandi diganti'); e.target.reset(); });
(function pwa() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#pwa').innerHTML = standalone ? 'Sudah berjalan sebagai aplikasi ✓' : isSecureContext ? '<button id=inst class=go>Pasang aplikasi</button> <span class=sm>Bila tombol tidak bereaksi, gunakan menu browser: "Instal aplikasi" / "Tambahkan ke layar utama".</span>'
    : 'Halaman ini dibuka lewat <b>HTTP</b>, jadi Chrome/Edge belum menawarkan pemasangan penuh. Buka lewat alamat <b>HTTPS</b> (mis. Tailscale). Di iPhone/iPad tetap bisa: Bagikan → <i>Tambahkan ke Layar Utama</i>.';
  if ($('#inst')) $('#inst').onclick = () => deferredInstall ? deferredInstall.prompt() : toast('Gunakan menu browser: Instal aplikasi / Tambahkan ke layar utama');
})();
run(load)();
