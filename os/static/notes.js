/* Catatan: daftar + penampil + editor Markdown (toolbar, pratinjau, simpan otomatis) */
const AUTH = document.body.dataset.auth === '1', META_RE = /^\s*(kategori|tags?)\s*:/i;
const TPL = {
  'Kosong': '# Judul catatan\nKategori: Catatan\n\nTulis di sini…\n',
  'Checklist': '# Daftar tugas\nKategori: Tugas\n\n- [ ] Langkah pertama\n- [ ] Langkah kedua\n- [ ] Langkah ketiga\n',
  'Log masalah': '# Masalah: …\nKategori: Troubleshooting\n\n## Gejala\n\n## Penyebab\n\n## Solusi\n\n```\nperintah yang dipakai\n```\n\n## Pencegahan\n',
  'Rencana': '# Rencana: …\nKategori: Rencana\n\n## Tujuan\n\n## Langkah\n- [ ] \n\n## Catatan\n',
  'Harian': `# Catatan ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}\nKategori: Harian\n\n## Yang dikerjakan\n- \n\n## Besok\n- [ ] \n`
};
let LIST = [], TAG = '', Q = '', cur = null, mode = 'view', dirty = false, saveT, draftNew = false;
const main = $('#nmain');
const ago = t => { const s = Date.now() / 1000 - t; return s < 90 ? 'baru saja' : s < 3600 ? Math.floor(s / 60) + ' mnt' : s < 86400 ? Math.floor(s / 3600) + ' jam' : s < 604800 ? Math.floor(s / 86400) + ' hari' : new Date(t * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); };

async function loadList() {
  LIST = (await api('/api/notes', 'GET', undefined, { noredirect: 1 })).notes;
  const tags = [...new Set(LIST.flatMap(n => n.tags))].sort();
  $('#ntags').innerHTML = tags.map(t => `<button class="chip ${t === TAG ? 'on' : ''}" data-t="${H(t)}">${H(t)}</button>`).join('');
  $$('#ntags .chip').forEach(c => c.onclick = () => { TAG = TAG === c.dataset.t ? '' : c.dataset.t; loadList(); });
  const q = Q.toLowerCase(), ls = LIST.filter(n => (!TAG || n.tags.includes(TAG)) && (!q || (n.title + ' ' + n.snip + ' ' + n.tags.join(' ')).toLowerCase().includes(q)));
  $('#nlist').innerHTML = ls.map(n => `<a class="ni ${n.slug === cur ? 'on' : ''}" href="/runbooks/${n.slug}" data-s="${n.slug}"><b>${H(n.title)}</b><small>${H(n.snip)}</small>
    <div class=nm>${n.tags.slice(0, 2).map(t => `<span class=tg>${H(t)}</span>`).join('')}${n.tasks ? `<span class=tk2>${n.done}/${n.tasks} ✓</span>` : ''}<em>${ago(n.mt)}</em></div></a>`).join('') || '<p class=sm style="padding:12px">Tidak ada catatan.</p>';
  $$('#nlist .ni').forEach(a => a.onclick = e => { e.preventDefault(); if (guard()) openNote(a.dataset.s); });
}
const guard = () => !dirty || confirm('Ada perubahan yang belum disimpan. Tinggalkan?');
const stripMeta = t => t.split('\n').filter((l, i) => !(i < 8 && META_RE.test(l))).join('\n');
const head = (m, extra = '') => `<div class=nhd><button class="back btn" id=nback>←</button><div class=nt1><h2>${H(m.title)}</h2><div class=chips>${m.tags.map(t => `<span class=chip>${H(t)}</span>`).join('')}</div></div><div class=acts>${extra}</div></div>`;

async function openNote(slug, edit) {
  const j = await api('/api/note?slug=' + slug, 'GET', undefined, { noredirect: 1 }).catch(() => null);
  if (!j) { toast('Catatan tidak ditemukan', 1); return; }
  cur = slug; draftNew = false; dirty = false; document.body.classList.add('detail'); history.replaceState(null, '', '/runbooks/' + slug);
  $$('#nlist .ni').forEach(a => a.classList.toggle('on', a.dataset.s === slug));
  edit ? editor(j.content, j.meta) : view(j);
}
async function view(j) {
  mode = 'view';
  const acts = AUTH ? '<button class="btn go" id=bedit>Edit</button><button class="btn danger" id=bdel>Hapus</button>' : `<a class="btn go" href="/login?next=${encodeURIComponent('/runbooks/' + j.slug)}">Masuk untuk menulis</a>`;
  main.innerHTML = head(j.meta, acts) + '<article class="glass doc nview" id=nbody></article>';
  let h = (await api('/api/preview', 'POST', { text: stripMeta(j.content) })).html, i = 0;
  h = h.replace(/<li>\[( |x|X)\]\s*/g, (m, c) => `<li><input type=checkbox class=tk data-i=${i++} ${c === ' ' ? '' : 'checked'} ${AUTH ? '' : 'disabled'}> `);
  $('#nbody').innerHTML = h;
  $$('#nbody input.tk').forEach(c => c.onchange = async () => { try { await api('/api/task', 'POST', { name: j.slug + '.md', index: +c.dataset.i, checked: c.checked }); loadList(); } catch (e) { c.checked = !c.checked; toast(e.message, 1); } });
  $('#nback').onclick = back; if ($('#bedit')) $('#bedit').onclick = () => editor(j.content, j.meta);
  if ($('#bdel')) $('#bdel').onclick = run(async () => { if (!confirm('Hapus catatan ini? (salinan cadangan tersimpan di Admin → Backup)')) return; await api('/api/note?slug=' + j.slug, 'DELETE'); cur = null; await loadList(); empty(); });
}
function back() { if (!guard()) return; document.body.classList.remove('detail'); history.replaceState(null, '', '/runbooks'); }
function empty() { document.body.classList.remove('detail'); history.replaceState(null, '', '/runbooks'); main.innerHTML = '<div class=nempty><h2>Catatan &amp; Runbook</h2><p class=sm>Pilih catatan di kiri, atau buat yang baru.</p></div>'; }

function editor(text, m) {
  mode = 'edit'; const isNew = !cur || draftNew;
  main.innerHTML = head(m || { title: 'Catatan baru', tags: [] }, `<span id=ssv class=sm></span><button class="btn go" id=bsave>Simpan</button><button class=btn id=bclose>${isNew ? 'Batal' : 'Selesai'}</button>`) +
    `<div class=tbar>${[['H1', '# ', 'line'], ['H2', '## ', 'line'], ['B', '**|**', 'wrap'], ['I', '_|_', 'wrap'], ['•', '- ', 'line'], ['☐', '- [ ] ', 'line'], ['1.', '1. ', 'line'], ['❝', '> ', 'line'], ['‹›', '`|`', 'wrap'], ['Kode', '```\n|\n```', 'wrap'], ['Link', '[|](https://)', 'wrap'], ['Tabel', '\n| Kolom | Isi |\n|---|---|\n| | |\n', 'ins']]
      .map(([l, v, k]) => `<button data-v="${H(v)}" data-k=${k}>${l}</button>`).join('')}<span class=sp></span><div class=seg id=etab><button data-p=w class=on>Tulis</button><button data-p=p>Pratinjau</button></div></div>
    <div class="ed" id=ed data-p=w><textarea id=ta spellcheck=false></textarea><article id=pv class="glass doc"></article></div>`;
  const ta = $('#ta'), key = 'draft:' + (cur || 'new'), dr = localStorage.getItem(key);
  ta.value = text; if (dr && dr !== text && confirm('Ada draf tersimpan di browser yang belum masuk ke server. Pulihkan?')) ta.value = dr;
  let pt; const prev = () => { clearTimeout(pt); pt = setTimeout(async () => { try { $('#pv').innerHTML = (await api('/api/preview', 'POST', { text: stripMeta(ta.value) }, { noredirect: 1 })).html.replace(/<li>\[( |x|X)\]\s*/g, (m, c) => `<li><input type=checkbox class=tk disabled ${c === ' ' ? '' : 'checked'}> `); } catch (e) { } }, 250); };
  const status = t => { const s = $('#ssv'); if (s) s.textContent = t; };
  const mark = () => { dirty = true; localStorage.setItem(key, ta.value); status('belum tersimpan'); prev(); if (cur && !draftNew) { clearTimeout(saveT); saveT = setTimeout(() => save(true), 2500); } };
  async function save(auto) {
    if (!AUTH) return toast('Masuk dulu untuk menyimpan', 1);
    try {
      status('menyimpan…');
      if (!cur || draftNew) { const r = await api('/api/note', 'POST', { content: ta.value }); localStorage.removeItem(key); cur = r.slug; draftNew = false; dirty = false; history.replaceState(null, '', '/runbooks/' + cur); await loadList(); status('tersimpan'); toast('Catatan dibuat'); return; }
      await api('/api/note', 'PUT', { slug: cur, content: ta.value }); dirty = false; localStorage.removeItem(key); status('tersimpan ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })); loadList();
      if (!auto) toast('Tersimpan');
    } catch (e) { status('gagal menyimpan'); toast(e.message, 1); }
  }
  ta.addEventListener('input', mark); prev();
  $('#bsave').onclick = () => save(false); $('#nback').onclick = back;
  $('#bclose').onclick = () => { if (!guard()) return; clearTimeout(saveT); dirty = false; if (cur && !draftNew) openNote(cur); else empty(); };
  $$('.tbar [data-v]').forEach(b => b.onclick = () => {
    const v = b.dataset.v, s = ta.selectionStart, e = ta.selectionEnd, sel = ta.value.slice(s, e);
    if (b.dataset.k === 'wrap') { const [a, z] = v.split('|'); ta.setRangeText(a + (sel || 'teks') + z, s, e, 'select'); }
    else if (b.dataset.k === 'ins') ta.setRangeText(v, s, e, 'end');
    else { const ls = ta.value.lastIndexOf('\n', s - 1) + 1; ta.setRangeText(v, ls, ls, 'end'); }
    ta.focus(); mark();
  });
  $$('#etab button').forEach(b => b.onclick = () => { $$('#etab button').forEach(x => x.classList.toggle('on', x === b)); $('#ed').dataset.p = b.dataset.p; });
  ta.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(false); }
    else if ((e.ctrlKey || e.metaKey) && e.key === 'b') { e.preventDefault(); $('.tbar [data-v="**|**"]').click(); }
    else if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); mark(); }
    else if (e.key === 'Enter' && !e.shiftKey) {  // lanjutkan daftar / checklist otomatis
      const s = ta.selectionStart, ls = ta.value.lastIndexOf('\n', s - 1) + 1, line = ta.value.slice(ls, s), m = line.match(/^(\s*)([-*+]|\d+\.)\s+(\[[ xX]\]\s+)?/);
      if (m) { e.preventDefault(); if (line.trim() === m[0].trim()) ta.setRangeText('', ls, s, 'end'); else { const nx = /\d/.test(m[2]) ? (parseInt(m[2]) + 1) + '.' : m[2]; ta.setRangeText('\n' + m[1] + nx + ' ' + (m[3] ? '[ ] ' : ''), s, ta.selectionEnd, 'end'); } mark(); }
    }
  });
  addEventListener('beforeunload', ev => { if (dirty) { ev.preventDefault(); ev.returnValue = ''; } });
  ta.focus();
}

function newMenu() {
  if (!AUTH) { location.href = '/login?next=' + encodeURIComponent(location.pathname); return; }
  if (!guard()) return;
  document.body.classList.add('detail'); cur = null; draftNew = true; $$('#nlist .ni').forEach(a => a.classList.remove('on'));
  main.innerHTML = `<div class=nhd><button class="back btn" id=nback>←</button><div class=nt1><h2>Catatan baru</h2><p class=sm style="margin:2px 0 0">Pilih awalan lalu tulis. Pakai tombol di atas editor, tidak perlu hafal sintaks Markdown.</p></div></div>
  <div class=tpls>${Object.keys(TPL).map(k => `<button class="tpl glass" data-k="${k}"><b>${k}</b><small>${H(TPL[k].split('\n').slice(3, 5).join(' ').slice(0, 70) || 'Halaman kosong')}</small></button>`).join('')}</div>`;
  $('#nback').onclick = back; $$('.tpl').forEach(b => b.onclick = () => editor(TPL[b.dataset.k], null));
}
$('#nnew').onclick = newMenu; $('#nq').oninput = e => { Q = e.target.value; loadList(); };
addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); $('#nq').focus(); } });
addEventListener('popstate', () => { const s = location.pathname.split('/')[2]; s ? openNote(s) : empty(); });
(async () => { await loadList(); const o = $('#notes').dataset.open; if (o === '__new__') newMenu(); else if (o) openNote(o); })();
