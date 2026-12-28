// Keeps a copy of the app on the device so it opens quickly and with no signal. Each version is saved as one complete set and
// never changed afterwards, so old and new files can't get mixed. When a new set is ready, any open page is reloaded once to show it.
// For every release, raise the number here and VERSION in js/app.js together, or nobody will get it.
const NAME = 'cube-coach-21';
const FILES = ['./', 'index.html', 'app.css', 'js/cube.js', 'js/solver.js', 'js/words.js', 'js/cases.js', 'js/lesson.js', 'js/view.js', 'js/noodle.js', 'js/app.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
// for about ten minutes after a release GitHub can still hand out old files; asking for them by version number gets round that
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(NAME);
  await Promise.all(FILES.map(async f => { const r = await fetch(`${f}?v=${NAME}`, { cache: 'reload' }); if (!r.ok) throw new Error(f); await c.put(f, r); }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k.startsWith('cube-coach-') && k !== NAME);
  await Promise.all(old.map(k => caches.delete(k))); await self.clients.claim();
  if (old.length) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {}); // not waited for: the reload needs this to have finished
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(NAME).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
