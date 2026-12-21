// Network first, so a new song or fix shows up on the next open.
// Falls back to the saved copy when offline or when the network is slow.
const CACHE = 'picky-v28';
const COVERS = 'picky-covers'; // album covers from Apple, kept for offline use
const MAX_COVERS = 60; // a cover from another site can count as megabytes, so only the newest stay
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'songs/index.json',
  'css/tokens.css', 'css/chords.css', 'css/base.css', 'css/components.css', 'css/screens.css',
  'js/app.js', 'js/store.js', 'js/songs.js', 'js/player.js', 'js/music.js', 'js/chordpro.js', 'js/audio.js',
  'js/instrument-ear.js', 'js/nav.js', 'js/follow.js', 'js/share.js', 'js/covers.js', 'js/trainer.js',
  'js/ui/dom.js', 'js/ui/components.js', 'js/ui/sheet-music.js', 'js/ui/art.js', 'js/ui/chord-panel.js',
  'js/screens/songs.js', 'js/screens/song.js', 'js/screens/song-settings.js', 'js/screens/tuner.js', 'js/screens/add.js', 'js/screens/chords.js', 'js/screens/get.js', 'js/screens/trainer.js',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/archivo.woff2', 'fonts/atkinson-next.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Other sites of the same owner share this origin, so only touch our own caches.
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('picky-') && k !== CACHE && k !== COVERS).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.hostname.endsWith('.mzstatic.com')) { e.respondWith(cover(e)); return; }
  if (url.origin !== location.origin) return;
  // The copy is saved while the event is still running, even when the
  // answer came from the cache because the network was slow.
  const network = fetch(e.request.url, { cache: 'no-cache' });
  e.waitUntil(network.then((r) => {
    if (!r.ok) return null;
    const copy = r.clone();
    return caches.open(CACHE).then((c) => c.put(e.request.url, copy));
  }).catch(() => {}));
  e.respondWith(answer(e.request, network));
});
async function answer(request, network) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request, { ignoreSearch: true });
  if (!saved) return network;
  const slow = new Promise((done) => { setTimeout(done, 2500, saved); });
  const fresh = network.then((r) => (r.ok ? r : saved), () => saved);
  return Promise.race([fresh, slow]);
}

// A cover never changes, so the saved copy comes first.
async function cover(e) {
  const cache = await caches.open(COVERS);
  const saved = await cache.match(e.request.url);
  if (saved) return saved;
  const r = await fetch(e.request.url, { mode: 'no-cors' });
  e.waitUntil(cache.put(e.request.url, r.clone()).then(() => trim(cache)).catch(() => {}));
  return r;
}
// Oldest first: drops the covers past the limit.
async function trim(cache) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_COVERS)).map((k) => cache.delete(k)));
}
