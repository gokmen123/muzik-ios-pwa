const RELEASE = '0.7.14';
const CACHE_NAME = 'muzik-pwa-v25';
const SHELL = './index.html';
const ASSETS_TO_CACHE = [
  './appearance.css?v=0.7.14',
  './appearance.js?v=0.7.14',
  './manifest.json',
  './icons/apple-touch-icon.png',
  './icons/cover1.jpg',
  './icons/cover2.jpg',
  './icons/cover3.jpg',
  './icons/cover4.jpg',
  './icons/cover5.jpg',
  './icons/cover1.png',
  './icons/cover2.png',
  './icons/cover3.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const response = await fetch(SHELL, { cache: 'reload' });
    if (!response.ok || !(await response.clone().text()).includes('v' + RELEASE + ' iOS')) {
      throw new Error('App shell release does not match service worker');
    }
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(ASSETS_TO_CACHE.map(url => new Request(url, { cache: 'reload' })));
    await cache.put(SHELL, response);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('muzik-pwa-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.get('range')) return;

  const scope = new URL(self.registration.scope);
  const isShell = request.mode === 'navigate' &&
    (url.pathname === scope.pathname || url.pathname === new URL(SHELL, scope).pathname);
  if (isShell) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) return response;
      } catch {}
      // Use the HTML installed with this worker, never another release's cache.
      const offline = await (await caches.open(CACHE_NAME)).match(SHELL);
      return offline || new Response('Çevrimdışı. Uygulamayı ilk kez internet bağlantısıyla aç.', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await (await caches.open(CACHE_NAME)).match(request);
    return cached || fetch(request);
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'version' && event.source) event.source.postMessage({ sw: CACHE_NAME });
});
