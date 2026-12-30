// Spaced review: positions that went wrong come back after 1, 3, 7, 16 and 35 days.
// Kinds: p = puzzle, l = lesson step, g = move from one of the player's games.
import { progress, saveProgress, addDays, dayKey } from './store.js';
const GAPS = [1, 3, 7, 16, 35], LIMIT = 300;
const key = it => (it.k === 'p' ? 'p:' + it.p[0] : it.k === 'l' ? `l:${it.lesson}:${it.step}` : `g:${it.game}:${it.n}`);
export function addReview(it, wait = GAPS[0]) {
  const id = key(it), old = progress.review.find(r => r.id === id);
  if (old) { old.s = 0; old.due = addDays(wait); } else progress.review.push({ ...it, id, s: 0, due: addDays(wait), at: Date.now() });
  if (progress.review.length > LIMIT) progress.review.splice(0, progress.review.length - LIMIT);
  saveProgress();
}
export const due = () => { const t = dayKey(); return progress.review.filter(r => r.due <= t).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.at - b.at)); };
export const dueCount = () => due().length;
export function answered(it, ok) {
  const r = progress.review.find(x => x.id === it.id); if (!r) return;
  if (!ok) { r.s = 0; r.due = addDays(1); }
  else if (++r.s >= GAPS.length) progress.review.splice(progress.review.indexOf(r), 1);
  else r.due = addDays(GAPS[r.s]);
  saveProgress();
}
export function dropGame(id) { const n = progress.review.length; progress.review = progress.review.filter(r => !(r.k === 'g' && r.game === id)); if (n !== progress.review.length) saveProgress(); }
