// The Puzzles section: rated puzzles, the puzzle of the day, practice by theme, and the race.
import { Frame, playPuzzle } from './session.js';
import { loadPuzzles, puzzles, dailyPuzzle, ratePuzzle, solvedPuzzle } from './puzzledb.js';
import { THEMES, GROUPS } from './themes.js';
import { addReview } from './spaced.js';
import { ending } from './learn.js';
import { figure, icon, FIELD } from './art.js';
import { play as sound } from './sound.js';
import { progress, saveProgress, markActive, dayKey, addDays } from './store.js';
import { L, T, locale } from './i18n.js';
import { $, esc, fmtClock } from './ui.js';

const RACES = { 3: [180], 5: [300], s: [0] }; // seconds
const raceName = k => ({ 3: L('3 minutes', '3 minutos'), 5: L('5 minutes', '5 minutos'), s: L('Survival', 'Sin reloj') }[k]);
const rawOf = p => [p.id, p.fen.replace(/ 0 1$/, ''), p.moves.join(' '), p.rating, p.themes.join(' ')];
const failed = (root, retry) => { root.innerHTML = `<div class="page narrow"><p class="line">${L('The puzzles did not load. Check your connection.', 'Los problemas no cargaron. Revisa tu conexión.')}</p><button class="btn main" data-retry>${L('Try again', 'Intentar de nuevo')}</button></div>`; root.onclick = e => { if (e.target.closest('[data-retry]')) retry(); }; };
const loading = root => { root.innerHTML = `<div class="page"><p class="line">${L('Loading the puzzles', 'Cargando los problemas')}</p></div>`; };

export function puzzlesView(root, ctx) {
  const draw = () => {
    const p = progress.puzzle, week = Array.from({ length: 7 }, (_, i) => addDays(i - 6)), today = dayKey();
    const day = k => { const [y, m, d] = k.split('-').map(Number), date = new Date(y, m - 1, d), s = progress.daily[k]; return `<button data-day="${k}" class="${s ? 'ok' : s === 0 ? 'no' : ''} ${k === today ? 'today' : ''}" aria-label="${esc(date.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }))}"><small>${esc(date.toLocaleDateString(locale(), { weekday: 'narrow' }))}</small><b>${d}</b></button>`; };
    const rate = t => { const x = progress.themes[t]; return x && x[0] ? `<em>${Math.round(x[1] / x[0] * 100)}%</em>` : ''; };
    root.innerHTML = `<div class="home puz">
      <section class="hero" style="--field:${FIELD.iker}">
        <header class="top"><span class="brand">${L('Puzzles', 'Problemas')}</span></header>
        <div class="who"><div><h1>${Math.round(p.r)}</h1><p class="lvl">${L('Your puzzle rating', 'Tu nivel en problemas')}</p><p>${p.n ? L(`${p.ok} of ${p.n} solved at the first try.${p.top > 1 ? ` Longest run: ${p.top}.` : ''}`, `${p.ok} de ${p.n} resueltos al primer intento.${p.top > 1 ? ` Mejor racha: ${p.top}.` : ''}`) : L('It starts here and settles after a few puzzles.', 'Empieza aquí y se ajusta después de unos cuantos problemas.')}</p></div>${figure('iker')}</div>
      </section>
      <section class="setup">
        <button class="btn main big" data-solve>${L('Solve puzzles', 'Resolver problemas')}</button>
        <h2>${L('Puzzle of the day', 'Problema del día')}</h2>
        <div class="week">${week.map(day).join('')}</div>
        <p class="dim small">${L('Easy on Monday, hard on Sunday.', 'Fácil el lunes, difícil el domingo.')}</p>
        <h2>${L('Race', 'Contrarreloj')}</h2>
        <div class="races">${['3', '5', 's'].map(k => `<button data-race="${k}"><strong>${raceName(k)}</strong><small>${progress.race[k] ? L(`Best: ${progress.race[k]}`, `Récord: ${progress.race[k]}`) : L('No record yet', 'Sin récord')}</small></button>`).join('')}</div>
      </section></div>
      <div class="page tight">${GROUPS.map(([g, name]) => `<h2>${T(name)}</h2><div class="chips">${Object.entries(THEMES).filter(([, t]) => t.group === g).map(([k, t]) => `<button data-t="${k}">${esc(T(t.name))}${rate(k)}</button>`).join('')}</div>`).join('')}
      <p class="dim foot">${L('Puzzles from the Lichess open database (CC0).', 'Problemas de la base de datos abierta de Lichess (CC0).')}</p></div>`;
  };
  draw(); ctx.onGames = draw; loadPuzzles().catch(() => {});
  root.onclick = e => {
    const t = e.target.closest('[data-t]'), r = e.target.closest('[data-race]'), d = e.target.closest('[data-day]');
    if (e.target.closest('[data-solve]')) ctx.go('solve'); else if (t) ctx.go('solve', { theme: t.dataset.t }); else if (r) ctx.go('race', r.dataset.race); else if (d) ctx.go('daily', d.dataset.day);
  };
  return () => { ctx.onGames = null; };
}

// Endless puzzles near the player's level. Only the mixed ones change the rating.
export function solveView(root, ctx, { theme } = {}) {
  let f = null; loading(root); const back = () => ctx.go('puzzles'), th = theme && THEMES[theme];
  loadPuzzles().then(async db => {
    f = new Frame(root, { face: 'iker', onClose: back }); f.root.firstElementChild.classList.add('nobar'); let run = 0, first = true;
    const head = (d = 0) => f.info(th ? `<b>${esc(T(th.name))}</b>` : `<b>${Math.round(progress.puzzle.r)}</b>${d ? `<em class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : '−'}${Math.abs(d)}</em>` : ''}`);
    head();
    for (;;) {
      const p = db.pick(progress.puzzle.r + (Math.random() * 160 - 70), theme);
      const r = await playPuzzle(f, p, { lead: first && th ? `<strong>${T(th.name)}.</strong> ${T(th.text)}` : '' }); if (!f.alive) return; first = false;
      const clean = r.ok && !r.hint, d = theme ? 0 : ratePuzzle(p.rating, r.ok ? (r.hint ? 0.5 : 1) : 0); run = clean ? run + 1 : 0;
      solvedPuzzle(p, r.ok); if (!r.ok) addReview({ k: 'p', p: rawOf(p) }); head(d);
      f.buttons({ a: 'look', t: L('Analyze', 'Analizar'), icon: 'lens' }, { a: 'next', t: run > 2 ? L(`Next (${run} in a row)`, `Siguiente (${run} seguidos)`) : L('Next', 'Siguiente'), main: true });
      if (await f.press('look', 'next') === 'look') return ctx.go('analysis', { fen: p.fen, first: p.moves[0], back: 'puzzles' });
    }
  }).catch(() => failed(root, () => ctx.go('solve', { theme })));
  return () => f?.stop();
}

export function dailyView(root, ctx, day = dayKey()) {
  let f = null; loading(root); const today = day === dayKey(), [y, m, d] = day.split('-').map(Number);
  loadPuzzles().then(async db => {
    const p = dailyPuzzle(day), date = new Date(y, m - 1, d).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
    f = new Frame(root, { face: 'iker', onClose: () => ctx.go('puzzles') }); f.root.firstElementChild.classList.add('nobar'); f.info(`<b>${esc(date)}</b>`);
    const r = await playPuzzle(f, p, { lead: `<strong>${today ? L('Puzzle of the day.', 'Problema del día.') : L('An earlier puzzle.', 'Un problema anterior.')}</strong>` }); if (!f.alive) return;
    progress.daily[day] = Math.max(progress.daily[day] ?? 0, r.ok ? 1 : 0); solvedPuzzle(p, r.ok); if (!r.ok) addReview({ k: 'p', p: rawOf(p) });
    f.buttons({ a: 'look', t: L('Analyze', 'Analizar'), icon: 'lens' }, { a: 'done', t: L('Done', 'Listo'), main: true });
    if (await f.press('look', 'done') === 'look') ctx.go('analysis', { fen: p.fen, first: p.moves[0], back: 'puzzles' }); else ctx.go('puzzles');
  }).catch(() => failed(root, () => ctx.go('daily', day)));
  return () => f?.stop();
}

// Against the clock: puzzles get harder one by one, and the third miss ends it.
export function raceView(root, ctx, kind) {
  let f = null, timer = 0; loading(root); const secs = RACES[kind]?.[0] ?? 180, old = progress.race[kind] || 0;
  loadPuzzles().then(async db => {
    f = new Frame(root, { face: 'pip', onClose: () => ctx.go('puzzles') }); f.root.firstElementChild.classList.add('race', ...(secs ? [] : ['nobar'])); f.progress(1);
    let score = 0, miss = 0, end = 0; const used = [];
    const foot = () => f.foot(`<div class="racefoot"><b>${score}</b><span class="strikes">${[0, 1, 2].map(i => `<i class="${i < miss ? 'on' : ''}">${icon('close')}</i>`).join('')}</span><small>${old ? L(`Best ${old}`, `Récord ${old}`) : ''}</small></div>`);
    const finish = () => {
      clearInterval(timer); if (!f.alive) return; f.stop(); const best = score > old; if (best) progress.race[kind] = score; if (score) markActive(); saveProgress();
      ending(root, { host: 'pip', title: L(`${score} solved`, `${score} resueltos`), text: best && old ? L(`A new record. The old one was ${old}.`, `Nuevo récord. El anterior era ${old}.`) : best ? L('That is your first record.', 'Ese es tu primer récord.') : L(`Your record is ${old}.`, `Tu récord es ${old}.`), buttons: [['again', L('Again', 'Otra vez'), 1], ['done', L('Done', 'Listo')]], on: a => (a === 'again' ? ctx.go('race', kind) : ctx.go('puzzles')) });
    };
    f.talk(`<strong>${raceName(kind)}.</strong> ${secs ? L('Solve as many as you can. They get harder, and three misses end the race.', 'Resuelve todos los que puedas. Se van poniendo difíciles, y con tres errores se acaba.') : L('No clock. They get harder until you miss three.', 'Sin reloj. Se van poniendo difíciles hasta que falles tres.')}`);
    f.board.set({ fen: '8/8/8/8/8/8/8/8 w - - 0 1', loose: 1, movable: null }, { animate: false });
    f.info(secs ? `<time>${fmtClock(secs * 1000)}</time>` : ''); f.buttons({ a: 'go', t: L('Start', 'Empezar'), main: true }); await f.press('go');
    if (secs) { end = performance.now() + secs * 1000; timer = setInterval(() => { const left = end - performance.now(); if (!f.alive) return clearInterval(timer); f.info(`<time class="${left < 20000 ? 'low' : ''}">${fmtClock(left)}</time>`); f.progress(left / (secs * 1000)); if (left <= 0) { sound('end'); finish(); } }, 100); }
    foot();
    while (miss < 3) {
      const p = db.pick(480 + (score + miss * 0.5) * 42, null, { avoid: used, spread: 35 }); used.push(p.i);
      const r = await playPuzzle(f, p, { mode: 'race' }); if (!f.alive) return;
      solvedPuzzle(p, r.ok); if (r.ok) score++; else { miss++; addReview({ k: 'p', p: rawOf(p) }); } foot(); await f.pause(r.ok ? 180 : 80);
    }
    finish();
  }).catch(() => failed(root, () => ctx.go('race', kind)));
  return () => { clearInterval(timer); f?.stop(); };
}
