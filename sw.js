// 오프라인용 서비스 워커: 앱 화면 파일을 기기에 저장 (구글 서버 요청은 저장하지 않음)
const CACHE = 'sela-conti-v3.108.0';
const SHELL = ['./', 'index.html', 'css/style.css', 'manifest.json', 'icons/icon-192.png', 'icons/apple-touch-icon.png', 'fonts/jua-brand.woff2',
  'js/app.js', 'js/util.js', 'js/store.js', 'js/library.js', 'js/editor.js', 'js/conti.js', 'js/viewer.js', 'js/export.js', 'js/render.js', 'js/settings.js', 'js/media.js', 'js/compose.js', 'js/shareui.js', 'js/parts.js', 'js/chords.js', 'js/tooltip.js', 'js/autofill.js', 'js/afqueue.js', 'js/bulk.js', 'js/notes.js', 'js/sfbuilder.js', 'js/scorebuild.js', 'js/live.js', 'js/livedlg.js', 'js/importers.js', 'js/join.js', 'js/admin.js', 'js/offline.js', 'js/lyrics.js', 'js/version.js', 'js/quickmemo.js', 'js/mix.js', 'js/tools.js', 'js/metronome.js', 'js/tuner.js', 'js/piano.js', 'js/chordtrack.js', 'js/autocomplete.js', 'js/tidy.js', 'js/notesound.js', 'js/drumfills.js', 'js/hscroll.js', 'js/notify.js', 'js/arrange.js', 'js/vendor/pitchy.js', 'js/share.js', 'share.html',
  'lib/lucide.min.js', 'lib/dexie.min.js', 'lib/fabric-5.3.0-erasing.min.js', 'lib/Sortable.min.js', 'lib/jspdf.umd.min.js', 'lib/jszip.min.js', 'lib/heic2any.min.js', 'apps-script/Code.gs'];
// 설치할 때는 브라우저 임시 저장본이 아닌 서버의 최신 파일을 받음(새 버전과 옛 파일이 섞이지 않게)
// GitHub Pages(CDN)는 파일마다 최대 10분 옛 내용을 줄 수 있어서, 버전 꼬리표를 붙여 새로 받고 원래 주소로 저장
self.addEventListener('install', e => { e.waitUntil((async () => {
  const c = await caches.open(CACHE), tag = CACHE.replace('sela-conti-v', '');
  await Promise.all(SHELL.map(async u => {
    const res = await fetch(new Request(u + (u.includes('?') ? '&' : '?') + 'v=' + tag, { cache: 'reload' }));
    if (!res.ok) throw new Error('설치 실패 ' + u);
    await c.put(new Request(u), res);
  }));
  // 받은 파일이 정말 이 버전인지 확인(아니면 설치를 멈추고 다음에 다시)
  const v = await (await c.match('js/version.js')).text();
  if (!v.includes(tag)) { await caches.delete(CACHE); throw new Error('옛 파일을 받음 — 나중에 다시'); }
  await self.skipWaiting();
})()); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'sela-notify').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// 사진첩 → 공유 → 「셀라 콘티」: 받은 악보 사진을 잠시 보관해 두고 앱을 열어 곡 추가로 이어 줌
const INBOX = 'sela-share-inbox';
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'POST' && u.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      try {
        const fd = await e.request.formData();
        const files = fd.getAll('scores').filter(f => f && typeof f !== 'string' && f.size);
        const box = await caches.open(INBOX);
        for (const k of await box.keys()) await box.delete(k);
        let n = 0;
        for (const f of files) {
          await box.put(new Request(`./__inbox/${Date.now()}_${n++}`), new Response(f, { headers: { 'Content-Type': f.type || 'image/jpeg', 'X-Name': encodeURIComponent(f.name || `악보${n}.jpg`) } }));
        }
      } catch (err) {}
      return Response.redirect(new URL('./?share-target=1', self.registration.scope).href, 303);
    })());
    return;
  }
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
    // 저장본이 있으면 그대로(새 버전은 서비스 워커가 통째로 바꿔 줌 — 섞이지 않게 덮어쓰지 않음)
    if (hit) return hit;
    const net = fetch(e.request, { cache: 'no-cache' }).then(res => {
      if (sameOrigin && (res.ok || res.type === 'opaque')) cache.put(e.request, res.clone());
      else if (cdn && res.ok) cache.put(e.request, res.clone());
      return res;
    }).catch(() => null);
    const res = await net;
    if (res) return res;
    if (e.request.mode === 'navigate') return cache.match('index.html');
    return Response.error();
  }));
});

// ---- 새 콘티 알림 ----
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const id = e.notification.data && e.notification.data.conti;
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    if (c) { await c.focus(); if (id) c.postMessage({ openConti: id }); return; }
    await self.clients.openWindow(self.registration.scope + (id ? '?openConti=' + encodeURIComponent(id) : ''));
  })());
});
// 앱이 닫혀 있어도(설치한 앱, 브라우저가 정한 간격) 새 콘티 확인
self.addEventListener('periodicsync', e => {
  if (e.tag !== 'new-conti') return;
  e.waitUntil((async () => {
    const cache = await caches.open('sela-notify'), r = await cache.match('/__notify');
    if (!r) return;
    const st = await r.json();
    if (!st.on || !st.url) return;
    const res = await fetch(st.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'pull', key: st.key, since: Math.max(0, (st.since || 0) - 5000) }), redirect: 'follow' });
    const d = await res.json();
    if (!d.ok) return;
    const seen = st.seenAnn || {}, fresh = (d.contis || []).filter(c => !c.deleted && c.announcedAt && c.announcedAt > (seen[c.id] || 0));
    fresh.forEach(c => { seen[c.id] = c.announcedAt; });
    await cache.put('/__notify', new Response(JSON.stringify({ ...st, since: d.now || Date.now(), seenAnn: seen })));
    if (!fresh.length) return;
    const c = fresh[fresh.length - 1], more = fresh.length > 1 ? ` 외 ${fresh.length - 1}개` : '';
    await self.registration.showNotification('🎵 콘티가 올라왔어요', { body: (c.date ? c.date + ' · ' : '') + (c.title || '새 콘티') + (c.leader ? ' (인도 ' + c.leader + ')' : '') + more, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'conti-' + c.id, data: { conti: c.id } });
  })().catch(() => {}));
});
