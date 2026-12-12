/* Admin: layanan, berkas, .env, backup (helper ada di core.js) */
let SV;

const load = {
  svc: run(async () => {
    SV = await api('/api/services');
    $('#svc').innerHTML = `<p><button id=add>+ Tambah layanan</button> <button id=sync>Sinkron widget dengan .env</button></p><div id=frm></div>
    <table><tr><th>Grup<th>Nama<th>Alamat<th>Widget<th></tr>${SV.items.map((s, i) => `<tr><td>${H(s.group)}<td>${H(s.name)}${s.planned ? ' <em>(rencana)</em>' : ''}<td class=mono>${H(s.href)}
    <td>${s.widget == 'none' ? '–' : `<button data-w=${i}>${s.widget == 'on' ? 'ON' : 'OFF'}</button>`}<td><button data-e=${i}>Edit</button> <button data-d=${i}>Hapus</button></tr>`).join('')}</table>`;
    $('#add').onclick = () => form();
    $('#sync').onclick = run(async () => { const r = await api('/api/sync', 'POST'); msg(r.changes.length ? r.changes.join(', ') : 'Widget sudah sesuai .env'); load.svc(); });
    document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => form(SV.items[b.dataset.e]));
    document.querySelectorAll('[data-w]').forEach(b => b.onclick = run(async () => { const s = SV.items[b.dataset.w]; await api('/api/widget', 'POST', { name: s.name, state: s.widget == 'on' ? 'off' : 'on' }); load.svc(); }));
    document.querySelectorAll('[data-d]').forEach(b => b.onclick = run(async () => { const s = SV.items[b.dataset.d]; if (!confirm('Hapus ' + s.name + '?')) return; await api(`/api/service?group=${encodeURIComponent(s.group)}&name=${encodeURIComponent(s.name)}`, 'DELETE'); load.svc(); }));
  }),
  files: run(async () => {
    const f = await api('/api/files');
    const opts = [...f.config.map(n => ['config', n]), ...f.data.map(n => ['data', n]), ...f.runbooks.map(n => ['runbooks', n])];
    $('#files').innerHTML = `<p><select id=sel>${opts.map(o => `<option value="${o.join('|')}">${o[0]} / ${o[1]}</option>`).join('')}</select>
    <button id=ld>Buka</button> <button id=nw>+ Runbook baru</button> <button id=rm>Hapus runbook</button></p><textarea id=ta spellcheck=false></textarea><p><button id=sv>Simpan</button></p>`;
    const cur = () => $('#sel').value.split('|');
    const open = run(async () => { const [a, n] = cur(); $('#ta').value = (await api(`/api/file?area=${a}&name=${n}`)).content; });
    $('#ld').onclick = open; $('#sel').onchange = open; open();
    $('#sv').onclick = run(async () => { const [area, name] = cur(); await api('/api/file', 'PUT', { area, name, content: $('#ta').value }); msg('Tersimpan (backup otomatis dibuat)'); });
    $('#nw').onclick = run(async () => { const n = prompt('Nama berkas (huruf kecil, angka, strip), tanpa .md'); if (!n) return; await api('/api/file', 'PUT', { area: 'runbooks', name: n + '.md', content: '# ' + n + '\n\n' }); load.files(); });
    $('#rm').onclick = run(async () => { const [a, n] = cur(); if (a != 'runbooks' || !confirm('Hapus ' + n + '?')) return; await api(`/api/file?area=runbooks&name=${n}`, 'DELETE'); load.files(); });
  }),
  env: run(async () => {
    const e = await api('/api/env');
    $('#env').innerHTML = `<p class=sm>Nilai rahasia tidak ditampilkan. Isi lalu Simpan. Setelah selesai klik <b>Terapkan</b> (Homepage dibuat ulang dan widget disinkronkan).</p>
    <table><tr><th>Key<th>Status<th>Nilai baru<th></tr>${e.map((x, i) => `<tr><td class=mono>${H(x.key)}<td>${x.set ? '<span class=ok>terisi</span>' : '<span class=bad>kosong</span>'}
    <td><input data-v=${i} type=${x.secret ? 'password' : 'text'} placeholder="${x.secret ? '••••••' : H(x.value)}" size=36><td><button data-s=${i}>Simpan</button></tr>`).join('')}</table>
    <p><button id=ap>Terapkan ke Homepage</button></p>`;
    document.querySelectorAll('[data-s]').forEach(b => b.onclick = run(async () => { const v = document.querySelector(`[data-v="${b.dataset.s}"]`).value; await api('/api/env', 'POST', { key: e[b.dataset.s].key, value: v }); msg('Tersimpan'); load.env(); }));
    $('#ap').onclick = run(async () => { await api('/api/sync', 'POST'); await api('/api/apply', 'POST'); msg('Homepage dibuat ulang'); });
  }),
  bak: run(async () => {
    const b = await api('/api/backups');
    $('#bak').innerHTML = `<table><tr><th>Berkas cadangan<th></tr>${b.map(f => `<tr><td class=mono>${H(f)}<td><button data-r="${H(f)}">Pulihkan</button></tr>`).join('')}</table>`;
    document.querySelectorAll('[data-r]').forEach(x => x.onclick = run(async () => { if (!confirm('Pulihkan ' + x.dataset.r + '?')) return; await api('/api/restore', 'POST', { file: x.dataset.r }); msg('Dipulihkan'); }));
  })
};

function form(s = {}) {
  const v = k => H(s[k] ?? '');
  $('#frm').innerHTML = `<form class=f id=f>
  <label>Grup<input name=group list=gl value="${v('group')}" required><datalist id=gl>${SV.groups.map(g => `<option>${H(g)}`).join('')}</datalist></label>
  <label>Tab (untuk grup baru)<select name=tab>${SV.tabs.map(t => `<option>${H(t)}`).join('')}</select></label>
  <label>Nama<input name=name value="${v('name')}" required></label><label>Ikon (mis. jellyfin.png / mdi-server)<input name=icon value="${v('icon')}"></label>
  <label>Alamat (href)<input name=href value="${v('href')}" required></label><label>Deskripsi<input name=description value="${v('description')}"></label>
  <label>Pemantauan<select name=kind>${['siteMonitor', 'ping', 'none'].map(k => `<option ${s.kind == k ? 'selected' : ''}>${k}`).join('')}</select></label>
  <label>Target pantau (URL / host)<input name=target value="${v('target')}"></label>
  <label><span><input type=checkbox name=planned ${s.planned ? 'checked' : ''}> Rencana / belum aktif (abu-abu)</span></label>
  <div><button>Simpan</button> <button type=button id=cx>Batal</button></div></form>`;
  $('#cx').onclick = () => $('#frm').innerHTML = '';
  $('#f').onsubmit = run(async e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); d.planned = !!d.planned;
    if (s.name) { d.orig_name = s.name; d.orig_group = s.group; }
    await api('/api/service', 'POST', d); msg('Tersimpan'); load.svc();
  });
}

document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { document.querySelectorAll('.tab').forEach(t => t.hidden = t.id != b.dataset.t); load[b.dataset.t](); });
load.svc();
