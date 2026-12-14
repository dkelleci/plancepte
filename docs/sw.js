// Çevrimdışı çalışma: uygulama kabuğu ve veri paketi önbelleğe alınır (önce önbellek, arkada güncelle).
const ONEK = 'plancepte-v'; // yalnızca bu önekli önbellekler Plan Cepte'nindir; aynı alan adındaki başka uygulamalarınkine dokunulmaz
const SURUM = ONEK + '8';
const DOSYALAR = ['./', 'index.html', 'style.css', 'app.js', 'engine.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'img/dk-fikir-yatay-kucuk-saydam-acik-zemin-icin.svg', 'img/dk-fikir-yatay-kucuk-saydam-koyu-zemin-icin.svg',
  'data/mufredat.json', 'data/takvim-2026-2027.json'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SURUM).then((c) => c.addAll(DOSYALAR)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith(ONEK) && x !== SURUM).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
// Çevrimiçiyken hep en yeni dosya (güncellemeler hemen görünür). Ağ hiç yanıt vermezse YA DA başarısız yanıt gelirse
// (503 vb.) önbellekteki kopyaya dönülür; önbellekte de yoksa ağın yanıtı olduğu gibi iletilir.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const onbellek = () => caches.match(e.request, { ignoreSearch: true });
  e.respondWith(fetch(e.request, { cache: 'reload' }).then(async (r) => {
    if (r.ok) {
      if (new URL(e.request.url).origin === location.origin) { const k = r.clone(); caches.open(SURUM).then((c) => c.put(e.request, k)); }
      return r;
    }
    return (await onbellek()) || r;
  }, async (hata) => (await onbellek()) || Response.error()));
});
