// Keeps a copy of the app on the device so it opens with no signal. Serves the copy, then refreshes it in the background,
// so it always opens quickly. When there's a new version, any open page is reloaded once so it shows straight away.
// For every release, raise the number here and VERSION in js/app.js together.
const NAME = 'cube-coach-5';
const FILES = ['./', 'index.html', 'app.css', 'js/cube.js', 'js/solver.js', 'js/words.js', 'js/cases.js', 'js/lesson.js', 'js/view.js', 'js/app.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k.startsWith('cube-coach-') && k !== NAME);
  await Promise.all(old.map(k => caches.delete(k))); await self.clients.claim();
  if (old.length) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {}); // not waited for: the reload needs this to have finished
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(NAME).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
    return fresh;
  }));
});
