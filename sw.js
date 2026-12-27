const CACHE_NAME = 'jiaquaner-shell-v3';
const APP_SHELL = [
  './', './index.html', './styles.css', './script.js',
  './web/app.js', './web/api.js', './web/data.js', './web/store.js', './web/ui.js',
  './web/views/home.js', './web/views/family.js', './web/views/albums.js',
  './web/views/tasks.js', './web/views/activities.js', './web/views/wishes.js',
  './web/views/rewards.js', './web/views/messages.js', './web/views/toolbox.js',
  './web/views/profile.js', './web/views/admin.js', './web/views/memorial.js',
  './web/views/supplies.js', './web/views/funding.js', './web/views/aid.js'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('jiaquaner-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin === self.location.origin) {
    event.respondWith(fetch(event.request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(event.request, response.clone()));
      return response;
    }).catch(() => caches.match(event.request).then(cached => cached || (event.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
    return;
  }
  if (url.hostname === 'images.unsplash.com' || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
      caches.open(CACHE_NAME).then(cache => cache.put(event.request, response.clone()));
      return response;
    })));
  }
});
