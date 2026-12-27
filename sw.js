// Offline support for the installed app (phone or computer). Built into dist/sw.js by vite.config.js,
// which fills in PRECACHE with every file of the build, so the app, its pictures and its fonts
// (including the Arabic letters) all work offline after the first visit.
const VERSION = 'my5jkm5y';
const PRECACHE = ["./assets/amiri-arabic-italic-400-DBzvBWX2.woff2","./assets/amiri-latin-ext-italic-400-B4vIvIQz.woff2","./assets/amiri-latin-italic-400-BrffukqG.woff2","./assets/amiri-latin-ext-italic-700-Cklo2R_7.woff2","./assets/amiri-arabic-italic-700-BAZfGpxn.woff2","./assets/amiri-latin-italic-700-B5tXb6V2.woff2","./assets/amiri-latin-ext-normal-400-C9hoIjPx.woff2","./assets/amiri-latin-normal-400-Czk41Rjn.woff2","./assets/amiri-arabic-normal-400-D0NIBXga.woff2","./assets/amiri-latin-ext-normal-700-ByFuOT8o.woff2","./assets/amiri-latin-normal-700-DIjoEGk6.woff2","./assets/playfairdisplay-latin-ext-italic-400-900-ze_cPdSg.woff2","./assets/playfairdisplay-latin-italic-400-900-DmbndNpe.woff2","./assets/playfairdisplay-latin-ext-normal-400-900-CT1r92Rl.woff2","./assets/amiri-arabic-normal-700-D8FrblyB.woff2","./assets/playfairdisplay-latin-normal-400-900-BOwq7MWX.woff2","./assets/plank-Cy2z5oro.webp","./assets/post-BnqB2Kkg.webp","./assets/brand-cat-9arD4EIk.webp","./assets/spine-11-C-dxikvh.webp","./assets/spine-1-0HZoN4pT.webp","./assets/spine-0-CtGubUpD.webp","./assets/spine-12-DzhQnUq_.webp","./assets/spine-13-Bzv3KWM8.webp","./assets/spine-14-kzzqMQud.webp","./assets/spine-10-VGDWEI2j.webp","./assets/spine-15-DwC6VNlT.webp","./assets/spine-16-CLUGuPse.webp","./assets/spine-2-B1FzsRZF.webp","./assets/spine-18-Dbk4IAvd.webp","./assets/spine-3-C2V6dME3.webp","./assets/spine-5-Bi2IwLP5.webp","./assets/spine-17-CLWxaquF.webp","./assets/spine-7-XTY3k9GJ.webp","./assets/spine-4-BK23ELqV.webp","./assets/spine-8-DM82aCpm.webp","./assets/spine-6-DKYaSmyg.webp","./assets/spine-9-BwFtPW4H.webp","./assets/study-desk-Yxl_GvVw.webp","./assets/pdf.min-DjJHq_1i.mjs","./assets/cat-sleep-CUzGdjez.webp","./assets/pdf.worker.min-yatZIOMy.mjs","./assets/cat-awake-DYlSwzvb.webp","./assets/cat-walk1-IBZ2zfFb.webp","./assets/cat-walk2-BmadeeNg.webp","./assets/cat-walk3-9gAIT9XN.webp","./assets/cat-walk4-BgviNV9r.webp","./assets/cat-stand-DmggLYHC.webp","./assets/cat-stretch-JIzgzkfd.webp","./assets/cat-sit-CGDkuf37.webp","./assets/index-rD8HUZvq.css","./assets/index-XKGUFQLv.js","./manifest.webmanifest","./icons/cat-192.png","./icons/cat-512.png","./icons/cat-maskable-512.png","./icons/cat-apple-touch.png"];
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
