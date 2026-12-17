#!/usr/bin/env node
/* test_pwa.js - checks the PWA files: manifest is valid and its icons exist; sw.js parses and, once built,
 * has its version and asset list stamped, ignores cross-origin traffic and serves the shell from cache. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), PUB = path.join(ROOT, 'public'), DIST = path.join(ROOT, 'dist');
let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log('FAIL  ' + name); } };

const man = JSON.parse(fs.readFileSync(path.join(PUB, 'manifest.webmanifest'), 'utf8'));
ok(man.name === 'Hex Dojo' && man.short_name && man.start_url === './' && man.display === 'standalone', 'manifest basics');
for (const ic of man.icons) ok(fs.existsSync(path.join(PUB, ic.src)), 'icon exists: ' + ic.src);
ok(man.icons.some(i => i.sizes === '192x192') && man.icons.some(i => i.sizes === '512x512') && man.icons.some(i => i.purpose === 'maskable'), 'icons 192, 512 and maskable');

const built = path.join(DIST, 'sw.js');
if (!fs.existsSync(built)) console.log('note: dist/sw.js not built yet, service worker checks skipped');
else {
  const src = fs.readFileSync(built, 'utf8');
  ok(!/__BUILD_VERSION__|__ASSETS__/.test(src), 'sw.js placeholders stamped by the build');
  // run the worker in a sandbox with fake caches/fetch
  const listeners = {}, store = {}, fetched = [];
  const caches = {
    open: async (n) => ({ addAll: async (reqs) => { store[n] = reqs.map(r => r.url); }, put: async () => {} }),
    keys: async () => Object.keys(store), delete: async (k) => delete store[k],
    match: async (r) => { const u = typeof r === 'string' ? r : r.url; return Object.values(store).some(l => l.some(x => x.endsWith(u.replace(/^\.\//, '/').replace(/^\//, '')) || (u === './' && x.endsWith('/')))) ? { hit: u } : undefined; }
  };
  const self = { location: { origin: 'https://x.github.io' }, addEventListener: (t, f) => { listeners[t] = f; }, skipWaiting: () => {}, clients: { claim: () => {} } };
  class Request { constructor(u) { this.url = new URL(u, 'https://x.github.io/HexDojo/').href; } }
  vm.runInNewContext(src, { self, caches, Request, URL, fetch: async (r) => { fetched.push(r); return { ok: true }; }, Promise, console });
  ok(listeners.install && listeners.activate && listeners.fetch, 'sw.js registers install, activate and fetch');
  (async () => {
    let w; listeners.install({ waitUntil: (p) => { w = p; } }); await w;
    const cached = Object.values(store)[0] || [];
    ok(cached.some(u => u.endsWith('/index.html')) && cached.some(u => u.endsWith('manifest.webmanifest')), 'install caches the app shell');
    let responded = false;
    listeners.fetch({ request: { method: 'GET', url: 'https://0.peerjs.com/peerjs/id', mode: 'cors' }, respondWith: () => { responded = true; } });
    listeners.fetch({ request: { method: 'GET', url: 'https://unpkg.com/peerjs/dist/peerjs.min.js', mode: 'no-cors' }, respondWith: () => { responded = true; } });
    ok(!responded, 'cross-origin (PeerJS broker/CDN) requests are not intercepted');
    let nav; listeners.fetch({ request: { method: 'GET', url: 'https://x.github.io/HexDojo/?x=1', mode: 'navigate' }, respondWith: (p) => { nav = p; } });
    ok(nav && (await nav) && fetched.length === 0, 'navigation served from cache');
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  })().catch(e => { console.log('FAIL  ' + e.stack); process.exit(1); });
  return;
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
