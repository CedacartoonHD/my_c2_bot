// language: JavaScript, file: public/sw.js
// Aggressive service worker — persists across reloads until clear data
const CACHE = '_c2_v1';

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/'])));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(clients.claim());
});

// Intercept every fetch — persist marker, cache pages
self.addEventListener('fetch', (e) => {
  // Don't interfere with API calls
  if (e.request.url.includes('/api/')) return;
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});

// Background sync — beacon back to server
self.addEventListener('sync', (e) => {
  if (e.tag === 'c2-sync') e.waitUntil(fetch('/api/signal').catch(()=>{}));
});

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'c2-periodic') e.waitUntil(fetch('/api/signal').catch(()=>{}));
});
