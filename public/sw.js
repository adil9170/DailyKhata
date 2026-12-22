// Service worker: makes the app open instantly and work offline.
//  - /api/*          never touched (live business data; the app keeps its own local copy in IndexedDB)
//  - hashed chunks, fonts, icons   cache-first (they never change under the same URL)
//  - index.html, app.js, css, manifest   network-first with a short timeout, cache as fallback, so a slow
//    connection never blocks start-up but a good connection always picks up a new deploy
const VERSION = 'v46';
const CORE = 'dk-core-' + VERSION;
const STATIC = 'dk-static-' + VERSION;
const PRECACHE = ['/', '/index.html', '/boot.js', '/css/app.css', '/css/landing.css', '/logo.svg', '/dist/app.js', '/favicon.svg', '/manifest.webmanifest', '/icons/apple-touch-icon.png', '/icons/icon-192.png',
  '/fonts/palanquin-latin-400.woff2', '/fonts/palanquin-latin-700.woff2', '/fonts/eczar-latin-400.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const core = await caches.open(CORE);
    await Promise.allSettled(PRECACHE.map((u) => core.add(u)));
    try {
      const m = await (await fetch('/dist/manifest.json', { cache: 'no-store' })).json();
      const st = await caches.open(STATIC);
      await Promise.allSettled(m.files.filter((f) => f.includes('/chunks/')).map((f) => st.add(f)));
    } catch { /* offline install: chunks are cached as they are used */ }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CORE && k !== STATIC) await caches.delete(k);
    await self.clients.claim();
  })());
});

const isImmutable = (p) => p.startsWith('/dist/chunks/') || p.startsWith('/fonts/') || p === '/favicon.svg';

async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  // a chunk removed by a newer deploy comes back as the HTML page with status 200: never store or run that
  if (new URL(req.url).pathname.endsWith('.js') && !/javascript/.test(res.headers.get('content-type') || '')) return new Response('', { status: 404 });
  if (res.ok) (await caches.open(STATIC)).put(req, res.clone());
  return res;
}
function networkFirst(req, ms) {
  return new Promise((resolve) => {
    let settled = false;
    const fromCache = async () => (await caches.match(req, { ignoreSearch: true }))
      || (req.mode === 'navigate' ? (await caches.match('/')) || (await caches.match('/index.html')) : null);
    const timer = setTimeout(async () => { const hit = await fromCache(); if (hit && !settled) { settled = true; resolve(hit); } }, ms);
    fetch(req).then(async (res) => {
      clearTimeout(timer);
      if (res.ok && res.type === 'basic') (await caches.open(CORE)).put(req, res.clone());
      if (!settled) { settled = true; resolve(res); }
    }).catch(async () => {
      clearTimeout(timer);
      const hit = await fromCache();
      if (!settled) { settled = true; resolve(hit || Response.error()); }
    });
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/bento')) return; // /bento/ is a standalone page: always from the network
  if (isImmutable(url.pathname)) e.respondWith(cacheFirst(req));
  else e.respondWith(networkFirst(req, 2500));
});
