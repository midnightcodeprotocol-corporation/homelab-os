/* Diagram topologi jaringan (SVG). drawTopo(el, {devices,guests}, {fit}) */
const GLYPH = {
  cloud: 'M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 8.5a4.5 4.5 0 0 1 .5 9.5H7z',
  router: 'M3 14h18v6H3zM7 14V9M17 14V9M12 14V6M7 17h.01M11 17h.01',
  switch: 'M3 7h18v10H3zM7 12h.01M11 12h.01M15 12h.01M19 12h.01',
  wifi: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01',
  server: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01',
  box: 'M12 3 3 7.5v9L12 21l9-4.5v-9L12 3zM3 7.5 12 12l9-4.5M12 12v9'
};
function drawTopo(el, data, o = {}) {
  const NW = 188, NH = 64, GX = 28, GY = 64, GW = 152, GH = 34, GG = 8;
  const dev = {}, kids = {}; data.devices.forEach(d => { dev[d.id] = d; kids[d.id] = []; });
  const roots = []; data.devices.forEach(d => (d.parent && dev[d.parent]) ? kids[d.parent].push(d) : roots.push(d));
  const host = data.devices.find(d => d.guests), ng = data.guests.length;
  const cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(ng * 1.6)))), rows = Math.ceil(ng / cols), GBW = cols * GW + (cols - 1) * GG + 24, GBH = rows * GH + (rows - 1) * GG + 46;
  const sw = d => { let k = kids[d.id].map(sw), w = k.length ? k.reduce((a, b) => a + b, 0) + GX * (k.length - 1) : 0; if (host && d.id === host.id && ng) w = Math.max(w, GBW) + (k.length ? GX + GBW : 0) * 0; return Math.max(NW, w); };
  let nodes = [], edges = [], maxY = 0;
  const place = (d, x0, depth) => {
    const ch = kids[d.id], w = sw(d), y = 16 + depth * (NH + GY);
    let cx = x0 + w / 2;
    if (ch.length) { let x = x0 + (w - (ch.map(sw).reduce((a, b) => a + b, 0) + GX * (ch.length - 1))) / 2; const cs = ch.map(c => { const cw = sw(c), cc = place(c, x, depth + 1); x += cw + GX; return cc; }); cx = (cs[0] + cs[cs.length - 1]) / 2; cs.forEach((c, i) => edges.push([cx, y + NH, c, y + NH + GY, ch[i].planned])); }
    nodes.push({ d, x: cx - NW / 2, y }); maxY = Math.max(maxY, y + NH);
    if (host && d.id === host.id && ng) { const by = y + NH + GY; edges.push([cx, y + NH, cx, by, false]); nodes.push({ block: true, x: cx - GBW / 2, y: by }); maxY = Math.max(maxY, by + GBH); }
    return cx;
  };
  let x = 16; roots.forEach(r => { place(r, x, 0); x += sw(r) + GX; });
  const W = Math.max(x - GX + 16, 300), Ht = maxY + 20;
  const col = u => u === true ? 'var(--a)' : u === false ? 'var(--o)' : '#64748b';
  let s = edges.map(([x1, y1, x2, y2, pl]) => `<path d="M${x1} ${y1}C${x1} ${y1 + GY / 2} ${x2} ${y2 - GY / 2} ${x2} ${y2}" class="edge${pl ? ' plan' : ''}" />`).join('');
  nodes.forEach(n => {
    if (n.block) {
      s += `<g transform="translate(${n.x},${n.y})"><rect width=${GBW} height=${GBH} rx=16 class=gbox /><text x=14 y=24 class=gl>VM &amp; CT · ${ng} layanan</text>` +
        data.guests.map((g, i) => { const gx = 12 + (i % cols) * (GW + GG), gy = 38 + Math.floor(i / cols) * (GH + GG); return `<a href="http://${g.ip}" target=_blank><g transform="translate(${gx},${gy})"><title>${H(g.names.join(', '))} — ${g.ip}</title><rect width=${GW} height=${GH} rx=10 class=gchip /><circle cx=14 cy=${GH / 2} r=4.5 fill="${col(g.up)}" /><text x=26 y=14 class=gn>${H(g.name.slice(0, 18))}</text><text x=26 y=27 class=gi>${g.ip.split('.').slice(2).join('.')}${g.names.length > 1 ? ' +' + (g.names.length - 1) : ''}</text></g></a>`; }).join('') + '</g>';
      return;
    }
    const d = n.d, link = d.ip && !d.planned && d.type !== 'cloud' ? `http://${d.ip}` : '';
    const inner = `<g transform="translate(${n.x},${n.y})" class="node${d.planned ? ' plan' : ''}"><title>${H(d.name)}${d.note ? ' — ' + H(d.note) : ''}</title><rect width=${NW} height=${NH} rx=16 class=nbox />
      <circle cx=34 cy=${NH / 2} r=19 class=nic /><g transform="translate(22,${NH / 2 - 12})" class=glyph><path d="${GLYPH[d.type] || GLYPH.server}" /></g>
      <text x=62 y=27 class=nn>${H(d.name.length > 19 ? d.name.slice(0, 18) + '…' : d.name)}</text><text x=62 y=44 class=ni>${H(d.ip || (d.planned ? 'rencana' : d.type))}</text>
      ${d.type !== 'cloud' ? `<circle cx=${NW - 16} cy=16 r=5 fill="${col(d.up)}" class=${d.up === true ? 'glow' : ''} />` : ''}</g>`;
    s += link ? `<a href="${link}" target=_blank>${inner}</a>` : inner;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${Ht}" ${o.fit ? 'width=100% height=100% preserveAspectRatio="xMidYMid meet"' : `width=${W} height=${Ht}`}>${s}</svg>`;
}
