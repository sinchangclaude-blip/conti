// 팀 자료 연결: 데이터 주소는 미리 들어 있고, 팀 비밀번호만 넣으면 끝
import { $, h, esc, toast, modal } from './util.js';
import { cfg, api, sync, db } from './store.js';

// 셀라찬양단 기본 데이터 주소(공유 링크·설치 링크로 다른 주소가 오면 그걸 우선)
export const DEFAULT_DATA_URL = 'https://script.google.com/macros/s/AKfycbwHOLKGkWo_qeHH8pbK66S5bIkETsMD5_46DlpMZIKf9pD-9MO1ZjtZKrTpaxzfk8L3Lw/exec';
export const joinUrl = () => localStorage.getItem('pendingSetupUrl') || cfg.url || DEFAULT_DATA_URL;

let open = false;
export function openJoin({ onDone = () => {}, auto = false } = {}) {
  if (open || cfg.connected) return;
  open = true;
  const url = joinUrl();
  const body = h(`<div class="join">
    <div class="jn-hero">🎵</div>
    <p class="jn-lead"><b>셀라찬양단 자료 연결</b><br>인도자에게 받은 <b>팀 비밀번호</b>만 넣으면<br>모든 악보·콘티를 바로 받아와요.</p>
    <label class="jn-field">
      <span>팀 비밀번호</span>
      <div class="jn-pw"><input class="input jn-key" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" placeholder="비밀번호 입력"><button type="button" class="jn-eye" title="비밀번호 보기">👁</button></div>
    </label>
    <button class="btn primary jn-go"><span>연결하기</span></button>
    <p class="jn-err" hidden></p>
    <details class="jn-more"><summary>데이터 주소 (자동으로 들어가 있어요)</summary><input class="input jn-url" value="${esc(url)}" spellcheck="false"></details>
  </div>`);
  const m = modal({
    title: '', body, className: 'join-modal',
    actions: [{ label: '나중에 할게요', cls: 'ghost', value: 'later' }],
    onClose: v => { open = false; if (v === 'later' || v === undefined) { sessionStorage.setItem('joinLater', '1'); if (!cfg.connected) toast('설정 → 구글 시트 연결에서 언제든 연결할 수 있어요'); } }
  });
  const key = $('.jn-key', body), go = $('.jn-go', body), err = $('.jn-err', body);
  $('.jn-eye', body).onclick = () => { key.type = key.type === 'password' ? 'text' : 'password'; key.focus(); };
  const run = async () => {
    const k = key.value.trim(), u = $('.jn-url', body).value.trim();
    err.hidden = true;
    if (!k) { err.textContent = '팀 비밀번호를 입력해 주세요'; err.hidden = false; key.focus(); return; }
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(u)) { err.textContent = '데이터 주소가 올바르지 않아요'; err.hidden = false; return; }
    go.disabled = true; go.innerHTML = '<span class="spinner"></span>확인 중…';
    try {
      const r = await api('ping', {}, { url: u, key: k, timeout: 30000 });
      cfg.url = u; cfg.key = k;
      localStorage.removeItem('pendingSetupUrl'); sessionStorage.removeItem('joinLater');
      go.innerHTML = '<span class="spinner"></span>악보·콘티 받는 중…';
      try { await db.meta.delete('pullSince'); await sync(); } catch (e) { toast('받는 중 문제가 생겼어요: ' + e.message, 'error'); }
      toast(`연결됐어요! "${r.name || '셀라찬양단'}" 자료를 받아왔어요`, 'ok');
      m.close('ok'); onDone();
    } catch (e) {
      go.disabled = false; go.innerHTML = '<span>연결하기</span>';
      err.textContent = /비밀번호/.test(e.message) ? '비밀번호가 맞지 않아요. 인도자에게 다시 확인해 주세요' : '연결하지 못했어요: ' + e.message;
      err.hidden = false; key.select();
    }
  };
  go.onclick = run;
  key.addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
  setTimeout(() => key.focus(), 250);
}
