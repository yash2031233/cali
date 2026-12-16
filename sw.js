// Offline cache + push notifications.
// Bump VERSION when files change so phones pick up the update.
const VERSION = 'cali-v9';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'js/app.js', 'js/data.js', 'js/figure.js', 'js/schedule.js', 'js/messages.js', 'js/formcheck.js', 'js/coach.js', 'js/three.module.min.js', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
importScripts('js/schedule.js', 'js/messages.js');

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (so updates show up), falling back to cache when offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});

/* ---------- tiny IndexedDB key/value (the app mirrors its state here) ---------- */
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('cali', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function kvGet(k) {
  const db = await idb();
  return new Promise((res) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); });
}
async function kvSet(k, v) {
  const db = await idb();
  return new Promise((res) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(); t.onerror = () => res(); });
}

/* ---------- build today's context from the mirrored snapshot ---------- */
const pad = (n) => String(n).padStart(2, '0');
const dstr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); const t = new Date(y, m - 1, d + n); return dstr(t); };
function context(snap) {
  const SC = self.CALI_SCHED;
  const today = dstr(new Date());
  const i = SC.streakInfo(snap?.dates || [], today);
  const ov = snap?.override && snap.override.date === today ? snap.override.day : null;
  const dayKey = ov || i.todayKey || SC.nextTraining(today).key;
  const nt = SC.nextTraining(today);
  return {
    streak: i.cur, best: i.best, total: i.total, doneToday: i.doneToday, missed: i.missed, rest: !ov && !i.todayKey,
    day: SC.NAMES[dayKey], next: `${nt.weekday}'s ${SC.NAMES[nt.key]}`, main: snap?.main?.[dayKey] || 'Pull-ups',
  };
}

async function notify() {
  const snap = await kvGet('snap');
  const recent = (await kvGet('recent')) || [];
  const st = context(snap);
  const now = new Date();
  const cat = self.caliCategory(st, now.getHours() + now.getMinutes() / 60);
  const m = self.caliPick(cat, st, recent);
  await kvSet('recent', [m.id, ...recent].slice(0, 60));
  return self.registration.showNotification(m.title, {
    body: m.body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'cali-daily', renotify: true, data: { url: './' },
  });
}
self.addEventListener('push', (e) => { e.waitUntil(notify()); });
self.addEventListener('message', (e) => { if (e.data === 'test-notify') e.waitUntil(notify()); });
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => 'focus' in x);
    return c ? c.focus() : self.clients.openWindow('./');
  }));
});
