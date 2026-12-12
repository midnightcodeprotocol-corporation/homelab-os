/* Halaman Daya: Wake-on-LAN, matikan, pengaturan node (helper ada di core.js) */
let N = [], TOKEN_OK = false, AUTH = false, EDIT = null;
const WAIT = {}; // nama -> { want:'up'|'down', until }

function state(n) {
  const w = WAIT[n.name];
  if (w) {
    if ((w.want === 'up') === n.up || Date.now() > w.until) delete WAIT[n.name];
    else return w.want === 'up' ? ['wait', 'Menyala…'] : ['wait', 'Mematikan…'];
  }
  return n.up ? ['on', 'Online'] : ['off', 'Offline'];
}

function cards() {
  $('#cards').innerHTML = N.length ? N.map((n, i) => {
    const [c, t] = state(n);
    return `<div class="pn glass"><div class=ph><b>${H(n.name)}</b><span class="pill ${c}">${t}</span></div>
    <div class=sm><span class=mono>${H(n.ip)}</span> · <span class=mono>${n.mac ? H(n.mac) : 'MAC belum diisi'}</span></div>
    <div class=pb><button class=go data-w=${i} ${n.up || !n.mac ? 'disabled' : ''}>⏻ Nyalakan (WoL)</button>
    <button class=danger data-o=${i} ${!n.up || !n.shutdown ? 'disabled' : ''}>Matikan</button></div>
    ${n.shutdown && !TOKEN_OK ? '<p class=sm style="margin:10px 0 0">Tombol Matikan butuh <b>PVE_POWER_TOKEN_ID</b> &amp; <b>PVE_POWER_TOKEN_SECRET</b> di Admin → .env.</p>' : ''}</div>`;
  }).join('') : '<p class=sm>Belum ada node. Tambahkan di Pengaturan node di bawah.</p>';

  document.querySelectorAll('[data-w]').forEach(b => b.onclick = run(async () => {
    const n = N[b.dataset.w]; await api('/api/wake', 'POST', { name: n.name });
    WAIT[n.name] = { want: 'up', until: Date.now() + 240000 }; msg('Paket Wake-on-LAN dikirim ke ' + n.name + '. Tunggu 1–3 menit.'); cards();
  }));
  document.querySelectorAll('[data-o]').forEach(b => b.onclick = run(async () => {
    const n = N[b.dataset.o];
    if (!confirm(`Matikan ${n.name}?\n\nSemua VM dan CT di dalamnya (TrueNAS, PBS, dll.) ikut dimatikan. STB tetap menyala.`)) return;
    if (prompt(`Ketik "${n.name}" untuk memastikan:`) !== n.name) return msg('Dibatalkan', 1);
    await api('/api/shutdown', 'POST', { name: n.name, confirm: n.name });
    WAIT[n.name] = { want: 'down', until: Date.now() + 300000 }; msg('Perintah matikan dikirim.'); cards();
  }));
}

function cfg() {
  const rows = EDIT.map((n, i) => `<tr><td><input data-k=name data-i=${i} value="${H(n.name)}" size=18>
  <td><input data-k=mac data-i=${i} value="${H(n.mac)}" placeholder="AA:BB:CC:DD:EE:FF" size=19 class=mono>
  <td><input data-k=ip data-i=${i} value="${H(n.ip)}" size=14><td><input data-k=broadcast data-i=${i} value="${H(n.broadcast)}" size=14>
  <td><input data-k=port data-i=${i} value="${H(n.port)}" size=5><td><input data-k=pve_node data-i=${i} value="${H(n.pve_node)}" size=8>
  <td><input type=checkbox data-k=shutdown data-i=${i} ${n.shutdown ? 'checked' : ''}><td><button data-x=${i}>Hapus</button></tr>`).join('');
  $('#cfg').innerHTML = `<table><tr><th>Nama<th>MAC address<th>IP<th>Broadcast<th>Port cek<th>Nama node PVE<th>Matikan via Proxmox<th></tr>${rows}</table>
  <p><button id=addn>+ Tambah node</button> <button id=savn class=go>Simpan pengaturan</button></p>`;
  document.querySelectorAll('[data-k]').forEach(el => el.oninput = el.onchange = () => { EDIT[el.dataset.i][el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; });
  document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { EDIT.splice(b.dataset.x, 1); cfg(); });
  $('#addn').onclick = () => { EDIT.push({ name: '', mac: '', ip: '192.168.1.', broadcast: '192.168.1.255', port: 22, pve_node: 'pve', shutdown: false }); cfg(); };
  $('#savn').onclick = run(async () => { await api('/api/nodes', 'PUT', { nodes: EDIT }); msg('Pengaturan tersimpan'); await poll(true); });
}

async function poll(reset) {
  const j = await api('/api/nodes'); N = j.nodes; TOKEN_OK = j.power_token; AUTH = j.authed;
  if (reset || !EDIT) { EDIT = N.map(({ up, ...n }) => n); cfg(); }
  cards();
}

run(() => poll(true))(); setInterval(run(() => poll(false)), 4000);
