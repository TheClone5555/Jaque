// The Learn section: six ranks of lessons, rank tests, the theme of the day and the review
// of positions that went wrong before.
import { lessonIcon, avatar, figure, icon, FIELD, RANKS } from './art.js';
import { piece } from './pieces.js';
import { Frame, playStep, playPuzzle } from './session.js';
import { progress, saveProgress, markActive, streak, dayKey, allGames, gameById } from './store.js';
import { loadPuzzles, puzzles, seeded, noteThemes } from './puzzledb.js';
import { THEMES, DAILY_THEMES } from './themes.js';
import { DRILLS, playDrill } from './drills.js';
import { due, dueCount, addReview, answered } from './spaced.js';
import { linesDue } from './trainer.js';
import { savedComment } from './coach.js';
import { play as sound } from './sound.js';
import { L, T, rich, san } from './i18n.js';
import { $, esc, sheet, starRow, toast } from './ui.js';

let loading = null, lessons = null;
export const loadLessons = () => loading ||= fetch('lessons.json').then(r => { if (!r.ok) throw new Error('lessons ' + r.status); return r.json(); }).then(l => (lessons = l)).catch(e => { loading = null; throw e; });
export const lessonById = id => lessons?.find(l => l.id === id);
const ofRank = r => lessons.filter(l => l.rank === r), doneIn = r => ofRank(r).filter(l => progress.lessons[l.id]).length;
export const PASS = 8, TEST = 10, BANDS = { 1: [400, 760], 2: [760, 1080], 3: [1080, 1400], 4: [1400, 1750], 5: [1750, 2100], 6: [2100, 2600] };
const passed = r => (progress.tests[r] || 0) >= PASS;
// A rank opens when the one before it is mostly done, or when a test was passed.
export function openRank() { let top = 1; for (let r = 1; r <= 6; r++) if (passed(r) || (r <= top && doneIn(r) >= Math.ceil(ofRank(r).length * 0.75))) top = Math.max(top, Math.min(6, r + 1)); return top; }
const nextLesson = () => { const top = openRank(); for (let r = 1; r <= top; r++) if (!passed(r)) { const l = ofRank(r).find(x => !progress.lessons[x.id]); if (l) return l; } return lessons.find(l => l.rank <= top && !progress.lessons[l.id]) || null; };
export const rankNow = () => (lessons ? RANKS[openRank() - 1] : null);

export const themeOfDay = (day = dayKey()) => { // every theme once before any repeats
  const n = Math.floor(Date.UTC(...day.split('-').map((x, i) => +x - (i === 1 ? 1 : 0))) / 864e5), round = Math.floor(n / DAILY_THEMES.length), rand = seeded('theme' + round), list = [...DAILY_THEMES];
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list[n % DAILY_THEMES.length];
};

const failed = (root, retry) => { root.innerHTML = `<div class="page narrow"><p class="line">${L('This part did not load. Check your connection.', 'Esta parte no cargó. Revisa tu conexión.')}</p><button class="btn main" data-retry>${L('Try again', 'Intentar de nuevo')}</button></div>`; root.onclick = e => { if (e.target.closest('[data-retry]')) retry(); }; };

// ---- The path -------------------------------------------------------------------------------
let shown = 0; // the rank on screen
export function learnView(root, ctx) {
  let alive = true;
  const draw = () => {
    const top = openRank(); shown = shown || top;
    const r = RANKS[shown - 1], list = ofRank(shown), n = doneIn(shown), open = shown <= top, next = open && (list.find(l => !progress.lessons[l.id]) || null), days = streak(), waiting = dueCount(), theme = THEMES[themeOfDay()], didTheme = progress.theme[dayKey()] != null;
    root.innerHTML = `<div class="home learn">
      <section class="hero ${r.host === 'atlas' ? 'night' : ''}" style="--field:${FIELD[r.host]}">
        <header class="top"><span class="brand">Jaque</span><span class="run" title="${L('Days in a row', 'Días seguidos')}">${icon('fire')}<b>${days}</b><span class="sr">${L('days in a row', 'días seguidos')}</span></span></header>
        <div class="who"><div><h1>${T(r.name)}</h1><p class="lvl">${T(r.level)}, ${L(`${n} of ${list.length} lessons`, `${n} de ${list.length} lecciones`)}</p><p>${T(r.say)}</p></div>${figure(r.host)}</div>
      </section>
      <section class="setup">
        <div class="bots six" role="radiogroup" aria-label="${L('Rank', 'Rango')}">${RANKS.map(x => `<button type="button" role="radio" aria-checked="${x.id === shown}" aria-label="${T(x.name)}, ${T(x.level)}" data-rank="${x.id}" class="${x.id > top ? 'shut' : ''}">${avatar(x.host)}<span>${T(x.name)}</span></button>`).join('')}</div>
        ${open ? (next ? `<button class="btn main big" data-lesson="${next.id}">${n ? L('Continue', 'Continuar') : L('Start', 'Empezar')}: ${esc(T(next.title))}</button>` : `<p class="line">${L('Every lesson of this rank is done. Play any of them again whenever you like.', 'Terminaste todas las lecciones de este rango. Repite la que quieras cuando quieras.')}</p>`)
        : `<p class="line">${L(`Finish most of the ${T(RANKS[shown - 2].name).toLowerCase()} lessons to open this rank, or pass a test and skip ahead.`, `Termina casi todas las lecciones de ${T(RANKS[shown - 2].name).toLowerCase()} para abrir este rango, o pasa un examen y sáltate lo anterior.`)}</p>`}
        <button class="btn" data-test="${open ? shown : shown - 1}">${passed(open ? shown : shown - 1) ? icon('medal') : icon('flag')}${passed(open ? shown : shown - 1) ? L(`Test passed: ${progress.tests[open ? shown : shown - 1]} of ${TEST}`, `Examen aprobado: ${progress.tests[open ? shown : shown - 1]} de ${TEST}`) : L(`Take the ${T(RANKS[(open ? shown : shown - 1) - 1].name).toLowerCase()} test`, `Hacer el examen de ${T(RANKS[(open ? shown : shown - 1) - 1].name).toLowerCase()}`)}</button>
      </section></div>
      <div class="page tight">
        <div class="cards">
          <button class="card" data-theme><span class="tile">${icon('sun')}</span><span><strong>${L('Theme of the day', 'Tema del día')}</strong><small>${T(theme.name)}${didTheme ? `. ${L('Done', 'Hecho')}` : `. ${L('5 new puzzles', '5 problemas nuevos')}`}</small></span>${icon(didTheme ? 'check' : 'next')}</button>
          <button class="card" data-review><span class="tile">${icon('again')}</span><span><strong>${L('Review', 'Repaso')}</strong><small>${waiting ? L(`${waiting} ${waiting === 1 ? 'position' : 'positions'} waiting`, `${waiting} ${waiting === 1 ? 'posición pendiente' : 'posiciones pendientes'}`) : L('Nothing due today', 'Nada pendiente hoy')}</small></span>${icon('next')}</button>
          <button class="card" data-go="openings"><span class="tile">${icon('book')}</span><span><strong>${L('Openings', 'Aperturas')}</strong><small>${linesDue() ? L(`${linesDue()} ${linesDue() === 1 ? 'line' : 'lines'} to repeat`, `${linesDue()} ${linesDue() === 1 ? 'línea' : 'líneas'} por repasar`) : L('25 openings, line by line', '25 aperturas, línea por línea')}</small></span>${icon('next')}</button>
          <button class="card" data-go="drills"><span class="tile">${icon('mate')}</span><span><strong>${L('Endings', 'Finales')}</strong><small>${L(`${Object.keys(progress.drills).length} of ${DRILLS.length} won against Stockfish`, `${Object.keys(progress.drills).length} de ${DRILLS.length} superados contra Stockfish`)}</small></span>${icon('next')}</button>
        </div>
        <h2>${L('Lessons', 'Lecciones')}</h2>
        <ol class="lessons ${open ? '' : 'shut'}">${list.map(l => { const s = progress.lessons[l.id]; return `<li><button data-lesson="${l.id}" ${open ? '' : 'disabled'} class="${s ? 'done' : l === next ? 'now' : ''}"><span class="tile" style="--field:${FIELD[r.host]}">${lessonIcon(l.icon, piece)}</span><span><strong>${esc(T(l.title))}</strong><small>${esc(T(l.sub))}</small></span>${s ? starRow(s) : open ? '' : icon('lock')}</button></li>`; }).join('')}</ol>
      </div>`;
    const on = $('.bots.six [aria-checked=true]', root); on?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };
  const start = () => { root.innerHTML = `<div class="page"><p class="line">${L('Loading the lessons', 'Cargando las lecciones')}</p></div>`; loadLessons().then(() => alive && draw()).catch(() => alive && failed(root, start)); };
  if (lessons) draw(); else start();
  ctx.onGames = () => alive && lessons && draw();
  root.onclick = async e => {
    const r = e.target.closest('[data-rank]'), l = e.target.closest('[data-lesson]'), t = e.target.closest('[data-test]');
    if (r) { shown = +r.dataset.rank; draw(); $(`[data-rank="${shown}"]`, root).focus({ preventScroll: true }); }
    else if (l) ctx.go('lesson', l.dataset.lesson);
    else if (t) {
      const k = +t.dataset.test, x = RANKS[k - 1];
      const v = await sheet(`<h2>${L(`The ${T(x.name).toLowerCase()} test`, `Examen de ${T(x.name).toLowerCase()}`)}</h2><p>${L(`${TEST} puzzles without hints. Solve ${PASS} at the first try and the rank after this one opens, whatever you have left behind.`, `${TEST} problemas sin pistas. Resuelve ${PASS} al primer intento y se abre el rango siguiente, aunque te falten lecciones.`)}</p><button class="btn main big" data-v="go">${L('Start the test', 'Empezar el examen')}</button><button class="btn" data-v="">${L('Not now', 'Ahora no')}</button>`);
      if (v) ctx.go('test', k);
    } else if (e.target.closest('[data-theme]')) ctx.go('theme'); else if (e.target.closest('[data-review]')) ctx.go('review-day');
  };
  return () => { alive = false; ctx.onGames = null; };
}

// ---- Pieces shared by every training session -----------------------------------------------------
// The last screen: a big result, a line about it and the buttons.
export function ending(root, { host, title, text, extra = '', buttons, on }) {
  root.innerHTML = `<div class="finale" style="--field:${FIELD[host]}"><div class="${host === 'atlas' ? 'night' : ''}">${figure(host)}<h1>${title}</h1>${extra}<p>${text}</p></div><div class="finbtns">${buttons.map(([a, t, main]) => `<button class="btn ${main ? 'main big' : ''}" data-a="${a}">${t}</button>`).join('')}</div></div>`;
  root.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) on(a); };
  sound('win');
}
// Asks before throwing away a session that is under way.
export const leaving = async go => { const v = await sheet(`<h2>${L('Leave now?', '¿Salir ahora?')}</h2><p>${L('What you did in this session is not saved until the end.', 'Lo que llevas en esta sesión no se guarda hasta el final.')}</p><button class="btn main" data-v="">${L('Stay', 'Quedarme')}</button><button class="btn" data-v="yes">${L('Leave', 'Salir')}</button>`); if (v) go(); };
const loadingFrame = (root, text) => { root.innerHTML = `<div class="page"><p class="line">${text}</p></div>`; };
export const packed = ([id, fen, moves, rating, themes]) => ({ id, fen: fen + ' 0 1', moves: moves.split(' '), rating, themes: themes.split(' ') });

// ---- One lesson ------------------------------------------------------------------------------------
export function lessonView(root, ctx, id) {
  let f = null, done = 0;
  const begin = () => {
    const l = lessonById(id); if (!l) return ctx.go('learn');
    const host = RANKS[l.rank - 1].host, total = l.steps.length + l.pz.length; let miss = 0;
    f = new Frame(root, { face: host, onClose: () => (done ? leaving(() => ctx.go('learn')) : ctx.go('learn')) }); f.progress(0);
    (async () => {
      for (const [i, s] of l.steps.entries()) {
        if (s.t === 'drill') { const r = await playDrill(f, DRILLS.find(d => d.id === s.id), { text: rich(T(s.x)), skip: true }); if (!f.alive) return; if (r === 'skip') miss += 0.5; }
        else { const m = await playStep(f, s); miss += m; if (m >= 1 && s.t === 'move' && !s.loose) addReview({ k: 'l', lesson: l.id, step: i }); }
        f.progress(++done / total);
      }
      for (const [i, raw] of l.pz.entries()) {
        const p = packed(raw), r = await playPuzzle(f, p, { lead: i ? '' : `<strong>${L('Now some practice.', 'Ahora a practicar.')}</strong>` });
        if (!r.ok) { miss++; addReview({ k: 'p', p: raw }); } else if (r.hint) miss += 0.5;
        noteThemes(p.themes, r.ok); f.progress(++done / total); await f.next(i + 1 < l.pz.length ? L('Next', 'Siguiente') : L('Finish', 'Terminar'));
      }
      f.stop(); const stars = miss <= 1 ? 3 : miss <= Math.max(3, total * 0.25) ? 2 : 1, before = openRank(), old = progress.lessons[l.id] || 0;
      progress.lessons[l.id] = Math.max(old, stars); markActive(); saveProgress(); const now = openRank(), nx = nextLesson(); if (now > before) shown = now;
      ending(root, {
        host, title: now > before ? L(`New rank: ${T(RANKS[now - 1].name)}`, `Nuevo rango: ${T(RANKS[now - 1].name)}`) : L('Lesson complete', 'Lección completa'), extra: starRow(stars),
        text: stars === 3 ? L('Almost without a mistake.', 'Casi sin errores.') : L('What went wrong will come back in your review tomorrow.', 'Lo que falló volverá mañana en tu repaso.'),
        buttons: [...(nx ? [['next', `${L('Next', 'Siguiente')}: ${esc(T(nx.title))}`, 1]] : []), ['learn', L('Back to the lessons', 'Volver a las lecciones'), !nx]], on: a => (a === 'next' ? ctx.go('lesson', nx.id) : ctx.go('learn')),
      });
    })();
  };
  if (lessons) begin(); else { loadingFrame(root, L('Loading the lesson', 'Cargando la lección')); loadLessons().then(begin).catch(() => failed(root, () => lessonView(root, ctx, id))); }
  return () => f?.stop();
}

// A run of puzzles: used by the rank test and the theme of the day.
async function run(f, list, { mode, hints, each, lead }) {
  let right = 0; const dots = list.map(() => '');
  for (const [i, p] of list.entries()) {
    const r = await playPuzzle(f, p, { mode: mode || 'learn', hints, lead: i ? '' : lead || '' }); if (!f.alive) return null;
    const ok = r.ok && !r.hint; if (ok) right++; dots[i] = ok ? 'ok' : 'no'; each?.(p, r); f.progress((i + 1) / list.length);
    f.info(`${right}/${i + 1}`);
    if (mode !== 'race') await f.next(i + 1 < list.length ? L('Next', 'Siguiente') : L('Finish', 'Terminar'));
  }
  return right;
}

// ---- Rank test ---------------------------------------------------------------------------------------
export function testView(root, ctx, rank) {
  let f = null, started = false; const x = RANKS[rank - 1];
  loadingFrame(root, L('Preparing the test', 'Preparando el examen'));
  Promise.all([loadLessons(), loadPuzzles()]).then(async ([, db]) => {
    const [lo, hi] = BANDS[rank], list = []; // from the easy end of the rank to the hard end
    for (let i = 0; i < TEST; i++) list.push(db.pick(lo + (hi - lo) * (i + 0.5) / TEST, null, { avoid: list.map(p => p.i), spread: 30 }));
    f = new Frame(root, { face: x.host, onClose: () => (started ? leaving(() => ctx.go('learn')) : ctx.go('learn')) }); f.progress(0); f.info(`0/${TEST}`);
    const right = await run(f, list, { hints: false, lead: `<strong>${L(`${TEST} puzzles, ${PASS} to pass.`, `${TEST} problemas, ${PASS} para aprobar.`)}</strong>`, each: (p, r) => { started = true; db.markSeen(p.i); noteThemes(p.themes, r.ok); if (!r.ok) addReview({ k: 'p', p: [p.id, p.fen.replace(/ 0 1$/, ''), p.moves.join(' '), p.rating, p.themes.join(' ')] }); } });
    if (right == null) return; f.stop(); const ok = right >= PASS; progress.tests[rank] = Math.max(progress.tests[rank] || 0, right); markActive(); saveProgress(); if (ok) shown = openRank();
    ending(root, {
      host: x.host, title: L(`${right} of ${TEST}`, `${right} de ${TEST}`), extra: ok ? `<span class="medal">${icon('medal')}</span>` : '',
      text: ok ? (rank < 6 ? L(`You passed. The ${T(RANKS[rank].name).toLowerCase()} rank is open.`, `Aprobaste. Se abrió el rango ${T(RANKS[rank].name).toLowerCase()}.`) : L('You passed the master test. There is no higher rank here.', 'Aprobaste el examen de maestro. Aquí no hay rango más alto.')) : L(`You need ${PASS}. The lessons of this rank cover everything that appeared.`, `Necesitas ${PASS}. Las lecciones de este rango cubren todo lo que apareció.`),
      buttons: ok ? [['learn', L('See the lessons', 'Ver las lecciones'), 1]] : [['again', L('Try again', 'Intentar de nuevo'), 1], ['learn', L('Back to the lessons', 'Volver a las lecciones')]], on: a => (a === 'again' ? ctx.go('test', rank) : ctx.go('learn')),
    });
  }).catch(() => failed(root, () => ctx.go('test', rank)));
  return () => f?.stop();
}

// ---- Theme of the day ------------------------------------------------------------------------------------
export function themeView(root, ctx) {
  let f = null, started = false; const key = themeOfDay(), th = THEMES[key], day = dayKey(), host = { tactics: 'vera', mates: 'sable', endings: 'bruno', more: 'iker' }[th.group];
  loadingFrame(root, L('Preparing today\'s theme', 'Preparando el tema de hoy'));
  loadPuzzles().then(async db => {
    const rand = seeded('day' + day), easy = db.pick(Math.min(1000, progress.puzzle.r - 150), key, { rand }), list = [];
    for (let i = 0; i < 5; i++) list.push(db.pick(progress.puzzle.r - 120 + i * 50, key, { rand, avoid: [easy.i, ...list.map(p => p.i)] }));
    f = new Frame(root, { face: host, onClose: () => (started ? leaving(() => ctx.go('learn')) : ctx.go('learn')) }); f.progress(0);
    f.talk(''); await playExample(f, easy, `<strong>${T(th.name)}.</strong> ${T(th.text)}`); started = true;
    const right = await run(f, list, { each: (p, r) => { db.markSeen(p.i); noteThemes(p.themes, r.ok); if (!r.ok) addReview({ k: 'p', p: [p.id, p.fen.replace(/ 0 1$/, ''), p.moves.join(' '), p.rating, p.themes.join(' ')] }); } });
    if (right == null) return; f.stop(); progress.theme[day] = Math.max(progress.theme[day] || 0, right); markActive(); saveProgress();
    ending(root, { host, title: L(`${right} of 5`, `${right} de 5`), text: right === 5 ? L('Clean. A new theme arrives tomorrow.', 'Perfecto. Mañana llega un tema nuevo.') : L('What went wrong will come back in your review. A new theme arrives tomorrow.', 'Lo que falló volverá en tu repaso. Mañana llega un tema nuevo.'), buttons: [['more', L('More of this theme', 'Más de este tema')], ['learn', L('Done', 'Listo'), 1]].reverse(), on: a => (a === 'more' ? ctx.go('solve', { theme: key }) : ctx.go('learn')) });
  }).catch(() => failed(root, () => ctx.go('theme')));
  return () => f?.stop();
}
// Shows a solved puzzle by itself, as an example of a theme.
export async function playExample(f, p, text) {
  const { Chess } = await import('./chess.js'), { lanOf, other } = await import('./ui.js'), c = new Chess(p.fen), me = other(c.turn());
  c.move(lanOf(p.moves[0])); const start = c.fen(); f.board.flip(me === 'b'); f.board.set({ fen: start, last: [p.moves[0].slice(0, 2), p.moves[0].slice(2, 4)], movable: null }, { animate: false });
  f.talk(`${text} ${L('Here is an example.', 'Aquí va un ejemplo.')}`); f.buttons({ a: 'next', t: L('Show me', 'Muéstrame'), main: true }); await f.press('next');
  for (;;) {
    const d = new Chess(start), played = [];
    f.foot('<div class="sesbtns"></div>');
    for (const u of p.moves.slice(1)) { const m = d.move(lanOf(u)); played.push(san(m.san)); sound(m.captured ? 'capture' : 'move'); f.board.set({ fen: d.fen(), last: [m.from, m.to], movable: null }); f.talk(`${text}<br><b class="mv">${played.map(esc).join(' ')}</b>`); await f.pause(950); }
    f.buttons({ a: 'again', t: L('Again', 'Otra vez'), icon: 'again' }, { a: 'next', t: L('My turn', 'Me toca'), main: true });
    if (await f.press('again', 'next') === 'next') return;
    f.board.set({ fen: start, movable: null }); await f.pause(500);
  }
}

// ---- Review of old mistakes ----------------------------------------------------------------------------------
export function reviewDayView(root, ctx) {
  let f = null; loadingFrame(root, L('Collecting your positions', 'Reuniendo tus posiciones'));
  Promise.all([loadLessons(), loadPuzzles()]).then(async () => {
    const { Chess } = await import('./chess.js'), { lanOf } = await import('./ui.js'), list = due().slice(0, 15), n = list.length;
    if (!n) {
      return ending(root, { host: 'pip', title: L('Nothing due', 'Nada pendiente'), text: L('Positions you get wrong come back here after 1, 3, 7, 16 and 35 days. Solve some puzzles or finish a game and they will fill up.', 'Las posiciones que fallas vuelven aquí después de 1, 3, 7, 16 y 35 días. Resuelve problemas o termina una partida y se irá llenando.'), buttons: [['solve', L('Solve puzzles', 'Resolver problemas'), 1], ['learn', L('Back', 'Volver')]], on: a => ctx.go(a === 'solve' ? 'solve' : 'learn') });
    }
    let right = 0; f = new Frame(root, { face: 'mara', onClose: () => ctx.go('learn') }); f.progress(0); f.info(`0/${n}`);
    for (const [i, it] of list.entries()) {
      let ok = false;
      if (it.k === 'p') { const r = await playPuzzle(f, packed(it.p), { lead: `<strong>${L('You missed this one before.', 'Esta la fallaste antes.')}</strong>` }); ok = r.ok && !r.hint; }
      else if (it.k === 'l') { const l = lessonById(it.lesson), s = l?.steps[it.step]; if (!s) { answered(it, true); continue; } f.face(RANKS[l.rank - 1].host); const m = await playStep(f, s); ok = m === 0; f.face('mara'); }
      else if (it.k === 'g') {
        const g = gameById(it.game), p = g?.review?.plies[it.n - 1]; if (!p?.best) { answered(it, true); continue; }
        const c = g.startFen ? new Chess(g.startFen) : new Chess(); for (const s of g.sans.slice(0, it.n - 1)) c.move(s);
        const ms = [...(p.line?.length ? p.line : [p.best])].slice(0, 1), against = g.kind === 'bot' ? L(`your game against ${esc(g.you === 'w' ? g.black : g.white)}`, `tu partida contra ${esc(g.you === 'w' ? g.black : g.white)}`) : `${esc(g.white)} – ${esc(g.black)}`;
        const r = await playOwn(f, c.fen(), ms[0], `<strong>${L(`From ${against}.`, `De ${against}.`)}</strong> ${L(`You played ${esc(san(p.san))}. Find something better.`, `Jugaste ${esc(san(p.san))}. Encuentra algo mejor.`)}`, savedComment(g, it.n)); ok = r;
      } else { answered(it, true); continue; }
      if (!f.alive) return; answered(it, ok); if (ok) { right++; markActive(); } saveProgress(); f.progress((i + 1) / n); f.info(`${right}/${i + 1}`);
      if (it.k !== 'l') await f.next(i + 1 < n ? L('Next', 'Siguiente') : L('Finish', 'Terminar'));
    }
    f.stop(); const rest = dueCount();
    ending(root, { host: 'mara', title: L(`${right} of ${n}`, `${right} de ${n}`), text: right === n ? L('All remembered. They come back later, a little further apart each time.', 'Las recordaste todas. Volverán más adelante, cada vez más espaciadas.') : L('The ones you missed come back tomorrow.', 'Las que fallaste vuelven mañana.'), buttons: [...(rest ? [['again', L(`${rest} more`, `${rest} más`), 1]] : []), ['learn', L('Done', 'Listo'), !rest]], on: a => ctx.go(a === 'again' ? 'review-day' : 'learn') });
  }).catch(() => failed(root, () => ctx.go('review-day')));
  return () => f?.stop();
}
// A position from the player's own game: any move about as good as the engine's counts.
async function playOwn(f, fen, best, text, comment) {
  const { Chess } = await import('./chess.js'), { getEngine } = await import('./engine.js'), { chance } = await import('./review.js'), { lanOf } = await import('./ui.js'), { refute } = await import('./session.js');
  const me = fen.split(' ')[1]; let ok = true; f.board.flip(me === 'b'); f.board.set({ fen, movable: me }, { animate: false }); f.talk(text);
  const foot = () => f.buttons({ a: 'show', t: L('Show me', 'Muéstrame'), icon: 'eye' }); foot();
  for (;;) {
    const ev = await f.event(); if (ev.a === 'show') { ok = false; const c = new Chess(fen), m = c.move(lanOf(best)); f.board.set({ fen: c.fen(), last: [m.from, m.to], badge: { sq: m.to, label: 'best' }, movable: null }); f.talk(`<strong>${esc(san(m.san))}.</strong> ${esc(comment)}`, 'soft'); return false; }
    if (ev.a !== 'move') continue;
    const c = new Chess(fen), m = c.move(ev.m), u = m.lan; f.board.set({ fen: c.fen(), last: [m.from, m.to], movable: null }, { animate: !f.board.el.classList.contains('still') }); sound('move');
    let good = u === best || c.isCheckmate();
    if (!good) { f.talk(L('Checking your move.', 'Revisando tu jugada.'), 'soft'); try { const e = await getEngine(), b = await e.search({ fen, depth: 14, ms: 1200 }), a = c.isGameOver() ? null : await e.search({ fen: c.fen(), depth: 14, ms: 1200 }); good = chance(b.lines[0]) - (a ? 1 - chance(a.lines[0]) : 0.5) <= 0.04; } catch { good = false; } if (!f.alive) return false; }
    if (good) { sound('right'); f.board.update({ badge: { sq: m.to, label: u === best ? 'best' : 'excellent' } }); f.talk(`<strong>${L('Much better.', 'Mucho mejor.')}</strong> ${ok ? '' : esc(comment)}`, 'ok'); return ok; }
    ok = false; sound('wrong'); f.board.update({ marks: [[m.to, 'r']] }); const why = await refute(c.fen(), me); if (!f.alive) return false;
    f.talk(L(`${esc(san(m.san))} is not it. `, `${esc(san(m.san))} no es. `) + (why?.text || ''), 'no'); if (why?.arrow) f.board.update({ arrows: [why.arrow] }); await f.pause(why ? 1300 : 700); f.board.set({ fen, movable: me }); foot();
  }
}
