// The puzzle collection (Lichess, CC0): loading, picking by rating and theme, the player's
// puzzle rating, and the memory of what was already shown.
// puzzles.json: line 0 is the list of theme names; every other entry is
// "id|position|moves|rating|theme codes", sorted by rating. The first move is the opponent's.
import { progress, saveProgress, bits, markActive, dayKey } from './store.js';
import { Chess } from './chess.js';

const KEYS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
let loading = null, db = null;
export const loadPuzzles = () => loading ||= fetch('puzzles.json').then(r => { if (!r.ok) throw new Error('puzzles ' + r.status); return r.json(); }).then(list => (db = new Puzzles(list))).catch(e => { loading = null; throw e; });
export const puzzles = () => db;

class Puzzles {
  constructor(list) {
    this.names = list[0].split(' '); this.rows = list; this.n = list.length - 1;
    this.code = Object.fromEntries(this.names.map((k, i) => [k, KEYS[i]]));
    this.rating = new Int16Array(this.n); this.tags = new Array(this.n);
    for (let i = 0; i < this.n; i++) { const s = list[i + 1], b = s.lastIndexOf('|'), a = s.lastIndexOf('|', b - 1); this.rating[i] = +s.slice(a + 1, b); this.tags[i] = s.slice(b + 1); }
    this.ids = null;
    this.seen = progress.seenOf === this.n ? bits.toBytes(progress.seen) : new Uint8Array(0);
    if (this.seen.length !== Math.ceil(this.n / 8)) this.seen = new Uint8Array(Math.ceil(this.n / 8));
  }
  get(i) {
    const [id, fen, moves, rating, tags] = this.rows[i + 1].split('|');
    return { i, id, fen: fen + ' 0 1', moves: moves.split(' '), rating: +rating, themes: [...tags].map(c => this.names[KEYS.indexOf(c)]) };
  }
  byId(id) {
    if (!this.ids) { this.ids = new Map(); for (let i = 0; i < this.n; i++) { const s = this.rows[i + 1]; this.ids.set(s.slice(0, s.indexOf('|')), i); } }
    const i = this.ids.get(id); return i == null ? null : this.get(i);
  }
  // First index with a rating of at least r.
  from(r) { let lo = 0, hi = this.n; while (lo < hi) { const m = (lo + hi) >> 1; if (this.rating[m] < r) lo = m + 1; else hi = m; } return lo; }
  isSeen(i) { return (this.seen[i >> 3] >> (i & 7)) & 1; }
  markSeen(i) { this.seen[i >> 3] |= 1 << (i & 7); progress.seen = bits.fromBytes(this.seen); progress.seenOf = this.n; }
  // Indexes with ratings in [lo, hi] that carry the theme (or any of several).
  pool(lo, hi, theme, fresh = true) {
    const a = this.from(lo), b = this.from(hi + 1), codes = theme ? [].concat(theme).map(t => this.code[t]) : null, out = [];
    for (let i = a; i < b; i++) if ((!codes || codes.some(c => this.tags[i].includes(c))) && !(fresh && this.isSeen(i))) out.push(i);
    return out;
  }
  // A puzzle near `rating` that was not shown before; the window widens until one is found.
  pick(rating, theme, { rand = Math.random, avoid = [], spread = 60 } = {}) {
    for (const fresh of [true, false]) for (let w = spread; w <= 3000; w *= 1.8) {
      const list = this.pool(rating - w, rating + w, theme, fresh).filter(i => !avoid.includes(i));
      if (list.length > (fresh ? 2 : 0)) return this.get(list[Math.floor(rand() * list.length)]);
    }
    return this.get(Math.min(this.n - 1, this.from(rating)));
  }
}

// A steady random generator from a text, so that everyone gets the same puzzle on one day.
export function seeded(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
// The puzzle of the day: easy on Monday, hard on Sunday, always from master games.
const WEEK = [2100, 900, 1100, 1300, 1500, 1700, 1900]; // Sunday first
export function dailyPuzzle(day = dayKey()) {
  const [y, m, d] = day.split('-').map(Number), target = WEEK[new Date(y, m - 1, d).getDay()], rand = seeded('jaque' + day);
  const list = db.pool(target - 80, target + 80, 'master', false);
  return db.get(list[Math.floor(rand() * list.length)]);
}

// ---- The player's puzzle rating (Glicko) -------------------------------------------------
// score: 1 solved, 0 failed, 0.5 solved with a hint. Returns the change in points.
export function ratePuzzle(rating, score) {
  const p = progress.puzzle, q = Math.LN10 / 400, rdp = 80, g = 1 / Math.sqrt(1 + 3 * q * q * rdp * rdp / (Math.PI * Math.PI));
  const E = 1 / (1 + 10 ** (-g * (p.r - rating) / 400)), d2 = 1 / (q * q * g * g * E * (1 - E));
  const v = 1 / (1 / (p.rd * p.rd) + 1 / d2), before = Math.round(p.r);
  p.r = Math.max(200, Math.min(3200, p.r + q * v * g * (score - E))); p.rd = Math.max(55, Math.sqrt(v));
  p.n++; if (score === 1) p.ok++;
  p.best = Math.max(p.best, p.n >= 10 ? Math.round(p.r) : 0);
  p.run = score === 1 ? p.run + 1 : 0; p.top = Math.max(p.top, p.run);
  const k = dayKey(), h = p.hist; if (h.at(-1)?.[0] === k) h.at(-1)[1] = Math.round(p.r); else h.push([k, Math.round(p.r)]); if (h.length > 180) h.shift();
  return Math.round(p.r) - before;
}
export function noteThemes(themes, ok) { for (const t of themes) { const x = progress.themes[t] ||= [0, 0]; x[0]++; if (ok) x[1]++; } }
export function solvedPuzzle(p, ok) { noteThemes(p.themes, ok); if (p.i != null && db) db.markSeen(p.i); if (ok) markActive(); saveProgress(); }

// Position after the opponent's first move, and whose turn it is.
export function setup(p) { const c = new Chess(p.fen), side = c.turn() === 'w' ? 'b' : 'w'; return { side, start: c.fen() }; }
