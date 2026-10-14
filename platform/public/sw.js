// يخزّن واجهة التطبيق فقط. لا يخزّن /api ولا /files أبداً (بيانات خاصة وروابط موقّعة).
const CACHE = 'sultan-shell-v1';
const SHELL = ['./', 'index.html', 'app.css?v=1', 'app.js?v=1', 'manifest.webmanifest', 'icons/logo.png', 'icons/icon-192.png',
  'fonts/tajawal-arabic-400.woff2', 'fonts/tajawal-arabic-700.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/files/')) return;
  // الشبكة أولاً، والمخزَّن عند انقطاع الاتصال
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && SHELL.some((s) => url.pathname.endsWith(s.replace('./', '/').split('?')[0]))) {
      const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return r;
  }).catch(() => caches.match(e.request).then((m) => m || caches.match('index.html'))));
});
