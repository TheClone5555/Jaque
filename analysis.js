// The analysis board: move both sides freely, see the engine's best lines live, set up any
// position, and bring positions or games in and out as text.
import { Chess } from './chess.js';
import { Board, load } from './board.js';
import { icon } from './art.js';
import { piece } from './pieces.js';
import { getEngine, engineState, onEngine } from './engine.js';
import { chance } from './review.js';
import { play as sound, soundFor } from './sound.js';
import { settings } from './store.js';
import { L, san, colorName } from './i18n.js';
import { $, $$, copyText, esc, evalText, lanOf, seg, sheet, toast } from './ui.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
let kept = null; // the board stays as it was when you come back

export function analysisView(root, ctx, arg) {
  let S = arg || !kept ? { start: arg?.startFen || arg?.fen || START, line: [], n: 0, back: arg?.back || 'home', arg: arg?.backArg } : kept, on = true, token = 0, alive = true, engine = null, lines = [];
  if (arg?.first || arg?.sans) { const c = new Chess(S.start); for (const m of arg.sans || [lanOf(arg.first)]) { const x = c.move(m); S.line.push({ san: x.san, lan: x.lan, fen: c.fen() }); } S.n = arg.at ?? S.line.length; }
  kept = S; const fen = () => (S.n ? S.line[S.n - 1].fen : S.start);
  root.innerHTML = `<div class="game two rev ana"><div class="stage">
      <header class="top"><button class="round" data-a="back" aria-label="${L('Back', 'Volver')}">${icon('back')}</button><h2>${L('Analysis board', 'Tablero de análisis')}</h2><button class="round" data-a="more" aria-label="${L('Load and copy', 'Cargar y copiar')}">${icon('copy')}</button></header>
      <div class="pvs"></div>
      <div class="boardrow"><div class="evalbar" aria-hidden="true"><i></i><b></b></div><div class="host"></div></div></div>
    <div class="side"><div class="strip" aria-label="${L('Moves', 'Jugadas')}"></div>
      <div class="nav"><button data-a="first" aria-label="${L('Start', 'Inicio')}">${icon('first')}</button><button data-a="prev" aria-label="${L('Previous move', 'Jugada anterior')}">${icon('prev')}</button><button data-a="next" aria-label="${L('Next move', 'Jugada siguiente')}">${icon('next')}</button><button data-a="last" aria-label="${L('Last move', 'Última jugada')}">${icon('last')}</button></div>
      <div class="tools"><button data-a="edit">${icon('edit')}${L('Set up', 'Colocar')}</button><button data-a="flip">${icon('flip')}${L('Flip', 'Girar')}</button><button data-a="lines">${icon('eye')}${L('Engine', 'Motor')}</button><button data-a="reset">${icon('again')}${L('New', 'Nuevo')}</button></div></div></div>`;
  const board = new Board($('.host', root), { onMove: m => move(m), dots: () => settings.dots, autoQueen: () => settings.queen });
  const flip = v => { board.flip(v); $('.evalbar', root).classList.toggle('flip', board.flipped); };
  flip(arg?.flip ?? fen().split(' ')[1] === 'b');

  function draw(animate = true) {
    const last = S.n ? S.line[S.n - 1].lan : null;
    board.set({ fen: fen(), last: last && [last.slice(0, 2), last.slice(2, 4)], movable: 'both' }, { animate });
    const c = new Chess(S.start), from = c.moveNumber() * 2 - (c.turn() === 'w' ? 2 : 1), el = $('.strip', root);
    el.innerHTML = S.line.length ? S.line.map((m, i) => { const k = from + i; return `${k % 2 === 0 || !i ? `<b>${Math.floor(k / 2) + 1}${k % 2 ? '…' : '.'}</b>` : ''}<button data-n="${i + 1}" class="${i + 1 === S.n ? 'on' : ''}">${esc(san(m.san))}</button>`; }).join('') : `<em>${L('Move any piece to begin', 'Mueve cualquier pieza para empezar')}</em>`;
    const cur = $('.strip .on', root); if (cur) { el.scrollLeft = cur.offsetLeft - el.clientWidth / 2; el.scrollTop = cur.offsetTop - el.clientHeight / 2; }
    think();
  }
  function bar(v) {
    const b = $('.evalbar', root), i = b.firstElementChild, t = b.lastElementChild, up = (v.white >= 0.5) !== b.classList.contains('flip');
    i.style.height = `${Math.max(3, Math.min(97, v.white * 100))}%`; t.textContent = evalText(v).replace(/[+−]/, ''); t.className = up ? 'lo' : 'hi'; t.classList.toggle('onw', v.white >= 0.5);
  }
  function rows(text) {
    $('.pvs', root).innerHTML = text ? `<p>${text}</p>` : lines.map((l, i) => `<button data-pv="${i}"><b class="${l.white >= 0.5 ? 'w' : 'b'}">${evalText(l)}</b><span>${l.sans.map(s => esc(san(s))).join(' ')}</span></button>`).join('');
  }
  async function think() {
    const t = ++token, f = fen(), c = new Chess(f); engine?.stop(); lines = [];
    if (c.isGameOver()) { const w = c.isCheckmate() ? (c.turn() === 'w' ? 0 : 1) : 0.5; bar({ white: w, mate: c.isCheckmate() ? 0 : null, cp: 0 }); return rows(c.isCheckmate() ? L('Checkmate.', 'Jaque mate.') : L('Draw.', 'Tablas.')); }
    if (!on) return rows(L('Engine off. Think for yourself first.', 'Motor apagado. Primero piensa tú.'));
    if (!engineState.ready) rows(`${L('Loading the engine', 'Cargando el motor')} ${Math.round(engineState.progress * 100)}%`);
    const w = c.turn() === 'w' ? 1 : -1, take = ls => {
      if (!alive || t !== token) return;
      lines = ls.filter(Boolean).map(l => { const q = new Chess(f), sans = []; for (const u of l.pv.slice(0, 9)) { try { sans.push(q.move(lanOf(u)).san); } catch { break; } } return { cp: l.cp == null ? null : l.cp * w, mate: l.mate == null ? null : l.mate * w, white: w > 0 ? chance(l) : 1 - chance(l), sans, lan: l.pv[0], depth: l.depth }; });
      if (!lines.length) return; rows(); bar(lines[0]); board.update({ arrows: [{ from: lines[0].lan.slice(0, 2), to: lines[0].lan.slice(2, 4), kind: 'best' }] });
    };
    try {
      engine = await getEngine(); if (!alive || t !== token) return; let shown = 0;
      const r = await engine.search({ fen: f, depth: 26, ms: 15000, multipv: Math.min(3, c.moves().length), onInfo: ls => { const now = performance.now(); if (now - shown > 220) { shown = now; take(ls); } } });
      if (!r.stopped || r.lines.length) take(r.lines);
    } catch { if (alive && t === token) rows(L('The engine did not load. Check your connection.', 'El motor no cargó. Revisa tu conexión.')); }
  }
  function move(m) {
    const c = new Chess(fen()), x = c.move(m); sound(soundFor(x));
    if (S.line[S.n]?.lan !== x.lan) S.line = [...S.line.slice(0, S.n), { san: x.san, lan: x.lan, fen: c.fen() }];
    S.n++; draw(!board.el.classList.contains('still'));
  }
  const go = k => { S.n = Math.max(0, Math.min(S.line.length, k)); draw(); };
  const setStart = (f, ms = []) => { const c = new Chess(f); S.start = f; S.line = ms.map(s => { const x = c.move(s); return { san: x.san, lan: x.lan, fen: c.fen() }; }); S.n = 0; draw(false); };

  // ---- Setting up a position -------------------------------------------------------------
  function editor() {
    token++; engine?.stop(); let pos = fen().split(' ')[0], turn = fen().split(' ')[1], tool = null, held = null;
    const side = $('.side', root), old = side.innerHTML, c = load(`${pos} ${turn} - - 0 1`, true);
    const show = () => board.set({ fen: `${c.fen().split(' ')[0]} ${turn} - - 0 1`, loose: 1, tap: true, marks: held ? [[held, 'g']] : [] }, { animate: false });
    $('.pvs', root).innerHTML = `<p>${L('Choose a piece and tap the squares. With nothing chosen, tap a piece and then its new square.', 'Elige una pieza y toca las casillas. Sin pieza elegida, toca una pieza y luego su nueva casilla.')}</p>`;
    const ui = () => { side.innerHTML = `<div class="palette">${['w', 'b'].map(col => ['k', 'q', 'r', 'b', 'n', 'p'].map(t => `<button data-put="${col}${t}" aria-pressed="${tool === col + t}">${piece(col, t)}</button>`).join('')).join('')}</div>
      <div class="row">${seg('turn', turn, [['w', L('White to move', 'Mueven blancas')], ['b', L('Black to move', 'Mueven negras')]], L('Side to move', 'Bando que mueve'))}</div>
      <div class="tools"><button data-put="x" aria-pressed="${tool === 'x'}">${icon('trash')}${L('Erase', 'Borrar')}</button><button data-e="clear">${icon('close')}${L('Clear', 'Vaciar')}</button><button data-e="start">${icon('again')}${L('Start', 'Inicial')}</button></div>
      <p class="err" role="alert"></p><div class="pair"><button class="btn" data-e="cancel">${L('Cancel', 'Cancelar')}</button><button class="btn main" data-e="ok">${L('Analyze', 'Analizar')}</button></div>`; };
    const put = (sq, code) => { c.remove(sq); if (code !== 'x') c.put({ type: code[1], color: code[0] }, sq); };
    ui(); show(); root.firstElementChild.classList.add('editing');
    board.onTap = sq => {
      const at = c.get(sq);
      if (tool) put(sq, tool !== 'x' && at && at.color + at.type === tool ? 'x' : tool);
      else if (held) { if (held !== sq) { const p = c.get(held); c.remove(held); c.remove(sq); c.put(p, sq); } held = null; } else if (at) held = sq;
      sound('move'); show();
    };
    const leave = () => { root.firstElementChild.classList.remove('editing'); board.onTap = null; side.innerHTML = old; root.onclick = click; draw(false); };
    root.onclick = e => {
      const p = e.target.closest('[data-put]'), s = e.target.closest('[data-seg]'), a = e.target.closest('[data-e]')?.dataset.e;
      if (p) { tool = tool === p.dataset.put ? null : p.dataset.put; held = null; ui(); show(); }
      else if (s) { turn = s.dataset.v; ui(); show(); }
      else if (a === 'clear') { c.clear(); held = null; show(); } else if (a === 'start') { c.load(START); turn = 'w'; ui(); show(); }
      else if (a === 'cancel' || e.target.closest('[data-a=back]')) leave();
      else if (a === 'ok') {
        const at = (sq, t, col) => { const x = c.get(sq); return x && x.type === t && x.color === col; }, rights = `${at('e1', 'k', 'w') && at('h1', 'r', 'w') ? 'K' : ''}${at('e1', 'k', 'w') && at('a1', 'r', 'w') ? 'Q' : ''}${at('e8', 'k', 'b') && at('h8', 'r', 'b') ? 'k' : ''}${at('e8', 'k', 'b') && at('a8', 'r', 'b') ? 'q' : ''}` || '-';
        const f = `${c.fen().split(' ')[0]} ${turn} ${rights} - 0 1`, why = problem(f);
        if (why) { $('.err', side).textContent = why; return; }
        root.firstElementChild.classList.remove('editing'); board.onTap = null; side.innerHTML = old; root.onclick = click; setStart(f);
      }
    };
  }
  async function more() {
    const v = await sheet(`<h2>${L('Position and game', 'Posición y partida')}</h2><button class="btn" data-v="load">${L('Load a FEN or a PGN', 'Cargar un FEN o un PGN')}</button><button class="btn" data-v="fen">${L('Copy the position (FEN)', 'Copiar la posición (FEN)')}</button><button class="btn" data-v="pgn">${L('Copy the moves (PGN)', 'Copiar las jugadas (PGN)')}</button><button class="btn" data-v="">${L('Close', 'Cerrar')}</button>`);
    if (v === 'fen') copyText(fen(), 'FEN');
    else if (v === 'pgn') { const c = new Chess(S.start); for (const m of S.line) c.move(m.san); if (S.start !== START) { c.setHeader('SetUp', '1'); c.setHeader('FEN', S.start); } copyText(c.pgn(), 'PGN'); }
    else if (v === 'load') sheet(`<h2>${L('Load a FEN or a PGN', 'Cargar un FEN o un PGN')}</h2><textarea id="txt" rows="6" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="1. e4 e5 2. Nf3 …"></textarea><p class="err" role="alert"></p><button class="btn main big" type="button" data-go-load>${L('Load', 'Cargar')}</button><button class="btn" data-v="">${L('Cancel', 'Cancelar')}</button>`, {
      onOpen(d, done) {
        const area = $('#txt', d); area.focus(); d.addEventListener('click', e => {
          if (!e.target.closest('[data-go-load]')) return; const txt = area.value.trim(); if (!txt) return;
          if (/^([1-8pnbrqkPNBRQK]+\/){7}[1-8pnbrqkPNBRQK]+/.test(txt)) { const p = txt.split(/\s+/), f = [p[0], p[1] || 'w', p[2] || '-', p[3] || '-', p[4] || '0', p[5] || '1'].join(' '), why = problem(f); if (why) { $('.err', d).textContent = why; return; } done('ok'); setStart(f); flip(f.split(' ')[1] === 'b'); return; }
          const c = new Chess(); try { c.loadPgn(txt); if (!c.history().length) throw 0; } catch { $('.err', d).textContent = L('That is neither a readable FEN nor a PGN.', 'Eso no es un FEN ni un PGN legible.'); return; }
          const h = c.getHeaders(); done('ok'); setStart(h.FEN || START, c.history());
        });
      },
    });
  }
  const click = e => {
    const n = e.target.closest('[data-n]'), pv = e.target.closest('[data-pv]'), a = e.target.closest('[data-a]')?.dataset.a;
    if (n) go(+n.dataset.n); else if (pv) { const l = lines[+pv.dataset.pv]; if (l) move(lanOf(l.lan)); }
    else if (a === 'back') ctx.go(S.back, S.arg); else if (a === 'first') go(0); else if (a === 'last') go(S.line.length); else if (a === 'prev') go(S.n - 1); else if (a === 'next') go(S.n + 1);
    else if (a === 'flip') flip(!board.flipped); else if (a === 'lines') { on = !on; $('[data-a=lines]', root).classList.toggle('off', !on); board.update({ arrows: [] }); think(); } else if (a === 'edit') editor(); else if (a === 'more') more();
    else if (a === 'reset') { S.start = START; S.line = []; S.n = 0; flip(false); draw(false); }
  };
  root.onclick = click;
  const keys = e => { if (e.target.closest?.('.board') && board.kbd) return; if (e.key === 'ArrowRight') go(S.n + 1); else if (e.key === 'ArrowLeft') go(S.n - 1); };
  document.addEventListener('keydown', keys);
  const off = onEngine(() => { if (alive && on && !engineState.ready && !engineState.error) rows(`${L('Loading the engine', 'Cargando el motor')} ${Math.round(engineState.progress * 100)}%`); });
  draw(false);
  return () => { alive = false; token++; off(); engine?.stop(); document.removeEventListener('keydown', keys); };
}

// What is wrong with a position, in words, or null when it can be played.
function problem(f) {
  const b = f.split(' ')[0], k = (b.match(/k/g) || []).length, K = (b.match(/K/g) || []).length, rows = b.split('/');
  if (k !== 1 || K !== 1) return L('Each side needs exactly one king.', 'Cada bando necesita exactamente un rey.');
  if (/p/i.test(rows[0] + rows[7])) return L('Pawns cannot stand on the first or the last rank.', 'No puede haber peones en la primera ni en la última fila.');
  try { new Chess(f); } catch { return L('This position is not possible.', 'Esta posición no es posible.'); }
  const p = f.split(' '); p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-'; try { if (new Chess(p.join(' ')).inCheck()) return L(`${colorName(p[1])} is in check, but it is not their turn.`, `${colorName(p[1])}: su rey está en jaque, pero no les toca mover.`); } catch { /* fine */ }
  return null;
}
