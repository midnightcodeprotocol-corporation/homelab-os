/* Halaman Monitor: gauge + grafik per node, daftar VM/CT, pengaturan node */
let RANGE = +(localStorage.getItem('mon_range') || 3600), NODES = [], EDIT = null;
const C = { cpu: '#c8f560', mem: '#7ee2b8', temp: '#ff8a3d', rx: '#7cc4ff', tx: '#ff9bd2' };

function skeleton(n) {
  return `<section class="node glass" id="n-${n.id}"><div class=nh><div><h3>${H(n.name)}</h3><small class=sm>${n.type === 'local' ? 'mesin panel ini' : n.type === 'proxmox' ? 'Proxmox · ' + H(n.host) : 'node_exporter · ' + H(n.host)}</small></div><span class=pill></span></div>
  <div class=err hidden></div><div class=gauges></div>
  <div class=charts><div class=cbox><h4>CPU</h4><div class=ch id="c-${n.id}-cpu"></div></div><div class=cbox><h4>RAM</h4><div class=ch id="c-${n.id}-mem"></div></div>
  <div class=cbox><h4>Suhu</h4><div class=ch id="c-${n.id}-temp"></div></div><div class=cbox><h4>Jaringan</h4><div class=ch id="c-${n.id}-net"></div></div></div><div class=guests></div></section>`;
}
function fill(n, d) {
  const s = $('#n-' + n.id); if (!s) return; const on = d.online, p = $('.pill', s);
  p.className = 'pill ' + (on ? 'on' : on === false ? 'off' : 'wait'); p.textContent = on ? 'online' : on === false ? 'offline' : 'memuat';
  const er = $('.err', s); er.hidden = on !== false; er.textContent = d.error || '';
  $('.gauges', s).innerHTML = on ? gauge(d.cpu, 'CPU', '%', d.load != null ? 'load ' + (+d.load).toFixed(2) : '') + gauge(d.mem, 'RAM', '%', fmtSize(d.mem_used) + ' / ' + fmtSize(d.mem_total)) +
    (d.temp != null ? gauge(d.temp, 'Suhu', '°C', '', [65, 80]) : '') + gauge(d.disk, 'Disk', '%', fmtSize(d.disk_used) + ' / ' + fmtSize(d.disk_total), [80, 92]) +
    `<div class=gnet><span>↓ <b>${fmtB(d.rx)}</b></span><span>↑ <b>${fmtB(d.tx)}</b></span><span>aktif <b>${fmtUp(d.uptime)}</b></span></div>` : '';
  const g = $('.guests', s);
  g.innerHTML = d.guests && d.guests.length ? `<h4>VM &amp; CT (${d.guests.filter(x => x.status === 'running').length}/${d.guests.length} berjalan)</h4><div class=gl>` + d.guests.map(x =>
    `<div class="gi ${x.status === 'running' ? '' : 'off'}"><i class="dot ${x.status === 'running' ? 'up' : ''}"></i><b>${H(x.name)}</b><small>${x.type} ${x.vmid}</small>
     <div class=mini><span style="width:${Math.min(100, x.cpu)}%"></span></div><em>CPU ${x.cpu}%</em><div class="mini m2"><span style="width:${Math.min(100, x.mem)}%"></span></div><em>RAM ${x.mem}%</em></div>`).join('') + '</div>' : '';
}
async function hist(n) {
  try {
    const h = (await (await fetch(`/api/monitor/history?id=${n.id}&range=${RANGE}`)).json()).points, col = i => h.map(p => [p[0], p[i]]);
    chart($(`#c-${n.id}-cpu`), [{ name: 'CPU', color: C.cpu, data: col(1) }], { min: 0, max: 100, unit: '%' });
    chart($(`#c-${n.id}-mem`), [{ name: 'RAM', color: C.mem, data: col(2) }], { min: 0, max: 100, unit: '%' });
    if (h.some(p => p[3] != null)) chart($(`#c-${n.id}-temp`), [{ name: 'Suhu', color: C.temp, data: col(3) }], { min: 20, unit: '°' });
    else $(`#c-${n.id}-temp`).innerHTML = `<div class=nodata>Suhu tidak tersedia${n.type === 'proxmox' ? '<br><small>isi "node_exporter" di pengaturan</small>' : ''}</div>`;
    chart($(`#c-${n.id}-net`), [{ name: '↓', color: C.rx, data: col(4) }, { name: '↑', color: C.tx, data: col(5) }], { min: 0, fmt: v => fmtB(v).replace('/s', '') });
  } catch (e) { }
}
async function tick(full) {
  const j = await (await fetch('/api/monitor/nodes')).json(); NODES = j.nodes;
  if (full || !$('#nodes').children.length) $('#nodes').innerHTML = NODES.map(skeleton).join('');
  NODES.forEach(n => fill(n, n.now || {})); NODES.forEach(hist);
}
function cfgUI() {
  if (!EDIT) EDIT = NODES.map(({ now, ...n }) => n);
  const row = (n, i) => `<tr><td><input data-k=name data-i=${i} value="${H(n.name)}" size=16><td><select data-k=type data-i=${i}>${['local', 'proxmox', 'prometheus'].map(t => `<option value=${t} ${n.type === t ? 'selected' : ''}>${{ local: 'Lokal (mesin ini)', proxmox: 'Proxmox', prometheus: 'Prometheus' }[t]}`).join('')}</select>
  <td><input data-k=host data-i=${i} value="${H(n.host || '')}" size=14 placeholder="192.168.1.x" ${n.type === 'local' ? 'disabled' : ''}>
  <td><input data-k=node data-i=${i} value="${H(n.node || '')}" size=8 placeholder="pve" ${n.type !== 'proxmox' ? 'disabled' : ''}>
  <td><input data-k=prom data-i=${i} value="${H(n.prom || '')}" size=14 placeholder="IP node_exporter" ${n.type !== 'proxmox' ? 'disabled' : ''}><td><button data-x=${i}>Hapus</button></tr>`;
  $('#mcfg').innerHTML = `<div style="overflow-x:auto"><table><tr><th>Nama<th>Tipe<th>IP<th>Nama node PVE<th>Suhu via node_exporter (opsional)<th></tr>${EDIT.map(row).join('')}</table></div>
  <p><button id=addn>+ Tambah node</button> <button id=savn class=go>Simpan</button></p>`;
  $$('#mcfg [data-k]').forEach(el => el.onchange = () => { EDIT[el.dataset.i][el.dataset.k] = el.value; if (el.dataset.k === 'type') cfgUI(); });
  $$('#mcfg [data-x]').forEach(b => b.onclick = () => { EDIT.splice(b.dataset.x, 1); cfgUI(); });
  $('#addn').onclick = () => { EDIT.push({ name: '', type: 'prometheus', host: '' }); cfgUI(); };
  $('#savn').onclick = run(async () => { await api('/api/monitor/config', 'PUT', { nodes: EDIT }); toast('Tersimpan'); EDIT = null; await tick(true); cfgUI(); });
}
$$('#rng button').forEach(b => { b.classList.toggle('on', +b.dataset.r === RANGE); b.onclick = () => { RANGE = +b.dataset.r; localStorage.setItem('mon_range', RANGE); $$('#rng button').forEach(x => x.classList.toggle('on', x === b)); NODES.forEach(hist); }; });
tick(true).then(cfgUI); setInterval(() => tick(false), 10000);
addEventListener('resize', () => { clearTimeout(window._rz); window._rz = setTimeout(() => NODES.forEach(hist), 250); });
