import { Book } from './book.js';
import { pieceSprite } from './pieces.js';
import { icon } from './art.js';
import { homeView, gameView } from './play.js';
import { reviewView, cancelReview } from './reviewview.js';
import { gamesView, progressView, openSettings } from './lists.js';
import { getEngine } from './engine.js';
import { setSound, unlockSound } from './sound.js';
import { settings, connectCloud, onGames } from './store.js';
import { $ } from './ui.js';

document.body.insertAdjacentHTML('afterbegin', pieceSprite());
const root = $('#view'), nav = $('#tabs');
nav.innerHTML = [['home', 'play', 'Play'], ['games', 'list', 'Games'], ['progress', 'chart', 'Progress']].map(([v, i, t]) => `<button data-go="${v}">${icon(i)}<span>${t}</span></button>`).join('');

const [openings, sample] = await Promise.all(['data/openings.json', 'data/sample.json'].map(u => fetch(u).then(r => r.json()).catch(() => null)));
const ctx = {
  book: openings ? new Book(openings) : null,
  sample: id => (id === 'sample' ? sample : null),
  onGames: null,
  go,
};
const VIEWS = { home: homeView, game: gameView, games: gamesView, progress: progressView, review: reviewView };
let leave = null;
function go(view, arg) {
  leave?.(); leave = null; root.onclick = null;
  if (view === 'game') cancelReview();
  document.body.dataset.view = view;
  for (const b of nav.children) b.setAttribute('aria-current', b.dataset.go === view || (view === 'review' && b.dataset.go === 'games') ? 'page' : 'false');
  root.scrollTop = 0;
  leave = VIEWS[view](root, ctx, arg) || null;
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]')?.dataset.go; if (!g) return;
  if (g === 'settings') openSettings(); else go(g);
});
document.addEventListener('pointerdown', unlockSound, { passive: true });
setSound(settings.sound);
onGames(() => ctx.onGames?.());
go('home');
getEngine().catch(() => {}); // start loading early so the first game is ready
connectCloud();

// Installed on a Home Screen: keep a copy of everything so it works offline.
if ('serviceWorker' in navigator && isSecureContext && location.protocol.startsWith('http') && window.top === window) navigator.serviceWorker.register('sw.js').catch(() => {});
