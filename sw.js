const CACHE = 'shishuo-v1';
const ASSETS = [
    'index.html', 'intro.html', 'origin.html', 'journey.html', 'ending.html',
    'config.json', 'manifest.webmanifest',
    'css/style.css', 'css/base.css', 'css/layout.css', 'css/components.css',
    'css/pages/home.css', 'css/pages/book.css',
    'js/config.js', 'js/main.js', 'js/book.js', 'js/origin.js', 'js/journey.js', 'js/ending.js',
    'data/axes.json', 'data/origin.json', 'data/sages.json', 'data/gates.json',
    'data/events.json', 'data/pressure.json',
    'assets/fonts/ChillJinshuSongRegular.subset.woff2',
    'assets/fonts/ChillJinshuSongRegular.subset.woff',
    'assets/images/bg.webp', 'assets/images/bg_banboo.webp',
    'assets/images/favicon.ico', 'assets/images/icon-192.png', 'assets/images/icon-512.png'
];

self.addEventListener('install', function (event) {
    event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (event) {
    event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', function (event) {
    if (event.request.method !== 'GET') return;
    event.respondWith(
        caches.match(event.request).then(function (hit) {
            return hit || fetch(event.request).then(function (response) {
                var copy = response.clone();
                caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
                return response;
            }).catch(function () {
                return caches.match('index.html');
            });
        })
    );
});
