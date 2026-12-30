// Keeps a copy of the whole app on the device so it opens and plays offline.
// Raise VERSION when you change any file, so phones pick up the update.
const VERSION = 'jaque-3';
const FILES = ['./', 'analysis.js', 'app.css', 'app.js', 'art.js', 'board.js', 'book.js', 'bots.js', 'chess.js', 'coach.js', 'drilldata.js', 'drills.js', 'engine.js', 'gabarito.woff2', 'i18n.js', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'index.html', 'learn.js', 'lessons.json', 'lists.js', 'manifest.webmanifest', 'openings.json', 'pieces.js', 'play.js', 'puzzledb.js', 'puzzles.js', 'puzzles.json', 'review.js', 'reviewview.js', 'sample.json', 'session.js', 'sound.js', 'spaced.js', 'stockfish.js', 'stockfish.wasm', 'store.js', 'themes.js', 'trainer.js', 'trainer.json', 'uci.js', 'ui.js'];
// 'no-cache' asks the server whether each file changed, so an update never mixes old and new files.
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
