// sw.js — lưu giao diện để mở nhanh và cài lên màn hình điện thoại.
// Không lưu bất kỳ cuộc gọi API nào.
const CACHE = 'doiai-v4';
const FILES = ['./', './index.html', './style.css', './app.js', './providers.js', './team.js',
  './marked.min.js', './purify.min.js', './read-excel-file.min.js', './mammoth.browser.min.js', './manifest.webmanifest', './icon.svg',
  './icon-192.png', './icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // API đi thẳng mạng
  // Ưu tiên bản mới trên mạng, mất mạng thì dùng bản đã lưu.
  e.respondWith(fetch(e.request).then((r) => {
    const copy = r.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
