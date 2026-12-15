const CACHE = 'tools-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/css/base.css',
  '/css/components.css',
  '/js/app.js',
  '/js/registry.js',
  '/js/core/utils.js',
  '/js/tools/t2s/index.js',
  '/js/tools/t2s/style.css',
  '/js/tools/reflow/index.js',
  '/js/tools/reflow/style.css',
  '/favicon.svg'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
});

self.addEventListener('fetch', e => {
  e.respondWith(
    caches.match(e.request).then(r => r || fetch(e.request))
  );
});