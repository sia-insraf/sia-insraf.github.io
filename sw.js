// عامل الخدمة: الشبكة أولًا ثم الذاكرة.
// العكس (الذاكرة أولًا) يحارب ترقيم ?v= في index.html فتبقى التلفزيونات على
// نسخة قديمة إلى الأبد. وهكذا: متصلٌ = أحدث نسخة دائمًا، منقطعٌ = آخر نسخة عملت.
const CACHE = 'sia-shell-v1';

self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  // قاعدة البيانات والبثّ المباشر لا يمرّان من هنا: نسخةٌ من نداء قديم أسوأ من لا شيء
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') {
        const c = await caches.open(CACHE);
        c.put(req, res.clone());
      }
      return res;
    } catch (err) {
      const hit = await caches.match(req);
      if (hit) return hit;
      // صفحةٌ لم تُزَر من قبل بلا إنترنت: نردّ الصفحة الوحيدة التي نملكها
      if (req.mode === 'navigate') {
        const shell = await caches.match('./index.html') || await caches.match('./');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});

// إشعار يصل والصفحة مغلقة. الضغط عليه يفتح التطبيق لا تبويبًا جديدًا.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) if ('focus' in c) return c.focus();
    if (self.clients.openWindow) return self.clients.openWindow('./');
    return null;
  })());
});
