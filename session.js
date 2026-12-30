// The shared stage for lessons, puzzles and drills: a progress bar, a character who talks,
// the board, and buttons at the bottom. Everything here waits for one event at a time.
import { Chess } from './chess.js';
import { Board, load } from './board.js';
import { avatar, icon } from './art.js';
import { idea } from './coach.js';
import { getEngine, engineState } from './engine.js';
import { play as sound, soundFor, unlockSound } from './sound.js';
import { settings } from './store.js';
import { L, T, rich, san, pieceName, thePiece } from './i18n.js';
import { $, $$, esc, lanOf, other, wait } from './ui.js';
import { THEMES } from './themes.js';

const uci = m => m.from + m.to + (m.promotion || '');
const pick = a => a[Math.floor(Math.random() * a.length)];
export const praise = () => pick([L('That is it.', 'Eso es.'), L('Exactly.', 'Exacto.'), L('Well played.', 'Bien jugado.'), L('Right.', 'Correcto.')]);
export const marksOf = (list = []) => list.map(([q, k]) => [q, k]);
export const arrowsOf = (list = []) => list.map(([m, k]) => ({ from: m.slice(0, 2), to: m.slice(2, 4), kind: k || 'tip' }));

export class Frame {
  constructor(root, { face = 'pip', onClose }) {
    this.root = root; this.alive = true; this.res = null; this.onClose = onClose;
    root.innerHTML = `<div class="ses">
      <header class="sestop"><button class="round" data-a="close" aria-label="${L('Close', 'Cerrar')}">${icon('close')}</button><div class="sesbar" role="progressbar" aria-label="${L('Progress', 'Avance')}"><i></i></div><span class="sesinfo"></span></header>
      <div class="sesbody"><div class="stage"><div class="host"></div></div>
      <div class="bubble">${avatar(face)}<div class="talk" aria-live="polite"></div></div>
      <div class="sesfoot"></div></div></div>`;
    this.board = new Board($('.host', root), { onMove: m => this.fire({ a: 'move', m }), onTap: sq => this.fire({ a: 'tap', sq }), dots: () => settings.dots });
    root.onclick = e => {
      unlockSound(); const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      if (b.dataset.a === 'close') return this.onClose?.();
      this.fire({ a: b.dataset.a, el: b });
    };
  }
  // Resolves with the next thing the player does: a move, a tapped square or a button.
  // Buttons named in `keep` are remembered when they are pressed while the engine thinks.
  event() { const e = this.held; this.held = null; return e ? Promise.resolve(e) : new Promise(r => { this.res = r; }); }
  fire(ev) { const r = this.res; if (!this.alive) return; if (r) { this.res = null; r(ev); } else if (this.keep?.includes(ev.a)) this.held = ev; }
  async press(...names) { for (;;) { const e = await this.event(); if (names.includes(e.a)) return e.a; } }
  stop() { this.alive = false; this.res = null; }
  // Waits, and never comes back once the player has left.
  async pause(ms) { await wait(ms); if (!this.alive) await new Promise(() => {}); }
  progress(x) { $('.sesbar i', this.root).style.width = `${Math.max(0, Math.min(1, x)) * 100}%`; }
  info(html) { $('.sesinfo', this.root).innerHTML = html; }
  face(id) { $('.bubble .ava', this.root).outerHTML = avatar(id); }
  talk(html, tone = '') { const b = $('.bubble', this.root); b.className = `bubble ${tone}`; const t = $('.talk', b); t.innerHTML = html; b.scrollTop = 0; }
  foot(html) { $('.sesfoot', this.root).innerHTML = html; }
  buttons(...list) { this.foot(`<div class="sesbtns">${list.filter(Boolean).map(b => `<button class="btn ${b.main ? 'main' : ''}" data-a="${b.a}">${b.icon ? icon(b.icon) : ''}${b.t}</button>`).join('')}</div>`); }
  async next(label = L('Continue', 'Continuar')) { this.buttons({ a: 'next', t: label, main: true }); $('.sesfoot .main', this.root)?.focus({ preventScroll: true }); await this.press('next'); }
}

// Why a wrong move is wrong, according to the engine: { text, arrow } or null.
export async function refute(after, side) {
  if (!engineState.ready) return null;
  try {
    const c = new Chess(after); if (c.isGameOver()) return c.isStalemate() ? { text: L('That is stalemate: a draw.', 'Eso es ahogado: tablas.') } : null;
    const e = await getEngine(), r = await e.search({ fen: after, depth: 12, ms: 600 }), l = r.lines[0]; if (!l) return null;
    const tell = {}, w = idea(after, l.pv, other(side), null, tell), first = new Chess(after).move(lanOf(l.pv[0]));
    if (!w || (tell.kind !== 'win' && tell.kind !== 'mate')) return null;
    return { text: `${esc(san(first.san))} ${esc(w)}.`, arrow: { from: first.from, to: first.to, kind: 'r' } };
  } catch { return null; }
}

// ---- Lesson steps ---------------------------------------------------------------------
// Each returns the number of mistakes made on the way (a hint counts as half a mistake).
export async function playStep(f, s, { flip = false } = {}) {
  const me = s.f.split(' ')[1]; f.board.flip(!!(s.b || flip || (s.t === 'move' && me === 'b')));
  return { say, move, quiz, tap, stars }[s.t](f, s);
}
const base = s => ({ fen: s.f, loose: s.loose, marks: marksOf(s.m), arrows: arrowsOf(s.a) });

async function say(f, s) {
  f.board.set({ ...base(s), movable: null }); f.talk(rich(T(s.x)));
  f.buttons({ a: 'next', t: L('Continue', 'Continuar'), main: true });
  if (s.p) { // show the moves by themselves, again and again until the player goes on
    let go = true; const c = load(s.f, s.loose); const done = f.press('next').then(() => { go = false; });
    (async () => { await wait(900); for (const u of s.p) { if (!go || !f.alive) return; const m = c.move(lanOf(u)); sound(soundFor(m)); f.board.set({ fen: c.fen(), loose: s.loose, last: [m.from, m.to] }); await wait(850); } })();
    await done;
  } else await f.press('next');
  return 0;
}

async function move(f, s) {
  const c = load(s.f, s.loose), me = c.turn(), line = s.l; let miss = 0, level = 0, k = 0;
  const ask = (animate = false) => f.board.set({ fen: c.fen(), loose: s.loose, last: k ? [line[k - 1].slice(0, 2), line[k - 1].slice(2, 4)] : undefined, marks: k ? [] : marksOf(s.m), arrows: k ? [] : arrowsOf(s.a), movable: me }, { animate });
  const foot = () => f.buttons({ a: level < 2 ? 'hint' : 'show', t: level < 2 ? L('Hint', 'Pista') : L('Show me', 'Muéstrame'), icon: level < 2 ? 'bulb' : 'eye' });
  ask(); f.talk(rich(T(s.x))); foot();
  while (k < line.length) {
    const want = line[k], ev = await f.event();
    if (ev.a === 'hint') {
      level++; miss += 0.5;
      if (level === 1 && s.hint && !k) f.talk(rich(T(s.hint)), 'soft');
      else if (level === 1) { f.talk(L(`Look at ${thePiece(c.get(want.slice(0, 2)).type)} on ${want.slice(0, 2)}.`, `Fíjate en ${thePiece(c.get(want.slice(0, 2)).type)} de ${want.slice(0, 2)}.`), 'soft'); f.board.update({ marks: [[want.slice(0, 2), 'g']] }); }
      else f.board.update({ arrows: [{ from: want.slice(0, 2), to: want.slice(2, 4), kind: 'g' }] });
      foot(); continue;
    }
    if (ev.a !== 'move' && ev.a !== 'show') continue;
    const u = ev.a === 'show' ? want : uci(ev.m), t = load(c.fen(), s.loose), m = t.move(lanOf(u)), mates = !s.loose && t.isCheckmate();
    const right = u === want || (s.mate && mates && k === line.length - 1), extra = !k && s.acc?.includes(u) && u !== want;
    if (right || extra) {
      c.move(lanOf(u)); sound(soundFor(m)); k++; level = 0;
      f.board.set({ fen: c.fen(), loose: s.loose, last: [m.from, m.to], badge: k >= line.length || extra ? { sq: m.to, label: 'best' } : undefined, movable: null });
      if (extra || k >= line.length) break;
      foot(); await f.pause(480);
      const r = c.move(lanOf(line[k])); k++; sound(soundFor(r)); ask(true);
      if (k < line.length) f.talk(L(`Yes. ${colorAnswer(r)} What now?`, `Sí. ${colorAnswer(r)} ¿Y ahora?`), 'soft');
      continue;
    }
    // Not the move of the lesson: maybe good anyway, maybe a mistake with a story.
    const fine = s.al?.[k]?.includes(u), told = !k && s.bad?.[u];
    f.board.set({ fen: t.fen(), loose: s.loose, last: [m.from, m.to], movable: null }); sound(soundFor(m));
    if (fine) { f.talk(L(`${esc(san(m.san))} is good, too. But this lesson is about another idea. Look again.`, `${esc(san(m.san))} también es buena. Pero la idea de esta lección es otra. Mira de nuevo.`), 'soft'); await f.pause(700); ask(true); continue; }
    miss++; sound('wrong');
    f.board.update({ marks: [[m.to, 'r']] });
    if (told) { f.talk(rich(T(told)), 'no'); await f.pause(900); }
    else {
      f.talk(L(`${esc(san(m.san))} is not it.`, `${esc(san(m.san))} no es.`), 'no');
      const why = s.loose ? null : await refute(t.fen(), me); if (!f.alive) return miss;
      if (why) { f.talk(L(`${esc(san(m.san))} is not it. `, `${esc(san(m.san))} no es. `) + why.text, 'no'); if (why.arrow) f.board.update({ arrows: [why.arrow] }); }
      await f.pause(why ? 1300 : 700);
    }
    if (miss >= 2 && level < 2) level = 2;
    ask(true); foot();
  }
  sound('right'); f.talk(s.ok ? rich(T(s.ok)) : praise(), 'ok'); await f.next();
  return miss;
}
const colorAnswer = m => (m.color === 'w' ? L(`White answers ${esc(san(m.san))}.`, `Las blancas responden ${esc(san(m.san))}.`) : L(`Black answers ${esc(san(m.san))}.`, `Las negras responden ${esc(san(m.san))}.`));

async function quiz(f, s) {
  f.board.set({ ...base(s), movable: null }); f.talk(rich(T(s.x)));
  f.foot(`<div class="opts">${s.o.map((o, i) => `<button class="btn" data-a="o${i}">${rich(T(o))}</button>`).join('')}</div>`);
  const a = +(await f.press(...s.o.map((_, i) => 'o' + i))).slice(1), ok = a === s.r;
  $$('.opts .btn', f.root).forEach((b, i) => { b.disabled = true; b.classList.add(i === s.r ? 'yes' : i === a ? 'nope' : 'off'); });
  sound(ok ? 'right' : 'wrong'); f.talk(`<strong>${ok ? L('Right.', 'Correcto.') : L('No.', 'No.')}</strong> ${rich(T(s.why))}`, ok ? 'ok' : 'no');
  await f.pause(ok ? 500 : 900); await f.next();
  return ok ? 0 : 1;
}

async function tap(f, s) {
  const left = new Set(s.q), marks = marksOf(s.m); let miss = 0;
  const foot = () => f.foot(`<div class="sesbtns"><button class="btn" data-a="hint">${icon('bulb')}${L('Hint', 'Pista')}</button><span class="count">${s.q.length - left.size} / ${s.q.length}</span></div>`);
  f.board.set({ ...base(s), marks, tap: true }); f.talk(rich(T(s.x))); foot();
  while (left.size) {
    const ev = await f.event(); let sq = ev.sq;
    if (ev.a === 'hint') { sq = [...left][0]; miss += 0.5; } else if (ev.a !== 'tap') continue;
    if (left.delete(sq)) { marks.push([sq, 'g']); sound('move'); f.board.update({ marks: [...marks] }); foot(); }
    else if (!marks.some(m => m[0] === sq && m[1] === 'g')) { miss++; sound('wrong'); f.board.update({ marks: [...marks, [sq, 'r']] }); }
  }
  f.board.update({ tap: false }); sound('right'); f.talk(s.ok ? rich(T(s.ok)) : praise(), 'ok'); await f.next();
  return miss;
}

// One white piece collects every star; Black does not move.
async function stars(f, s) {
  for (let round = 0; ; round++) {
    let fen = s.f, n = 0; const left = new Set(s.q);
    const foot = () => f.foot(`<div class="sesbtns"><button class="btn" data-a="again">${icon('again')}${L('Start over', 'Empezar de nuevo')}</button><span class="count">${L(`${n} ${n === 1 ? 'move' : 'moves'}`, `${n} ${n === 1 ? 'jugada' : 'jugadas'}`)}</span></div>`);
    f.board.set({ fen, loose: 1, stars: [...left], marks: marksOf(s.m), movable: 'w' }, { animate: round > 0 }); f.talk(rich(T(s.x))); foot();
    let restart = false;
    while (left.size) {
      const ev = await f.event(); if (ev.a === 'again') { restart = true; break; } if (ev.a !== 'move') continue;
      const c = load(fen, 1), m = c.move(ev.m), g = c.fen().split(' '); g[1] = 'w'; g[3] = '-'; fen = g.join(' '); n++;
      const got = left.delete(m.to); sound(got ? 'right' : m.captured ? 'capture' : 'move');
      f.board.set({ fen, loose: 1, stars: [...left], last: [m.from, m.to], movable: left.size ? 'w' : null }, { animate: !f.board.el.classList.contains('still') }); foot();
    }
    if (restart) continue;
    const best = n <= s.par; f.talk(best ? (s.ok ? rich(T(s.ok)) : L(`All of them in ${n}. It cannot be done faster.`, `Todas en ${n}. No se puede más rápido.`)) : L(`Done in ${n}. It can be done in ${s.par}.`, `Hecho en ${n}. Se puede en ${s.par}.`), 'ok');
    f.buttons(!best && { a: 'again', t: L('Try for the record', 'Buscar el récord'), icon: 'again' }, { a: 'next', t: L('Continue', 'Continuar'), main: true });
    if (await f.press('again', 'next') === 'next') return 0;
  }
}

// ---- Puzzles -----------------------------------------------------------------------------
// mode: 'learn' lets you try again and shows the way; 'race' ends at the first mistake.
// Returns { ok, hint }: ok means solved at the first try, with or without a hint.
export async function playPuzzle(f, p, { mode = 'learn', lead = '', hints = true, tell = true } = {}) {
  const c = new Chess(p.fen), me = other(c.turn()), themes = Array.isArray(p.themes) ? p.themes : []; let k = 0, ok = true, hint = 0, tries = 0;
  f.board.flip(me === 'b'); f.board.set({ fen: c.fen(), movable: null }, { animate: false });
  f.talk(`${lead}${lead ? ' ' : ''}${L(`Find the best move for ${me === 'w' ? 'White' : 'Black'}.`, `Encuentra la mejor jugada de las ${me === 'w' ? 'blancas' : 'negras'}.`)}`);
  if (mode !== 'race') f.foot('<div class="sesbtns"></div>');
  await f.pause(mode === 'race' ? 260 : 480);
  let last = c.move(lanOf(p.moves[k++])); sound(soundFor(last)); const start = c.fen();
  const ask = (animate = true) => f.board.set({ fen: c.fen(), last: last && [last.from, last.to], movable: me }, { animate });
  const foot = () => { if (mode !== 'race') f.buttons(hints && hint < 2 && { a: 'hint', t: L('Hint', 'Pista'), icon: 'bulb' }, (!ok || hint > 1) && { a: 'show', t: L('Show solution', 'Ver solución'), icon: 'eye' }); };
  ask(); foot();
  while (k < p.moves.length) {
    const want = p.moves[k], ev = await f.event();
    if (ev.a === 'hint') {
      hint++; const from = want.slice(0, 2), t = c.get(from).type;
      if (hint === 1) { f.talk(L(`Look at ${thePiece(t)} on ${from}.`, `Fíjate en ${thePiece(t)} de ${from}.`), 'soft'); f.board.update({ marks: [[from, 'g']] }); }
      else f.board.update({ arrows: [{ from, to: want.slice(2, 4), kind: 'g' }] });
      foot(); continue;
    }
    if (ev.a === 'show') {
      ok = false; f.foot('<div class="sesbtns"></div>');
      while (k < p.moves.length) { last = c.move(lanOf(p.moves[k++])); sound(soundFor(last)); f.board.set({ fen: c.fen(), last: [last.from, last.to], movable: null }); await f.pause(750); }
      break;
    }
    if (ev.a !== 'move') continue;
    const u = uci(ev.m), t = new Chess(c.fen()), m = t.move(lanOf(u));
    if (u === want || t.isCheckmate()) {
      last = c.move(lanOf(u)); k++; sound(soundFor(m));
      const done = k >= p.moves.length || c.isGameOver();
      f.board.set({ fen: c.fen(), last: [m.from, m.to], badge: done ? { sq: m.to, label: 'best' } : undefined, movable: null }, { animate: !f.board.el.classList.contains('still') });
      if (done) break;
      if (mode !== 'race') f.talk(pick([L('Good. Keep going.', 'Bien. Sigue.'), L('Yes. And now?', 'Sí. ¿Y ahora?')]), 'soft');
      await f.pause(mode === 'race' ? 220 : 430); last = c.move(lanOf(p.moves[k++])); sound(soundFor(last)); ask();
      if (!hint) foot(); continue;
    }
    ok = false; tries++; sound('wrong');
    f.board.set({ fen: t.fen(), last: [m.from, m.to], marks: [[m.to, 'r']], movable: null }, { animate: !f.board.el.classList.contains('still') });
    if (mode === 'race') { await f.pause(420); const x = new Chess(c.fen()).move(lanOf(want)); f.board.set({ fen: c.fen(), arrows: [{ from: x.from, to: x.to, kind: 'g' }], movable: null }); await f.pause(700); return { ok: false, hint: 0 }; }
    f.talk(L(`${esc(san(m.san))} is not it.`, `${esc(san(m.san))} no es.`), 'no');
    const why = await refute(t.fen(), me); if (!f.alive) return { ok, hint };
    if (why) { f.talk(L(`${esc(san(m.san))} is not it. `, `${esc(san(m.san))} no es. `) + why.text, 'no'); if (why.arrow) f.board.update({ arrows: [why.arrow] }); }
    await f.pause(why ? 1300 : 650); ask(); foot();
  }
  if (mode === 'race') { sound('right'); return { ok: true, hint: 0 }; }
  if (ok) sound('right');
  if (tell) {
    const how = explain(start, p.moves.slice(1), me), names = themes.filter(t => !['middlegame', 'endgame', 'master', 'opening', 'mate'].includes(t)).slice(0, 3).map(t => THEMES[t] && T(THEMES[t].name)).filter(Boolean);
    f.talk(`<strong>${ok ? (hint ? L('Solved with a hint.', 'Resuelto con pista.') : praise()) : L('Remember this one.', 'Recuerda esta.')}</strong> ${how}${names.length ? `<span class="tags">${names.map(n => `<i>${esc(n)}</i>`).join('')}</span>` : ''}`, ok ? 'ok' : 'soft');
  }
  return { ok, hint };
}
// One sentence on what the solution achieves, checked on the board.
export function explain(fen, line, side) {
  try { const m = new Chess(fen).move(lanOf(line[0])), w = idea(fen, line, side, null); return w ? `${esc(san(m.san))} ${esc(w)}.` : ''; } catch { return ''; }
}
