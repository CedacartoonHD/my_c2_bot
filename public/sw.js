self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(clients.claim()); });
self.addEventListener('fetch', (e) => { /* Pass through */ });
self.addEventListener('sync', (event) => {
  if (event.tag === 'c2-sync') event.waitUntil(fetch('/api/ping'));
});
