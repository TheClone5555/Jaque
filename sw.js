// Keeps a copy of the whole app on the device so it opens and plays offline.
// Raise VERSION when you change any file, so phones pick up the update.
const VERSION = 'jaque-2';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'app.css', 'gabarito.woff2', 'openings.json', 'sample.json',
  'stockfish.js', 'stockfish.wasm', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  ...['app', 'art', 'board', 'book', 'bots', 'chess', 'coach', 'engine', 'lists', 'pieces', 'play', 'review', 'reviewview', 'sound', 'store', 'uci', 'ui'].map(f => `${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
