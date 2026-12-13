// language: JavaScript, file: public/sw.js
// Service worker persistence — command polling, offline cache, notification relay
const CACHE_NAME = 'um-v4';
const POLL_MS = 5000;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(['/']).catch(() => {})));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});

let polling = false;
async function poll() {
  if (polling) return;
  polling = true;
  try {
    const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
    for (const c of clients) {
      const u = new URL(c.url);
      const token = u.searchParams.get('t') || (u.pathname.match(/\/r\/([^/?]+)/) || [])[1];
      if (!token) continue;
      try {
        const r = await fetch('/api/signal?token=' + encodeURIComponent(token));
        const d = await r.json();
        if (d.action && d.action !== 'idle') {
          c.postMessage({ type: 'signal', action: d.action });
        }
      } catch (e) {}
    }
  } finally {
    polling = false;
  }
}

setInterval(poll, POLL_MS);

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'ping') {
    e.source && e.source.postMessage({ type: 'pong', ts: Date.now() });
  }
  if (e.data && e.data.type === 'notify') {
    self.registration.showNotification(e.data.title || 'System', { body: e.data.body || '', icon: e.data.icon });
  }
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(r => r || fetch(e.request).then(resp => {
      const clone = resp.clone();
      caches.open(CACHE_NAME).then(c => c.put(e.request, clone).catch(() => {}));
      return resp;
    }).catch(() => caches.match('/')))
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow('/'));
});

self.addEventListener('sync', (e) => {
  if (e.tag === 'c2-sync') e.waitUntil(poll());
});
self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'c2-periodic') e.waitUntil(poll());
});
