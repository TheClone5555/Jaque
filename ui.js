export const $ = (s, el = document) => el.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pct = x => x == null ? '–' : x.toFixed(1);
export const evalText = p => p.mate === 0 ? '#' : p.mate != null ? `M${Math.abs(p.mate)}` : (p.cp > 0 ? '+' : p.cp < 0 ? '−' : '') + (Math.abs(p.cp) / 100).toFixed(1);
export const when = t => { const d = new Date(t), n = new Date(), same = d.toDateString() === n.toDateString(); return same ? `Today, ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }); };
export const seg = (name, value, opts) => `<div class="seg" role="radiogroup" aria-label="${name}">${opts.map(([v, t]) => `<button type="button" role="radio" aria-checked="${v === value}" data-seg="${name}" data-v="${v}">${t}</button>`).join('')}</div>`;

// A sheet that slides up from the bottom. Resolves with the pressed button's data-v.
export function sheet(html, { onOpen } = {}) {
  return new Promise(resolve => {
    const d = document.createElement('dialog'); d.className = 'sheet'; d.innerHTML = html;
    document.body.append(d);
    const done = v => { d.close(); d.remove(); resolve(v); };
    d.addEventListener('click', e => { if (e.target === d) return done(null); const b = e.target.closest('[data-v]:not([data-seg])'); if (b) done(b.dataset.v); });
    d.addEventListener('cancel', e => { e.preventDefault(); done(null); });
    d.showModal(); onOpen?.(d, done);
  });
}
export function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600);
}
// Copies text; if the browser refuses, shows it selected so it can be copied by hand.
export async function copyText(text, label) {
  try { await navigator.clipboard.writeText(text); toast(`${label} copied`); }
  catch { sheet(`<h2>${label}</h2><p>Select the text and copy it.</p><textarea rows="8" readonly>${esc(text)}</textarea><button class="btn main" data-v="ok">Done</button>`, { onOpen: d => $('textarea', d).select() }); }
}
