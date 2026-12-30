// Game review: turns engine scores into move labels, accuracy, an estimated level,
// phase scores, key moments and coach comments. No UI in here.
import { Chess } from './chess.js';
import { exchange, VAL } from './coach.js';

export const LABELS = {
  // name: [English, Spanish]; says: how the coach announces it after the move's name.
  brilliant:  { name: ['Brilliant', 'Brillante'],     says: ['is brilliant', 'es brillante'],            mark: '!!', good: true },
  great:      { name: ['Great', 'Genial'],            says: ['is a great move', 'es una gran jugada'],   mark: '!',  good: true },
  best:       { name: ['Best', 'Mejor'],              says: ['is the best move', 'es la mejor jugada'],  mark: '★',  good: true },
  excellent:  { name: ['Excellent', 'Excelente'],     says: ['is excellent', 'es excelente'],            mark: '✓',  good: true },
  good:       { name: ['Good', 'Buena'],              says: ['is a good move', 'es una buena jugada'],   mark: '•',  good: true },
  book:       { name: ['Book', 'De libro'],           says: ['is a book move', 'es de libro'],           mark: 'B',  good: true },
  forced:     { name: ['Forced', 'Forzada'],          says: ['is forced', 'es forzada'],                 mark: '→',  good: true },
  inaccuracy: { name: ['Inaccuracy', 'Imprecisión'],  says: ['is an inaccuracy', 'es una imprecisión'],  mark: '?!', good: false },
  mistake:    { name: ['Mistake', 'Error'],           says: ['is a mistake', 'es un error'],             mark: '?',  good: false },
  miss:       { name: ['Miss', 'Oportunidad perdida'], says: ['is a miss', 'deja pasar la oportunidad'], mark: '×',  good: false },
  blunder:    { name: ['Blunder', 'Error grave'],     says: ['is a blunder', 'es un error grave'],       mark: '??', good: false },
};

// Winning chances (0-1) from an engine score; Lichess's published curve.
export const chance = s => s.mate != null ? (s.mate > 0 ? 1 : 0)
  : 1 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, s.cp))));
const flip = s => ({ cp: s.cp == null ? null : -s.cp, mate: s.mate == null ? null : -s.mate });

// Did this move leave a piece (not a pawn) that the opponent can really win?
function sacrifice(move) {
  const after = new Chess(move.after), won = move.captured ? VAL[move.captured] : 0, them = after.turn();
  // When the piece that moved was itself under attack, anything else that was already
  // hanging is the price of a fork, not an offer.
  const before = new Chess(move.before);
  let hanging = () => false;
  if (before.isAttacked(move.from, them)) {
    const f = move.before.split(' '); f[1] = them; f[3] = '-';
    try { const passed = new Chess(f.join(' ')); hanging = sq => sq !== move.to && exchange(passed, sq) >= 2; } catch { /* the mover was in check */ }
  }
  let worst = 0;
  for (const m of after.moves({ verbose: true })) {
    if (!m.captured || m.captured === 'p' || hanging(m.to)) continue;
    worst = Math.max(worst, exchange(after, m.to));
  }
  return worst - won >= 2;
}

// Moves anyone would find: taking something free, saving an attacked piece, or stepping
// out of check with hardly any choice. They can be the only good move without being "Great".
function obvious(move, legalCount) {
  const before = new Chess(move.before), them = move.color === 'w' ? 'b' : 'w';
  if (before.inCheck() && legalCount <= 3) return true;
  if (move.captured && exchange(before, move.to) >= 3) return true;
  return !move.captured && move.piece !== 'k' && move.piece !== 'p' && before.attackers(move.from, them)
    .some(s => VAL[before.get(s).type] < VAL[move.piece] || !before.isAttacked(move.from, move.color));
}

// ---- Labels --------------------------------------------------------------------
function label(p, prev) {
  const { move, before, second, loss, chanceAfter, chanceBefore, isBest, legalCount } = p;
  if (move.san.endsWith('#')) return 'best';
  if (p.book && loss <= 0.1) return 'book'; // named lines that simply lose are judged like any move
  if (legalCount === 1) return 'forced';
  if (loss <= 0.02) {
    const prior = prev && prev.move, recapture = prior && prior.captured && prior.to === move.to;
    const secondChance = second ? chance(second) : 1;
    if (!recapture && chanceAfter >= 0.5 && secondChance < 0.95 && !move.promotion && sacrifice(move)) return 'brilliant';
    if (isBest && !recapture && chanceAfter >= 0.35 && chanceBefore - secondChance >= 0.15 && secondChance < 0.75 && !obvious(move, legalCount)) return 'great';
    return isBest ? 'best' : 'excellent';
  }
  if (p.after.mate < 0 && !(before.mate < 0) && chanceBefore >= 0.12) return 'blunder'; // walked into a forced mate
  if (loss <= 0.05) return 'good';
  if (loss <= 0.10) return 'inaccuracy';
  // The opponent had just slipped and the reply gave the gift back, without ending up
  // worse than before the gift: a missed chance rather than a blunder.
  if (prev && prev.label !== 'book' && prev.loss > 0.10 && chanceAfter >= (1 - prev.chanceBefore) - 0.05 && chanceAfter >= 0.35) return 'miss';
  if (before.mate > 0 && chanceAfter >= 0.35) return 'miss';
  return loss <= 0.20 ? 'mistake' : 'blunder';
}

// ---- Accuracy: Lichess's published method ----------------------------------------
const moveAccuracy = (b, a) => b <= a ? 100 : Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * (b - a) * 100) - 3.1669 + 1));
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const stdev = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };

function gameAccuracy(plies, color) {
  const win = [0.5138, ...plies.map(p => p.white)].map(x => x * 100);
  const size = Math.max(2, Math.min(8, Math.floor(plies.length / 10)));
  const list = plies.map((p, i) => {
    const start = Math.max(0, Math.min(i + 2 - size, win.length - size));
    return { p, w: Math.max(0.5, Math.min(12, stdev(win.slice(start, start + size)))) };
  }).filter(x => x.p.color === color);
  if (!list.length) return null;
  const weighted = list.reduce((s, x) => s + x.p.accuracy * x.w, 0) / list.reduce((s, x) => s + x.w, 0);
  const harmonic = list.length / list.reduce((s, x) => s + 1 / Math.max(1, x.p.accuracy), 0);
  return (weighted + harmonic) / 2;
}

// ---- Phases: Lichess's divider, simplified ----------------------------------------
function phaseOf(fen, reached) {
  const board = fen.split(' ')[0], pieces = (board.match(/[nbrq]/gi) || []).length, rows = board.split('/');
  const back = (rows[7].match(/[A-Z]/g) || []).length < 4 || (rows[0].match(/[a-z]/g) || []).length < 4;
  const p = pieces <= 6 ? 2 : pieces <= 10 || back ? 1 : 0;
  return Math.max(p, reached);
}

// Rough playing level for one game. The curve was fitted to games between this app's
// own levels (tools/fit-level.mjs), so treat it as a hint and not a rating.
export const LEVEL_FIT = { points: [[50, 100], [61, 200], [66, 450], [72, 750], [77, 1050], [84, 1400], [89, 1800], [93, 2200], [99, 3000]] };
export function levelFrom(acc, moves) {
  if (acc == null || moves < 8) return null;
  const p = LEVEL_FIT.points;
  if (acc <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (acc <= p[i][0]) {
    const [x0, y0] = p[i - 1], [x1, y1] = p[i];
    return Math.round((y0 + (y1 - y0) * (acc - x0) / (x1 - x0)) / 50) * 50;
  }
  return p.at(-1)[1];
}

// ---- The whole review ----------------------------------------------------------------
// sans: the game's moves. onPly(ply, done, total) fires as each move is judged.
export async function reviewGame({ sans, startFen, engine, book, depth = 14, onPly, cancelled }) {
  const game = startFen ? new Chess(startFen) : new Chess();
  const moves = sans.map(s => game.move(s));
  const evals = [];
  const evaluate = async fen => {
    const c = new Chess(fen);
    if (c.isCheckmate()) return { over: true, cp: null, mate: 0, lines: [] };
    if (c.isStalemate() || c.isInsufficientMaterial()) return { over: true, cp: 0, mate: null, lines: [] };
    const r = await engine.search({ fen, depth, multipv: 2, ms: depth > 16 ? 6000 : 2500 });
    return { cp: r.lines[0]?.cp ?? 0, mate: r.lines[0]?.mate ?? null, lines: r.lines };
  };
  const plies = [];
  let inBook = !startFen, phase = 0;
  for (let i = 0; i <= moves.length; i++) {
    if (cancelled?.()) return null;
    evals[i] = await evaluate(i < moves.length ? moves[i].before : moves[i - 1]?.after);
    if (cancelled?.()) return null;
    if (i === 0) continue;
    const move = moves[i - 1], b = evals[i - 1], a = evals[i], prev = plies[i - 2];
    const mine = a.mate === 0 && a.over ? { cp: null, mate: 1 } : flip(a); // after the move, mover's view
    if (a.over && a.mate === 0) mine.delivered = true;
    const best = b.lines[0], isBest = best?.pv[0] === move.lan;
    const chanceBefore = chance(b), chanceAfter = mine.delivered ? 1 : chance(mine);
    const loss = isBest || mine.delivered ? 0 : Math.max(0, chanceBefore - chanceAfter);
    phase = phaseOf(move.before, phase);
    if (inBook) inBook = !!book?.has(move.after);
    const p = {
      n: i, color: move.color, san: move.san, move, before: { cp: b.cp, mate: b.mate }, after: mine,
      second: b.lines[1] ? { cp: b.lines[1].cp, mate: b.lines[1].mate } : null,
      best: best ? best.pv[0] : null, bestLine: best ? best.pv.slice(0, 8) : [], reply: a.lines[0]?.pv.slice(0, 8) || [],
      isBest, chanceBefore, chanceAfter, loss, phase, book: inBook,
      legalCount: new Chess(move.before).moves().length,
      white: move.color === 'w' ? chanceAfter : 1 - chanceAfter,
      accuracy: loss === 0 ? 100 : moveAccuracy(chanceBefore, chanceAfter),
    };
    p.label = label(p, prev);
    plies.push(p);
    onPly?.(p, i, moves.length);
  }
  return summarize(plies, book, moves);
}

function summarize(plies, book, moves) {
  const side = c => {
    const mine = plies.filter(p => p.color === c), counts = {};
    for (const k in LABELS) counts[k] = mine.filter(p => p.label === k).length;
    const accuracy = gameAccuracy(plies, c);
    const phases = [0, 1, 2].map(ph => { const x = mine.filter(p => p.phase === ph); return x.length ? mean(x.map(p => p.accuracy)) : null; });
    return { accuracy, counts, phases, level: levelFrom(accuracy, mine.length), moves: mine.length };
  };
  let opening = null;
  for (const m of moves) opening = book?.name(m.after) || opening;
  // Key moments: the biggest swings, plus anything brilliant or great, in game order.
  const key = [...plies].filter(p => p.loss >= 0.1 || p.label === 'brilliant' || p.label === 'great')
    .sort((a, b) => (b.label === 'brilliant') - (a.label === 'brilliant') || Math.max(b.loss, 0.12) - Math.max(a.loss, 0.12))
    .slice(0, 8).map(p => p.n).sort((a, b) => a - b);
  return { w: side('w'), b: side('b'), opening, key, plies: plies.map(slim) };
}

// What gets saved: enough to draw every review screen without the engine.
const round = x => Math.round(x * 1000) / 1000;
const slim = p => ({
  n: p.n, color: p.color, san: p.san, lan: p.move.lan, label: p.label, phase: p.phase,
  cp: p.color === 'w' ? p.after.cp : p.after.cp == null ? null : -p.after.cp,
  mate: p.after.delivered ? 0 : p.after.mate == null ? null : p.color === 'w' ? p.after.mate : -p.after.mate,
  white: round(p.white), loss: round(p.loss), acc: Math.round(p.accuracy), best: p.best, line: p.bestLine, reply: p.reply, ...(p.second && { sec: round(chance(p.second)) }),
}); // comments are written when they are shown (coach.js), so they follow the language
