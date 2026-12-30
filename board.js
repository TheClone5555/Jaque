// The chessboard: tap or drag to move, animated pieces, arrows, marks, stars, move badges.
import { Chess } from './chess.js';
import { piece } from './pieces.js';
import { LABELS } from './review.js';
import { L, pieceName } from './i18n.js';

const FILES = 'abcdefgh';
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>';
export const load = (fen, loose) => new Chess(fen, loose ? { skipValidation: true } : undefined);

export class Board {
  // onMove({from, to, promotion}) is called for legal moves only; the owner applies them.
  // onTap(square) is called instead when the state says tap: true.
  constructor(host, { onMove, onTap, dots = () => true, autoQueen = () => false } = {}) {
    this.onMove = onMove; this.onTap = onTap; this.dots = dots; this.autoQueen = autoQueen;
    this.flipped = false; this.pieces = new Map(); this.sel = null; this.state = {}; this.cursor = 'e2';
    host.innerHTML = `<div class="board" role="application" tabindex="0" aria-label="${L('Chessboard. Arrow keys move the cursor, Enter picks up and drops a piece.', 'Tablero. Las flechas mueven el cursor, Enter toma y suelta una pieza.')}">
      <div class="squares"></div><div class="marks"></div><div class="goals"></div><div class="men"></div>
      <svg class="arrows" viewBox="0 0 8 8" aria-hidden="true"></svg><div class="badge" hidden></div><div class="promo" hidden></div>
      <div class="sr" aria-live="polite"></div></div>`;
    this.el = host.firstElementChild;
    for (const k of ['squares', 'marks', 'goals', 'men', 'arrows', 'badge', 'promo', 'sr']) this[k] = this.el.querySelector('.' + k);
    this.drawSquares();
    this.el.addEventListener('pointerdown', e => this.down(e));
    this.el.addEventListener('pointermove', e => this.moveTo(e));
    this.el.addEventListener('pointerup', e => this.up(e));
    this.el.addEventListener('pointercancel', () => this.cancelDrag());
    this.el.addEventListener('keydown', e => this.key(e));
  }

  xy(sq) { const f = FILES.indexOf(sq[0]), r = +sq[1] - 1; return this.flipped ? [7 - f, r] : [f, 7 - r]; }
  sqAt(x, y) { return x < 0 || y < 0 || x > 7 || y > 7 ? null : this.flipped ? FILES[7 - x] + (y + 1) : FILES[x] + (8 - y); }
  place(el, sq) { const [x, y] = this.xy(sq); el.style.transform = `translate(${x * 100}%, ${y * 100}%)`; }

  drawSquares() {
    let h = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const sq = this.sqAt(x, y);
      h += `<i class="${(x + y) % 2 ? 'dark' : 'light'}">${x === 0 ? `<b class="rank">${sq[1]}</b>` : ''}${y === 7 ? `<b class="file">${sq[0]}</b>` : ''}</i>`;
    }
    this.squares.innerHTML = h;
  }

  // state: { fen, loose, last:[from,to], movable:'w'|'b'|'both'|null, tap, badge:{sq,label}, arrows:[{from,to,kind}],
  //          marks:[[sq,kind]], stars:[sq] }. loose allows practice boards without kings.
  set(state, { animate = true } = {}) {
    this.cancelDrag();
    this.sel = null; this.promo.hidden = true;
    this.state = { ...state };
    this.chess = load(state.fen, state.loose);
    this.el.classList.toggle('still', !animate);
    this.syncPieces();
    this.drawMarks(); this.drawArrows(state.arrows || []); this.drawBadge(state.badge);
  }
  flip(v = !this.flipped) {
    if (v === this.flipped) return;
    this.flipped = v; this.drawSquares();
    if (!this.chess) return; // no position yet: set() draws the rest
    for (const [sq, m] of this.pieces) this.place(m.el, sq);
    this.drawMarks(); this.drawArrows(this.state.arrows || []); this.drawBadge(this.state.badge);
  }
  update(patch) { Object.assign(this.state, patch); this.drawMarks(); this.drawArrows(this.state.arrows || []); this.drawBadge(this.state.badge); }

  syncPieces() {
    const next = new Map();
    for (const p of this.chess.board().flat()) if (p) next.set(p.square, p.color + p.type);
    const old = this.pieces, kept = new Map(), spare = [];
    for (const [sq, m] of old) if (next.get(sq) === m.code) { kept.set(sq, m); next.delete(sq); } else spare.push([sq, m]);
    const dist = (a, b) => Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) + Math.abs(a[1] - b[1]);
    for (const [sq, code] of next) {
      const same = spare.filter(s => s[1].code === code).sort((a, b) => dist(a[0], sq) - dist(b[0], sq))[0];
      let m;
      if (same) { spare.splice(spare.indexOf(same), 1); m = same[1]; }
      else { const el = document.createElement('div'); el.className = `man ${code[0]}`; el.innerHTML = piece(code[0], code[1]); this.men.append(el); m = { code, el }; this.place(el, sq); }
      kept.set(sq, m); this.place(m.el, sq);
    }
    for (const [, m] of spare) m.el.remove();
    this.pieces = kept;
  }

  drawMarks() {
    const out = [], add = (sq, cls) => { const [x, y] = this.xy(sq); out.push(`<i class="${cls}" style="left:${x * 12.5}%;top:${y * 12.5}%"></i>`); };
    const { last, badge, marks = [], stars = [] } = this.state;
    if (last) for (const sq of last) add(sq, badge ? `last l-${badge.label}` : 'last');
    if (this.chess.inCheck()) { const k = this.chess.findPiece({ type: 'k', color: this.chess.turn() })[0]; if (k) add(k, 'check'); }
    for (const [sq, kind] of marks) add(sq, `hl hl-${kind || 'v'}`);
    if (this.sel) {
      add(this.sel, 'sel');
      if (this.dots()) for (const m of this.legal(this.sel)) add(m.to, m.captured ? 'ring' : 'dot');
    }
    if (this.kbd) add(this.cursor, 'cursor');
    this.marks.innerHTML = out.join('');
    this.goals.innerHTML = stars.map(sq => { const [x, y] = this.xy(sq); return `<i style="left:${x * 12.5}%;top:${y * 12.5}%">${STAR}</i>`; }).join('');
  }
  drawBadge(b) {
    this.badge.hidden = !b; if (!b) return;
    const [x, y] = this.xy(b.sq);
    this.badge.className = `badge l-${b.label}`; this.badge.textContent = LABELS[b.label].mark;
    this.badge.style.left = `${Math.min(93.5, x * 12.5 + 9)}%`; this.badge.style.top = `${Math.max(0, y * 12.5 - 2.6)}%`;
  }
  drawArrows(list) {
    this.arrows.innerHTML = list.map(a => {
      const [x1, y1] = this.xy(a.from), [x2, y2] = this.xy(a.to), dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      const sx = x1 + 0.5 + ux * 0.32, sy = y1 + 0.5 + uy * 0.32, ex = x2 + 0.5 - ux * 0.12, ey = y2 + 0.5 - uy * 0.12, bx = ex - ux * 0.42, by = ey - uy * 0.42, w = 0.1, h = 0.26;
      const pt = (x, y) => `${x.toFixed(3)},${y.toFixed(3)}`;
      return `<polygon class="arrow ${a.kind || 'best'}" points="${pt(sx - uy * w, sy + ux * w)} ${pt(bx - uy * w, by + ux * w)} ${pt(bx - uy * h, by + ux * h)} ${pt(ex, ey)} ${pt(bx + uy * h, by - ux * h)} ${pt(bx + uy * w, by - ux * w)} ${pt(sx + uy * w, sy - ux * w)}"/>`;
    }).join('');
  }

  legal(from) { return this.chess.moves({ verbose: true, square: from }); }
  mine(sq) {
    const p = sq && this.chess.get(sq), mv = this.state.movable;
    return !!p && !!mv && p.color === this.chess.turn() && (mv === 'both' || mv === p.color);
  }
  hit(e) {
    const r = this.el.getBoundingClientRect(), s = r.width / 8;
    return { sq: this.sqAt(Math.floor((e.clientX - r.left) / s), Math.floor((e.clientY - r.top) / s)), x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  }
  down(e) {
    if (e.button || !this.chess || e.target.closest('.promo')) return;
    if (!this.promo.hidden) { this.promo.hidden = true; return; }
    this.kbd = false;
    const { sq } = this.hit(e);
    if (this.state.tap) { if (sq) this.onTap?.(sq); return; }
    if (this.sel && sq !== this.sel && this.tryMove(this.sel, sq, true)) return;
    if (this.mine(sq)) {
      this.drag = { sq, id: e.pointerId, x: e.clientX, y: e.clientY, was: this.sel === sq, on: false, touch: e.pointerType === 'touch' };
      this.sel = sq;
      try { this.el.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    } else this.sel = null;
    this.drawMarks();
  }
  moveTo(e) {
    const d = this.drag; if (!d || e.pointerId !== d.id) return;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    const m = this.pieces.get(d.sq); if (!m) return;
    d.on = true; m.el.classList.add('drag');
    const { x, y } = this.hit(e);
    // On a touch screen the piece rides above the finger so it stays visible.
    m.el.style.transform = `translate(${(x - 0.5) * 100}%, ${(y - (d.touch ? 1.1 : 0.5)) * 100}%) scale(${d.touch ? 1.6 : 1.1})`;
  }
  up(e) {
    const d = this.drag; if (!d || e.pointerId !== d.id) return;
    const { sq } = this.hit(e);
    if (d.on) { this.cancelDrag(); if (sq && sq !== d.sq) this.tryMove(d.sq, sq, false); }
    else { this.drag = null; if (d.was) this.sel = null; }
    this.drawMarks();
  }
  cancelDrag() {
    const d = this.drag; this.drag = null; if (!d?.on) return;
    const m = this.pieces.get(d.sq); if (m) { m.el.classList.remove('drag'); this.place(m.el, d.sq); }
  }
  tryMove(from, to, animate) {
    const ms = this.legal(from).filter(m => m.to === to);
    if (!ms.length) return false;
    this.sel = null;
    if (ms[0].promotion && !this.autoQueen()) { this.askPromotion(ms[0]); this.drawMarks(); return true; }
    this.el.classList.toggle('still', !animate);
    this.onMove?.({ from, to, promotion: ms[0].promotion ? 'q' : undefined });
    return true;
  }
  askPromotion(m) {
    const [x, y] = this.xy(m.to);
    this.promo.innerHTML = ['q', 'n', 'r', 'b'].map(t => `<button type="button" data-t="${t}" aria-label="${L('Promote to', 'Coronar')} ${pieceName(t)}">${piece(m.color, t)}</button>`).join('');
    this.promo.style.cssText = `left:${x * 12.5}%;${y === 0 ? 'top:0' : 'bottom:0'}`;
    this.promo.hidden = false;
    this.promo.onclick = e => { const t = e.target.closest('button')?.dataset.t; if (!t) return; this.promo.hidden = true; this.onMove?.({ from: m.from, to: m.to, promotion: t }); };
    this.promo.firstElementChild.focus({ preventScroll: true });
  }
  key(e) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.target.closest('.promo') || !(this.state.movable || this.state.tap)) return;
    if (d) {
      e.preventDefault(); e.stopPropagation(); this.kbd = true;
      const [x, y] = this.xy(this.cursor); this.cursor = this.sqAt(x + d[0], y + d[1]) || this.cursor;
      const p = this.chess.get(this.cursor);
      this.sr.textContent = this.cursor + (p ? `, ${pieceName(p.type)} ${p.color === 'w' ? L('white', 'blanco') : L('black', 'negro')}` : L(', empty', ', vacía'));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); this.kbd = true;
      if (this.state.tap) return this.onTap?.(this.cursor);
      if (this.sel && this.sel !== this.cursor && this.tryMove(this.sel, this.cursor, true)) return;
      this.sel = this.mine(this.cursor) && this.sel !== this.cursor ? this.cursor : null;
    } else if (e.key === 'Escape') { this.sel = null; this.promo.hidden = true; } else return;
    this.drawMarks();
  }
}
