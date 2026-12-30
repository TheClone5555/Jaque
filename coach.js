// Writes the coach's one or two sentences about a move. Every claim here is checked on
// the board first (material counted along the engine's line, forks looked up square by
// square), so the comment never says more than the position shows.
import { Chess } from './chess.js';

export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const CENTER = ['d4', 'e4', 'd5', 'e5'];
const apply = (c, lan) => { try { return c.move({ from: lan.slice(0, 2), to: lan.slice(2, 4), promotion: lan[4] }); } catch { return null; } };
const gained = m => (m.captured ? VAL[m.captured] : 0) + (m.promotion ? VAL[m.promotion] - 1 : 0);

// Net material the side to move wins by capturing on `sq` and trading there.
export function exchange(chess, sq) {
  const target = chess.get(sq);
  if (!target) return 0;
  const caps = chess.moves({ verbose: true }).filter(m => m.to === sq && m.captured);
  if (!caps.length) return 0;
  const m = caps.sort((a, b) => VAL[a.piece] - VAL[b.piece])[0];
  chess.move({ from: m.from, to: m.to, promotion: m.promotion });
  const gain = VAL[target.type] - exchange(chess, sq);
  chess.undo();
  return Math.max(0, gain);
}

// Plays a line and reports what `side` has won by the last quiet moment.
function follow(fen, line, side) {
  const c = new Chess(fen), steps = [], all = []; let net = 0, settled = 0, count = 0;
  for (const lan of line) {
    const m = apply(c, lan); if (!m) break;
    const v = gained(m);
    if (v) { net += m.color === side ? v : -v; all.push(m); }
    steps.push(m);
    if (!v && !c.inCheck()) { settled = net; count = all.length; }
  }
  const mated = c.isCheckmate();
  return { net: settled, taken: all.slice(0, count), steps, mate: mated && steps.at(-1).color === side };
}

// "a piece", "the exchange": what a material gain of n amounts to.
function amount(n, taken, side) {
  const won = taken.filter(m => m.color === side).map(m => m.captured), lost = taken.filter(m => m.color !== side).map(m => m.captured);
  if (n >= 8) return won.includes('q') && !lost.includes('q') ? 'the queen' : 'a lot of material';
  if (n >= 5) return won.includes('r') || won.includes('q') ? 'a rook or more' : 'a lot of material';
  const pawns = won.every(t => t === 'p');
  if (n >= 3) return pawns ? 'several pawns' : 'a piece';
  if (n === 2) return pawns ? 'two pawns' : won.includes('r') && !lost.includes('r') ? 'the exchange' : 'material';
  return pawns ? 'a pawn' : 'a little material';
}

// Enemy pieces that the piece now on its square attacks and that are worth attacking.
function fork(move) {
  const c = new Chess(move.after), hits = [], them = move.color === 'w' ? 'b' : 'w', mine = VAL[move.promotion || move.piece];
  if (c.isAttacked(move.to, them)) {
    const guarded = c.isAttacked(move.to, move.color);
    const cheap = c.attackers(move.to, them).some(s => c.get(s).type !== 'k' && VAL[c.get(s).type] <= mine);
    if (!guarded || cheap) return [];
  }
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color === move.color || p.type === 'p') continue;
    if (!c.attackers(p.square, move.color).includes(move.to)) continue;
    if (p.type === 'k' || VAL[p.type] > mine || !c.isAttacked(p.square, them)) hits.push(p);
  }
  return hits.length < 2 ? [] : hits.sort((a, b) => (b.type === 'k') - (a.type === 'k') || VAL[b.type] - VAL[a.type]);
}

// What a line achieves for `side`: a phrase that follows a move's name or "it".
// `prev` is the move just before the line, so that taking back is not called winning.
function idea(fen, line, side, prev) {
  const f = follow(fen, line, side), first = f.steps[0];
  if (!first) return null;
  if (first.san.endsWith('#')) return 'is checkmate';
  if (f.mate) return `forces mate: ${f.steps.map(m => m.san).join(' ')}`;
  const owed = prev?.captured ? VAL[prev.captured] : 0, net = f.net - owed;
  if (owed && first.to === prev.to) return net >= 1 ? `takes back on ${first.to} and comes out ahead` : `takes back on ${first.to}`;
  const fk = fork(first);
  if (fk.length && net >= 1) return `forks the ${NAME[fk[0].type]} and the ${NAME[fk[1].type]}`;
  if (net >= 1) return first.captured && f.net >= VAL[first.captured] ? `wins the ${NAME[first.captured]} on ${first.to}` : `wins ${amount(net, f.taken, side)}`;
  if (first.san.startsWith('O-O')) return 'gets the king to safety';
  if (first.captured && f.net === 0) return `trades on ${first.to} and keeps the balance`;
  return null;
}

const words = c => c >= 0.93 ? 'winning' : c >= 0.75 ? 'much better' : c >= 0.6 ? 'better' : c > 0.4 ? 'about equal' : c > 0.25 ? 'worse' : c > 0.07 ? 'much worse' : 'losing';
const chanceOf = s => s.mate != null ? (s.mate > 0 ? 1 : 0) : 1 / (1 + Math.exp(-0.00368208 * s.cp));

// What a move does on its own, without looking at any line.
function plain(m, prev) {
  if (m.san.startsWith('O-O')) return 'Castling tucks the king away and brings the rook into play.';
  if (m.captured && prev?.captured && prev.to === m.to) return `Takes back on ${m.to}.`;
  const fk = fork(m);
  if (fk.length) return `The ${NAME[m.promotion || m.piece]} attacks the ${NAME[fk[0].type]} and the ${NAME[fk[1].type]} at once.`;
  if (m.promotion) return `The pawn becomes a ${NAME[m.promotion]}.`;
  if (m.captured) return `Takes the ${NAME[m.captured]} on ${m.to}.`;
  const after = new Chess(m.after);
  if (after.inCheck()) return 'Gives check, so the reply is limited.';
  if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === (m.color === 'w' ? '1' : '8')) return `Brings the ${NAME[m.piece]} off the back rank and into the game.`;
  if (m.piece === 'p' && CENTER.includes(m.to)) return 'Takes space in the center.';
  if (m.piece === 'r') {
    const pawns = after.board().flat().filter(p => p?.type === 'p' && p.square[0] === m.to[0]).length;
    if (!pawns) return 'Puts the rook on an open file.';
  }
  return null;
}

// `you` is the color the reader played ('w' or 'b'), or null when they played neither.
export function coach(p, prevPly, you) {
  const m = p.move, prev = prevPly?.move, side = m.color, opp = side === 'w' ? 'b' : 'w', mine = side === you;
  const who = c => c === you ? 'you' : c === 'w' ? 'White' : 'Black';
  const S = who(side), be = mine ? 'are' : 'is', v = (a, b) => mine ? a : b, Cap = s => s[0].toUpperCase() + s.slice(1);
  const best = p.best && !p.isBest ? apply(new Chess(m.before), p.best) : null;
  const bestIdea = () => idea(m.before, p.bestLine, side, prev);
  const out = [];

  if (m.san.endsWith('#')) return 'Checkmate. Nothing beats that.';
  if (p.label === 'book') return ['Known opening theory.', plain(m, prev)].filter(Boolean).join(' ');
  if (p.label === 'forced') return 'The only legal move.';

  if (p.label === 'brilliant') {
    out.push(`A sound sacrifice: ${S} ${v('give', 'gives')} up material and ${v('are', 'is')} still ${words(p.chanceAfter)}.`);
    if (p.after.mate > 0) out.push(p.after.mate === 1 ? 'Mate follows next move.' : `It leads to mate in ${p.after.mate}.`);
    return out.join(' ');
  }
  if (p.label === 'great') {
    const w = bestIdea();
    out.push(w ? `The one move that works. It ${w}.` : 'The one move that works here.');
    const c = chanceOf(p.second);
    out.push(c >= 0.6 ? 'Everything else gives away much of the advantage.' : `Anything else leaves ${mine ? 'you' : S} ${words(c)}.`);
    return out.join(' ');
  }
  if (p.label === 'best' || p.label === 'excellent') {
    if (p.before.mate > 0 && p.after.mate > p.before.mate + 1 && best) return `Still winning, but ${best.san} was mate in ${p.before.mate}.`;
    if (p.after.mate > 0) return p.after.mate === 1 ? 'Mate follows next move.' : `Keeps a forced mate in ${p.after.mate}.`;
    const w = p.isBest && (p.chanceAfter > 0.3 || m.captured) ? bestIdea() : null;
    if (w && !/^takes back|^trades/.test(w)) return `This ${w}.`;
    return plain(m, prev) || (p.label === 'best' ? 'The engine picks this one too.' : 'About as good as the top choice.');
  }
  if (p.label === 'good') {
    out.push(plain(m, prev) || 'A reasonable move.');
    if (best) { const w = bestIdea(); out.push(`${best.san} was a little stronger${w ? `: it ${w}` : ''}.`); }
    return out.join(' ');
  }

  // Inaccuracy, mistake, miss, blunder: what goes wrong first, then what was better.
  const hit = p.reply.length ? follow(m.after, p.reply, opp) : null, r = hit?.steps[0], lost = hit ? hit.net - gained(m) : 0;
  if (p.after.mate < 0) out.push(`This allows mate in ${-p.after.mate}${r ? `, starting with ${r.san}` : ''}.`);
  else if (p.before.mate > 0) out.push(`${Cap(S)} had mate in ${p.before.mate} and let it go.`);
  else if (p.label === 'miss') out.push(`${Cap(who(opp))} had just slipped, and this lets the chance go.`);
  else if (r && lost >= 1) {
    const fk = fork(r);
    if (fk.length) out.push(`${r.san} hits the ${NAME[fk[0].type]} and the ${NAME[fk[1].type]} at once, and ${S} ${v('lose', 'loses')} ${amount(lost, hit.taken, opp)}.`);
    else if (r.captured && !m.captured && exchange(new Chess(m.after), r.to) >= Math.min(2, VAL[r.captured])) out.push(`This leaves the ${NAME[r.captured]} on ${r.to} hanging to ${r.san}.`);
    else out.push(`After ${r.san}, ${S} ${v('lose', 'loses')} ${amount(lost, hit.taken, opp)}.`);
  } else {
    const from = words(p.chanceBefore), to = words(p.chanceAfter);
    if (from !== to) out.push(`${Cap(S)} ${v('go', 'goes')} from ${from} to ${to}${r && p.label !== 'inaccuracy' ? ` after ${r.san}` : ''}.`);
    else out.push(p.label === 'inaccuracy' ? 'This gives a little ground.' : `This gives ground${r ? ` after ${r.san}` : ''}.`);
  }
  if (best) { const w = bestIdea(); out.push(w ? `${best.san} ${w}.` : `${best.san} was the move.`); }
  return out.join(' ');
}
