(async function () {
  const draw = async () => { try { drawTopo($('#topo'), await (await fetch('/api/topology')).json()); } catch (e) { $('#topo').textContent = 'Gagal memuat diagram'; } };
  draw(); setInterval(draw, 30000);
  try { const s = await (await fetch('/api/status')).json(); $$('tr[data-n]').forEach(e => { const v = s[e.dataset.n]; if (v) e.querySelector('.dot').className = 'dot ' + (v.up ? 'up' : 'down'); }); } catch (e) { }
})();
