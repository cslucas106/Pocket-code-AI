/* Service worker do PocketCode AI.
   Regra: SEMPRE tenta a internet primeiro, então depois de um deploy o app já abre na versão nova.
   A cópia guardada só é usada quando não há internet. Nunca mexe em /api/ (login, GitHub, IAs). */
const V = 'pocketcode-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
);
self.addEventListener('fetch', e => {
  const r = e.request,
    u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(
    (async () => {
      try {
        const res = await fetch(r, { cache: 'no-cache' });
        // A prévia pede previa-quadro.html?<número> a cada abertura: guarda uma cópia só, sem o parâmetro, para o cache não crescer.
        const chave = u.pathname.endsWith('/previa-quadro.html') ? u.origin + u.pathname : r;
        if (res.ok && res.type === 'basic') {
          const c = await caches.open(V);
          c.put(chave, res.clone()).catch(() => {});
        }
        return res;
      } catch (err) {
        const hit =
          (await caches.match(r, { ignoreSearch: true })) ||
          (r.mode === 'navigate' ? await caches.match('./') : null);
        if (hit) return hit;
        throw err;
      }
    })()
  );
});
