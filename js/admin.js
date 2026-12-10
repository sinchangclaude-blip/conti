// 관리자 비밀번호(숫자 4자리): 곡·악보 파일 삭제, 기본 주석 지우기, 시스템 설정
import { $, $$, h, esc, toast, modal } from './util.js';
import { cfg, api } from './store.js';

export const isAdmin = () => !!localStorage.getItem('adminPin');
export function lockAdmin() { localStorage.removeItem('adminPin'); toast('관리자 모드를 잠갔어요'); }

// 숫자 4자리 입력 창
function pinPad({ title, desc, onSubmit }) {
  return new Promise(res => {
    let v = '';
    const body = h(`<div class="pinpad">
      <p class="pp-desc">${desc}</p>
      <div class="pp-dots">${'<i></i>'.repeat(4)}</div>
      <p class="pp-err" hidden></p>
      <div class="pp-keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button type="button" data-k="${k}">${k}</button>`).join('')}</div>
    </div>`);
    let done = false;
    const m = modal({ title, body, className: 'pin-modal', onClose: () => { if (!done) res(null); } });
    const paint = () => $$('.pp-dots i', body).forEach((d, i) => d.classList.toggle('on', i < v.length));
    const err = msg => { const e = $('.pp-err', body); e.textContent = msg; e.hidden = false; body.classList.remove('shake'); void body.offsetWidth; body.classList.add('shake'); v = ''; paint(); };
    const submit = async () => {
      const r = await onSubmit(v);
      if (r === true) { done = true; m.close(); res(v); } else err(r || '비밀번호가 맞지 않아요');
    };
    const press = k => {
      if (k === '⌫') v = v.slice(0, -1); else if (v.length < 4) v += k;
      paint(); if (v.length === 4) setTimeout(submit, 120);
    };
    body.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
    const onKey = e => { if (!body.isConnected) return document.removeEventListener('keydown', onKey); if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('⌫'); };
    document.addEventListener('keydown', onKey);
  });
}

// 관리자 비밀번호 확인(이 기기에서 이미 풀었으면 바로 통과)
export async function requireAdmin(what = '이 작업') {
  if (isAdmin()) return true;
  if (!cfg.connected) return true;
  let none = false;
  try { const r = await api('adminCheck', { admin: '' }, { timeout: 20000 }); none = !!r.none; } catch (e) { if (/알 수 없는 요청/.test(e.message)) return true; }
  if (none) {
    toast('아직 관리자 비밀번호가 없어요. 설정 → 관리자에서 먼저 만들어 주세요');
    return true;
  }
  const pin = await pinPad({
    title: '🔒 관리자 비밀번호',
    desc: `<b>${esc(what)}</b>은(는) 관리자만 할 수 있어요.<br>숫자 4자리를 눌러 주세요.`,
    onSubmit: async p => {
      try { const r = await api('adminCheck', { admin: p }, { timeout: 20000 }); return r.valid ? true : '비밀번호가 맞지 않아요'; }
      catch (e) { return e.message; }
    }
  });
  if (!pin) return false;
  localStorage.setItem('adminPin', pin);
  toast('관리자 모드가 켜졌어요 (이 기기에서 계속 유지돼요)', 'ok');
  return true;
}

// 관리자 비밀번호 만들기·바꾸기
export async function setAdminPin() {
  let has = false;
  try { has = !(await api('adminCheck', { admin: '' }, { timeout: 20000 })).none; } catch (e) { return toast('확인하지 못했어요: ' + e.message, 'error'); }
  let cur = '';
  if (has) {
    cur = await pinPad({ title: '지금 관리자 비밀번호', desc: '바꾸려면 <b>지금 비밀번호</b>를 먼저 눌러 주세요.', onSubmit: async p => { try { return (await api('adminCheck', { admin: p })).valid ? true : '비밀번호가 맞지 않아요'; } catch (e) { return e.message; } } });
    if (!cur) return;
  }
  const n1 = await pinPad({ title: '새 관리자 비밀번호', desc: '새로 쓸 <b>숫자 4자리</b>를 눌러 주세요.', onSubmit: async () => true });
  if (!n1) return;
  const n2 = await pinPad({ title: '한 번 더', desc: '확인을 위해 <b>같은 번호</b>를 한 번 더 눌러 주세요.', onSubmit: async p => p === n1 ? true : '처음 누른 번호와 달라요' });
  if (!n2) return;
  try {
    await api('adminSet', { admin: cur, newAdmin: n1 });
    localStorage.setItem('adminPin', n1);
    toast('관리자 비밀번호를 정했어요. 이 기기는 관리자 모드로 유지돼요', 'ok');
  } catch (e) { toast(/알 수 없는 요청/.test(e.message) ? '먼저 앱스 스크립트 코드를 새 버전으로 바꿔 주세요' : '저장하지 못했어요: ' + e.message, 'error'); }
}
