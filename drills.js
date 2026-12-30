// Endings played out against full-strength Stockfish: the list, and the game itself.
import { Chess } from './chess.js';
import { DRILLS } from './drilldata.js';
import { Frame, praise } from './session.js';
import { getEngine, engineState } from './engine.js';
import { icon, RANKS } from './art.js';
import { piece } from './pieces.js';
import { play as sound, soundFor } from './sound.js';
import { progress, saveProgress, markActive } from './store.js';
import { ending } from './learn.js';
import { L, T, es } from './i18n.js';
import { esc, lanOf, other, starRow } from './ui.js';
export { DRILLS };

const GROUPS = [['mates', ['Checkmates', 'Mates'], 'q'], ['pawns', ['Pawn endings', 'Finales de peones'], 'p'], ['rooks', ['Rook endings', 'Finales de torres'], 'r'], ['queens', ['Queen endings', 'Finales de damas'], 'q'], ['bishops', ['Bishop endings', 'Finales de alfiles'], 'b']];
const goalText = d => (d.goal === 'mate' ? L('Give checkmate', 'Da jaque mate') : d.goal === 'win' ? L('Win it', 'Gánalo') : L(`Hold for ${d.moves} moves`, `Aguanta ${d.moves} jugadas`));

export function drillsView(root, ctx) {
  root.innerHTML = `<div class="page"><header class="top"><button class="round" data-go="learn" aria-label="${L('Back', 'Volver')}">${icon('back')}</button><h1>${L('Endings', 'Finales')}</h1><span class="round"></span></header>
    <p class="line">${L('You against Stockfish at full strength, from positions every player should know. Three stars: no take-backs, and as fast as the book.', 'Tú contra Stockfish a plena potencia, desde posiciones que todo jugador debe conocer. Tres estrellas: sin deshacer jugadas y tan rápido como el libro.')}</p>
    ${GROUPS.map(([g, t, p]) => `<h2>${T(t)}</h2><ol class="lessons">${DRILLS.filter(d => d.group === g).map(d => { const r = progress.drills[d.id]; return `<li><button data-drill="${d.id}" class="${r ? 'done' : ''}"><span class="tile pc">${piece(d.you, p)}</span><span><strong>${esc(T(d.name))}</strong><small>${goalText(d)}, ${T(RANKS[d.level - 1].level).toLowerCase()}</small></span>${r ? starRow(r.stars) : icon('next')}</button></li>`; }).join('')}</ol>`).join('')}</div>`;
  root.onclick = e => { const d = e.target.closest('[data-drill]'); if (d) ctx.go('drill', d.dataset.drill); };
}

export function drillView(root, ctx, id) {
  const d = DRILLS.find(x => x.id === id); if (!d) { ctx.go('drills'); return; }
  const host = RANKS[d.level - 1].host, f = new Frame(root, { face: host, onClose: () => ctx.go('drills') });
  (async () => {
    const r = await playDrill(f, d); if (!f.alive || r === 'skip') return; f.stop();
    const i = DRILLS.indexOf(d), nx = DRILLS.slice(i + 1).concat(DRILLS).find(x => !progress.drills[x.id]);
    ending(root, { host, title: T(d.name), extra: starRow(r.stars), text: d.goal === 'draw' ? L('Half a point saved against the strongest player on this phone.', 'Medio punto salvado contra el jugador más fuerte de este teléfono.') : L(`Won in ${r.moves} moves. The book needs about ${d.par}.`, `Ganaste en ${r.moves} jugadas. El libro necesita unas ${d.par}.`), buttons: [...(nx ? [['next', `${L('Next', 'Siguiente')}: ${esc(T(nx.name))}`, 1]] : []), ['again', L('Play it again', 'Jugarlo otra vez')], ['list', L('All endings', 'Todos los finales')]], on: a => (a === 'next' ? ctx.go('drill', nx.id) : a === 'again' ? ctx.go('drill', id) : ctx.go('drills')) });
  })();
  return () => f.stop();
}

// Plays one ending inside a Frame. Resolves with { stars, moves } or 'skip'.
export async function playDrill(f, d, { text = '', skip = false } = {}) {
  let c, n, backs = 0, hinted = false, state = 'play'; f.keep = ['skip', 'undo', 'again', 'tip', 'hint'];
  const hadQueen = new RegExp(d.you === 'w' ? 'Q' : 'q').test(d.fen.split(' ')[0]); // then the pawn or the rook has to fall
  const you = d.you, last = () => c.history({ verbose: true }).at(-1);
  const show = (animate = true, extra = {}) => { const m = last(); f.board.set({ fen: c.fen(), last: m && [m.from, m.to], movable: c.turn() === you && state === 'play' ? you : null, ...extra }, { animate }); f.info(d.goal === 'draw' ? `${n}/${d.moves}` : `${n}`); };
  const tools = () => f.foot(`<div class="tools">${[['undo', 'undo', L('Take back', 'Deshacer')], ['tip', 'bulb', L('How', 'Cómo')], ['hint', 'star', L('Best move', 'Mejor jugada')], ['again', 'again', L('Start over', 'Reiniciar')], ...(skip ? [['skip', 'next', L('Skip', 'Saltar')]] : [])].map(([a, i, t]) => `<button data-a="${a}">${icon(i)}${t}</button>`).join('')}</div>`);
  const reset = () => { c = new Chess(d.fen); n = 0; state = 'play'; };
  const intro = () => f.talk(`<strong>${goalText(d)}.</strong> ${text || T(d.tip)}`);
  const material = col => c.board().flat().filter(p => p && p.color === col && p.type !== 'k').map(p => p.type);
  const undo = () => { if (!c.history().length) return; c.undo(); if (c.turn() !== you) c.undo(); if (c.turn() === you) n = Math.max(0, n - 1); else { /* the engine opened the game */ } backs++; state = 'play'; };
  reset(); f.board.flip(you === 'b'); show(false); intro(); tools(); await f.pause(300);
  const lost = (en, sp) => { state = 'over'; sound('wrong'); show(true); f.talk(`${L(en, sp)} ${L('Take it back and look again.', 'Deshaz la jugada y mira otra vez.')}`, 'no'); };
  for (;;) {
    if (f.held?.a === 'skip') { f.keep = null; f.held = null; return 'skip'; }
    if (state === 'play' && c.turn() !== you && !f.held) {
      let r; try { if (!engineState.ready) f.info(L('Loading', 'Cargando')); const e = await getEngine(); const t = performance.now(); r = await e.search({ fen: c.fen(), depth: 24, ms: 650 }); if (!f.alive) return 'skip'; const left = 420 - (performance.now() - t); if (left > 0) await f.pause(left); }
      catch { f.talk(L('The engine did not load. Check your connection.', 'El motor no cargó. Revisa tu conexión.'), 'no'); state = 'over'; continue; }
      const s = r.lines[0]; if (!s || !r.best) { state = 'over'; continue; }
      const mine = material(you), theirs = material(other(you)), good = s.mate != null ? s.mate < 0 : s.cp <= -900;
      if (d.goal === 'draw') {
        if (s.mate > 0 || s.cp >= 400) { lost('Now Stockfish is winning.', 'Ahora gana Stockfish.'); continue; }
        if (n >= d.moves) { const m = c.move(lanOf(r.best)); sound(soundFor(m)); break; }
      } else {
        if (s.mate == null && s.cp > -60) { lost('The win is gone. This is a draw now.', 'Se escapó la victoria. Ahora son tablas.'); continue; }
        if (d.goal === 'win' && ((!theirs.length && mine.some(t => 'qr'.includes(t))) || (good && !hadQueen && mine.includes('q') && !theirs.some(t => 'qrbn'.includes(t))))) break;
      }
      const m = c.move(lanOf(r.best)); sound(soundFor(m)); show();
      if (c.isCheckmate()) { lost('Checkmate.', 'Jaque mate.'); continue; }
      if (c.isDraw()) { if (d.goal === 'draw') break; lost('A draw.', 'Tablas.'); }
      continue;
    }
    const ev = await f.event();
    if (ev.a === 'skip') { f.keep = null; return 'skip'; }
    if (ev.a === 'again') { reset(); backs = 0; hinted = false; show(); intro(); }
    else if (ev.a === 'undo') { undo(); show(); if (state === 'play') f.talk(`<strong>${goalText(d)}.</strong>`, 'soft'); }
    else if (ev.a === 'tip') f.talk(T(d.tip), 'soft');
    else if (ev.a === 'hint') { if (state !== 'play' || c.turn() !== you) continue; const e = await getEngine(), r = await e.search({ fen: c.fen(), depth: 24, ms: 900 }); if (!f.alive) return 'skip'; if (r.best) { hinted = true; f.board.update({ arrows: [{ from: r.best.slice(0, 2), to: r.best.slice(2, 4), kind: 'g' }] }); } }
    else if (ev.a === 'move' && state === 'play') {
      const m = c.move(ev.m); n++; sound(soundFor(m)); show(!f.board.el.classList.contains('still'));
      if (c.isCheckmate()) break;
      if (c.isStalemate()) { if (d.goal === 'draw') break; lost('Stalemate: a draw.', 'Ahogado: tablas.'); }
      else if (c.isDraw()) { if (d.goal === 'draw') break; lost(c.isInsufficientMaterial() ? 'Not enough pieces left to win.' : 'A draw by repetition or by the fifty-move rule.', c.isInsufficientMaterial() ? 'Ya no quedan piezas para ganar.' : 'Tablas por repetición o por la regla de las cincuenta jugadas.'); }
    }
  }
  state = 'over'; f.keep = null; f.held = null; const stars = Math.max(1, (d.goal === 'draw' || n <= d.par ? 3 : n <= d.par * 1.7 ? 2 : 1) - (backs || hinted ? 1 : 0)), old = progress.drills[d.id];
  progress.drills[d.id] = { stars: Math.max(stars, old?.stars || 0), moves: Math.min(n, old?.moves || 999) }; markActive(); saveProgress();
  show(true); sound('right'); f.talk(`<strong>${praise()}</strong> ${d.goal === 'draw' ? L('Stockfish could not break through.', 'Stockfish no pudo romper tu defensa.') : c.isCheckmate() ? L(`Checkmate in ${n}.`, `Jaque mate en ${n}.`) : L('The rest is easy.', 'Lo demás es fácil.')}`, 'ok'); await f.next();
  return { stars, moves: n };
}
