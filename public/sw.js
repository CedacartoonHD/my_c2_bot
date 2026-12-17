// language: JavaScript, file: public/sw.js
const CACHE = '_c2_v3';
const HEARTBEAT_INTERVAL = 60_000;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/'])));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(clients.claim());
});

self.addEventListener('fetch', (e) => {
  if (e.request.url.includes('/api/')) return;
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request).then(r => r || caches.match('/')))
  );
});

self.addEventListener('sync', (e) => {
  if (e.tag === 'c2-sync') e.waitUntil(fetch('/api/signal').catch(() => {}));
});

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'c2-periodic') e.waitUntil(fetch('/api/signal').catch(() => {}));
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// Background heartbeat every 60s while SW is alive
setInterval(() => {
  fetch('/api/signal').catch(() => {});
}, HEARTBEAT_INTERVAL);
