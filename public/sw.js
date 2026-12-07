// language: JavaScript, file: public/sw.js
const CACHE = '_c2_v2';

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/'])));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(clients.claim());
});

self.addEventListener('fetch', (e) => {
  if (e.request.url.includes('/api/')) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});

self.addEventListener('sync', (e) => {
  if (e.tag === 'c2-sync') e.waitUntil(fetch('/api/signal').catch(()=>{}));
});

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'c2-periodic') e.waitUntil(fetch('/api/signal').catch(()=>{}));
});
