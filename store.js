// Saves settings, the game in progress and finished games on this device. When the app
// runs as a claude.ai page it also keeps finished games in the page's private storage,
// so they show up on the owner's other devices.
const KEY = 'jaque.';
const read = (k, d) => { try { const v = localStorage.getItem(KEY + k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(KEY + k) : localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch { return false; } };

export const settings = Object.assign({ sound: true, dots: true, queen: false, depth: 14, bot: 'mara', color: 'w', clock: 'none' }, read('settings', {}));
export const saveSettings = patch => { Object.assign(settings, patch); write('settings', settings); };

export const current = { get: () => read('current', null), set: g => write('current', g) };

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

let col = null;
export async function connectCloud() {
  if (!window.claude?.use) return;
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    col = db.collection('data/users/' + id);
    const snap = await col.get(), remote = new Map(snap.docs.map(d => [d.id, JSON.parse(d.data().json)]));
    for (const g of games) if (!remote.has(g.id) || (g.review && !remote.get(g.id).review)) cloudSave(g);
    let added = false;
    for (const [gid, g] of remote) {
      const i = games.findIndex(x => x.id === gid);
      if (i < 0) { games.push(g); added = true; } else if (g.review && !games[i].review) { games[i] = g; added = true; }
    }
    if (added) { games.sort((a, b) => b.at - a.at); persist(); watchers.forEach(f => f()); }
  } catch { col = null; }
}
const cloudSave = g => { col?.doc(g.id).set({ json: JSON.stringify(g) }).catch(() => {}); };
const cloudDelete = id => { col?.doc(id).delete().catch(() => {}); };
