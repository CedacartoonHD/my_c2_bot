// language: JavaScript, file: public/sw.js, runtime: service worker
const VERSION = 'ultra-monster-v4';
const CACHE = VERSION + '-cache';
const PING_URL = '/api/report';
const SIGNAL_URL = '/api/signal';

const PRECACHE = [
  '/', '/index.html', '/app.js', '/manifest.json',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE).catch(() => {})));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function post(type, data, token) {
  try {
    await fetch(PING_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, data, token }),
      keepalive: true,
    });
  } catch (e) {}
}

async function readSignal(token) {
  try {
    const r = await fetch(SIGNAL_URL + '?token=' + encodeURIComponent(token), { cache: 'no-store' });
    const d = await r.json();
    return d.action || null;
  } catch (e) { return null; }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api/')) return;
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    try {
      const resp = await fetch(event.request);
      if (resp && resp.status === 200 && event.request.method === 'GET') {
        const c = await caches.open(CACHE);
        c.put(event.request, resp.clone()).catch(() => {});
      }
      return resp;
    } catch (e) {
      const fallback = await caches.match('/index.html');
      return fallback || new Response('offline', { status: 503 });
    }
  })());
});

// background heartbeat & signal poll
self.addEventListener('message', (event) => {
  const { type, token } = event.data || {};
  if (type === 'ping') post('💎 SW Ping', { ts: Date.now() }, token);
  if (type === 'signal') readSignal(token).then(a => {
    if (a && event.source) event.source.postMessage({ type: 'signal', action: a });
  });
});

// periodic task hint
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'ultra-heartbeat') {
    event.waitUntil((async () => {
      const data = await caches.match('/_meta.json').then(r => r ? r.json() : null).catch(() => null);
      if (data && data.token) post('💎 Periodic Heartbeat', { ts: Date.now() }, data.token);
    })());
  }
});

// push notification hook
self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (e) {}
  const title = payload.title || 'System Alert';
  const body = payload.body || 'A security patch is required.';
  event.waitUntil(self.registration.showNotification(title, { body, icon: '/icon-192.png' }));
});
