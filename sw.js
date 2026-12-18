// Signal Monitor offline support.
// The page is fetched fresh when there is a connection (so updates arrive at once) and kept for offline use.
// The face, body and transcription libraries and models from the CDNs are kept after their first download.
// Nothing the page records or measures passes through here: only GET requests for these files are cached.
const PAGE = 'sm-page-v2', LIB = 'sm-lib-v1';
const CORE = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const LIB_HOSTS = ['cdn.jsdelivr.net', 'storage.googleapis.com'];
// the face and body library and models, kept at install so the app also opens offline the first time it is needed
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const LIB_CORE = [MP + '/vision_bundle.mjs', MP + '/wasm/vision_wasm_internal.js', MP + '/wasm/vision_wasm_internal.wasm',
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'];

self.addEventListener('install', e => {
  e.waitUntil(Promise.all([
    caches.open(PAGE).then(c => Promise.allSettled(CORE.map(u => c.add(u)))),
    caches.open(LIB).then(c => Promise.allSettled(LIB_CORE.map(u => c.match(u).then(hit => hit || c.add(u)))))
  ]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== PAGE && k !== LIB).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // network first, cache as fallback
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(PAGE).then(c => c.put(req.mode === 'navigate' ? './' : req, copy)); }
      return res;
    }).catch(() => caches.match(req.mode === 'navigate' ? './' : req, { ignoreSearch: true }).then(r => r || caches.match('./'))));
    return;
  }
  if (LIB_HOSTS.includes(url.hostname)) {
    // versioned library and model files: cache first
    e.respondWith(caches.open(LIB).then(c => c.match(req, { ignoreVary: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }))));
  }
});
