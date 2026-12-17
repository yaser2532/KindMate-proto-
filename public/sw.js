const CACHE_NAME = 'kindmate-v26';
const CORE_ASSETS = [
  './',
  './index.html',
  './offline.html',
  './404.html',
  './theme-init.js',
  './fx.css',
  './fx.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './assets/logo.svg',
  './assets/hero-poster.svg',
  './assets/explainer-poster.svg',
  './assets/aistudio/Name_without_background_32741f78.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        CORE_ASSETS.map((url) =>
          cache.add(url).catch(() => {
            // Do not abort SW install if an optional asset is not yet added
          })
        )
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // NEVER cache or intercept non-GET requests (POST booking submissions, etc.)
  if (req.method !== 'GET') {
    return;
  }

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // NEVER cache or intercept Google Apps Script, Google Maps APIs, or Turnstile endpoints
  if (
    url.hostname.endsWith('script.google.com') ||
    url.hostname.endsWith('googleusercontent.com') ||
    url.hostname.endsWith('googleapis.com') ||
    url.hostname.endsWith('gstatic.com') ||
    url.hostname.endsWith('challenges.cloudflare.com')
  ) {
    return;
  }

  // Only handle same-origin requests and NEVER cache video assets
  if (
    url.origin !== self.location.origin ||
    url.pathname.endsWith('.mp4') ||
    url.pathname.endsWith('.webm')
  ) {
    return;
  }

  // Network-first for HTML navigations with offline.html fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./', copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match('./offline.html'))
    );
    return;
  }

  // Cache-first for app shell & static assets
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((resp) => {
        if (resp && resp.ok && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return resp;
      });
    })
  );
});
