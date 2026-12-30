import { L, locale } from './i18n.js';
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const other = c => (c === 'w' ? 'b' : 'w');
export const lanOf = l => ({ from: l.slice(0, 2), to: l.slice(2, 4), promotion: l[4] });
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const pct = x => x == null ? '–' : x.toFixed(1);
export const evalText = p => p.mate === 0 ? '#' : p.mate != null ? `M${Math.abs(p.mate)}` : (p.cp > 0 ? '+' : p.cp < 0 ? '−' : '') + (Math.abs(p.cp) / 100).toFixed(1);
export const when = t => { const d = new Date(t), n = new Date(), same = d.toDateString() === n.toDateString(); return same ? L(`Today, ${d.toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })}`, `Hoy, ${d.toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })}`) : d.toLocaleDateString(locale(), { month: 'short', day: 'numeric', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }); };
export const fmtClock = ms => { const s = Math.max(0, ms) / 1000; return s < 20 ? s.toFixed(1) : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
export const seg = (name, value, opts, label = name) => `<div class="seg" role="radiogroup" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" role="radio" aria-checked="${v === value}" data-seg="${name}" data-v="${v}">${t}</button>`).join('')}</div>`;
export const starRow = (n, max = 3) => `<span class="stars" role="img" aria-label="${L(`${n} of ${max} stars`, `${n} de ${max} estrellas`)}">${Array.from({ length: max }, (_, i) => `<svg viewBox="0 0 24 24" class="${i < n ? 'on' : ''}" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>`).join('')}</span>`;

// A sheet that slides up from the bottom. Resolves with the pressed button's data-v.
export function sheet(html, { onOpen } = {}) {
  return new Promise(resolve => {
    const d = document.createElement('dialog'); d.className = 'sheet'; d.innerHTML = html;
    document.body.append(d);
    const done = v => { d.close(); d.remove(); resolve(v); };
    d.addEventListener('click', e => { if (e.target === d) return done(null); const b = e.target.closest('[data-v]:not([data-seg])'); if (b) done(b.dataset.v); });
    d.addEventListener('cancel', e => { e.preventDefault(); done(null); });
    d.showModal(); if (document.activeElement?.matches('input, textarea')) document.activeElement.blur(); /* no surprise keyboard */ onOpen?.(d, done);
  });
}
export function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600);
}
// Copies text; if the browser refuses, shows it selected so it can be copied by hand.
export async function copyText(text, label) {
  try { await navigator.clipboard.writeText(text); toast(L(`${label} copied`, `${label} copiado`)); }
  catch { sheet(`<h2>${label}</h2><p>${L('Select the text and copy it.', 'Selecciona el texto y cópialo.')}</p><textarea rows="8" readonly>${esc(text)}</textarea><button class="btn main" data-v="ok">${L('Done', 'Listo')}</button>`, { onOpen: d => $('textarea', d).select() }); }
}
