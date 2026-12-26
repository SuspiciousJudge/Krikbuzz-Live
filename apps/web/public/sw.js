/* Krikbuzz Live — Service Worker
   Handles: offline app shell, static asset caching, push notifications */

const CACHE = 'krikbuzz-v3';
const SHELL = ['/', '/matches/demo', '/login', '/signup'];

// ── Install: pre-cache app shell ───────────────────────────────────────────
self.addEventListener('install', (evt) => {
  self.skipWaiting();
  evt.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(SHELL).catch(() => {})
    )
  );
});

// ── Activate: clean old caches ─────────────────────────────────────────────
self.addEventListener('activate', (evt) => {
  evt.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// ── Fetch: offline-first for navigations, network-first for assets ─────────
self.addEventListener('fetch', (evt) => {
  if (evt.request.method !== 'GET') return;

  const url = new URL(evt.request.url);

  // Skip cross-origin requests (Railway API, external fonts etc.)
  if (url.origin !== self.location.origin) return;

  // Next.js static chunks: network-first, then cache fallback
  if (url.pathname.startsWith('/_next/static/')) {
    evt.respondWith(
      fetch(evt.request)
        .then((r) => {
          if (r.ok) {
            caches.open(CACHE).then((c) => c.put(evt.request, r.clone()));
          }
          return r;
        })
        .catch(() => caches.match(evt.request))
    );
    return;
  }

  // Page navigations: stale-while-revalidate
  if (evt.request.mode === 'navigate') {
    evt.respondWith(
      caches.match(evt.request).then((cached) => {
        const network = fetch(evt.request).then((r) => {
          if (r.ok) caches.open(CACHE).then((c) => c.put(evt.request, r.clone()));
          return r;
        });
        // Return cached immediately (if exists), refresh in background
        return cached ?? network;
      })
    );
    return;
  }

  // Everything else: network-first with cache fallback
  evt.respondWith(
    fetch(evt.request)
      .then((r) => {
        if (r.ok) caches.open(CACHE).then((c) => c.put(evt.request, r.clone()));
        return r;
      })
      .catch(() => caches.match(evt.request))
  );
});

// ── Push: show wicket / match notification ─────────────────────────────────
self.addEventListener('push', (evt) => {
  let data = { title: '🎯 WICKET! — Krikbuzz Live', body: 'A wicket has fallen!', url: '/matches/demo' };
  try {
    if (evt.data) data = { ...data, ...evt.data.json() };
  } catch {}

  evt.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag: 'krikbuzz-wicket',
      requireInteraction: false,
      vibrate: [200, 100, 200],
      data: { url: data.url },
    })
  );
});

// ── Notification click: focus or open the match page ──────────────────────
self.addEventListener('notificationclick', (evt) => {
  evt.notification.close();
  const target = evt.notification.data?.url ?? '/matches/demo';
  evt.waitUntil(
    clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((wins) => {
        for (const w of wins) {
          if (w.url.includes(target) && 'focus' in w) return w.focus();
        }
        return clients.openWindow(target);
      })
  );
});
