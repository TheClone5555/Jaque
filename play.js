// Choosing an opponent, and the game itself: against a bot, with or without the live
// coach, or two people on one device.
import { Chess } from './chess.js';
import { BOTS, botById, botMove } from './bots.js';
import { Board } from './board.js';
import { avatar, figure, FIELD, icon } from './art.js';
import { piece } from './pieces.js';
import { VAL, coach, idea, nudges, plain } from './coach.js';
import { chance } from './review.js';
import { getEngine, engineState, onEngine } from './engine.js';
import { play as sound, soundFor, unlockSound } from './sound.js';
import { settings, saveSettings, current, allGames, saveGame } from './store.js';
import { L, T, san, colorName } from './i18n.js';
import { $, esc, fmtClock, lanOf, other, seg, sheet, toast, wait } from './ui.js';

const CLOCKS = { none: null, '10+0': [600, 0], '5+3': [300, 3], '3+2': [180, 2] };
const clockSeg = v => seg('clock', v, [['none', L('None', 'Sin')], ['10+0', '10 min'], ['5+3', '5 | 3'], ['3+2', '3 | 2']], L('Clock', 'Reloj'));
// Why a game ended, as stored in English, for display.
const REASONS = { checkmate: 'jaque mate', stalemate: 'ahogado', 'insufficient material': 'falta de material', 'threefold repetition': 'triple repetición', 'the fifty-move rule': 'la regla de las cincuenta jugadas', resignation: 'abandono', time: 'tiempo', 'time against a lone king': 'tiempo contra un rey solo', agreement: 'acuerdo' };
export const reasonText = r => (r ? L(r, REASONS[r] || r) : '');
export const YOU = () => L('You', 'Tú');

// ---- Opponent picker ----------------------------------------------------------
export function homeView(root, ctx) {
  const record = id => {
    const g = allGames().filter(x => x.kind === 'bot' && x.bot === id), won = g.filter(x => x.result === (x.you === 'w' ? '1-0' : '0-1')).length, drew = g.filter(x => x.result === '1/2-1/2').length;
    return g.length ? L(`You have won ${won} of ${g.length}${drew ? ` and drawn ${drew}` : ''}`, `Has ganado ${won} de ${g.length}${drew ? ` y empatado ${drew}` : ''}`) : L('You have not played yet', 'Todavía no han jugado');
  };
  function draw() {
    const b = botById(settings.bot) || BOTS[2], cur = current.get();
    root.innerHTML = `<div class="home">
      <section class="hero ${b.id === 'atlas' ? 'night' : ''}" style="--field:${FIELD[b.id]}">
        <header class="top"><span class="brand">Jaque</span><button class="round" data-go="settings" aria-label="${L('Settings', 'Ajustes')}">${icon('gear')}</button></header>
        <div class="who"><div><h1>${b.name}</h1><p class="lvl">${L(`Level ${b.level} of 8`, `Nivel ${b.level} de 8`)}, ${b.full ? L('engine strength', 'fuerza de motor') : L(`about ${b.elo}`, `unos ${b.elo}`)}</p><p>${T(b.line)}</p><p class="rec">${record(b.id)}</p></div>${figure(b.id)}</div>
      </section>
      <section class="setup">
        ${cur ? `<button class="resume" data-go="game">${cur.local ? `<span class="ava you">${piece('w', 'k')}</span>` : `<span>${avatar(cur.bot)}</span>`}<span><strong>${cur.local ? L('Continue the game for two', 'Continuar la partida de dos') : L(`Continue against ${botById(cur.bot).name}`, `Continuar contra ${botById(cur.bot).name}`)}</strong><br>${L('Move', 'Jugada')} ${Math.floor(cur.sans.length / 2) + 1}</span>${icon('next')}</button>` : ''}
        <div class="bots" role="radiogroup" aria-label="${L('Opponent', 'Rival')}">${BOTS.map(x => `<button type="button" role="radio" aria-checked="${x.id === b.id}" aria-label="${x.name}, ${L('level', 'nivel')} ${x.level}" data-bot="${x.id}">${avatar(x.id)}<span>${x.level}</span></button>`).join('')}</div>
        <div class="row"><span>${L('You play', 'Juegas')}</span>${seg('color', settings.color, [['w', L('White', 'Blancas')], ['r', L('Random', 'Al azar')], ['b', L('Black', 'Negras')]], L('Your color', 'Tu color'))}</div>
        <div class="row"><span>${L('Coach', 'Entrenador')}</span>${seg('coach', settings.coach ? 'on' : 'off', [['off', L('Off', 'Sin')], ['on', L('With coach', 'Con ayuda')]], L('Coach', 'Entrenador'))}</div>
        ${settings.coach ? '' : `<div class="row"><span>${L('Clock', 'Reloj')}</span>${clockSeg(settings.clock)}</div>`}
        <button class="btn main big" data-start>${L(`Play ${b.name}`, `Jugar contra ${b.name}`)}</button>
        <div class="pair"><button class="btn" data-two>${icon('people')}${L('Two players', 'Dos jugadores')}</button><button class="btn" data-go="analysis">${icon('lens')}${L('Analysis', 'Análisis')}</button></div>
      </section></div>`;
  }
  draw();
  root.onclick = async e => {
    const bot = e.target.closest('[data-bot]'), s = e.target.closest('[data-seg]');
    if (bot) { saveSettings({ bot: bot.dataset.bot }); draw(); $(`[data-bot="${settings.bot}"]`, root).focus({ preventScroll: true }); }
    else if (s) { saveSettings(s.dataset.seg === 'coach' ? { coach: s.dataset.v === 'on' } : { [s.dataset.seg]: s.dataset.v }); draw(); }
    else if (e.target.closest('[data-two]')) { unlockSound(); if (await dropOld(ctx) && await twoSetup()) ctx.go('game'); }
    else if (e.target.closest('[data-start]')) { unlockSound(); if (!(await dropOld(ctx))) return; newGame(settings.bot, settings.color, settings.coach ? 'none' : settings.clock, { coach: settings.coach }); ctx.go('game'); }
  };
}
// An unfinished game is only dropped on purpose. Resolves with true when a new one may start.
async function dropOld(ctx) {
  const c = current.get(); if (!c || c.sans.length < 2) return true;
  const v = await sheet(`<h2>${L('Start a new game?', '¿Empezar otra partida?')}</h2><p>${c.local ? L('Your game for two is not finished. Starting a new one drops it.', 'La partida de dos no ha terminado. Si empiezas otra, se pierde.') : L(`Your game against ${botById(c.bot).name} is not finished. Starting a new one drops it.`, `Tu partida contra ${botById(c.bot).name} no ha terminado. Si empiezas otra, se pierde.`)}</p><button class="btn main" data-v="new">${L('Start new game', 'Empezar otra')}</button><button class="btn" data-v="go">${L('Continue the old one', 'Continuar la anterior')}</button>`);
  if (v === 'go') ctx.go('game'); return v === 'new';
}
export function newGame(bot, color, clock, extra = {}) {
  const you = color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color, c = CLOCKS[clock];
  current.set({ id: 'g' + Date.now().toString(36), at: Date.now(), bot, you, sans: [], clock, left: c ? { w: c[0] * 1000, b: c[0] * 1000 } : null, takebacks: 0, hints: 0, ...extra });
}
const newLocal = (names, clock, seat) => { const c = CLOCKS[clock]; current.set({ id: 'g' + Date.now().toString(36), at: Date.now(), local: true, names, seat, you: null, sans: [], clock, left: c ? { w: c[0] * 1000, b: c[0] * 1000 } : null, takebacks: 0, hints: 0 }); };

const seatSeg = v => seg('seat', v, [['stay', L('Stays', 'Fijo')], ['turn', L('Turns', 'Gira')], ['face', L('Face to face', 'Frente a frente')]], L('Board', 'Tablero'));
async function twoSetup() {
  let seat = settings.seat, clock = settings.clock, names = null;
  const v = await sheet(`<h2>${L('Two players', 'Dos jugadores')}</h2><p>${L('Pass the phone, or put it on the table between you.', 'Pásense el teléfono o pónganlo en la mesa entre los dos.')}</p>
    <label class="field"><span>${colorName('w')}</span><input id="n-w" maxlength="20" autocomplete="off" placeholder="${L('Name', 'Nombre')}"></label><label class="field"><span>${colorName('b')}</span><input id="n-b" maxlength="20" autocomplete="off" placeholder="${L('Name', 'Nombre')}"></label>
    <div class="row tall"><span>${L('Board', 'Tablero')}</span>${seatSeg(seat)}</div><div class="row"><span>${L('Clock', 'Reloj')}</span>${clockSeg(clock)}</div>
    <button class="btn main big" type="button" data-two-go>${L('Start', 'Empezar')}</button><button class="btn" data-v="">${L('Cancel', 'Cancelar')}</button>`, {
    onOpen(d, done) { d.addEventListener('click', e => { const s = e.target.closest('[data-seg]'); if (s) { if (s.dataset.seg === 'seat') seat = s.dataset.v; else clock = s.dataset.v; for (const b of d.querySelectorAll(`[data-seg=${s.dataset.seg}]`)) b.setAttribute('aria-checked', b === s); } if (e.target.closest('[data-two-go]')) { names = ['w', 'b'].map(c => $('#n-' + c, d).value.trim()); done('ok'); } }); },
  });
  if (v !== 'ok') return false;
  saveSettings({ seat, clock }); newLocal(names, clock, seat); return true;
}
// Plays on from the end of an opening line. Resolves with false when the player cancels.
export async function startFrom(sans, you) {
  const cur = current.get(), v = await sheet(`<h2>${L('Play on against', 'Seguir jugando contra')}</h2>${cur && cur.sans.length > 1 ? `<p>${L('Your unfinished game will be dropped.', 'Se perderá tu partida sin terminar.')}</p>` : ''}<div class="bots pickbot">${BOTS.map(b => `<button type="button" data-v="${b.id}" aria-label="${b.name}, ${L('level', 'nivel')} ${b.level}">${avatar(b.id)}<span>${b.name}</span></button>`).join('')}</div><button class="btn" data-v="">${L('Cancel', 'Cancelar')}</button>`);
  if (!v) return false;
  newGame(v, you, 'none', { sans: [...sans], coach: settings.coach }); return true;
}

// ---- The game --------------------------------------------------------------------
export function gameView(root, ctx) {
  const g = current.get(); if (!g) { ctx.go('home'); return; }
  const local = !!g.local, bot = local ? null : botById(g.bot), you = g.you, chess = new Chess(), clock = CLOCKS[g.clock], tutor = !local && !!g.coach;
  g.sans.forEach(s => chess.move(s));
  const nameOf = c => (local ? g.names[c === 'w' ? 0 : 1] || colorName(c) : c === you ? YOU() : bot.name);
  let alive = true, over = false, thinking = false, turn = 0, hintArrow = null, since = performance.now(), engine = null;
  let pre = null, tip = 0, pending = null, mine = '', told = []; // the coach: its view of the position, a counter, a move waiting for an answer, its last word on your move

  root.innerHTML = `<div class="game two ${local && g.seat === 'face' ? 'face' : ''}">
    <div class="stage">
      <div class="bar" data-side="top"></div><div class="host"></div><div class="bar" data-side="low"></div>
    </div>
    <div class="side">${tutor ? '<div class="coach live" aria-live="polite"></div>' : ''}<div class="strip" aria-label="${L('Moves', 'Jugadas')}"></div>
      <div class="tools"><button data-a="leave">${icon('back')}${L('Leave', 'Salir')}</button><button data-a="undo">${icon('undo')}${L('Take back', 'Deshacer')}</button>${local ? '' : `<button data-a="hint">${icon('bulb')}${L('Hint', 'Pista')}</button>`}<button data-a="flip">${icon('flip')}${L('Flip', 'Girar')}</button><button data-a="resign">${icon('flag')}${local ? L('End', 'Terminar') : L('Resign', 'Rendirse')}</button></div>
    </div></div>`;
  const board = new Board($('.host', root), { onMove: m => userMove(m), dots: () => settings.dots, autoQueen: () => settings.queen });
  board.flip(local ? g.seat === 'turn' && chess.turn() === 'b' : you === 'b');

  const save = () => { g.sans = chess.history(); current.set(g); };
  const running = () => clock && !over && chess.history().length >= 2;
  const leftOf = c => g.left[c] - (running() && chess.turn() === c ? performance.now() - since : 0);

  function bars() {
    const count = { w: {}, b: {} }; let diff = 0;
    for (const p of chess.board().flat()) if (p) { count[p.color][p.type] = (count[p.color][p.type] || 0) + 1; diff += p.color === 'w' ? VAL[p.type] : -VAL[p.type]; }
    const start = { p: 8, n: 2, b: 2, r: 2, q: 1 }, low = board.flipped ? 'b' : 'w';
    const taken = c => ['q', 'r', 'b', 'n', 'p'].map(t => piece(other(c), t).repeat(Math.max(0, start[t] - (count[other(c)][t] || 0)))).join('');
    for (const [side, c] of [['top', other(low)], ['low', low]]) {
      const lead = c === 'w' ? diff : -diff, el = $(`[data-side=${side}]`, root), isBot = !local && c !== you;
      const note = local ? (chess.turn() === c && !over ? L('To move', 'Le toca') : '') : !isBot ? '' : engineState.error ? L('Engine failed to load. Tap to retry.', 'El motor no cargó. Toca para reintentar.') : !engineState.ready ? `${L('Loading engine', 'Cargando motor')} ${Math.round(engineState.progress * 100)}%` : thinking ? L('Thinking', 'Pensando') : `${L('Level', 'Nivel')} ${bot.level}`;
      el.innerHTML = `${isBot ? avatar(bot.id) : `<span class="ava you">${piece(c, 'k')}</span>`}<div class="nm"><strong>${esc(nameOf(c))}</strong><small>${note}</small><span class="cap">${taken(c)}${lead > 0 ? `<b>+${lead}</b>` : ''}</span></div>${clock ? `<time class="${chess.turn() === c && running() ? 'on' : ''}" data-c="${c}">${fmtClock(leftOf(c))}</time>` : ''}`;
    }
  }
  function strip() {
    const h = chess.history(), el = $('.strip', root);
    el.innerHTML = h.length ? h.map((s, i) => `${i % 2 ? '' : `<b>${i / 2 + 1}.</b>`}<span class="${i === h.length - 1 ? 'on' : ''}">${esc(san(s))}</span>`).join('') : `<em>${L('Moves appear here', 'Aquí aparecen las jugadas')}</em>`;
    el.scrollLeft = el.scrollWidth; el.scrollTop = el.scrollHeight;
  }
  function draw(animate = true) {
    const last = chess.history({ verbose: true }).at(-1);
    board.set({ fen: chess.fen(), last: last && [last.from, last.to], movable: over ? null : local ? 'both' : you, arrows: hintArrow ? [hintArrow] : [] }, { animate });
    bars(); strip();
  }
  function tick(mover) { // the mover just finished: bank the time and add the increment
    if (!clock) return;
    const now = performance.now();
    if (chess.history().length > 2) g.left[mover] = Math.max(0, g.left[mover] - (now - since)) + clock[1] * 1000;
    since = now;
  }
  function done(m, mover, still) {
    tick(mover); hintArrow = null; sound(soundFor(m)); save(); draw(!still);
    if (chess.isGameOver()) return finish();
    if (local) { if (g.seat === 'turn') setTimeout(() => { if (alive && !over) { board.flip(chess.turn() === 'b'); bars(); } }, 320); return; }
    if (chess.turn() !== you) botTurn(); else if (tutor) lookAround(m);
  }
  function userMove(m) {
    if (over || pending || (!local && chess.turn() !== you)) return;
    const still = board.el.classList.contains('still'); // a dragged piece is already in place
    engine?.stop(); // a hint or coach search may still be running
    if (tutor) return checkMove(m, still);
    const mover = chess.turn(); done(chess.move(m), mover, still);
  }

  // ---- The live coach --------------------------------------------------------------
  // "Nf3: brings the knight into the game." The sentence loses its capital unless it starts with a move or a side.
  const about = (move, text) => `<b class="mv">${esc(san(move))}</b>: ${esc(/^([KQRBNDTAC]?[a-h]?[1-8]?x?[a-h][1-8]|O-O|White|Black)/.test(text) ? text : text[0].toLowerCase() + text.slice(1))}`;
  function speak(html, tone = '', buttons = '') { const c = $('.coach.live', root); if (!c) return; c.className = `coach live ${tone}`; c.innerHTML = `${avatar('mara')}<div>${mine && !buttons ? `<p class="was">${mine}</p>` : ''}<p>${html}</p>${buttons}</div>`; }
  // On your turn: how you stand, what the last move threatens, or that the bot just slipped.
  async function lookAround(m) {
    const t = ++tip, fen = chess.fen(), was = pre?.next; pre = null;
    if (!m) speak(L('Your move. I will warn you before a big mistake.', 'Tu jugada. Te avisaré antes de un error grande.'));
    try {
      const e = engine = await getEngine(), r = await e.search({ fen, depth: 13, ms: 800 }); if (!alive || t !== tip || !r.lines[0]) return;
      const l = r.lines[0]; pre = { fen, ch: chance(l), mate: l.mate, best: l.pv[0], line: l.pv };
      if (!m) return; const b = bot.name;
      if (l.mate > 0 && l.mate <= 4) return speak(L(`There is a forced mate here. Look for it.`, `Aquí hay un mate forzado. Búscalo.`), 'good');
      if (was != null && pre.ch - was > 0.16) return speak(L(`${b} slipped. Look for your chance.`, `${b} falló. Busca tu oportunidad.`), 'good');
      if (!chess.inCheck()) { // what would the bot do with a free move?
        const f = fen.split(' '); f[1] = other(you); f[3] = '-'; let ok = true; try { ok = !new Chess(f.join(' ')).isGameOver(); } catch { ok = false; }
        if (ok) {
          const x = await e.search({ fen: f.join(' '), depth: 11, ms: 350 }); if (!alive || t !== tip) return; const y = x.lines[0], tell = {}, w = y && idea(f.join(' '), y.pv, other(you), null, tell);
          if (w && (tell.kind === 'mate' || (tell.kind === 'win' && tell.net >= 2))) { const q = new Chess(f.join(' ')).move(lanOf(y.pv[0])); return speak(L(`Watch out: ${b} threatens <b class="mv">${esc(san(q.san))}</b>. It ${esc(w)}.`, `Cuidado: ${b} amenaza <b class="mv">${esc(san(q.san))}</b>: ${esc(w)}.`), 'warn'); }
        }
      }
      const s = plain(m, chess.history({ verbose: true }).at(-2)); const tips = m.captured && s ? [] : nudges(fen, you, chess.history().length), next = tips.find(x => !told.includes(x)); if (next) { told.push(next); if (told.length > 5) told.shift(); }
      speak([s && about(m.san, s), next && esc(next)].filter(Boolean).join(' '));
    } catch { /* no engine, no advice */ }
  }
  // Before a move counts: compare it with the best one and warn when it loses a lot.
  async function checkMove(m, still) {
    const t = ++tip, fen = chess.fen(), c = new Chess(fen), mv = c.move(m); pending = mv;
    board.set({ fen: c.fen(), last: [mv.from, mv.to], movable: null }, { animate: !still }); sound(soundFor(mv));
    const commit = () => { pending = null; tick(you); chess.move(mv); hintArrow = null; save(); draw(false); if (chess.isGameOver()) finish(); else botTurn(); };
    if (c.isGameOver()) return commit();
    try {
      const e = engine = await getEngine(); if (!pre || pre.fen !== fen) { const r = await e.search({ fen, depth: 12, ms: 500 }), l = r.lines[0]; pre = l && { fen, ch: chance(l), mate: l.mate, best: l.pv[0], line: l.pv }; }
      const r = await e.search({ fen: c.fen(), depth: 12, ms: 500 }); if (!alive || t !== tip) return; const a = r.lines[0]; if (!a || !pre) return commit();
      const after = 1 - chance(a), best = mv.lan === pre.best, loss = best ? 0 : Math.max(0, pre.ch - after);
      const p = { move: mv, label: loss > 0.2 ? 'blunder' : loss > 0.1 ? 'mistake' : loss > 0.02 ? 'good' : best ? 'best' : 'excellent', best: pre.best, isBest: best, bestLine: pre.line, reply: a.pv, before: { mate: pre.mate }, after: { mate: a.mate == null ? null : -a.mate }, chanceBefore: pre.ch, chanceAfter: after };
      const prev = chess.history({ verbose: true }).at(-1), before = prev && { move: prev };
      if (loss >= 0.12 && after < 0.9) {
        const text = coach({ ...p, best: null }, before, you), reply = a.pv[0];
        board.update({ arrows: [{ from: reply.slice(0, 2), to: reply.slice(2, 4), kind: 'r' }] });
        speak(`<strong>${L('Careful.', 'Cuidado.')}</strong> ${esc(text)}`, 'warn', `<div class="pair"><button class="btn small main" data-a="retry">${L('Take it back', 'Deshacer')}</button><button class="btn small" data-a="anyway">${L('Play it anyway', 'Jugarla igual')}</button></div>`);
        pending.commit = () => { mine = ''; pre = { next: 1 - after }; commit(); }; pending.retry = () => { pending = null; g.coached = (g.coached || 0) + 1; save(); draw(); speak(L('Good. Look at every check and every capture first.', 'Bien. Mira primero cada jaque y cada captura.')); };
        return;
      }
      mine = ''; speak(about(mv.san, coach(p, before, you)), best ? 'good' : ''); mine = about(mv.san, coach(p, before, you)); pre = { next: 1 - after }; commit();
    } catch { if (alive && t === tip && pending) commit(); }
  }

  async function botTurn() {
    const token = ++turn; thinking = true; bars();
    try {
      engine = await getEngine();
      if (!alive || token !== turn) return;
      const t = performance.now(), low = clock && leftOf(other(you)) < 20000;
      const lan = await botMove(engine, chess, low ? { ...bot, ms: Math.min(bot.ms || 0, 120) || undefined } : bot, ctx.book);
      const pause = (low ? 150 : tutor ? 900 : 450 + Math.random() * 500) - (performance.now() - t);
      if (pause > 0) await wait(pause);
      if (!alive || over || token !== turn || !lan) return;
      thinking = false;
      done(chess.move(lanOf(lan)), other(you));
    } catch { if (alive && token === turn) { thinking = false; bars(); toast(L('The engine did not load. Check your connection and tap the opponent to retry.', 'El motor no cargó. Revisa tu conexión y toca al rival para reintentar.')); } }
  }
  function outcome() {
    if (chess.isCheckmate()) return [chess.turn() === 'w' ? '0-1' : '1-0', 'checkmate'];
    if (chess.isStalemate()) return ['1/2-1/2', 'stalemate'];
    if (chess.isInsufficientMaterial()) return ['1/2-1/2', 'insufficient material'];
    if (chess.isThreefoldRepetition()) return ['1/2-1/2', 'threefold repetition'];
    return ['1/2-1/2', 'the fifty-move rule'];
  }
  async function finish(forced) {
    over = true; thinking = false; turn++; tip++; pending = null;
    const [result, reason] = forced || outcome(), tie = result === '1/2-1/2', winner = tie ? null : result === '1-0' ? 'w' : 'b', won = !local && winner === you;
    current.set(null);
    const sans = chess.history(), moves = Math.ceil(sans.length / 2);
    const rec = local ? { id: g.id, at: Date.now(), kind: 'local', you: null, white: g.names[0] || 'White', black: g.names[1] || 'Black', sans, result, reason, takebacks: g.takebacks, hints: 0, review: null }
      : { id: g.id, at: Date.now(), kind: 'bot', bot: bot.id, you, white: you === 'w' ? 'You' : bot.name, black: you === 'b' ? 'You' : bot.name, sans, result, reason, takebacks: g.takebacks, hints: g.hints, ...(tutor && { coach: true }), review: null };
    if (sans.length > 1) saveGame(rec);
    draw(); sound(won || (local && !tie) ? 'win' : 'end');
    if (tutor) speak(won ? L('Well done. Review the game to see what decided it.', 'Bien hecho. Revisa la partida para ver qué la decidió.') : L('Good fight. The review shows where it turned.', 'Buena pelea. La revisión muestra dónde cambió todo.'));
    if (sans.length < 2) return ctx.go('home');
    await wait(500); if (!alive) return;
    const title = tie ? L('Draw', 'Tablas') : local ? L(`${esc(nameOf(winner))} won`, g.names[winner === 'w' ? 0 : 1] ? `Ganó ${esc(nameOf(winner))}` : `Ganan ${winner === 'w' ? 'las blancas' : 'las negras'}`) : won ? L('You won', 'Ganaste') : L(`${bot.name} won`, `Ganó ${bot.name}`);
    const v = await sheet(`<div class="result" style="--field:${local ? '#d6f24a' : FIELD[bot.id]}">${local ? `<span class="ava big2">${piece(winner || 'w', 'k')}</span>` : avatar(bot.id)}<div><h2>${title}</h2><p>${L(`By ${esc(reason)}, in ${moves} moves`, `Por ${esc(reasonText(reason))}, en ${moves} jugadas`)}</p></div></div>
      <button class="btn main big" data-v="review">${L('Review game', 'Revisar partida')}</button><div class="pair"><button class="btn" data-v="again">${L('Rematch', 'Revancha')}</button><button class="btn" data-v="home">${local ? L('Done', 'Listo') : L('New opponent', 'Otro rival')}</button></div>`);
    if (v === 'again') { if (local) newLocal([g.names[1], g.names[0]], g.clock, g.seat); else newGame(bot.id, other(you), g.clock, { coach: g.coach }); ctx.go('game'); }
    else if (v === 'home') ctx.go('home');
    else ctx.go('review', rec.id);
  }

  root.onclick = async e => {
    if (!local && e.target.closest(`[data-side=${board.flipped === (you === 'b') ? 'top' : 'low'}]`) && engineState.error) return chess.turn() === you ? getEngine().catch(() => {}) : botTurn();
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'leave') ctx.go('home');
    else if (a === 'flip') { board.flip(); bars(); }
    else if (over) return;
    else if (a === 'retry') pending?.retry?.(); else if (a === 'anyway') pending?.commit?.();
    else if (a === 'undo') {
      if (pending) return pending.retry?.();
      if (chess.history().length < (local || you === 'w' ? 1 : 2)) return;
      thinking = false; turn++; tip++; engine?.stop(); chess.undo(); if (!local && chess.turn() !== you) chess.undo();
      g.takebacks++; hintArrow = null; since = performance.now(); if (local && g.seat === 'turn') board.flip(chess.turn() === 'b'); save(); draw(); if (tutor) { pre = null; mine = ''; lookAround(null); }
    } else if (a === 'hint') {
      if (chess.turn() !== you || pending) return;
      const n = chess.history().length;
      try {
        if (!engineState.ready) toast(L('Loading the engine', 'Cargando el motor'));
        engine = await getEngine(); const r = await engine.search({ fen: chess.fen(), depth: 14, ms: 1200 });
        if (!alive || over || chess.history().length !== n || !r.best) return;
        g.hints++; hintArrow = { from: r.best.slice(0, 2), to: r.best.slice(2, 4) }; save(); draw(false);
      } catch { toast(L('The engine did not load. Check your connection.', 'El motor no cargó. Revisa tu conexión.')); }
    } else if (a === 'resign') {
      if (local) {
        const v = await sheet(`<h2>${L('End this game?', '¿Terminar esta partida?')}</h2><button class="btn" data-v="d">${L('Agree on a draw', 'Acordar tablas')}</button><button class="btn" data-v="w">${L(`${esc(nameOf('w'))} resigns`, g.names[0] ? `Se rinde ${esc(nameOf('w'))}` : 'Se rinden las blancas')}</button><button class="btn" data-v="b">${L(`${esc(nameOf('b'))} resigns`, g.names[1] ? `Se rinde ${esc(nameOf('b'))}` : 'Se rinden las negras')}</button><button class="btn main" data-v="">${L('Keep playing', 'Seguir jugando')}</button>`);
        if (v && !over) finish(v === 'd' ? ['1/2-1/2', 'agreement'] : [v === 'w' ? '0-1' : '1-0', 'resignation']); return;
      }
      const v = await sheet(`<h2>${L('Resign this game?', '¿Rendirte?')}</h2><p>${L(`${bot.name} gets the win. You can still review the game afterwards.`, `${bot.name} se lleva la victoria. Después podrás revisar la partida.`)}</p><button class="btn main" data-v="yes">${L('Resign', 'Rendirme')}</button><button class="btn" data-v="">${L('Keep playing', 'Seguir jugando')}</button>`);
      if (v === 'yes' && !over) { engine?.stop(); finish([you === 'w' ? '0-1' : '1-0', 'resignation']); }
    }
  };
  const timer = clock && setInterval(() => {
    if (!running()) return;
    const c = chess.turn(), left = leftOf(c), el = $(`time[data-c=${c}]`, root);
    if (el) { el.textContent = fmtClock(left); el.classList.toggle('low', left < 20000); }
    if (left <= 0) {
      const rival = other(c), bare = chess.board().flat().filter(p => p && p.color === rival).length === 1;
      engine?.stop(); finish(bare ? ['1/2-1/2', 'time against a lone king'] : [c === 'w' ? '0-1' : '1-0', 'time']);
    }
  }, 100);
  const off = onEngine(() => alive && bars());
  draw(false);
  if (!local) getEngine().then(u => { engine = u; }).catch(() => {});
  if (chess.isGameOver()) finish(); else if (!local && chess.turn() !== you) { if (tutor) speak(L('I will watch the game with you.', 'Voy a ver la partida contigo.')); botTurn(); } else if (tutor) lookAround(chess.history({ verbose: true }).at(-1) || null);
  return () => { alive = false; off(); clearInterval(timer); if (clock && !over && running()) { const c = chess.turn(); g.left[c] = leftOf(c); save(); } if (!over) engine?.stop(); };
}
// A player's name as shown on screen; games are stored with English names.
export const playerName = (g, c) => { const n = c === 'w' ? g.white : g.black; return n === 'You' ? YOU() : n === 'White' ? colorName('w') : n === 'Black' ? colorName('b') : n; };
