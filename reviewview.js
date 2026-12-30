// The review screens: summary, move by move with the coach, free exploring, and practice.
import { Chess } from './chess.js';
import { botById } from './bots.js';
import { Board } from './board.js';
import { avatar, icon } from './art.js';
import { piece } from './pieces.js';
import { getEngine, engineState, onEngine } from './engine.js';
import { LABELS, chance, reviewGame } from './review.js';
import { savedComment } from './coach.js';
import { play as sound, soundFor, unlockSound } from './sound.js';
import { settings, gameById, saveGame } from './store.js';
import { reasonText, playerName } from './play.js';
import { addReview } from './spaced.js';
import { L, T, san, openingName, thePiece } from './i18n.js';
import { $, copyText, esc, evalText, lanOf, pct, sheet, toast } from './ui.js';

export const PHASES = [['Opening', 'Apertura'], ['Middlegame', 'Medio juego'], ['Endgame', 'Final']];
const BAD = ['inaccuracy', 'mistake', 'miss', 'blunder'];
const mark = l => `<i class="mark l-${l}">${LABELS[l].mark}</i>`;

// ---- Running a review in the background -------------------------------------------
let job = null;
export function cancelReview() { if (job) { job.dead = true; getEngine().then(e => e.stop()).catch(() => {}); job = null; } }
function startReview(game, book, depth) {
  if (job?.id === game.id) return job;
  cancelReview();
  const j = job = { id: game.id, done: 0, total: game.sans.length, white: [], on: null };
  j.promise = getEngine().then(engine => reviewGame({
    sans: game.sans, startFen: game.startFen, engine, book, depth, cancelled: () => j.dead,
    onPly: (p, n, total) => { j.done = n; j.total = total; j.white.push(p.white); j.on?.(); },
  })).then(r => { if (r && !j.dead) { saveGame({ ...game, review: { ...r, depth } }); keepMistakes(game, r); } return r; }).finally(() => { if (job === j) job = null; });
  return j;
}

// Your two worst moves of a game come back in the daily review.
function keepMistakes(game, r) {
  if (!game.you || game.sample) return;
  r.plies.filter(p => p.color === game.you && ['mistake', 'miss', 'blunder'].includes(p.label) && p.best).sort((a, b) => b.loss - a.loss).slice(0, 2).forEach(p => addReview({ k: 'g', game: game.id, n: p.n }));
}

function graph(list, { n = null, key = [], plies = [] } = {}) {
  const w = Math.max(1, list.length), pts = [0.52, ...list].map((y, i) => `${i},${(100 - y * 100).toFixed(1)}`);
  return `<div class="graph" data-graph><svg viewBox="0 0 ${w} 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0,100 L${pts.join(' L')} L${list.length},100Z"/><path class="mid" d="M0,50H${w}" vector-effect="non-scaling-stroke"/></svg>
    ${key.map(k => `<i class="pt l-${plies[k - 1].label}" style="left:${k / w * 100}%;top:${100 - list[k - 1] * 100}%"></i>`).join('')}${n == null ? '' : `<u style="left:${n / w * 100}%"></u>`}</div>`;
}

export function reviewView(root, ctx, id) {
  const game = gameById(id) || ctx.sample(id); if (!game) { ctx.go('games'); return; }
  let cleanup = null, alive = true;
  const open = (fn, ...a) => { cleanup?.(); cleanup = fn(...a) || null; root.scrollTop = 0; };
  const names = { w: playerName(game, 'w'), b: playerName(game, 'b') };
  const face = c => game.kind === 'bot' && c !== game.you ? avatar(game.bot) : `<span class="ava you">${piece(c, 'k')}</span>`;


  // While the engine works.
  function running(depth = settings.depth) {
    const draw = () => {
      if (!alive) return;
      const j = job, load = !engineState.ready, p = load ? engineState.progress : j ? j.done / Math.max(1, j.total) : 0;
      root.innerHTML = `<div class="page narrow"><header class="top"><button class="round" data-a="games" aria-label="${L('Back to games', 'Volver a las partidas')}">${icon('back')}</button><h1>${L('Reviewing', 'Revisando')}</h1></header>
        <p>${L(`${esc(names.w)} against ${esc(names.b)}, ${Math.ceil(game.sans.length / 2)} moves`, `${esc(names.w)} contra ${esc(names.b)}, ${Math.ceil(game.sans.length / 2)} jugadas`)}</p>
        ${graph(j?.white || [])}<div class="prog"><i style="width:${p * 100}%"></i></div>
        <p class="dim" aria-live="polite">${engineState.error ? `${L('The engine did not load', 'El motor no cargó')}: ${esc(engineState.error)}` : load ? `${L('Loading the engine', 'Cargando el motor')}, ${Math.round(p * 100)}%` : L(`Move ${Math.ceil((j?.done || 0) / 2)} of ${Math.ceil((j?.total || 0) / 2)}`, `Jugada ${Math.ceil((j?.done || 0) / 2)} de ${Math.ceil((j?.total || 0) / 2)}`)}</p>
        ${engineState.error ? `<button class="btn main" data-a="retry">${L('Try again', 'Intentar de nuevo')}</button>` : ''}</div>`;
    };
    const go = () => { const j = startReview(game, ctx.book, depth); j.on = draw; draw(); j.promise.then(r => { if (r && alive) { game.review = r; open(summary, r); } }).catch(() => draw()); };
    const off = onEngine(draw);
    root.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'games') ctx.go('games'); if (a === 'retry') go(); };
    go(); return () => { off(); if (job) job.on = null; };
  }

  // Accuracy, estimated level, move labels, phases and key moments.
  function summary(r) {
    const mine = game.you || 'w', theirs = mine === 'w' ? 'b' : 'w', cols = [mine, theirs], todo = lessons(r).length;
    const phase = v => v == null ? '<span class="dim">–</span>' : `<span class="ph"><i style="width:${v}%"></i><b>${Math.round(v)}</b></span>`;
    const wins = c => (c === game.you && game.kind === 'bot' ? L('You won', 'Ganaste') : L(`${names[c]} won`, `Ganó ${names[c]}`)), result = { '1-0': wins('w'), '0-1': wins('b'), '1/2-1/2': L('Draw', 'Tablas') }[game.result] || L('Unfinished', 'Sin terminar');
    root.innerHTML = `<div class="page review">
      <header class="top"><button class="round" data-a="games" aria-label="${L('Back to games', 'Volver a las partidas')}">${icon('back')}</button><h1>${L('Game review', 'Revisión')}</h1><button class="round" data-a="more" aria-label="${L('More options', 'Más opciones')}">${icon('copy')}</button></header>
      <section class="score">${cols.map(c => `<div class="${c === mine ? 'lead' : ''}">${face(c)}<strong>${esc(names[c])}</strong><b class="acc">${pct(r[c].accuracy)}</b><small>${L('accuracy', 'precisión')}</small><span class="lv">${r[c].level ? L(`Level about ${r[c].level}`, `Nivel de unos ${r[c].level}`) : L('Too short to rate', 'Muy corta para medir')}</span></div>`).join('')}</section>
      <p class="line">${esc(result)}${game.reason ? L(` by ${esc(game.reason)}`, ` por ${esc(reasonText(game.reason))}`) : ''}${r.opening ? `. ${esc(openingName(r.opening.name))} (${r.opening.eco})` : ''}</p>
      ${graph(r.plies.map(p => p.white), { key: r.key, plies: r.plies })}
      <div class="cta"><button class="btn main big" data-a="moves">${L('Go through the moves', 'Ver jugada por jugada')}</button>${todo ? `<button class="btn" data-a="practice">${icon('target')}${L(`Practice ${todo} ${todo === 1 ? 'mistake' : 'mistakes'}`, `Practicar ${todo} ${todo === 1 ? 'error' : 'errores'}`)}</button>` : ''}</div>
      <div class="cols"><section><h2>${L('Move quality', 'Calidad de las jugadas')}</h2><div class="labels">${Object.keys(LABELS).filter(k => k !== 'forced' || r.w.counts.forced + r.b.counts.forced).map(k => `<div><span>${T(LABELS[k].name)}</span><b class="t-${k}">${r[mine].counts[k]}</b>${mark(k)}<b class="t-${k}">${r[theirs].counts[k]}</b></div>`).join('')}</div></section>
      <section><h2>${L('By phase', 'Por fase')}</h2><div class="phases">${PHASES.map((t, i) => `<div><span>${T(t)}</span>${phase(r[mine].phases[i])}${phase(r[theirs].phases[i])}</div>`).join('')}</div>
      ${r.key.length ? `<h2>${L('Key moments', 'Momentos clave')}</h2><div class="keys">${r.key.map(n => { const p = r.plies[n - 1]; return `<button data-n="${n}">${mark(p.label)}<span><strong>${Math.ceil(n / 2)}${n % 2 ? '.' : '…'} ${esc(san(p.san))}</strong><small>${T(LABELS[p.label].name)}, ${esc(names[p.color])}</small></span>${icon('next')}</button>`; }).join('')}</div>` : ''}</section></div>
      <p class="dim foot">${L("Accuracy uses Lichess's published formula. The level is a rough guess from one game, scaled to this app's opponents.", 'La precisión usa la fórmula publicada por Lichess. El nivel es una estimación aproximada de una sola partida, a la escala de los rivales de esta app.')}</p></div>`;
    root.onclick = async e => {
      const a = e.target.closest('[data-a]')?.dataset.a, k = e.target.closest('[data-n]'), gr = e.target.closest('[data-graph]');
      if (k) return open(moves, r, +k.dataset.n);
      if (gr) { const b = gr.getBoundingClientRect(); return open(moves, r, Math.round((e.clientX - b.left) / b.width * r.plies.length)); }
      if (a === 'games') ctx.go('games'); else if (a === 'moves') open(moves, r, 0); else if (a === 'practice') open(practice, r);
      else if (a === 'more') {
        const v = await sheet(`<h2>${L('This game', 'Esta partida')}</h2><button class="btn" data-v="board">${L('Open on the analysis board', 'Abrir en el tablero de análisis')}</button><button class="btn" data-v="pgn">${L('Copy PGN', 'Copiar PGN')}</button>${game.sample ? '' : `<button class="btn" data-v="deep">${L('Review again, deeper', 'Revisar otra vez, más a fondo')}</button>`}<button class="btn" data-v="">${L('Close', 'Cerrar')}</button>`);
        if (v === 'board') ctx.go('analysis', { startFen: game.startFen, sans: game.sans, at: 0, flip: game.you === 'b', back: 'review', backArg: game.id });
        if (v === 'pgn') copyText(pgnOf(game), 'PGN');
        if (v === 'deep') { game.review = null; open(running, 18); }
      }
    };
    return null;
  }

  const lessons = r => r.plies.filter(p => BAD.includes(p.label) && p.best && (game.you ? p.color === game.you : true));
  const fens = () => { const c = game.startFen ? new Chess(game.startFen) : new Chess(), out = [c.fen()]; for (const s of game.sans) { c.move(s); out.push(c.fen()); } return out; };
  const evalbar = '<div class="evalbar" aria-hidden="true"><i></i><b></b></div>';
  function setEval(p) {
    const bar = $('.evalbar', root), i = bar.firstElementChild, b = bar.lastElementChild, up = (p.white >= 0.5) !== bar.classList.contains('flip');
    i.style.height = `${Math.max(3, Math.min(97, p.white * 100))}%`; b.textContent = evalText(p).replace(/[+−]/, ''); b.className = up ? 'lo' : 'hi'; b.classList.toggle('onw', p.white >= 0.5);
  }

  // Step through the game. Moving a piece on the board starts a side line.
  function moves(r, start) {
    const F = fens(), total = r.plies.length; let n = start, side = null, showBest = false, timer = 0, token = 0;
    root.innerHTML = `<div class="game two rev"><div class="stage"><div class="coach" aria-live="polite"></div><div class="boardrow">${evalbar}<div class="host"></div></div>
      <div class="gwrap"></div><div class="nav"><button data-a="first" aria-label="${L('First move', 'Primera jugada')}">${icon('first')}</button><button data-a="prev" aria-label="${L('Previous move', 'Jugada anterior')}">${icon('prev')}</button><button data-a="next" class="go" aria-label="${L('Next move', 'Jugada siguiente')}">${icon('next')}</button><button data-a="last" aria-label="${L('Last move', 'Última jugada')}">${icon('last')}</button></div></div>
      <div class="side"><div class="tools"><button data-a="summary">${icon('back')}${L('Summary', 'Resumen')}</button><button data-a="best">${icon('star')}${L('Best line', 'Mejor línea')}</button><button data-a="key">${icon('chart')}${L('Next key', 'Clave')}</button><button data-a="flip">${icon('flip')}${L('Flip', 'Girar')}</button>${lessons(r).length ? `<button data-a="practice">${icon('target')}${L('Practice', 'Practicar')}</button>` : ''}</div>
      <div class="sheetlist" role="list">${r.plies.map((p, i) => `${i % 2 ? '' : `<b>${i / 2 + 1}.</b>`}<button data-n="${p.n}">${esc(san(p.san))}${p.label === 'best' || p.label === 'excellent' || p.label === 'good' || p.label === 'forced' ? '' : mark(p.label)}</button>`).join('')}</div></div></div>`;
    const board = new Board($('.host', root), { onMove: m => explore(m), dots: () => settings.dots, autoQueen: () => settings.queen });
    const setFlip = v => { board.flip(v); $('.evalbar', root).classList.toggle('flip', v); };
    setFlip(game.you === 'b');

    function draw(animate = true) {
      const p = r.plies[n - 1], coach = $('.coach', root);
      if (side) return drawSide(animate);
      const best = p && !LABELS[p.label].good && p.best ? [{ ...lanOf(p.best), kind: 'best' }] : [];
      board.set({ fen: F[n], last: p && [p.lan.slice(0, 2), p.lan.slice(2, 4)], badge: p && { sq: p.lan.slice(2, 4), label: p.label }, movable: 'both', arrows: best }, { animate });
      setEval(p || { white: 0.52, cp: 30, mate: null });
      coach.className = `coach${p ? ` c-${p.label}` : ''}`;
      coach.innerHTML = p ? `${mark(p.label)}<div><strong>${esc(san(p.san))} ${T(LABELS[p.label].says)}</strong><p>${esc(savedComment(game, p.n))}</p></div><em>${evalText(p)}</em>`
        : `<i class="mark l-book">${icon('play')}</i><div><strong>${L('Start of the game', 'Inicio de la partida')}</strong><p>${L('Step forward, or tap the graph to jump. Move any piece to try your own idea.', 'Avanza, o toca la gráfica para saltar. Mueve cualquier pieza para probar tu propia idea.')}</p></div>`;
      $('.gwrap', root).innerHTML = graph(r.plies.map(x => x.white), { n, key: r.key, plies: r.plies });
      $('.sheetlist .on', root)?.classList.remove('on');
      const cur = $(`.sheetlist [data-n="${n}"]`, root);
      if (cur) { cur.classList.add('on'); const l = $('.sheetlist', root); l.scrollTop = cur.offsetTop - l.clientHeight / 2; }
    }
    function drawSide(animate) {
      const c = side.chess, last = c.history({ verbose: true }).at(-1), coach = $('.coach', root), t = ++token, shown = c.history().slice(-7);
      const head = `<strong>${shown.length ? shown.map(x => esc(san(x))).join(' ') : L('Before the move', 'Antes de la jugada')}</strong>`;
      board.set({ fen: c.fen(), last: last && [last.from, last.to], movable: side.auto ? null : 'both', arrows: [] }, { animate });
      coach.className = 'coach c-side';
      const show = (text, val = '') => { coach.innerHTML = `<i class="mark l-forced">${icon('star')}</i><div>${head}<p>${text}</p></div><em>${val}</em>`; };
      if (side.auto) return show(L('The engine\'s line from here.', 'La línea del motor desde aquí.'));
      if (c.isGameOver()) return show(c.isCheckmate() ? L('Checkmate.', 'Jaque mate.') : L('Draw.', 'Tablas.'));
      show(engineState.ready ? L('Checking this line.', 'Revisando esta línea.') : L('Loading the engine.', 'Cargando el motor.'));
      getEngine().then(e => { e.stop(); return e.search({ fen: c.fen(), depth: 16, ms: 1500 }); }).then(res => {
        if (!alive || t !== token || !side || !res.lines[0]) return;
        const s = res.lines[0], w = c.turn() === 'w' ? 1 : -1, v = { cp: s.cp == null ? null : s.cp * w, mate: s.mate == null ? null : s.mate * w };
        const q = new Chess(c.fen()), pv = []; for (const l of s.pv.slice(0, 5)) try { pv.push(q.move(lanOf(l)).san); } catch { break; }
        v.white = w > 0 ? chance(s) : 1 - chance(s); setEval(v);
        show(`${L('Best reply', 'Mejor respuesta')}: ${pv.map(x => esc(san(x))).join(' ')}`, evalText(v));
        board.state.arrows = [{ ...lanOf(s.pv[0]), kind: 'best' }]; board.drawArrows(board.state.arrows);
      }).catch(() => t === token && show(L('The engine did not load, so there is no evaluation.', 'El motor no cargó, así que no hay evaluación.')));
    }
    function explore(m) {
      const nextPly = r.plies[n];
      if (!side && nextPly && nextPly.lan.startsWith(m.from + m.to) && (!nextPly.lan[4] || nextPly.lan[4] === m.promotion)) return go(n + 1);
      if (!side) side = { chess: new Chess(F[n]) };
      sound(soundFor(side.chess.move(m))); draw(!board.el.classList.contains('still')); navState();
    }
    function navState() { root.firstElementChild.classList.toggle('siding', !!side); $('[data-a=summary]', root).innerHTML = side ? `${icon('undo')}${L('To game', 'A la partida')}` : `${icon('back')}${L('Summary', 'Resumen')}`; }
    function leaveSide() { clearInterval(timer); side = null; token++; navState(); }
    function go(k) {
      k = Math.max(0, Math.min(total, k)); const fwd = k === n + 1 && !side; leaveSide(); n = k; draw();
      if (fwd && n) { const p = r.plies[n - 1]; sound(soundFor({ san: p.san, captured: p.san.includes('x') })); }
    }
    function playBest() {
      const p = r.plies[Math.max(0, n - 1)]; if (!p?.line.length) return;
      leaveSide(); const line = [...p.line]; side = { chess: new Chess(F[p.n - 1]), auto: true }; navState(); draw();
      timer = setInterval(() => {
        const l = line.shift(); let m = null; try { m = l && side.chess.move(lanOf(l)); } catch { m = null; }
        if (!m) { clearInterval(timer); side.auto = false; } else sound(soundFor(m));
        draw();
      }, 850);
    }
    draw(false);
    const act = a => {
      if (a === 'summary') { if (side) { leaveSide(); draw(); } else open(summary, r); }
      else if (a === 'first') go(0); else if (a === 'last') go(total);
      else if (a === 'next') side ? (leaveSide(), draw()) : go(n + 1);
      else if (a === 'prev') { if (side && !side.auto && side.chess.history().length > 1) { side.chess.undo(); draw(); } else if (side) { leaveSide(); draw(); } else go(n - 1); }
      else if (a === 'flip') setFlip(!board.flipped);
      else if (a === 'key') { const k = r.key.find(x => x > n) ?? r.key[0]; k ? go(k) : toast(L('No big swings in this game', 'No hubo cambios grandes en esta partida')); }
      else if (a === 'best') playBest();
      else if (a === 'practice') open(practice, r);
    };
    root.onclick = e => {
      unlockSound();
      const k = e.target.closest('[data-n]'), gr = e.target.closest('[data-graph]'), a = e.target.closest('[data-a]')?.dataset.a;
      if (k) go(+k.dataset.n); else if (gr) { const b = gr.getBoundingClientRect(); go(Math.round((e.clientX - b.left) / b.width * total)); } else if (a) act(a);
    };
    const keys = e => { if (e.target.closest?.('.board') && board.kbd) return; if (e.key === 'ArrowRight') act('next'); else if (e.key === 'ArrowLeft') act('prev'); };
    document.addEventListener('keydown', keys);
    return () => { clearInterval(timer); token++; document.removeEventListener('keydown', keys); };
  }

  // Replay your own mistakes and find something better.
  function practice(r) {
    const F = fens(), list = lessons(r); let i = 0, solved = 0, tried = false, busy = false, state = 'ask';
    root.innerHTML = `<div class="game two rev"><div class="stage"><div class="coach" aria-live="polite"></div><div class="host"></div><div class="tools prac"></div></div><div class="side"><div class="dots">${list.map(() => '<i></i>').join('')}</div></div></div>`;
    const board = new Board($('.host', root), { onMove: m => attempt(m), dots: () => settings.dots, autoQueen: () => settings.queen });
    const say = (l, head, text, m = l) => { const c = $('.coach', root); c.className = `coach c-${l}`; c.innerHTML = `<i class="mark l-${m}">${LABELS[m].mark}</i><div><strong>${head}</strong><p>${text}</p></div><em>${i + 1}/${list.length}</em>`; };
    const tools = (...b) => { $('.prac', root).innerHTML = b.map(([a, ic, t, cls = '']) => `<button data-a="${a}" class="${cls}">${icon(ic)}${t}</button>`).join(''); };
    function ask(animate = true) {
      const p = list[i]; if (!p) return end();
      state = 'ask'; board.flip(p.color === 'b');
      board.set({ fen: F[p.n - 1], last: p.n > 1 ? [r.plies[p.n - 2].lan.slice(0, 2), r.plies[p.n - 2].lan.slice(2, 4)] : null, movable: p.color }, { animate });
      say(p.label, game.you ? L(`You played ${esc(san(p.san))}`, `Jugaste ${esc(san(p.san))}`) : L(`${esc(names[p.color])} played ${esc(san(p.san))}`, `${esc(names[p.color])} jugó ${esc(san(p.san))}`), `${T(LABELS[p.label].name)}. ${L(`Find a better move for ${p.color === 'w' ? 'White' : 'Black'}.`, `Encuentra algo mejor para las ${p.color === 'w' ? 'blancas' : 'negras'}.`)}`);
      tools(['quit', 'back', L('Review', 'Revisión')], ['hint', 'bulb', L('Hint', 'Pista')], ['show', 'star', L('Show it', 'Mostrar')]);
    }
    async function attempt(m) {
      const p = list[i]; if (busy || state !== 'ask') return;
      const c = new Chess(F[p.n - 1]), mv = c.move(m); sound(soundFor(mv));
      board.set({ fen: c.fen(), last: [mv.from, mv.to], movable: null });
      let ok = mv.lan === p.best || c.isCheckmate();
      if (!ok && mv.lan !== p.lan) {
        busy = true; say('forced', `${esc(san(mv.san))}`, engineState.ready ? L('Checking your move.', 'Revisando tu jugada.') : L('Loading the engine.', 'Cargando el motor.'));
        try {
          const e = await getEngine(), before = await e.search({ fen: F[p.n - 1], depth: 14, ms: 1500 }), after = c.isGameOver() ? null : await e.search({ fen: c.fen(), depth: 14, ms: 1500 });
          const a = after ? 1 - chance(after.lines[0]) : 0.5; ok = chance(before.lines[0]) - a <= 0.04;
        } catch { ok = false; }
        busy = false; if (!alive || list[i] !== p) return;
      }
      if (ok) {
        state = 'done'; if (!tried) solved++; mark_(tried ? 'half' : 'ok'); sound('right');
        const b = new Chess(F[p.n - 1]).move(lanOf(p.best));
        board.set({ fen: c.fen(), last: [mv.from, mv.to], badge: { sq: mv.to, label: mv.lan === p.best ? 'best' : 'excellent' }, movable: null });
        say('best', L(`${esc(san(mv.san))} is right`, `${esc(san(mv.san))} es correcta`), mv.lan === p.best ? L('That is the engine\'s first choice.', 'Es la primera opción del motor.') : L(`That works too. The engine\'s first choice was ${esc(san(b.san))}.`, `También funciona. La primera opción del motor era ${esc(san(b.san))}.`));
        tools(['quit', 'back', L('Review', 'Revisión')], ['next', 'next', i + 1 < list.length ? L('Next', 'Siguiente') : L('Finish', 'Terminar'), 'go']);
      } else {
        tried = true; sound('wrong'); say('blunder', L(`${esc(san(mv.san))} is not it`, `${esc(san(mv.san))} no es`), mv.lan === p.lan ? L('That is the move from the game. Try another.', 'Esa es la jugada de la partida. Prueba otra.') : L('There is something clearly better. Try again.', 'Hay algo claramente mejor. Intenta otra vez.'), 'mistake');
        setTimeout(() => { if (alive && list[i] === p && state === 'ask') { const c2 = $('.coach', root).innerHTML, k = $('.coach', root).className; ask(); $('.coach', root).innerHTML = c2; $('.coach', root).className = k; } }, 900);
      }
    }
    const mark_ = c => { $(`.dots i:nth-child(${i + 1})`, root).className = c; };
    function end() {
      root.innerHTML = `<div class="page narrow endcard"><h1>${L(`${solved} of ${list.length} on the first try`, `${solved} de ${list.length} al primer intento`)}</h1><p>${solved === list.length ? L('Every one found. Play the next level up.', 'Las encontraste todas. Prueba el siguiente nivel.') : L('Run it again later. Seeing the same position twice is what makes it stick.', 'Repítelo más tarde. Ver la misma posición dos veces es lo que hace que se quede.')}</p><button class="btn main big" data-a="again">${L('Practice again', 'Practicar otra vez')}</button><button class="btn" data-a="quit">${L('Back to review', 'Volver a la revisión')}</button></div>`;
    }
    ask(false);
    root.onclick = e => {
      unlockSound(); const a = e.target.closest('[data-a]')?.dataset.a, p = list[i];
      if (a === 'quit') open(summary, r);
      else if (a === 'again') open(practice, r);
      else if (busy || !p) return;
      else if (a === 'next') { i++; tried = false; ask(); }
      else if (a === 'hint') { tried = true; const s = p.best.slice(0, 2); board.state.arrows = []; board.sel = null; say(p.label, L('Hint', 'Pista'), L(`Look at ${thePiece(board.chess.get(s).type)} on ${s}.`, `Fíjate en ${thePiece(board.chess.get(s).type)} de ${s}.`)); }
      else if (a === 'show') {
        state = 'done'; mark_('no'); const c = new Chess(F[p.n - 1]), mv = c.move(lanOf(p.best)); sound(soundFor(mv));
        board.set({ fen: c.fen(), last: [mv.from, mv.to], badge: { sq: mv.to, label: 'best' }, movable: null });
        say('best', L(`${esc(san(mv.san))} was the move`, `La jugada era ${esc(san(mv.san))}`), esc(savedComment(game, p.n))); tools(['quit', 'back', L('Review', 'Revisión')], ['next', 'next', i + 1 < list.length ? L('Next', 'Siguiente') : L('Finish', 'Terminar'), 'go']);
      }
    };
    return null;
  }
  if (game.review) open(summary, game.review); else open(running);
  return () => { alive = false; cleanup?.(); };
}

export function pgnOf(g) {
  const d = new Date(g.at), q = s => String(s).replace(/["\\]/g, ''), day = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  const tags = [['Event', g.kind === 'bot' ? `Jaque, level ${botById(g.bot).level}` : g.kind === 'local' ? 'Jaque, two players' : 'Imported game'], ['Date', g.sample ? '1858.??.??' : day], ['White', g.white], ['Black', g.black], ['Result', g.result || '*']];
  if (g.startFen) tags.push(['SetUp', '1'], ['FEN', g.startFen]);
  const c = g.startFen ? new Chess(g.startFen) : new Chess(), first = c.moveNumber(), blackFirst = c.turn() === 'b';
  const body = g.sans.map((s, i) => { const k = i + (blackFirst ? 1 : 0); return k % 2 ? (i === 0 ? `${first}... ${s}` : s) : `${first + k / 2}. ${s}`; }).join(' ');
  return `${tags.map(([k, v]) => `[${k} "${q(v)}"]`).join('\n')}\n\n${body} ${g.result || '*'}\n`;
}
