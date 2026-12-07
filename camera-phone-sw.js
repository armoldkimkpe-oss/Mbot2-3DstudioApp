const CACHE_NAME = 'mbot2-camera-companion-v4';
const APP_SHELL = [
  './camera-phone.html',
  './camera-phone.js',
  './camera-phone.webmanifest',
  './camera-app-icon.svg'
];
const APP_SHELL_PATHS = new Set(
  APP_SHELL.map(path => new URL(path, self.registration.scope).pathname)
);

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async cache => {
        await cache.addAll(APP_SHELL);

        // Vite fingerprints the production entry points, so discover and cache
        // the local assets referenced by the built page as part of the shell.
        const pageUrl = new URL('./camera-phone.html', self.registration.scope);
        const page = await cache.match(pageUrl);
        if (!page) return;

        const html = await page.text();
        const localAssets = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
          .map((match) => new URL(match[1], pageUrl))
          .filter((url) => url.origin === self.location.origin)
          .map((url) => url.href);
        await cache.addAll([...new Set(localAssets)]);
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith('mbot2-camera-companion-') && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const requestUrl = new URL(request.url);
  if (request.method !== 'GET' ||
      requestUrl.origin !== self.location.origin) return;

  const scopePath = new URL(self.registration.scope).pathname;
  const isBundledAsset = requestUrl.pathname.startsWith(`${scopePath}assets/`);
  if (!APP_SHELL_PATHS.has(requestUrl.pathname) && !isBundledAsset) return;

  const cacheKey = new Request(`${requestUrl.origin}${requestUrl.pathname}`);
  event.respondWith(
    (async () => {
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(cacheKey, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await caches.match(cacheKey);
        if (cached) return cached;
        throw error;
      }
    })()
  );
});
