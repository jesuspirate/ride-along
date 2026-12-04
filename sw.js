/* Ride along: keeps the whole app on the device after the first visit, so rides start with no
   internet. Bump VERSION when files change. */
const VERSION = 'ride-along-v2';
const FILES = ['./', 'index.html', 'remote.html', 'manifest.webmanifest', 'css/style.css',
  'js/rides.js', 'js/track.js', 'js/world.js', 'js/app.js', 'js/remote.js', 'js/phone.js',
  'vendor/three.min.js', 'vendor/qrcode.js', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/fredoka-latin-500-normal.woff2', 'fonts/fredoka-latin-600-normal.woff2', 'fonts/fredoka-latin-700-normal.woff2',
  'fonts/nunito-latin-500-normal.woff2', 'fonts/nunito-latin-700-normal.woff2'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  // Fresh copy when online, saved copy when not.
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || Response.error()))
  );
});
