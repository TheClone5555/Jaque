// Writes the coach's one or two sentences about a move, in the reader's language. Every
// claim here is checked on the board first (material counted along the engine's line,
// forks looked up square by square), so a comment never says more than the position shows.
import { Chess } from './chess.js';
import { L, es, san, pieceName, thePiece, toPiece } from './i18n.js';

export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const CENTER = ['d4', 'e4', 'd5', 'e5'];
const Cap = s => s[0].toUpperCase() + s.slice(1);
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
export function follow(fen, line, side) {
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
export function amount(n, taken, side) {
  const won = taken.filter(m => m.color === side).map(m => m.captured), lost = taken.filter(m => m.color !== side).map(m => m.captured);
  if (n >= 8) return won.includes('q') && !lost.includes('q') ? L('the queen', 'la dama') : L('a lot of material', 'mucho material');
  if (n >= 5) return won.includes('r') || won.includes('q') ? L('a rook or more', 'una torre o más') : L('a lot of material', 'mucho material');
  const pawns = won.every(t => t === 'p');
  if (n >= 3) return pawns ? L('several pawns', 'varios peones') : L('a piece', 'una pieza');
  if (n === 2) return pawns ? L('two pawns', 'dos peones') : won.includes('r') && !lost.includes('r') ? L('the exchange', 'la calidad') : L('material', 'material');
  return pawns ? L('a pawn', 'un peón') : L('a little material', 'un poco de material');
}

// Enemy pieces that the piece now on its square attacks and that are worth attacking.
export function fork(move) {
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
const both = fk => L(`${thePiece(fk[0].type)} and ${thePiece(fk[1].type)}`, `${toPiece(fk[0].type)} y ${toPiece(fk[1].type)}`);

// What a line achieves for `side`: a phrase that follows a move's name or "it".
// `prev` is the move just before the line, so that taking back is not called winning.
// kind says how much it matters: 'mate', 'win', 'back', 'trade', 'safe'.
export function idea(fen, line, side, prev, tell) {
  const f = follow(fen, line, side), first = f.steps[0], say = (kind, text) => { if (tell) tell.kind = kind; return text; };
  if (!first) return null;
  if (first.san.endsWith('#')) return say('mate', L('is checkmate', 'es jaque mate'));
  if (f.mate) return say('mate', `${L('forces mate', 'fuerza el mate')}: ${f.steps.map(m => san(m.san)).join(' ')}`);
  const owed = prev?.captured ? VAL[prev.captured] : 0, net = f.net - owed;
  if (tell) tell.net = net;
  if (owed && first.to === prev.to) return say('back', net >= 1 ? L(`takes back on ${first.to} and comes out ahead`, `retoma en ${first.to} y sale ganando`) : L(`takes back on ${first.to}`, `retoma en ${first.to}`));
  const fk = fork(first);
  if (fk.length && net >= 1) return say('win', L(`forks ${both(fk)}`, `ataca a la vez ${both(fk)}`));
  if (net >= 1) return say('win', first.captured && f.net >= VAL[first.captured] ? L(`wins ${thePiece(first.captured)} on ${first.to}`, `gana ${thePiece(first.captured)} de ${first.to}`) : L(`wins ${amount(net, f.taken, side)}`, `gana ${amount(net, f.taken, side)}`));
  if (first.san.startsWith('O-O')) return say('safe', L('gets the king to safety', 'pone al rey a salvo'));
  if (first.captured && f.net === 0) return say('trade', L(`trades on ${first.to} and keeps the balance`, `cambia en ${first.to} y mantiene el equilibrio`));
  return null;
}

export const words = c => c >= 0.93 ? L('winning', 'ganando') : c >= 0.75 ? L('much better', 'mucho mejor') : c >= 0.6 ? L('better', 'mejor') : c > 0.4 ? L('about equal', 'más o menos igual') : c > 0.25 ? L('worse', 'peor') : c > 0.07 ? L('much worse', 'mucho peor') : L('losing', 'perdiendo');
const chanceOf = s => s.mate != null ? (s.mate > 0 ? 1 : 0) : 1 / (1 + Math.exp(-0.00368208 * s.cp));

// What a move does on its own, without looking at any line.
export function plain(m, prev) {
  if (m.san.startsWith('O-O')) return L('Castling tucks the king away and brings the rook into play.', 'El enroque esconde al rey y mete la torre en juego.');
  if (m.captured && prev?.captured && prev.to === m.to) return L(`Takes back on ${m.to}.`, `Retoma en ${m.to}.`);
  const fk = fork(m);
  if (fk.length) return L(`${Cap(thePiece(m.promotion || m.piece))} attacks ${both(fk)} at once.`, `${Cap(thePiece(m.promotion || m.piece))} ataca a la vez ${both(fk)}.`);
  if (m.promotion) return L(`The pawn becomes a ${pieceName(m.promotion)}.`, `El peón se convierte en ${pieceName(m.promotion)}.`);
  if (m.captured) return L(`Takes ${thePiece(m.captured)} on ${m.to}.`, `Captura ${thePiece(m.captured)} de ${m.to}.`);
  const after = new Chess(m.after);
  if (after.inCheck()) return L('Gives check, so the reply is limited.', 'Da jaque, así que hay pocas respuestas.');
  if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === (m.color === 'w' ? '1' : '8')) return L(`Brings ${thePiece(m.piece)} off the back rank and into the game.`, `Saca ${thePiece(m.piece)} de la última fila y lo mete en juego.`);
  if (m.piece === 'p' && CENTER.includes(m.to)) return L('Takes space in the center.', 'Gana espacio en el centro.');
  if (m.piece === 'r') {
    const pawns = after.board().flat().filter(p => p?.type === 'p' && p.square[0] === m.to[0]).length;
    if (!pawns) return L('Puts the rook on an open file.', 'Pone la torre en una columna abierta.');
  }
  return null;
}

// Small pieces of advice for a quiet position, most urgent first. Each one is checked on the board.
export function nudges(fen, you, moves) {
  const c = new Chess(fen), them = you === 'w' ? 'b' : 'w', all = c.board().flat().filter(Boolean), home = you === 'w' ? '1' : '8', out = [];
  const sum = col => all.filter(p => p.color === col).reduce((s, p) => s + VAL[p.type], 0), lead = sum(you) - sum(them), big = all.filter(p => 'qrbn'.includes(p.type)).length;
  const loose = all.find(p => p.color === you && !'pk'.includes(p.type) && c.isAttacked(p.square, them) && !c.isAttacked(p.square, you)), fem = loose && 'rq'.includes(loose.type);
  if (loose) out.push(L(`${Cap(thePiece(loose.type))} on ${loose.square} is attacked and nothing protects it.`, `${Cap(thePiece(loose.type))} de ${loose.square} está ${fem ? 'atacada' : 'atacado'} y nadie ${fem ? 'la' : 'lo'} protege.`));
  if (c.turn() === you && c.moves().some(m => m.startsWith('O-O'))) out.push(L('You can castle now. A safe king makes everything easier.', 'Ya puedes enrocar. Con el rey seguro todo es más fácil.'));
  const asleep = moves < 24 && all.find(p => p.color === you && p.square[1] === home && (p.type === 'n' || p.type === 'b'));
  if (asleep) out.push(L(`${Cap(thePiece(asleep.type))} on ${asleep.square} is still at home. Give it a job.`, `${Cap(thePiece(asleep.type))} de ${asleep.square} sigue en casa. Dale trabajo.`));
  if (big <= 5) out.push(L('Few pieces are left. Bring your king closer to the action.', 'Quedan pocas piezas. Acerca tu rey a la acción.'));
  if (lead >= 3) out.push(L('You are ahead. Trades help you, risks do not.', 'Vas ganando material. Los cambios te ayudan, los riesgos no.'));
  if (lead <= -3) out.push(L('You are behind. Avoid trades and keep the game complicated.', 'Vas perdiendo material. Evita los cambios y complica la partida.'));
  const file = [...'decfbgah'].find(f => !all.some(p => p.type === 'p' && p.square[0] === f)), rook = all.filter(p => p.color === you && p.type === 'r');
  if (file && rook.length && !rook.some(r => r.square[0] === file)) out.push(L(`The ${file}-file is open. A rook would like it.`, `La columna ${file} está abierta. Le vendría bien una torre.`));
  out.push(L('Which of your pieces is doing the least?', '¿Cuál de tus piezas está haciendo menos?'), L('Look at every check and every capture, for both sides.', 'Mira cada jaque y cada captura, de los dos lados.'), L('What does your opponent want to do next?', '¿Qué quiere hacer ahora tu rival?'));
  return out;
}

// `you` is the color the reader played ('w' or 'b'), or null when they played neither.
export function coach(p, prevPly, you) {
  const m = p.move, prev = prevPly?.move, side = m.color, opp = side === 'w' ? 'b' : 'w', mine = side === you;
  // English: "you", "White". Spanish leaves out "tú" and uses the plural "las blancas".
  const who = c => c === you ? 'you' : c === 'w' ? 'White' : 'Black', quien = c => (c === 'w' ? 'las blancas' : 'las negras');
  const S = who(side), v = (a, b) => mine ? a : b, X = san, E = es();
  const sp = (c, tu, ellas) => (c === you ? tu : `${quien(c)} ${ellas}`); // "pierdes" / "las blancas pierden"
  const best = p.best && !p.isBest ? apply(new Chess(m.before), p.best) : null;
  const bestIdea = () => idea(m.before, p.bestLine, side, prev);
  const out = [];

  if (m.san.endsWith('#')) return L('Checkmate. Nothing beats that.', 'Jaque mate. No hay nada mejor.');
  if (p.label === 'book') return [L('Known opening theory.', 'Teoría conocida de la apertura.'), plain(m, prev)].filter(Boolean).join(' ');
  if (p.label === 'forced') return L('The only legal move.', 'La única jugada legal.');

  if (p.label === 'brilliant') {
    out.push(E ? `Un sacrificio correcto: ${sp(side, 'entregas material y sigues', 'entregan material y siguen')} ${words(p.chanceAfter)}.` : `A sound sacrifice: ${S} ${v('give', 'gives')} up material and ${v('are', 'is')} still ${words(p.chanceAfter)}.`);
    if (p.after.mate > 0) out.push(p.after.mate === 1 ? L('Mate follows next move.', 'Sigue mate en una.') : L(`It leads to mate in ${p.after.mate}.`, `Lleva a mate en ${p.after.mate}.`));
    return out.join(' ');
  }
  if (p.label === 'great') {
    const w = bestIdea();
    out.push(w ? L(`The one move that works. It ${w}.`, `La única jugada que funciona: ${w}.`) : L('The one move that works here.', 'La única jugada que funciona aquí.'));
    const c = p.second ? chanceOf(p.second) : p.secondChance;
    out.push(c == null || c >= 0.6 ? L('Everything else gives away much of the advantage.', 'Cualquier otra regala buena parte de la ventaja.') : L(`Anything else leaves ${S} ${words(c)}.`, mine ? `Cualquier otra te deja ${words(c)}.` : `Cualquier otra deja a ${quien(side)} ${words(c)}.`));
    return out.join(' ');
  }
  if (p.label === 'best' || p.label === 'excellent') {
    if (p.before.mate > 0 && p.after.mate > p.before.mate + 1 && best) return L(`Still winning, but ${X(best.san)} was mate in ${p.before.mate}.`, `Sigue ganando, pero ${X(best.san)} era mate en ${p.before.mate}.`);
    if (p.after.mate > 0) return p.after.mate === 1 ? L('Mate follows next move.', 'Sigue mate en una.') : L(`Keeps a forced mate in ${p.after.mate}.`, `Mantiene un mate forzado en ${p.after.mate}.`);
    const tell = {}, w = p.isBest && (p.chanceAfter > 0.3 || m.captured) ? idea(m.before, p.bestLine, side, prev, tell) : null;
    if (w && tell.kind !== 'back' && tell.kind !== 'trade') return L(`This ${w}.`, `${Cap(w)}.`);
    return plain(m, prev) || (p.label === 'best' ? L('The engine picks this one too.', 'También es la primera opción del motor.') : L('About as good as the top choice.', 'Casi tan buena como la mejor.'));
  }
  if (p.label === 'good') {
    out.push(plain(m, prev) || L('A reasonable move.', 'Una jugada razonable.'));
    if (best) { const w = bestIdea(); out.push(L(`${X(best.san)} was a little stronger${w ? `: it ${w}` : ''}.`, `${X(best.san)} era un poco mejor${w ? `: ${w}` : ''}.`)); }
    return out.join(' ');
  }

  // Inaccuracy, mistake, miss, blunder: what goes wrong first, then what was better.
  const hit = p.reply.length ? follow(m.after, p.reply, opp) : null, r = hit?.steps[0], R = r && X(r.san), lost = hit ? hit.net - gained(m) : 0;
  const loses = () => (E ? sp(side, 'pierdes', 'pierden') : `${S} ${v('lose', 'loses')}`) + ` ${amount(lost, hit.taken, opp)}`;
  if (p.after.mate < 0) out.push(L(`This allows mate in ${-p.after.mate}${r ? `, starting with ${R}` : ''}.`, `Esto permite mate en ${-p.after.mate}${r ? `, empezando con ${R}` : ''}.`));
  else if (p.before.mate > 0) out.push(E ? `${Cap(sp(side, `tenías mate en ${p.before.mate} y lo dejaste ir`, `tenían mate en ${p.before.mate} y lo dejaron ir`))}.` : `${Cap(S)} had mate in ${p.before.mate} and let it go.`);
  else if (p.label === 'miss') out.push(E ? `${Cap(sp(opp, 'acababas de fallar', 'acababan de fallar'))}, y esto deja pasar la oportunidad.` : `${Cap(who(opp))} had just slipped, and this lets the chance go.`);
  else if (r && lost >= 1) {
    const fk = fork(r);
    if (fk.length) out.push(L(`${R} hits ${both(fk)} at once, and ${loses()}.`, `${R} ataca a la vez ${both(fk)}, y ${loses()}.`));
    else if (r.captured && !m.captured && exchange(new Chess(m.after), r.to) >= Math.min(2, VAL[r.captured])) out.push(L(`This leaves ${thePiece(r.captured)} on ${r.to} hanging to ${R}.`, `Deja sin protección ${thePiece(r.captured)} de ${r.to}: sigue ${R}.`));
    else out.push(L(`After ${R}, ${loses()}.`, `Después de ${R}, ${loses()}.`));
  } else {
    const from = words(p.chanceBefore), to = words(p.chanceAfter), after = r && p.label !== 'inaccuracy';
    if (from !== to) out.push(E ? `${Cap(sp(side, 'pasas', 'pasan'))} de estar ${from} a estar ${to}${after ? ` después de ${R}` : ''}.` : `${Cap(S)} ${v('go', 'goes')} from ${from} to ${to}${after ? ` after ${R}` : ''}.`);
    else out.push(p.label === 'inaccuracy' ? L('This gives a little ground.', 'Esto cede un poco de terreno.') : L(`This gives ground${r ? ` after ${R}` : ''}.`, `Esto cede terreno${r ? ` después de ${R}` : ''}.`));
  }
  if (best) { const w = bestIdea(); out.push(w ? `${X(best.san)} ${w}.` : L(`${X(best.san)} was the move.`, `La jugada era ${X(best.san)}.`)); }
  return out.join(' ');
}

// The same comment, rebuilt from a saved review, so it follows the current language.
const cache = new WeakMap();
export function savedComment(game, n) {
  let ms = cache.get(game);
  if (!ms) { const c = game.startFen ? new Chess(game.startFen) : new Chess(); ms = game.sans.map(s => c.move(s)); cache.set(game, ms); }
  const P = game.review.plies, build = i => {
    const p = P[i]; if (!p) return null;
    const w = p.color === 'w', q = P[i - 1], view = m => (m == null ? null : w ? m : -m), white = q ? q.white : 0.52;
    return { move: ms[i], label: p.label, best: p.best, isBest: p.best === p.lan, bestLine: p.line || [], reply: p.reply || [], before: { mate: view(q?.mate) }, after: { mate: view(p.mate) }, chanceBefore: w ? white : 1 - white, chanceAfter: w ? p.white : 1 - p.white, second: null, secondChance: p.sec ?? null };
  };
  const p = build(n - 1); if (!p?.move) return P[n - 1]?.comment || '';
  try { return coach(p, build(n - 2), game.you); } catch { return P[n - 1].comment || ''; }
}
