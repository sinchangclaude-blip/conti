// 앱 시작: 탭 이동, 동기화 표시, 각 화면 연결
import './tools.js';   // 🧰 도구 창
import { $, $$, h, icons, toast, modal, confirmDialog, applyUiScale } from './util.js';
import './tooltip.js';
import { on, sync, cfg, state, pendingCount } from './store.js';
import { createLibrary } from './library.js';
import { openEditor } from './editor.js';
import { initConti, renderConti, renderSaved, contiState } from './conti.js';
import { openViewer } from './viewer.js';
import { exportDialog } from './export.js';
import { renderSettings, applyTheme } from './settings.js';
import { startAfq } from './afqueue.js';
import { DEFAULT_DATA_URL } from './join.js';
import './hscroll.js';

applyTheme();
applyUiScale();
let tab = 'library';

const library = createLibrary({
  onOpen: async song => { await openEditor(song); library.render(); }
});

function goTab(t) {
  tab = t;
  $$('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + t));
  if (t === 'library') library.render();
  if (t === 'conti') renderConti();
  if (t === 'saved') renderSaved();
  if (t === 'settings') renderSettings();
  window.scrollTo(0, 0);
  history.replaceState(history.state, '', '#' + t);
}
$('#tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) goTab(b.dataset.tab); };

const view = (conti, o = {}) => openViewer(conti, { onExport: () => exportDialog(conti), ...o });
const liveStart = async conti => { const { liveDialog } = await import('./livedlg.js'); liveDialog(conti, view); };
initConti({ openEditor, view, live: liveStart, exportConti: c => exportDialog(c), goTab });
import('./notify.js').then(m => {
  m.initNotify({ goTab });
  const oc = new URLSearchParams(location.search).get('openConti');   // 알림을 눌러 열었을 때
  if (oc) { history.replaceState(null, '', location.pathname + location.hash); setTimeout(() => m.openConti(oc), 1200); }
  navigator.serviceWorker?.addEventListener('message', e => { if (e.data && e.data.openConti) m.openConti(e.data.openConti); });
}).catch(() => {});

// 동기화 표시
const ind = h(`<button class="sync-ind" title="동기화 상태"><i data-lucide="cloud"></i><span></span></button>`);
$('.topbar').appendChild(ind);
async function paintSync(s) {
  const n = await pendingCount();
  let icon = 'cloud', txt = '', cls = '';
  if (!cfg.connected) { icon = 'key-round'; txt = '팀 자료 연결하기'; cls = 'off join'; }
  else if (s === 'start') { icon = 'refresh-cw'; txt = '동기화 중'; cls = 'spin'; }
  else if (!navigator.onLine) { icon = 'wifi-off'; txt = n ? `오프라인 · ${n}건 대기` : '오프라인'; cls = 'off'; }
  else if (state.error) { icon = 'cloud-alert'; txt = '동기화 오류'; cls = 'err'; }
  else if (n) { icon = 'upload-cloud'; txt = `${n}건 올리는 중`; }
  else { icon = 'cloud'; txt = '동기화됨'; cls = 'ok'; }
  ind.className = 'sync-ind ' + cls;
  ind.onclick = !cfg.connected ? () => window.__askJoin && window.__askJoin() : null;
  ind.innerHTML = `<i data-lucide="${icon}"></i><span>${txt}</span>`;
  icons();
}
ind.onclick = async () => {
  if (!cfg.connected) return goTab('settings');
  try { await sync(); toast('동기화 완료', 'ok'); } catch (e) { toast('동기화 오류: ' + e.message, 'error'); }
};
on('sync', s => { paintSync(s); if (s === 'error' && tab === 'settings') renderSettings(); });
on('pending', () => paintSync());
on('stale', d => toast(`다른 단원이 먼저 고친 내용이 있어서 그 내용으로 맞췄어요${d.rec && d.rec.title ? ': ' + d.rec.title : ''}`, 'error'));
on('adminRejected', rec => toast(`"${rec.title || '주석'}" 삭제는 관리자 비밀번호가 필요해서 되돌렸어요`, 'error'));
on('pinRejected', rec => toast(`"${rec.title}" 콘티는 수정 비밀번호가 맞지 않아 변경 내용을 되돌렸어요`, 'error'));
on('changed', d => {
  if (!d.remote && !d.import) return;
  if (document.querySelector('.editor, .viewer, .modal-back')) return;
  if (tab === 'library') library.render();
  else if (tab === 'saved') renderSaved();
  else if (tab === 'conti') renderConti();
});

// ---- 전체 화면(프리젠테이션)일 때도 대화상자·알림이 보이도록 그 안으로 옮김 ----
// (참조를 붙잡아 두어, 전체 화면 요소가 먼저 지워져도 다시 본문으로 되돌릴 수 있게)
const ROOTS = ['modalRoot', 'toastRoot'].map(id => document.getElementById(id));
document.addEventListener('fullscreenchange', () => {
  const host = document.fullscreenElement || document.body;
  ROOTS.forEach(n => { if (n && n.parentElement !== host) host.appendChild(n); });
});

// ---- 뒤로 가기 보호: 열린 창부터 닫고, 첫 화면에서는 종료 확인 ----
const guard = () => history.pushState({ seGuard: Date.now() }, '', location.href);
let exitAsking = false;
function closeTopOverlay() {
  const pop = document.querySelector('.menu-pop, .stamp-panel, .chord-panel, .layer-pop, .v-songlist');
  if (pop) { pop.remove(); return true; }
  const modals = [...document.querySelectorAll('#modalRoot .modal-back')];
  const top = modals[modals.length - 1];
  if (top) { const c = top.querySelector('[data-close]'); if (c) c.click(); return true; } // 진행 중 창(닫기 없음)은 그대로 둠
  const viewer = document.querySelector('.viewer');
  if (viewer) { (viewer.querySelector('.v-close') || viewer).click(); return true; }
  const editor = document.querySelector('.editor');
  if (editor) { editor.querySelector('.back').click(); return true; }
  return false;
}
window.addEventListener('popstate', async () => {
  if (exitAsking) return;
  if (closeTopOverlay()) { guard(); return; }
  if (tab !== 'library') { goTab('library'); guard(); return; }
  exitAsking = true;
  const ok = await confirmDialog('셀라 콘티를 종료할까요?', { ok: '종료', title: '앱 종료' });
  exitAsking = false;
  if (ok) { history.back(); setTimeout(() => toast('한 번 더 뒤로 가기를 누르면 앱이 닫혀요'), 400); } else guard();
});
guard();
// 저장하지 않은 내용이 있으면 창 닫기·새로고침 전에 브라우저가 한 번 더 물어봄
window.addEventListener('beforeunload', e => {
  const editorDirty = document.querySelector('.editor .save-state')?.textContent === '저장 안 됨';
  if (editorDirty || contiState().dirty) { e.preventDefault(); e.returnValue = ''; }
});

// 시작
icons();
// 사진첩 → 공유 → 셀라 콘티 로 받은 악보 사진
async function takeSharedInbox() {
  try {
    const box = await caches.open('sela-share-inbox');
    const keys = await box.keys();
    const files = [];
    for (const k of keys.sort((a, b) => a.url.localeCompare(b.url, undefined, { numeric: true }))) {
      const r = await box.match(k); if (!r) continue;
      const b = await r.blob();
      files.push(new File([b], decodeURIComponent(r.headers.get('X-Name') || '악보.jpg'), { type: b.type || r.headers.get('Content-Type') || 'image/jpeg' }));
      await box.delete(k);
    }
    if (!files.length) return toast('받은 사진이 없어요. 사진첩에서 다시 공유해 주세요', 'error');
    const { importSharedFiles } = await import('./library.js');
    await importSharedFiles(files, () => library.render());
    library.render();
  } catch (e) { toast('받은 사진을 열지 못했어요: ' + e.message, 'error'); }
}
const fromShareTarget = new URLSearchParams(location.search).has('share-target');
if (fromShareTarget) history.replaceState(null, '', location.pathname + '#library');
// 공유 링크의 「앱 설치·데이터 연결」: #setup=<배포 ID> 로 열면 설정에 주소를 미리 채워 둠
const setupM = location.hash.match(/^#setup=([\w-]{20,})/);
if (setupM) {
  const url = `https://script.google.com/macros/s/${setupM[1]}/exec`;
  history.replaceState(null, '', location.pathname);
  goTab('library');
  if (cfg.connected && cfg.url === url) setTimeout(() => toast('이미 셀라찬양단 자료와 연결되어 있어요', 'ok'), 500);
  else { localStorage.setItem('pendingSetupUrl', url); sessionStorage.removeItem('joinLater'); if (!cfg.url) cfg.url = url; }
} else goTab((location.hash || '#library').slice(1).replace(/[^a-z]/g, '') || 'library');
// 아직 연결 안 된 앱: 팀 비밀번호만 넣으면 되는 연결 창(데이터 주소는 미리 들어 있음)
const askJoin = () => import('./join.js').then(({ openJoin }) => openJoin({ onDone: () => { library.render(); paintSync(); setTimeout(startAfq, 4000); } }));
window.__askJoin = askJoin;
// 비밀번호 없이 바로 연결: 처음 여는 앱은 셀라찬양단 데이터 주소로 자동 연결
if (!cfg.url) { cfg.url = localStorage.getItem('pendingSetupUrl') || DEFAULT_DATA_URL; localStorage.removeItem('pendingSetupUrl'); }
const needsKey = e => /팀 비밀번호/.test(e && e.message || '');
if (fromShareTarget) setTimeout(takeSharedInbox, 600);
paintSync();
// 이 기기에 악보·콘티가 하나도 없으면(새 브라우저·저장공간 정리 등) 서버에서 처음부터 다시 받기
if (cfg.connected) (async () => {
  try {
    const st = await import('./store.js');
    if ((await st.listSongs()).length || (await st.listContis()).length) return;
    const r = await st.fullResync();
    if (r.songs || r.contis) toast(`서버에서 악보 ${r.songs}곡 · 콘티 ${r.contis}개를 다시 받았어요`, 'ok');
  } catch (e) { toast('서버에서 자료를 받지 못했어요: ' + e.message + ' — 설정에서 서버 연결을 확인해 주세요', 'error'); }
})();
if (cfg.connected) sync().catch(e => { if (needsKey(e) && !sessionStorage.getItem('joinLater')) askJoin(); else toast('동기화 오류: ' + e.message, 'error'); }).finally(() => setTimeout(startAfq, 4000));

if (navigator.storage?.persist) navigator.storage.persisted().then(p => { if (!p) navigator.storage.persist().catch(() => {}); });

// ---- 앱 설치(홈 화면에 추가) ----
let deferred = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installBtn = h(`<button class="install-btn" title="앱 설치"><i data-lucide="download"></i><span>앱 설치</span></button>`);
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; if (!isStandalone()) { $('.topbar').insertBefore(installBtn, ind); icons(); } });
window.addEventListener('appinstalled', () => { installBtn.remove(); toast('설치 완료! 홈 화면의 셀라 콘티 아이콘으로 열어 보세요', 'ok'); });
window.showInstall = async () => {
  if (isStandalone()) return toast('이미 앱으로 실행 중이에요');
  if (deferred) { deferred.prompt(); const r = await deferred.userChoice; deferred = null; if (r.outcome === 'accepted') installBtn.remove(); return; }
  modal({
    title: '셀라 콘티를 홈 화면에 설치하기',
    body: `<div class="install-guide"><img src="icons/icon-192.png" alt="">
      ${isIOS ? `<ol><li>Safari 아래(아이패드는 위) <b>공유 버튼</b> <span class="ib">⬆︎</span>을 누르세요</li><li><b>홈 화면에 추가</b>를 누르세요</li><li>이름이 <b>셀라 콘티</b>인지 확인하고 <b>추가</b></li></ol><p class="muted small">※ 아이폰·아이패드는 꼭 Safari로 열어야 설치할 수 있어요.</p>`
      : `<ol><li>Chrome·삼성 인터넷 오른쪽 위 <b>메뉴(⋮ 또는 ≡)</b>를 누르세요</li><li><b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누르세요</li><li><b>설치</b>를 누르면 홈 화면에 셀라 콘티 아이콘이 생겨요</li></ol>`}
      <p>설치하면 주소창 없이 앱처럼 열리고, 인터넷이 잠깐 끊겨도 저장해 둔 악보를 볼 수 있어요.</p></div>`
  });
};
installBtn.onclick = () => window.showInstall();
if (!isStandalone() && isIOS) { $('.topbar').insertBefore(installBtn, ind); icons(); }

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // 새 버전이 적용되면 알려 주고 다시 불러오기
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    const bar = h(`<div class="toast show sticky update-bar"><span>새 버전이 준비됐어요</span><button class="btn primary sm">지금 적용</button></div>`);
    $('#toastRoot').appendChild(bar);
    bar.querySelector('button').onclick = () => location.reload();
  });
}

// 앱이 정상으로 켜졌다는 표시(index.html의 자동 복구가 보고 있음)
window.__booted = true; sessionStorage.removeItem('bootFix');
