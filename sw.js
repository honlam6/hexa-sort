const CACHE_NAME = 'hexa-sort-v10';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './assets/bg-nebula.svg',
  './assets/github-banner.svg',
  './assets/icons/booster-undo.svg',
  './assets/icons/booster-hammer.svg',
  './assets/icons/booster-swap.svg',
  './assets/icons/booster-refresh.svg',
  './assets/art/victory-trophy.svg',
  './assets/art/rescue-lifebuoy.svg',
  './assets/art/quiz-study.svg',
  './assets/art/gameover-hex.svg',
  './src/main.js',
  './src/core/constants.js',
  './src/core/hexMath.js',
  './src/core/levelDirector.js',
  './src/core/mergeEngine.js',
  './src/core/undoManager.js',
  './src/render/renderer.js',
  './src/audio/soundEngine.js',
  './src/storage/store.js',
  './src/quiz/bankLoader.js',
  './src/quiz/quizManager.js',
  './src/ui/settingsModal.js',
  './data/wordbanks/manifest.json',
  './data/wordbanks/cet4.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME)
          .map((k) => caches.delete(k))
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
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 页面导航：网络优先，离线回退缓存
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 词库 JSON 与静态资源：缓存优先 + 后台刷新（stale-while-revalidate）
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
