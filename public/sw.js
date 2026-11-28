// Saathi - sw.js
// A simple service worker so Saathi can be added to the home screen and the
// app shell still opens without internet. Strategy: network first (always the
// newest version when online), cached copy when offline.

const CACHE = 'saathi-shell-v1';
const SHELL = [
  './', 'index.html', 'styles.css', 'app.js', 'i18n.js', 'voice.js', 'matcher.js', 'journey.js', 'fraud.js',
  'float.js', 'joy.js', 'tasks.json', 'tasks.hi.json', 'tasks.en.json', 'avatar.svg', 'icons/sprite.svg',
  'icons/app/icon-192.png', 'icons/app/icon-512.png', 'manifest.webmanifest',
  'fonts/Hind-Regular.ttf', 'fonts/Hind-SemiBold.ttf', 'fonts/Hind-Bold.ttf',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        if (res.ok) caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('index.html')))
  );
});
