/* Øk VERSION hver gang du publiserer endringer. Treningsdata ligger i localStorage og røres ikke. */
const VERSION = '2.37.0';
const PREFIX = 'treningslogg-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './',
  'index.html',
  'css/style.css',
  'js/logic.js',
  'js/store.js',
  'js/catalog.js',
  'js/levels.js',
  'js/goals.js',
  'js/figure.js',
  'img/figur.png',
  'js/bodymap.js',
  'js/sortable.js', 'js/chips.js', 'js/swipe.js', 'js/app.js',
  'manifest.webmanifest',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // cache: 'reload' går utenom nettleserens mellomlager, så nye filer faktisk hentes.
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Testsiden for menyen hentes alltid fra nettet, ellers viser den appen.
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/meny-test.html')) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(request, { ignoreSearch: true });
      if (hit) return hit;
      if (request.mode === 'navigate') {
        const page = await cache.match('index.html');
        if (page) return page;
      }
      return fetch(request);
    }),
  );
});
