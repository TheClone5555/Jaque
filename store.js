// Saves settings, the game in progress, finished games and learning progress on this
// device. When the app runs as a claude.ai page it also keeps finished games and progress
// in the page's private storage, so they show up on the owner's other devices.
const KEY = 'jaque.';
const read = (k, d) => { try { const v = localStorage.getItem(KEY + k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(KEY + k) : localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch { return false; } };

export const settings = Object.assign({ sound: true, dots: true, queen: false, depth: 14, bot: 'mara', color: 'w', clock: 'none', lang: 'auto', notation: 'letters', coach: false, seat: 'stay' }, read('settings', {}));
export const saveSettings = patch => { Object.assign(settings, patch); write('settings', settings); };

export const current = { get: () => read('current', null), set: g => write('current', g) };

// ---- Finished games ------------------------------------------------------------------
let games = read('games', []); // newest first
const watchers = new Set();
export const onGames = f => watchers.add(f);
export const allGames = () => games;
export const gameById = id => games.find(g => g.id === id) || null;

function persist() {
  // If storage is full, drop the move-by-move part of the oldest reviews; they can be re-run.
  for (let i = games.length - 1; !write('games', games) && i >= 0; i--) if (games[i].review) games[i] = { ...games[i], review: null };
}
export function saveGame(g) {
  const i = games.findIndex(x => x.id === g.id);
  if (i >= 0) games[i] = g; else games.unshift(g);
  games.sort((a, b) => b.at - a.at);
  persist(); cloudSave(g);
}
export function deleteGame(id) { games = games.filter(g => g.id !== id); persist(); cloudDelete(id); }

// ---- Learning progress -----------------------------------------------------------------
// lessons: stars per lesson. tests: best score per rank. days: things done per day.
// review: positions that come back after 1, 3, 7, 16 and 35 days.
const BLANK = () => ({ v: 1, upd: 0, puzzle: { r: 1000, rd: 300, n: 0, ok: 0, best: 0, run: 0, top: 0, hist: [] }, seen: '', seenOf: 0, themes: {}, lessons: {}, tests: {}, days: {}, daily: {}, theme: {}, review: [], race: {}, drills: {}, lines: {} });
const fill = p => { const b = BLANK(); return { ...b, ...p, puzzle: { ...b.puzzle, ...p?.puzzle } }; };
export let progress = fill(read('progress', {}));
let cloudTimer = 0;
export function saveProgress() {
  progress.upd = Date.now(); write('progress', progress);
  clearTimeout(cloudTimer); cloudTimer = setTimeout(cloudProgress, 2500);
}
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (n, from = new Date()) => { const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + n); return dayKey(d); };
export function markActive(n = 1) {
  const k = dayKey(); progress.days[k] = (progress.days[k] || 0) + n;
  const keys = Object.keys(progress.days).sort(); for (const old of keys.slice(0, Math.max(0, keys.length - 400))) delete progress.days[old];
}
// Days in a row with something done. Today counts once it has activity; until then yesterday keeps the streak alive.
export function streak() {
  let n = 0, i = progress.days[dayKey()] ? 0 : -1;
  while (progress.days[addDays(i)]) { n++; i--; }
  return n;
}

// Joins the progress of two devices without losing anything from either.
export function mergeProgress(a, b) {
  a = fill(a); b = fill(b);
  const big = (x, y, better = Math.max) => { const o = { ...x }; for (const k in y) o[k] = k in o ? better(o[k], y[k]) : y[k]; return o; };
  const newer = a.upd >= b.upd ? a : b, older = newer === a ? b : a, out = { ...newer };
  out.puzzle = a.puzzle.n === b.puzzle.n ? newer.puzzle : a.puzzle.n > b.puzzle.n ? a.puzzle : b.puzzle;
  out.seen = a.seenOf === b.seenOf ? joinBits(a.seen, b.seen) : newer.seen;
  out.themes = (a.puzzle.n >= b.puzzle.n ? a : b).themes;
  out.lessons = big(a.lessons, b.lessons); out.tests = big(a.tests, b.tests); out.days = big(a.days, b.days); out.daily = big(a.daily, b.daily); out.theme = big(a.theme, b.theme); out.race = big(a.race, b.race);
  out.drills = big(a.drills, b.drills, (x, y) => ((y.stars || 0) > (x.stars || 0) ? y : x)); out.lines = big(a.lines, b.lines, (x, y) => ((y.n || 0) > (x.n || 0) ? y : x));
  const ids = new Set(newer.review.map(r => r.id)); out.review = [...newer.review, ...older.review.filter(r => !ids.has(r.id))];
  return out;
}
const toBytes = s => { try { return Uint8Array.from(atob(s || ''), c => c.charCodeAt(0)); } catch { return new Uint8Array(0); } };
const fromBytes = u => { let s = ''; for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode(...u.subarray(i, i + 4096)); return btoa(s); };
function joinBits(a, b) { const x = toBytes(a), y = toBytes(b), o = new Uint8Array(Math.max(x.length, y.length)); for (let i = 0; i < o.length; i++) o[i] = (x[i] || 0) | (y[i] || 0); return fromBytes(o); }
export const bits = { toBytes, fromBytes };

// ---- claude.ai storage -------------------------------------------------------------------
let col = null;
export async function connectCloud() {
  if (!globalThis.window?.claude?.use) return;
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    col = db.collection('data/users/' + id);
    const snap = await col.get(), docs = snap.docs.map(d => [d.id, JSON.parse(d.data().json)]);
    const far = docs.find(([k]) => k === 'progress')?.[1], remote = new Map(docs.filter(([k]) => k !== 'progress'));
    for (const g of games) if (!remote.has(g.id) || (g.review && !remote.get(g.id).review)) cloudSave(g);
    let changed = false;
    for (const [gid, g] of remote) {
      const i = games.findIndex(x => x.id === gid);
      if (i < 0) { games.push(g); changed = true; } else if (g.review && !games[i].review) { games[i] = g; changed = true; }
    }
    if (changed) { games.sort((a, b) => b.at - a.at); persist(); }
    if (far) { const m = mergeProgress(progress, far); for (const k in progress) delete progress[k]; Object.assign(progress, m); write('progress', progress); changed = true; }
    if (progress.upd && (!far || progress.upd > far.upd)) cloudProgress();
    if (changed) watchers.forEach(f => f());
  } catch { col = null; }
}
const cloudSave = g => { col?.doc(g.id).set({ json: JSON.stringify(g) }).catch(() => {}); };
const cloudDelete = id => { col?.doc(id).delete().catch(() => {}); };
const cloudProgress = () => { if (progress.upd) col?.doc('progress').set({ json: JSON.stringify(progress) }).catch(() => {}); };
