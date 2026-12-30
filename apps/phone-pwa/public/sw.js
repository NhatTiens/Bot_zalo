// Do not persist the authenticated inbox, tokens, or any API response in Cache Storage.
const cache = 'lop-moi-1524-v1';
const shell = [
  '/',
  '/ui.js',
  '/dashboard.js',
  '/ui.css',
  '/192.png',
  '/512.png',
  '/180.png',
  '/manifest.webmanifest',
];
self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) => c.addAll(shell))
      .then(() => self.skipWaiting())
  )
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith('lop-moi-') && k !== cache) await caches.delete(k);
      await self.clients.claim();
    })()
  )
);
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (
    e.request.method === 'GET' &&
    u.origin === self.location.origin &&
    shell.includes(u.pathname) &&
    !u.search
  ) {
    e.respondWith(fetch(e.request).catch(async () => (await caches.open(cache)).match(u.pathname)));
  }
});
const valid = (id) => typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
self.addEventListener('push', (e) => {
  let d;
  try {
    d = e.data.json();
  } catch {
    return;
  }
  if (d?.v !== 1 || !valid(d.id)) return;
  const title =
    (d.demo ? 'Demo · ' : '') +
    (d.health
      ? 'Kiểm tra máy tính'
      : d.test
        ? 'Thông báo thử'
        : d.high
          ? 'Có lớp ưu tiên'
          : 'Có lớp phù hợp');
  e.waitUntil(
    (async () => {
      await self.registration.showNotification(title, {
        body: 'Chạm để xem trong Lớp mới.',
        icon: '/192.png',
        tag: 'lop-' + d.id,
        renotify: false,
        data: { id: d.id },
      });
      for (const tab of await self.clients.matchAll({ type: 'window' })) {
        if (tab.visibilityState === 'visible') tab.postMessage({ type: 'new' });
      }
    })()
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const id = e.notification.data?.id;
  if (!valid(id)) return;
  const url = new URL('/#/lop/' + id, self.location.origin).href;
  e.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const tab of tabs) {
        if (new URL(tab.url).origin !== self.location.origin) continue;
        try {
          await tab.focus();
          tab.postMessage({ type: 'open', id });
          return;
        } catch {}
      }
      await self.clients.openWindow(url);
    })()
  );
});
