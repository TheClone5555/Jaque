// Choosing an opponent, and the game itself.
import { Chess } from './chess.js';
import { BOTS, botById, botMove } from './bots.js';
import { Board } from './board.js';
import { avatar, figure, FIELD, icon } from './art.js';
import { piece } from './pieces.js';
import { VAL } from './coach.js';
import { getEngine, engineState, onEngine } from './engine.js';
import { play as sound, soundFor, unlockSound } from './sound.js';
import { settings, saveSettings, current, allGames, saveGame } from './store.js';
import { $, esc, seg, sheet, toast } from './ui.js';

const CLOCKS = { none: null, '10+0': [600, 0], '5+3': [300, 3], '3+2': [180, 2] };
const wait = ms => new Promise(r => setTimeout(r, ms));
const other = c => (c === 'w' ? 'b' : 'w');

// ---- Opponent picker ----------------------------------------------------------
export function homeView(root, ctx) {
  const record = id => {
    const g = allGames().filter(x => x.kind === 'bot' && x.bot === id), won = g.filter(x => x.result === (x.you === 'w' ? '1-0' : '0-1')).length, drew = g.filter(x => x.result === '1/2-1/2').length;
    return g.length ? `You have won ${won} of ${g.length}${drew ? ` and drawn ${drew}` : ''}` : 'You have not played yet';
  };
  function draw() {
    const b = botById(settings.bot) || BOTS[2], cur = current.get();
    root.innerHTML = `<div class="home">
      <section class="hero ${b.id === 'atlas' ? 'night' : ''}" style="--field:${FIELD[b.id]}">
        <header class="top"><span class="brand">Jaque</span><button class="round" data-go="settings" aria-label="Settings">${icon('gear')}</button></header>
        <div class="who"><div><h1>${b.name}</h1><p class="lvl">Level ${b.level} of 8, ${b.full ? 'engine strength' : `about ${b.elo}`}</p><p>${b.line}</p><p class="rec">${record(b.id)}</p></div>${figure(b.id)}</div>
      </section>
      <section class="setup">
        ${cur ? `<button class="resume" data-go="game"><span>${avatar(cur.bot)}</span><span><strong>Continue against ${botById(cur.bot).name}</strong><br>Move ${Math.floor(cur.sans.length / 2) + 1}</span>${icon('next')}</button>` : ''}
        <div class="bots" role="radiogroup" aria-label="Opponent">${BOTS.map(x => `<button type="button" role="radio" aria-checked="${x.id === b.id}" aria-label="${x.name}, level ${x.level}" data-bot="${x.id}">${avatar(x.id)}<span>${x.level}</span></button>`).join('')}</div>
        <div class="row"><span>You play</span>${seg('color', settings.color, [['w', 'White'], ['r', 'Random'], ['b', 'Black']])}</div>
        <div class="row"><span>Clock</span>${seg('clock', settings.clock, [['none', 'None'], ['10+0', '10 min'], ['5+3', '5 | 3'], ['3+2', '3 | 2']])}</div>
        <button class="btn main big" data-start>Play ${b.name}</button>
      </section></div>`;
  }
  draw();
  root.onclick = async e => {
    const bot = e.target.closest('[data-bot]'), s = e.target.closest('[data-seg]');
    if (bot) { saveSettings({ bot: bot.dataset.bot }); draw(); $(`[data-bot="${settings.bot}"]`, root).focus({ preventScroll: true }); }
    else if (s) { saveSettings({ [s.dataset.seg]: s.dataset.v }); draw(); }
    else if (e.target.closest('[data-start]')) {
      unlockSound();
      if (current.get()?.sans.length > 1) {
        const v = await sheet(`<h2>Start a new game?</h2><p>Your game against ${botById(current.get().bot).name} is not finished. Starting a new one drops it.</p><button class="btn main" data-v="new">Start new game</button><button class="btn" data-v="go">Continue the old one</button>`);
        if (!v) return; if (v === 'go') return ctx.go('game');
      }
      newGame(settings.bot, settings.color, settings.clock); ctx.go('game');
    }
  };
}

export function newGame(bot, color, clock) {
  const you = color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color, c = CLOCKS[clock];
  current.set({ id: 'g' + Date.now().toString(36), at: Date.now(), bot, you, sans: [], clock, left: c ? { w: c[0] * 1000, b: c[0] * 1000 } : null, takebacks: 0, hints: 0 });
}

// ---- The game --------------------------------------------------------------------
export function gameView(root, ctx) {
  const g = current.get(); if (!g) { ctx.go('home'); return; }
  const bot = botById(g.bot), you = g.you, chess = new Chess(), clock = CLOCKS[g.clock];
  g.sans.forEach(s => chess.move(s));
  let alive = true, over = false, thinking = false, turn = 0, hintArrow = null, since = performance.now(), engine = null;

  root.innerHTML = `<div class="game two">
    <div class="stage">
      <div class="bar" data-side="opp"></div><div class="host"></div><div class="bar" data-side="me"></div>
    </div>
    <div class="side"><div class="strip" aria-label="Moves"></div>
      <div class="tools"><button data-a="leave">${icon('back')}Leave</button><button data-a="undo">${icon('undo')}Take back</button><button data-a="hint">${icon('bulb')}Hint</button><button data-a="flip">${icon('flip')}Flip</button><button data-a="resign">${icon('flag')}Resign</button></div>
    </div></div>`;
  const board = new Board($('.host', root), { onMove: m => userMove(m), dots: () => settings.dots, autoQueen: () => settings.queen });
  board.flip(you === 'b');

  const save = () => { g.sans = chess.history(); current.set(g); };
  const fmt = ms => { const s = Math.max(0, ms) / 1000; return s < 20 ? s.toFixed(1) : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
  const running = () => clock && !over && chess.history().length >= 2;
  const leftOf = c => g.left[c] - (running() && chess.turn() === c ? performance.now() - since : 0);

  function bars() {
    const count = { w: {}, b: {} }; let diff = 0;
    for (const p of chess.board().flat()) if (p) { count[p.color][p.type] = (count[p.color][p.type] || 0) + 1; diff += p.color === 'w' ? VAL[p.type] : -VAL[p.type]; }
    const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
    const taken = c => ['q', 'r', 'b', 'n', 'p'].map(t => piece(other(c), t).repeat(Math.max(0, start[t] - (count[other(c)][t] || 0)))).join('');
    for (const [side, c, name] of [['opp', other(you), bot.name], ['me', you, 'You']]) {
      const lead = c === 'w' ? diff : -diff, el = $(`[data-side=${side}]`, root);
      const note = side === 'opp' ? (engineState.error ? 'Engine failed to load. Tap to retry.' : !engineState.ready ? `Loading engine ${Math.round(engineState.progress * 100)}%` : thinking ? 'Thinking' : `Level ${bot.level}`) : '';
      el.innerHTML = `${side === 'opp' ? avatar(bot.id) : `<span class="ava you">${piece(you, 'k')}</span>`}<div class="nm"><strong>${name}</strong><small>${note}</small><span class="cap">${taken(c)}${lead > 0 ? `<b>+${lead}</b>` : ''}</span></div>${clock ? `<time class="${chess.turn() === c && running() ? 'on' : ''}" data-c="${c}">${fmt(leftOf(c))}</time>` : ''}`;
    }
  }
  function strip() {
    const h = chess.history(), el = $('.strip', root);
    el.innerHTML = h.length ? h.map((s, i) => `${i % 2 ? '' : `<b>${i / 2 + 1}.</b>`}<span class="${i === h.length - 1 ? 'on' : ''}">${s}</span>`).join('') : '<em>Moves appear here</em>';
    el.scrollLeft = el.scrollWidth; el.scrollTop = el.scrollHeight;
  }
  function draw(animate = true) {
    const last = chess.history({ verbose: true }).at(-1);
    board.set({ fen: chess.fen(), last: last && [last.from, last.to], movable: over ? null : you, arrows: hintArrow ? [hintArrow] : [] }, { animate });
    bars(); strip();
  }
  function tick(mover) { // the mover just finished: bank the time and add the increment
    if (!clock) return;
    const now = performance.now();
    if (chess.history().length > 2) g.left[mover] = Math.max(0, g.left[mover] - (now - since)) + clock[1] * 1000;
    since = now;
  }
  function done(m, mover) {
    tick(mover); hintArrow = null; sound(soundFor(m)); save(); draw(m.color !== you || !board.el.classList.contains('still'));
    if (chess.isGameOver()) return finish();
    if (chess.turn() !== you) botTurn();
  }
  function userMove(m) {
    if (over || chess.turn() !== you) return;
    engine?.stop(); // a hint search may still be running
    done(chess.move(m), you);
  }
  async function botTurn() {
    const token = ++turn; thinking = true; bars();
    try {
      engine = await getEngine();
      if (!alive || token !== turn) return;
      const t = performance.now(), low = clock && leftOf(other(you)) < 20000;
      const lan = await botMove(engine, chess, low ? { ...bot, ms: Math.min(bot.ms || 0, 120) || undefined } : bot, ctx.book);
      const pause = (low ? 150 : 450 + Math.random() * 500) - (performance.now() - t);
      if (pause > 0) await wait(pause);
      if (!alive || over || token !== turn || !lan) return;
      thinking = false;
      done(chess.move({ from: lan.slice(0, 2), to: lan.slice(2, 4), promotion: lan[4] }), other(you));
    } catch { if (alive && token === turn) { thinking = false; bars(); toast('The engine did not load. Check your connection and tap the opponent to retry.'); } }
  }
  function outcome() {
    if (chess.isCheckmate()) return [chess.turn() === 'w' ? '0-1' : '1-0', 'checkmate'];
    if (chess.isStalemate()) return ['1/2-1/2', 'stalemate'];
    if (chess.isInsufficientMaterial()) return ['1/2-1/2', 'insufficient material'];
    if (chess.isThreefoldRepetition()) return ['1/2-1/2', 'threefold repetition'];
    return ['1/2-1/2', 'the fifty-move rule'];
  }
  async function finish(forced) {
    over = true; thinking = false; turn++;
    const [result, reason] = forced || outcome(), won = result === (you === 'w' ? '1-0' : '0-1'), draw_ = result === '1/2-1/2';
    current.set(null);
    const sans = chess.history();
    const rec = { id: g.id, at: Date.now(), kind: 'bot', bot: bot.id, you, white: you === 'w' ? 'You' : bot.name, black: you === 'b' ? 'You' : bot.name, sans, result, reason, takebacks: g.takebacks, hints: g.hints, review: null };
    if (sans.length > 1) saveGame(rec);
    draw(); sound(won ? 'win' : 'end');
    if (sans.length < 2) return ctx.go('home');
    await wait(500); if (!alive) return;
    const v = await sheet(`<div class="result" style="--field:${FIELD[bot.id]}">${avatar(bot.id)}<div><h2>${won ? 'You won' : draw_ ? 'Draw' : `${bot.name} won`}</h2><p>By ${esc(reason)}, in ${Math.ceil(sans.length / 2)} moves</p></div></div>
      <button class="btn main big" data-v="review">Review game</button><div class="pair"><button class="btn" data-v="again">Rematch</button><button class="btn" data-v="home">New opponent</button></div>`);
    if (v === 'again') { newGame(bot.id, other(you), g.clock); ctx.go('game'); }
    else if (v === 'home') ctx.go('home');
    else if (v === 'review' || v === null) ctx.go('review', rec.id);
  }

  root.onclick = async e => {
    if (e.target.closest('[data-side=opp]') && engineState.error) return chess.turn() === you ? getEngine().catch(() => {}) : botTurn();
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'leave') ctx.go('home');
    else if (a === 'flip') board.flip();
    else if (over) return;
    else if (a === 'undo') {
      if (chess.history().length < (you === 'w' ? 1 : 2)) return;
      thinking = false; turn++; engine?.stop(); chess.undo(); if (chess.turn() !== you) chess.undo();
      g.takebacks++; hintArrow = null; since = performance.now(); save(); draw();
    } else if (a === 'hint') {
      if (chess.turn() !== you) return;
      const n = chess.history().length;
      try {
        if (!engineState.ready) toast('Loading the engine');
        engine = await getEngine(); const r = await engine.search({ fen: chess.fen(), depth: 14, ms: 1200 });
        if (!alive || over || chess.history().length !== n || !r.best) return;
        g.hints++; hintArrow = { from: r.best.slice(0, 2), to: r.best.slice(2, 4) }; save(); draw(false);
      } catch { toast('The engine did not load. Check your connection.'); }
    } else if (a === 'resign') {
      const v = await sheet(`<h2>Resign this game?</h2><p>${bot.name} gets the win. You can still review the game afterwards.</p><button class="btn main" data-v="yes">Resign</button><button class="btn" data-v="">Keep playing</button>`);
      if (v === 'yes' && !over) { engine?.stop(); finish([you === 'w' ? '0-1' : '1-0', 'resignation']); }
    }
  };
  const timer = clock && setInterval(() => {
    if (!running()) return;
    const c = chess.turn(), left = leftOf(c), el = $(`time[data-c=${c}]`, root);
    if (el) { el.textContent = fmt(left); el.classList.toggle('low', left < 20000); }
    if (left <= 0) {
      const rival = other(c), bare = chess.board().flat().filter(p => p && p.color === rival).length === 1;
      engine?.stop(); finish(bare ? ['1/2-1/2', 'time against a lone king'] : [c === 'w' ? '0-1' : '1-0', 'time']);
    }
  }, 100);
  const off = onEngine(() => alive && bars());
  draw(false);
  getEngine().then(u => { engine = u; }).catch(() => {});
  if (chess.isGameOver()) finish(); else if (chess.turn() !== you) botTurn();
  return () => { alive = false; off(); clearInterval(timer); if (clock && !over && running()) { const c = chess.turn(); g.left[c] = leftOf(c); save(); } if (!over) engine?.stop(); };
}
