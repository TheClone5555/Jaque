// Keeps a copy of the whole app on the device so it opens and plays offline.
// Raise VERSION when you change any file, so phones pick up the update.
const VERSION = 'jaque-1';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/gabarito.woff2', 'data/openings.json', 'data/sample.json',
  'engine/stockfish.js', 'engine/stockfish.wasm', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['app', 'art', 'board', 'book', 'bots', 'chess', 'coach', 'engine', 'lists', 'pieces', 'play', 'review', 'reviewview', 'sound', 'store', 'uci', 'ui'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
