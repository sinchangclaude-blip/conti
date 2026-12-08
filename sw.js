// 오프라인용 서비스 워커: 앱 화면 파일을 기기에 저장 (구글 서버 요청은 저장하지 않음)
const CACHE = 'sela-conti-v1.3.0';
const SHELL = ['./', 'index.html', 'css/style.css', 'manifest.json', 'icons/icon-192.png', 'icons/apple-touch-icon.png', 'fonts/jua-brand.woff2',
  'js/app.js', 'js/util.js', 'js/store.js', 'js/library.js', 'js/editor.js', 'js/conti.js', 'js/viewer.js', 'js/export.js', 'js/render.js', 'js/settings.js', 'js/media.js',
  'lib/lucide.min.js', 'lib/dexie.min.js', 'lib/fabric.min.js', 'lib/Sortable.min.js', 'lib/jspdf.umd.min.js', 'lib/jszip.min.js', 'lib/heic2any.min.js', 'apps-script/Code.gs'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname.endsWith('google.com') || u.hostname.endsWith('googleusercontent.com')) return;
  const sameOrigin = u.origin === location.origin;
  const cdn = u.hostname === 'cdn.jsdelivr.net';
  if (!sameOrigin && !cdn) return;
  // 설치용 코드(Code.gs)는 항상 최신본을 먼저
  if (u.pathname.endsWith('.gs')) {
    e.respondWith(fetch(e.request).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return res; }).catch(() => caches.match(e.request)));
    return;
  }
  // 앱 파일: 저장본을 바로 보여주고(예배당 와이파이가 느려도 즉시 실행), 뒤에서 새 버전을 받아 둠
  e.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(res => {
      if (res.ok || res.type === 'opaque') cache.put(e.request, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const res = await net;
    if (res) return res;
    if (e.request.mode === 'navigate') return cache.match('index.html');
    return Response.error();
  }));
});
