// Offline support for the installed app (phone or computer). Built into dist/sw.js by vite.config.js,
// which fills in PRECACHE with every file of the build, so the app, its pictures and its fonts
// (including the Arabic letters) all work offline after the first visit.
const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const CACHE = `nook-${VERSION}`;

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's own short-term cache, so a new version never saves an old
  // copy of a file (that is how an old app icon could end up in a fresh install)
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', ...PRECACHE].map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('nook-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; // Google, Spotify… go straight to the network
  if (req.mode === 'navigate') {
    // the page itself: newest when online, saved copy when offline
    e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => { // always ask the server for the newest page (GitHub Pages lets browsers keep it 10 min)
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put('./', copy));
      return res;
    }).catch(() => caches.match('./', { ignoreVary: true })));
    return;
  }
  e.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
