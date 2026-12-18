// Network first, so a new song or fix shows up on the next open.
// Falls back to the saved copy when offline or when the network is slow.
const CACHE = 'picky-v14';
const COVERS = 'picky-covers'; // album covers from Apple, kept for offline use
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'songs/index.json',
  'css/tokens.css', 'css/chords.css', 'css/base.css', 'css/components.css', 'css/screens.css',
  'js/app.js', 'js/store.js', 'js/songs.js', 'js/player.js', 'js/music.js', 'js/chordpro.js', 'js/audio.js', 'js/follow.js', 'js/instrument-ear.js', 'js/share.js', 'js/covers.js',
  'js/ui/dom.js', 'js/ui/components.js', 'js/ui/sheet-music.js', 'js/ui/art.js', 'js/ui/chord-panel.js',
  'js/screens/songs.js', 'js/screens/song.js', 'js/screens/song-settings.js', 'js/screens/tuner.js', 'js/screens/add.js', 'js/screens/chords.js', 'js/screens/get.js',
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
  if (new URL(e.request.url).hostname.endsWith('.mzstatic.com')) { e.respondWith(cover(e.request)); return; }
  if (new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(answer(e));
});
async function answer(e) {
  const cache = await caches.open(CACHE);
  const network = fetch(e.request.url, { cache: 'no-cache' }).then((r) => {
    if (r.ok) e.waitUntil(cache.put(e.request.url, r.clone()));
    return r;
  });
  const saved = await cache.match(e.request, { ignoreSearch: true });
  if (!saved) return network;
  const slow = new Promise((done) => { setTimeout(done, 2500, saved); });
  const fresh = network.then((r) => (r.ok ? r : saved), () => saved);
  return Promise.race([fresh, slow]);
}

// A cover never changes, so the saved copy comes first.
async function cover(request) {
  const cache = await caches.open(COVERS);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const r = await fetch(request.url, { mode: 'no-cors' });
  cache.put(request.url, r.clone()).catch(() => {});
  return r;
}
