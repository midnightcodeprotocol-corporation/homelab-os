/* Fondasi bersama: helper, latar, ikon layanan, toast, login/logout, PWA */
var $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
var H = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function api(u, m = 'GET', b, opt = {}) {
  const fd = b instanceof FormData;
  const r = await fetch(u, { method: m, credentials: 'same-origin', headers: fd || b === undefined ? {} : { 'Content-Type': 'application/json' }, body: b === undefined ? undefined : fd ? b : JSON.stringify(b) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && !opt.noredirect) { location.href = '/login?next=' + encodeURIComponent(location.pathname + location.search); throw new Error('Perlu masuk'); }
  if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
  return j;
}
function toast(t, bad) {
  let e = $('#toast'); if (!e) { e = document.createElement('div'); e.id = 'toast'; document.body.appendChild(e); }
  e.textContent = t; e.className = 'show ' + (bad ? 'bad' : 'ok'); clearTimeout(toast.t); toast.t = setTimeout(() => e.className = '', 5000);
}
var msg = toast;
var run = f => async (...a) => { try { await f(...a); } catch (e) { toast(e.message, 1); } };

/* ---- latar ---- */
function bgName() { const d = document.body.dataset; if (d.bgmode === 'fixed') return d.bgfixed; const h = new Date().getHours(); return h >= 6 && h < 18 ? d.bgday : d.bgnight; }
function applyBg() { const e = $('#bg'); if (e) e.style.backgroundImage = `url(/bg/${bgName()})`; }
applyBg(); setInterval(applyBg, 600000);

/* ---- ikon layanan: logo asli bila ada, jika tidak lencana huruf berwarna ---- */
var hue = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
function paintIcons(root = document) {
  $$('.ic', root).forEach(el => {
    if (el.dataset.p) return; el.dataset.p = 1;
    const t = el.closest('[data-n]'), name = (el.dataset.name || (t ? t.dataset.n : (el.parentElement.querySelector('b') || {}).textContent) || '?').trim(), h = hue(name);
    el.style.background = `linear-gradient(135deg,hsl(${h} 78% 58%),hsl(${(h + 45) % 360} 72% 40%))`;
    el.textContent = name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '•';
    const ic = el.dataset.icon; if (!ic) return;
    const img = new Image(); img.alt = ''; img.src = '/icon/' + encodeURIComponent(ic);
    img.onload = () => { el.textContent = ''; el.appendChild(img); if (/^(mdi|si)-/.test(ic)) el.classList.add('mono'); else { el.classList.add('logo'); el.style.background = ''; } };
  });
}
paintIcons();

/* ---- keluar, PWA ---- */
if ($('#logout')) $('#logout').onclick = async e => { e.preventDefault(); await api('/api/logout', 'POST', {}, { noredirect: 1 }); location.href = '/login'; };
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) navigator.serviceWorker.register('/sw.js').catch(() => { });
var deferredInstall = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
