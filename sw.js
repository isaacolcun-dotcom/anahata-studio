// Red primero: cada vez que publicas, los dispositivos con internet reciben la versión nueva.
// La copia guardada solo se usa sin conexión.
const CACHE = 'anahata-v5';
const SDK = 'https://www.gstatic.com/firebasejs/10.7.1/';
const FILES = ['./', 'css/styles.css', 'js/main.js', 'js/html.js', 'js/session.js', 'js/student.js', 'js/student-main.js', 'estudiante/', 'estudiante/manifest.json', 'js/app.js', 'js/logic.js', 'js/store.js', 'js/receipt.js', 'manifest.json', 'icon-192.png',
  ...[400, 500, 700, 800].map(w => `fonts/alegreya-sans-${w}.woff2`)];
const SDK_FILES = ['firebase-app-compat.js', 'firebase-firestore-compat.js', 'firebase-auth-compat.js'].map(f => SDK + f);

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(async c => {
    await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
    await c.addAll(SDK_FILES).catch(() => {}); // si falla, no debe impedir la actualización
  }).then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k !== CACHE);
  await Promise.all(old.map(k => caches.delete(k)));
  await self.clients.claim();
  // La primera versión guardaba el documento completo: se recarga para que no conviva con esta.
  if (old.includes('anahata-v3')) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.href.startsWith(SDK)) return e.respondWith(caches.match(url.href).then(r => r || fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(url.href, copy))); }
    return res;
  })));
  if (url.origin !== location.origin) return; // Firestore gestiona su propia conexión
  if (url.pathname.startsWith('/api/')) return; // datos personales: nunca se guardan en la copia
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => await caches.match(e.request) || (e.request.mode === 'navigate' ? caches.match(url.pathname.includes('/estudiante') ? 'estudiante/' : './') : Response.error())));
});
