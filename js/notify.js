// 콘티 알림: 콘티 카드의 「🔔 콘티 알림」을 누른 콘티만 단원들에게 알림
//  · 누르면 콘티에 알린 시각(announcedAt)이 저장·동기화되고, 다른 기기가 받으면 알려 줌
//  · 앱을 보고 있으면 화면 안내(바로 열기), 백그라운드면 휴대폰 알림
//  · 설치한 앱(크롬)이면 앱을 닫아 둬도 가끔 서버를 확인해 알림(브라우저가 정한 간격)
import { on, listContis, saveConti, sync, cfg } from './store.js';
import { toast, esc, fmtDate, confirmDialog } from './util.js';

const SEEN = 'notifSeenAnn';
export const notifyOn = () => localStorage.getItem('notifyConti') !== '0';
const seen = () => { try { return JSON.parse(localStorage.getItem(SEEN) || '{}'); } catch { return {}; } };
const saveSeen = s => localStorage.setItem(SEEN, JSON.stringify(s));
const label = c => `${c.date ? fmtDate(c.date) + ' · ' : ''}${c.title || '콘티'}${c.leader ? ' (인도 ' + c.leader + ')' : ''}`;

let deps = null;
export async function initNotify(d) {
  deps = d;
  if (!localStorage.getItem(SEEN)) { const s = {}; (await listContis()).forEach(c => { if (c.announcedAt) s[c.id] = c.announcedAt; }); saveSeen(s); }   // 처음엔 이미 알린 것은 본 것으로
  on('changed', e => { if (e && e.remote) check(); });
  setTimeout(check, 4000);
  writeSwState();
  setupBackground();
}

// 「🔔 콘티 알림」 누르기
export async function announce(c) {
  if (!c || !c.id) return;
  if (!(await confirmDialog(`「${c.title || '콘티'}」를 단원들에게 알릴까요?\n앱을 설치하고 알림을 켠 단원들에게 「콘티가 올라왔어요」 알림이 가요.`, { ok: '🔔 알리기', title: '콘티 알림' }))) return;
  c.announcedAt = Date.now();
  try {
    await saveConti(c);
    const s = seen(); s[c.id] = c.announcedAt; saveSeen(s);
    await sync().catch(() => {});
    toast('🔔 단원들에게 알렸어요', 'ok');
  } catch (e) { toast('알리지 못했어요: ' + e.message, 'error'); }
}

async function check() {
  if (!notifyOn()) return;
  const s = seen(), fresh = (await listContis()).filter(c => !c.deleted && c.announcedAt && c.announcedAt > (s[c.id] || 0));
  if (!fresh.length) return;
  fresh.forEach(c => { s[c.id] = c.announcedAt; }); saveSeen(s); writeSwState();
  const c = fresh.sort((a, b) => a.announcedAt - b.announcedAt)[fresh.length - 1], more = fresh.length > 1 ? ` 외 ${fresh.length - 1}개` : '';
  if (document.visibilityState === 'visible') showBanner(c, more);
  else if ('Notification' in window && Notification.permission === 'granted') {
    const reg = await navigator.serviceWorker?.getRegistration();
    const opt = { body: label(c) + more, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'conti-' + c.id, data: { conti: c.id } };
    reg ? reg.showNotification('🎵 콘티가 올라왔어요', opt) : new Notification('🎵 콘티가 올라왔어요', opt);
  }
}

function showBanner(c, more) {
  document.querySelector('.new-conti-banner')?.remove();
  const b = document.createElement('div');
  b.className = 'new-conti-banner';
  b.innerHTML = `<span><b>🎵 콘티가 올라왔어요</b><small>${esc(label(c))}${esc(more)}</small></span><button class="btn primary sm">보기</button><button class="icon-btn sm x" aria-label="닫기">✕</button>`;
  document.body.appendChild(b);
  b.querySelector('.btn').onclick = () => { b.remove(); openConti(c.id); };
  b.querySelector('.x').onclick = () => b.remove();
  setTimeout(() => b.remove(), 15000);
}

export async function openConti(id) {
  const c = (await listContis()).find(x => x.id === id);
  if (!c) { deps && deps.goTab('saved'); return; }
  const { loadConti } = await import('./conti.js');
  if (await loadConti(c)) deps && deps.goTab('conti');
}

export async function enableNotify() {
  localStorage.setItem('notifyConti', '1');
  if (!('Notification' in window)) { toast('이 브라우저는 알림을 지원하지 않아요. 앱을 열면 화면 안내로 알려 드려요'); return false; }
  const p = await Notification.requestPermission();
  if (p !== 'granted') { toast('알림이 허용되지 않았어요. 휴대폰 설정 → 앱 → 크롬(또는 이 앱) → 알림에서 켤 수 있어요', 'error'); return false; }
  await setupBackground(); writeSwState();
  toast('콘티 알림을 켰어요 🔔', 'ok');
  return true;
}
export function disableNotify() { localStorage.setItem('notifyConti', '0'); writeSwState(); }

async function writeSwState() {
  try {
    const c = await caches.open('sela-notify');
    const { db } = await import('./store.js');
    const since = Number((await db.meta.get('pullSince'))?.v || Date.now());
    await c.put('/__notify', new Response(JSON.stringify({ on: notifyOn() && cfg.connected, url: cfg.url, key: cfg.key, since, seenAnn: seen() })));
  } catch {}
}
async function setupBackground() {
  try {
    if (!notifyOn() || !('Notification' in window) || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker?.ready;
    if (reg && 'periodicSync' in reg) {
      const st = await navigator.permissions.query({ name: 'periodic-background-sync' }).catch(() => null);
      if (!st || st.state !== 'denied') await reg.periodicSync.register('new-conti', { minInterval: 60 * 60 * 1000 }).catch(() => {});
    }
  } catch {}
}
