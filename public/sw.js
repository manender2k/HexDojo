/* Hex Dojo service worker: cache-first app shell so the app installs and works offline.
 * VERSION and ASSETS are stamped by scripts/build.js (content hash of the built files), so every
 * deploy gets a new cache and old caches are deleted on activate.
 * Only same-origin GET requests are handled: PeerJS (CDN script, broker, WebRTC) and any other
 * cross-origin traffic goes straight to the network and is never cached. */
const VERSION = '__BUILD_VERSION__';
const ASSETS = __ASSETS__;
const CACHE = 'hexdojo-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.indexOf('hexdojo-') === 0 && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // PeerJS / CDN / broker: never touched
  if (req.mode === 'navigate') {                             // the app is one page: serve it for any navigation
    e.respondWith(caches.match('./', { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')).then((hit) => hit || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
