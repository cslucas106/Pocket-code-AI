/* Service worker do PocketCode AI.
   Regra: SEMPRE tenta a internet primeiro, então depois de um deploy o app já abre na versão nova.
   A cópia guardada só é usada quando não há internet. Nunca mexe em /api/ (login, GitHub, IAs). */
const V = 'pocketcode-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(r, { cache: 'no-cache' });
      if (res.ok && res.type === 'basic') { const c = await caches.open(V); c.put(r, res.clone()).catch(() => {}); }
      return res;
    } catch (err) {
      const hit = await caches.match(r, { ignoreSearch: true }) || (r.mode === 'navigate' ? await caches.match('./') : null);
      if (hit) return hit;
      throw err;
    }
  })());
});
