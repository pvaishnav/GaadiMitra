/* Service worker: lets the app install to the home screen and open its shell without a network.
   Answers (/api/*) are never cached, so prices and diagnoses are always fresh. */
const VERSION = 'gm-v86';
const SHELL = ['./', 'index.html', 'theme.js?v=2', 'styles.css?v=56', 'ui.js?v=54', 'assistant.js?v=3', 'portal.js?v=60', 'market.js?v=4', 'pcm-worklet.js', 'native.js?v=17', 'shared/lang.js?v=21', 'shared/emergency.js?v=2', 'manifest.webmanifest',
  'fonts/poppins-400.woff', 'fonts/poppins-500.woff', 'fonts/poppins-700.woff', 'fonts/noto-sans-devanagari.woff2', 'icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    // pages: network first so updates arrive, cached shell when offline
    // a weak signal must not leave a blank screen: after 4 s the cached shell is shown, and only good (200) pages are kept
    const cached = () => caches.match(req).then((r) => r || caches.match('index.html'));
    const net = fetch(req);
    // registered now (synchronously), so it still runs, and keeps the worker alive, when the 4 s timeout answers first
    e.waitUntil(net.then((r) => { const copy = r.ok && r.clone(); return copy && caches.open(VERSION).then((c) => c.put(req, copy)); }).catch(() => {}));
    // a 5xx from a struggling host is treated like no answer: the cached shell is better than an error page
    const good = net.then((r) => { if (r.status >= 500) throw new Error('bad gateway'); return r; });
    e.respondWith(Promise.race([good, new Promise((_, no) => setTimeout(no, 4000))]).catch(() => cached().then((r) => r || net)));
    return;
  }
  // static files: cached copy now, refreshed in the background
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
