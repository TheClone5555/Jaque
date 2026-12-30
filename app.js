import { Book } from './book.js';
import { pieceSprite } from './pieces.js';
import { icon } from './art.js';
import { homeView, gameView } from './play.js';
import { reviewView, cancelReview } from './reviewview.js';
import { gamesView, progressView, openSettings } from './lists.js';
import { learnView, lessonView, testView, themeView, reviewDayView } from './learn.js';
import { puzzlesView, solveView, dailyView, raceView } from './puzzles.js';
import { drillsView, drillView } from './drills.js';
import { openingsView, openingView, lineView } from './trainer.js';
import { analysisView } from './analysis.js';
import { getEngine } from './engine.js';
import { setSound, unlockSound } from './sound.js';
import { settings, connectCloud, onGames } from './store.js';
import { L, lang } from './i18n.js';
import { $ } from './ui.js';

document.body.insertAdjacentHTML('afterbegin', pieceSprite());
const root = $('#view'), nav = $('#tabs');
const TABS = [['home', 'play', ['Play', 'Jugar']], ['learn', 'learn', ['Learn', 'Aprende']], ['puzzles', 'puzzle', ['Puzzles', 'Problemas']], ['games', 'list', ['Games', 'Partidas']], ['progress', 'chart', ['Progress', 'Progreso']]];
// view: [function, the tab it belongs to, whether it hides the tabs]
const VIEWS = {
  home: [homeView, 'home'], game: [gameView, 'home', 1], analysis: [analysisView, 'home', 1],
  learn: [learnView, 'learn'], lesson: [lessonView, 'learn', 1], test: [testView, 'learn', 1], theme: [themeView, 'learn', 1], 'review-day': [reviewDayView, 'learn', 1],
  drills: [drillsView, 'learn'], drill: [drillView, 'learn', 1], openings: [openingsView, 'learn'], opening: [openingView, 'learn'], line: [lineView, 'learn', 1],
  puzzles: [puzzlesView, 'puzzles'], solve: [solveView, 'puzzles', 1], daily: [dailyView, 'puzzles', 1], race: [raceView, 'puzzles', 1],
  games: [gamesView, 'games'], review: [reviewView, 'games'], progress: [progressView, 'progress'],
};
const [openings, sample] = await Promise.all(['openings.json', 'sample.json'].map(u => fetch(u).then(r => r.json()).catch(() => null)));
const ctx = { book: openings ? new Book(openings) : null, sample: id => (id === 'sample' ? sample : null), onGames: null, go };

let leave = null, now = ['home'];
function drawTabs() {
  document.documentElement.lang = lang();
  nav.setAttribute('aria-label', L('Main', 'Principal'));
  nav.innerHTML = TABS.map(([v, i, t]) => `<button data-go="${v}" aria-current="${VIEWS[now[0]][1] === v ? 'page' : 'false'}">${icon(i)}<span>${L(...t)}</span></button>`).join('');
}
function go(view, arg) {
  leave?.(); leave = null; root.onclick = null; ctx.onGames = null;
  if (VIEWS[view][2]) cancelReview(); // the engine is needed elsewhere
  now = [view, arg]; document.body.dataset.view = view; document.body.toggleAttribute('data-full', !!VIEWS[view][2]);
  drawTabs(); root.scrollTop = 0;
  const l = VIEWS[view][0](root, ctx, arg); if (now[0] === view) leave = l || null;
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]')?.dataset.go; if (!g) return;
  if (g === 'settings') openSettings(() => go(...now)); else go(g);
});
document.addEventListener('pointerdown', unlockSound, { passive: true });
setSound(settings.sound);
onGames(() => ctx.onGames?.());
go('home');
getEngine().catch(() => {}); // start loading early so the first game is ready
connectCloud();

// Installed on a Home Screen: keep a copy of everything so it works offline.
if ('serviceWorker' in navigator && isSecureContext && location.protocol.startsWith('http') && window.top === window) navigator.serviceWorker.register('sw.js').catch(() => {});
