// Çevrimdışı çalışma: uygulama kabuğu ve veri paketi önbelleğe alınır (önce önbellek, arkada güncelle).
const SURUM = 'plancepte-v4';
const DOSYALAR = ['./', 'index.html', 'style.css', 'app.js', 'engine.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'data/mufredat.json', 'data/takvim-2026-2027.json'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SURUM).then((c) => c.addAll(DOSYALAR)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== SURUM).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
// Çevrimiçiyken hep en yeni dosya (güncellemeler hemen görünür), çevrimdışıyken önbellek.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request, { cache: 'reload' }).then((r) => {
    if (r.ok && new URL(e.request.url).origin === location.origin) { const k = r.clone(); caches.open(SURUM).then((c) => c.put(e.request, k)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
