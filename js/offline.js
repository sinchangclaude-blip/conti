// 콘티 다운받기: 인터넷이 안 될 때도 이 콘티의 악보와 주석(기본·파트·개인 메모)을 볼 수 있게 기기에 미리 저장
import { $, h, esc, icons, toast, modal } from './util.js';
import { db, cfg, sync, getFile, listAnnos, getSong, on } from './store.js';

const KEY = 'offlineContis';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const save = m => localStorage.setItem(KEY, JSON.stringify(m));

// 이 콘티에 필요한 파일 목록: [파일 id, 버전]
async function filesOf(conti) {
  const out = [];
  const ids = [];
  for (const it of conti.items || []) { ids.push(it.songId); (it.mix || []).forEach(m => ids.push(m.songId)); }   // 곡 믹스로 이어 붙인 곡도
  for (const sid of [...new Set(ids)]) {
    const s = await getSong(sid);
    if (!s || s.deleted) continue;
    (s.pages || []).forEach(p => out.push([p.id, 0]));
    if (s.thumbId) out.push([s.thumbId, 0]);
    for (const a of await listAnnos(s.id)) out.push(['anno_' + a.id, a.contentVer || 0]);
  }
  return out;
}
const sigOf = files => files.map(([id, v]) => id + ':' + v).sort().join('|');

// 저장 상태: null(안 받음) · 'ok'(최신) · 'old'(주석·악보가 바뀌어 다시 받아야 함)
export async function offlineState(conti) {
  const rec = load()[conti.id];
  if (!rec) return null;
  const files = await filesOf(conti);
  if (sigOf(files) !== rec.sig) return 'old';
  for (const [id, v] of files) { const f = await db.files.get(id); if (!f || (f.ver || 0) < v) return 'old'; }
  return 'ok';
}
export const isMarked = id => !!load()[id];

export async function downloadConti(conti, onProgress) {
  if (cfg.connected && navigator.onLine) { try { await sync(); } catch {} }   // 최신 주석부터 받아 오기
  const files = await filesOf(conti);
  let done = 0, fail = 0;
  for (const [id, v] of files) {
    try { if (!(await getFile(id, v, { strict: true }))) fail++; } catch { fail++; }
    onProgress && onProgress(++done, files.length);
  }
  try { navigator.storage && navigator.storage.persist && await navigator.storage.persist(); } catch {}   // 저장공간이 부족해도 지우지 않게 요청
  if (!fail) { const m = load(); m[conti.id] = { at: Date.now(), sig: sigOf(files), title: conti.title || '' }; save(m); }
  return { total: files.length, fail };
}
export function forgetConti(id) { const m = load(); delete m[id]; save(m); }

// 다운받기 창
export async function downloadDialog(conti, { onExport, onDone } = {}) {
  const body = h(`<div class="dl-box">
    <p class="muted">이 콘티의 <b>악보 사진과 주석</b>(기본 주석·파트별 주석·내 메모)을 이 기기에 저장해요. 예배당에 인터넷이 안 돼도 <b>프리젠테이션</b>과 <b>주석 보기</b>를 그대로 쓸 수 있어요.</p>
    <div class="dl-bar"><span style="width:0%"></span></div>
    <div class="dl-state muted small">준비 중…</div>
    <div class="dl-done" hidden>
      <div class="dl-ok"><i data-lucide="circle-check"></i><b>다운받기 완료!</b> 이제 인터넷 없이도 열려요.</div>
      <p class="muted small">주석이 바뀌면 인터넷이 될 때 자동으로 다시 받아 둬요. 앱을 지우거나 브라우저 데이터를 지우면 다시 받아야 해요.</p>
      ${onExport ? '<button class="btn ghost" data-a="pdf"><i data-lucide="file-down"></i>주석이 들어간 PDF·사진 파일로도 받기</button>' : ''}
    </div>
  </div>`);
  const m = modal({ title: `콘티 다운받기 · ${conti.title || ''}`, body, actions: [{ label: '닫기', cls: 'primary' }] });
  icons();
  const bar = $('.dl-bar span', body), st = $('.dl-state', body);
  const pdf = $('[data-a="pdf"]', body);
  if (pdf) pdf.onclick = () => { m.close(); onExport(conti); };
  if (!navigator.onLine) {
    const s = await offlineState(conti);
    st.innerHTML = s === 'ok' ? '✓ 이미 이 기기에 저장되어 있어요. 인터넷 없이 볼 수 있어요.' : '인터넷에 연결된 뒤 다시 눌러 주세요.';
    bar.style.width = s === 'ok' ? '100%' : '0%';
    return;
  }
  try {
    const r = await downloadConti(conti, (d, t) => { bar.style.width = Math.round(d / t * 100) + '%'; st.textContent = `받는 중… ${d} / ${t}`; });
    if (r.fail) { st.innerHTML = `<span class="warn-t">${r.fail}개 파일을 받지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.</span>`; return; }
    st.textContent = `악보·주석 파일 ${r.total}개 저장됨`;
    $('.dl-done', body).hidden = false; icons();
    onDone && onDone();
  } catch (e) { st.textContent = '실패: ' + e.message; }
}

// 인터넷이 될 때 바뀐 주석이 들어오면, 다운받아 둔 콘티는 뒤에서 조용히 다시 받아 둠
let busy = false, timer = 0;
async function refreshAll() {
  if (busy || !navigator.onLine || !cfg.connected) return;
  const ids = Object.keys(load()); if (!ids.length) return;
  busy = true;
  try {
    for (const id of ids) {
      const c = await db.contis.get(id);
      if (!c || c.deleted) { forgetConti(id); continue; }
      if ((await offlineState(c)) === 'old') {
        const files = await filesOf(c);
        let fail = 0;
        for (const [fid, v] of files) { try { await getFile(fid, v); } catch { fail++; } }
        if (!fail) { const m = load(); if (m[id]) { m[id].sig = sigOf(files); m[id].at = Date.now(); save(m); } }
      }
    }
  } finally { busy = false; }
}
on('changed', () => { clearTimeout(timer); timer = setTimeout(refreshAll, 4000); });
window.addEventListener('online', () => { clearTimeout(timer); timer = setTimeout(refreshAll, 6000); });
setTimeout(refreshAll, 15000);
