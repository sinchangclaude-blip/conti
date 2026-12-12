// 남은 곡 AI 채우기: 폴더째 등록한 곡들의 가사·키·송폼·영상 등을 하루 정해진 수만큼 천천히 채움
import { listSongs, getSong, saveSong, getFile, cfg } from './store.js';
import { analyzeScore, findYouTube, videoSongForm } from './autofill.js';

const bus = new EventTarget();
export const onAfq = fn => bus.addEventListener('s', () => fn(afq));
const notify = () => bus.dispatchEvent(new Event('s'));
export const afq = { running: false, stop: false, status: '', remaining: null };

export const afqEnabled = () => localStorage.getItem('afQueue') === '1';
export const dailyLimit = () => Math.max(1, +(localStorage.getItem('afqDaily') || 200));
export const setDailyLimit = n => localStorage.setItem('afqDaily', String(Math.max(1, Math.min(2000, n | 0))));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function doneToday() { try { const o = JSON.parse(localStorage.getItem('afqCount') || '{}'); return o.d === today() ? o.n : 0; } catch { return 0; } }
const inc = () => localStorage.setItem('afqCount', JSON.stringify({ d: today(), n: doneToday() + 1 }));
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function pendingSongs() { return (await listSongs()).filter(s => s.af === 'pending').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)); }

export function setAfq(on) {
  localStorage.setItem('afQueue', on ? '1' : '0');
  if (on) startAfq(); else { afq.stop = true; afq.status = '멈췄어요'; notify(); }
}

export async function startAfq() {
  if (afq.running || !afqEnabled()) return;
  if (!cfg.connected) { afq.status = '구글 시트에 연결하면 시작해요'; notify(); return; }
  afq.running = true; afq.stop = false; notify();
  let fails = 0;
  try {
    while (!afq.stop) {
      const list = await pendingSongs();
      afq.remaining = list.length;
      if (!list.length) { afq.status = '남은 곡이 없어요 ✅'; break; }
      if (doneToday() >= dailyLimit()) { afq.status = `오늘 몫(${dailyLimit()}곡)을 마쳤어요 — 내일 앱을 열면 이어서 해요`; break; }
      const s = list[0];
      afq.status = `AI로 채우는 중: ${s.title}`; notify();
      try {
        await fillOne(s.id);
        inc(); fails = 0;
      } catch (e) {
        if (e.code === 'QUOTA') { afq.status = '오늘 AI 사용 한도에 닿았어요 — 내일 이어서 해요'; break; }
        if (e.code === 'NO_SERVER') { afq.status = '구글 인식이 켜져 있지 않아요(설정 → 인식 기능 상태 확인)'; break; }
        const cur = await getSong(s.id);
        if (cur) { cur.afErr = (cur.afErr || 0) + 1; if (cur.afErr >= 3) cur.af = 'fail'; await saveSong(cur); }
        if (++fails >= 5) { afq.status = '여러 번 실패해서 멈췄어요: ' + e.message; break; }
      }
      await sleep(6500);   // 무료 AI는 1분에 약 10번까지
    }
  } finally {
    afq.running = false;
    afq.remaining = (await pendingSongs()).length;
    notify();
  }
}

export async function fillOne(id, { serverOnly = true, onStep = () => {} } = {}) {
  const s0 = await getSong(id);
  if (!s0 || s0.af !== 'pending') return;
  const blob = s0.pages && s0.pages[0] && await getFile(s0.pages[0].id);
  if (!blob) throw new Error('악보 사진을 불러오지 못했어요');
  const { r, via } = await analyzeScore(blob, onStep, { serverOnly });
  const s = await getSong(id);          // 그사이 사람이 고쳤을 수 있으니 최신 내용에 채움
  if (!s) return;
  onStep('유튜브 영상 찾는 중…');
  if (s.needsTitle && r.title) { s.title = r.title; s.needsTitle = false; }
  if (r.artist) s.artist = !s.artist ? r.artist : s.artist.includes(r.artist) ? s.artist : `${r.artist} · ${s.artist}`;
  if (r.key && !s.key) { s.key = r.key; s.mode = r.mode; }
  if (r.bpm && !s.bpm) { s.bpm = r.bpm; s.tempo = r.tempo; }
  if (r.songForm && !s.songForm) s.songForm = r.songForm;
  if (r.lyrics && (!s.lyrics || (s.afStub && r.lyrics.length > s.lyrics.length))) s.lyrics = r.lyrics;
  if (r.themes && r.themes.length && !(s.themes || []).length) s.themes = r.themes;
  if (!s.youtube) {
    const first = (s.lyrics || '').split('\n').find(l => l.trim().length >= 6) || '';
    const yt = await findYouTube([s.artist && !/\d+번/.test(s.artist) ? `${s.title} ${s.artist.split(/[,·]/)[0]}` : '', `${s.title} 찬양`, first && `${first.slice(0, 40)} 찬양`]);
    if (yt && yt.items.length) s.youtube = 'https://youtu.be/' + yt.items[0].id;
  }
  s.af = 'done'; s.afVia = via; delete s.afStub; delete s.afErr;
  if (s.youtube && !s.songFormSrc) s.vf = 'pending';   // 영상 송폼 분석 예정
  await saveSong(s);
  if (s.vf === 'pending') formFromVideo(s.id);        // 등록은 먼저 끝내고, 영상 분석은 뒤에서(1~2분 걸릴 수 있음)
  return s;
}

// 레퍼런스 영상에서 송폼 가져와 기본 송폼으로 넣기. 그사이 사람이 송폼을 직접 고쳤으면 건드리지 않음
const vfBusy = new Set();
export async function formFromVideo(id) {
  if (vfBusy.has(id)) return; vfBusy.add(id);
  try {
    const s0 = await getSong(id); if (!s0 || !s0.youtube) return;
    const before = s0.songForm || '';
    const form = await videoSongForm(s0.youtube, { title: s0.title, lyrics: s0.lyrics, hint: before });
    const s = await getSong(id); if (!s) return;
    if (form && (s.songForm || '') === before) {
      if (before && before !== form) s.songFormScore = before;   // 악보에서 읽은 송폼은 따로 보관
      s.songForm = form; s.songFormSrc = 'video';
    }
    delete s.vf; if (!form) s.vfFail = Date.now();
    await saveSong(s);
  } catch {} finally { vfBusy.delete(id); }
}
// 앱을 닫아서 못 끝낸 영상 분석은 다음에 열 때 이어서
export async function resumeVideoForms() {
  if (!cfg.connected || !navigator.onLine) return;
  for (const s of await listSongs()) if (s.vf === 'pending') await formFromVideo(s.id);
}
setTimeout(resumeVideoForms, 20000);
