// The opening trainer: learn a line with explanations, repeat it from memory, then play on
// from the final position against one of the opponents.
import { Chess } from './chess.js';
import { Frame, praise, refute } from './session.js';
import { Board } from './board.js';
import { avatar, icon, RANKS } from './art.js';
import { piece } from './pieces.js';
import { BOTS, botById } from './bots.js';
import { ending } from './learn.js';
import { play as sound, soundFor } from './sound.js';
import { progress, saveProgress, markActive, settings, addDays, dayKey, current } from './store.js';
import { startFrom } from './play.js';
import { L, T, rich, san } from './i18n.js';
import { $, esc, lanOf, sheet, starRow } from './ui.js';

let loading = null, list = null, side = 'w';
export const loadTrainer = () => loading ||= fetch('trainer.json').then(r => { if (!r.ok) throw new Error('trainer ' + r.status); return r.json(); }).then(l => (list = l)).catch(e => { loading = null; throw e; });
const key = (o, i) => `${o.id}:${i}`, state = (o, i) => progress.lines[key(o, i)];
const GAPS = [1, 3, 7, 16, 35, 90], isDue = s => s && s.due <= dayKey();
export const linesDue = () => Object.values(progress.lines).filter(isDue).length;
const failed = (root, retry) => { root.innerHTML = `<div class="page narrow"><p class="line">${L('The openings did not load. Check your connection.', 'Las aperturas no cargaron. Revisa tu conexión.')}</p><button class="btn main" data-retry>${L('Try again', 'Intentar de nuevo')}</button></div>`; root.onclick = e => { if (e.target.closest('[data-retry]')) retry(); }; };

export function openingsView(root, ctx) {
  let alive = true;
  const draw = () => {
    const due = list.flatMap(o => o.lines.map((_, i) => [o, i])).filter(([o, i]) => isDue(state(o, i)));
    const row = o => { const n = o.lines.filter((_, i) => state(o, i)).length; return `<li><button data-op="${o.id}" class="${n === o.lines.length ? 'done' : ''}"><span class="tile pc">${piece(o.side, o.level > 3 ? 'q' : o.level > 1 ? 'n' : 'p')}</span><span><strong>${esc(T(o.name))}</strong><small>${T(RANKS[o.level - 1].level)}, ${L(`${n} of ${o.lines.length} lines`, `${n} de ${o.lines.length} líneas`)}</small></span>${icon(n === o.lines.length ? 'check' : 'next')}</button></li>`; };
    root.innerHTML = `<div class="page"><header class="top"><button class="round" data-go="learn" aria-label="${L('Back', 'Volver')}">${icon('back')}</button><h1>${L('Openings', 'Aperturas')}</h1><span class="round"></span></header>
      <p class="line">${L('Learn each line with explanations, then repeat it from memory. Lines come back after a few days so that they stay.', 'Aprende cada línea con explicaciones y luego repítela de memoria. Las líneas vuelven después de unos días para que se te queden.')}</p>
      ${due.length ? `<button class="btn main big" data-due>${icon('again')}${L(`Repeat ${due.length} ${due.length === 1 ? 'line' : 'lines'}`, `Repasar ${due.length} ${due.length === 1 ? 'línea' : 'líneas'}`)}</button>` : ''}
      <div class="row">${`<div class="seg" role="radiogroup" aria-label="${L('Color', 'Color')}">${[['w', L('With White', 'Con blancas')], ['b', L('With Black', 'Con negras')]].map(([v, t]) => `<button type="button" role="radio" aria-checked="${side === v}" data-side-of="${v}">${t}</button>`).join('')}</div>`}</div>
      <ol class="lessons">${list.filter(o => o.side === side).map(row).join('')}</ol></div>`;
    root.onclick = e => {
      const o = e.target.closest('[data-op]'), s = e.target.closest('[data-side-of]');
      if (s) { side = s.dataset.sideOf; draw(); } else if (o) ctx.go('opening', o.dataset.op); else if (e.target.closest('[data-due]')) ctx.go('line', { id: due[0][0].id, i: due[0][1], memory: true, due: true });
    };
  };
  if (list) draw(); else { root.innerHTML = `<div class="page"><p class="line">${L('Loading the openings', 'Cargando las aperturas')}</p></div>`; loadTrainer().then(() => alive && draw()).catch(() => alive && failed(root, () => ctx.go('openings'))); }
  ctx.onGames = () => alive && list && draw();
  return () => { alive = false; ctx.onGames = null; };
}

export function openingView(root, ctx, id) {
  const go = () => {
    const o = list.find(x => x.id === id); if (!o) return ctx.go('openings'); side = o.side;
    root.innerHTML = `<div class="page"><header class="top"><button class="round" data-go="openings" aria-label="${L('Back', 'Volver')}">${icon('back')}</button><h1>${esc(T(o.name))}</h1><span class="round"></span></header>
      <div class="opcols"><div class="mini"></div><div><p class="line">${esc(T(o.idea))}</p>
      <ol class="lessons">${o.lines.map((l, i) => { const s = state(o, i); return `<li class="lineitem"><div><strong>${esc(T(l.name))}</strong><small class="mvs">${movesText(l.m.split(' ').slice(0, 10))}…</small></div>${s ? starRow(Math.min(3, s.n)) : ''}<div class="linebtns"><button class="btn small ${s ? '' : 'main'}" data-learn="${i}">${icon('learn')}${L('Learn', 'Aprender')}</button><button class="btn small ${s ? 'main' : ''}" data-mem="${i}">${icon('again')}${L('From memory', 'De memoria')}</button></div></li>`; }).join('')}</ol></div></div></div>`;
    const c = new Chess(); for (const u of o.lines[0].m.split(' ').slice(0, 8)) c.move(lanOf(u));
    const b = new Board($('.mini', root), {}); b.flip(o.side === 'b'); b.set({ fen: c.fen(), movable: null }, { animate: false });
    root.onclick = e => { const a = e.target.closest('[data-learn]'), m = e.target.closest('[data-mem]'); if (a) ctx.go('line', { id, i: +a.dataset.learn }); else if (m) ctx.go('line', { id, i: +m.dataset.mem, memory: true }); };
  };
  if (list) go(); else loadTrainer().then(go).catch(() => failed(root, () => ctx.go('opening', id)));
}
function movesText(lans) { const c = new Chess(); return lans.map((u, i) => (i % 2 ? '' : `${i / 2 + 1}.`) + esc(san(c.move(lanOf(u)).san))).join(' '); }

// One line: first with explanations (unless memory is set), then from memory.
export function lineView(root, ctx, { id, i, memory = false, due = false }) {
  let f = null;
  const go = async () => {
    const o = list.find(x => x.id === id), l = o?.lines[i]; if (!l) return ctx.go('openings');
    const host = RANKS[o.level - 1].host, ms = l.m.split(' '), me = o.side; let miss = 0;
    f = new Frame(root, { face: host, onClose: () => ctx.go(due ? 'openings' : 'opening', id) }); f.board.flip(me === 'b');
    // guided: shows each move first; otherwise the player finds it
    const pass = async guided => {
      const c = new Chess(); let last = null; miss = 0; f.progress(0);
      const show = (animate, extra = {}) => f.board.set({ fen: c.fen(), last: last && [last.from, last.to], movable: null, ...extra }, { animate });
      show(false); f.talk(guided ? `<strong>${esc(T(l.name))}.</strong> ${esc(T(o.idea))}` : `<strong>${esc(T(l.name))}.</strong> ${L('Now from memory.', 'Ahora de memoria.')}`);
      if (guided) { f.buttons({ a: 'next', t: L('Start', 'Empezar'), main: true }); await f.press('next'); } else await f.pause(500);
      for (let k = 0; k < ms.length; k++) {
        const want = ms[k], note = l.n[k] ? rich(T(l.n[k])) : '', from = want.slice(0, 2), to = want.slice(2, 4);
        const ahead = new Chess(c.fen()).move(lanOf(want)), name = `<b class="mv">${esc(san(ahead.san))}</b>`;
        if (c.turn() !== me) { await f.pause(420); last = c.move(lanOf(want)); sound(soundFor(last)); show(true); if (guided && note) { f.talk(`${name} ${note}`); await f.next(); } else if (note && !guided) f.talk(`${name} ${note}`, 'soft'); f.progress((k + 1) / ms.length); continue; }
        if (guided) f.talk(`${L('Play', 'Juega')} ${name}. ${note}`); else if (!l.n[k - 1]) f.talk(L('Your move?', '¿Tu jugada?'));
        show(true, { movable: me, arrows: guided ? [{ from, to, kind: 'g' }] : [] });
        if (guided) f.foot('<div class="sesbtns"></div>'); else f.buttons({ a: 'show', t: L('Show me', 'Muéstrame'), icon: 'eye' });
        for (;;) {
          const ev = await f.event();
          if (ev.a === 'show') { miss++; f.talk(`${name} ${note}`, 'soft'); f.board.update({ arrows: [{ from, to, kind: 'g' }] }); continue; }
          if (ev.a !== 'move') continue;
          const u = ev.m.from + ev.m.to + (ev.m.promotion || '');
          if (u === want) { last = c.move(lanOf(u)); sound(soundFor(last)); show(!f.board.el.classList.contains('still')); if (!guided && note) f.talk(`${name} ${note}`, 'ok'); break; }
          const t = new Chess(c.fen()), m = t.move(lanOf(u)); sound('wrong'); f.board.set({ fen: t.fen(), last: [m.from, m.to], marks: [[m.to, 'r']], movable: null });
          if (!guided) { miss++; f.talk(L(`${esc(san(m.san))} may be playable, but this line goes on with ${name}. ${note}`, `${esc(san(m.san))} quizá se pueda jugar, pero esta línea sigue con ${name}. ${note}`), 'no'); }
          await f.pause(900); show(true, { movable: me, arrows: [{ from, to, kind: 'g' }] });
        }
        f.progress((k + 1) / ms.length);
      }
      return c;
    };
    if (!memory) { await pass(true); if (!f.alive) return; sound('right'); f.talk(`<strong>${L('That is the line.', 'Esa es la línea.')}</strong> ${L('Play it once more without help.', 'Juégala otra vez sin ayuda.')}`, 'ok'); await f.next(L('From memory', 'De memoria')); }
    await pass(false); if (!f.alive) return;
    const k = key(o, i), s = progress.lines[k] || { n: 0 }, clean = miss === 0; s.n = clean ? s.n + 1 : Math.max(1, s.n - 1); s.due = addDays(clean ? GAPS[Math.min(GAPS.length - 1, s.n - 1)] : 1); progress.lines[k] = s; markActive(); saveProgress();
    sound('right'); f.talk(clean ? `<strong>${praise()}</strong> ${L('Not one mistake.', 'Ni un error.')}` : L(`${miss} ${miss === 1 ? 'slip' : 'slips'}. It comes back tomorrow.`, `${miss} ${miss === 1 ? 'fallo' : 'fallos'}. Vuelve mañana.`), 'ok'); await f.next(L('Finish', 'Terminar')); f.stop();
    const rest = list.flatMap(x => x.lines.map((_, j) => [x, j])).filter(([x, j]) => isDue(state(x, j))), after = o.lines.findIndex((_, j) => !state(o, j));
    ending(root, {
      host, title: clean ? L('Line learned', 'Línea aprendida') : L('Almost there', 'Ya casi'), extra: starRow(Math.min(3, s.n)), text: clean ? L(`You will see it again in ${GAPS[Math.min(GAPS.length - 1, s.n - 1)]} days. Three clean repetitions fill the stars.`, `La verás de nuevo en ${GAPS[Math.min(GAPS.length - 1, s.n - 1)]} días. Tres repeticiones limpias llenan las estrellas.`).replace('in 1 days', 'tomorrow').replace('en 1 días', 'mañana') : L('One more round from memory usually does it.', 'Con otra vuelta de memoria suele bastar.'),
      buttons: [due && rest.length ? ['due', L(`Next line (${rest.length} left)`, `Siguiente línea (quedan ${rest.length})`), 1] : clean ? (after >= 0 ? ['line', `${L('Next', 'Siguiente')}: ${esc(T(o.lines[after].name))}`, 1] : ['list', L('All openings', 'Todas las aperturas'), 1]) : ['again', L('Once more', 'Una vez más'), 1], ['play', L('Play on from here', 'Seguir jugando desde aquí')], ['back', L('Back', 'Volver')]],
      on: async a => {
        if (a === 'due') ctx.go('line', { id: rest[0][0].id, i: rest[0][1], memory: true, due: true }); else if (a === 'line') ctx.go('line', { id, i: after }); else if (a === 'again') ctx.go('line', { id, i, memory: true }); else if (a === 'list') ctx.go('openings');
        else if (a === 'play') { const c = new Chess(); if (await startFrom(ms.map(u => c.move(lanOf(u)).san), me)) ctx.go('game'); } else ctx.go('opening', id);
      },
    });
  };
  if (list) go(); else { root.innerHTML = `<div class="page"><p class="line">${L('Loading the line', 'Cargando la línea')}</p></div>`; loadTrainer().then(go).catch(() => failed(root, () => ctx.go('line', { id, i, memory, due }))); }
  return () => f?.stop();
}
