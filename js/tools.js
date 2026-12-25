// 🧰 도구: 메트로놈 · 튜너 · 건반 · 코드 따기 — 유튜브 창처럼 아래쪽에 떠 있는 창(끌어서 옮기기, 닫으면 사라짐)
import { $, $$, h, esc, icons } from './util.js';

export const TOOLS = [
  { id: 'metro', icon: 'timer', name: '메트로놈', desc: '박자 · 탭 템포' },
  { id: 'tuner', icon: 'gauge', name: '튜너', desc: '음정 맞추기' },
  { id: 'piano', icon: 'piano', name: '건반', desc: '건반 치기 · 코드 구성음' },
  { id: 'chords', icon: 'audio-waveform', name: '코드 따기', desc: '유튜브 코드 진행' },
];
// 각 도구가 준비되면 여기에 (body 요소, 닫기 정리 함수 등록) 형태로 연결
const RUNNERS = {};
export function registerTool(id, run) { RUNNERS[id] = run; }
// 지금 보고 있는 곡(편집기·프레젠테이션이 알려 줌) — 「곡 템포로 저장」 등에 사용
let curSong = null;
export function setToolSong(s) { curSong = s || null; }
export function toolSong() { return curSong; }

let tp = null, cleanup = null;
export function closeTools() { if (cleanup) { try { cleanup(); } catch {} cleanup = null; } if (ro) { ro.disconnect(); ro = null; } if (tp) { tp.remove(); tp = null; } fitStage(); }
// 프레젠테이션·실시간 화면이면 악보 영역을 창 높이만큼 비워 줌(창을 끌어 옮기면 원래대로)
let ro = null;
function fitStage() {
  const pv = document.querySelector('.present, .presenter');
  if (!pv) return;
  const on = !!(tp && document.contains(tp) && !tp.classList.contains('moved'));
  pv.classList.toggle('tools-open', on);
  if (on) pv.style.setProperty('--tools-h', (innerHeight - tp.getBoundingClientRect().top + 6) + 'px');
  window.dispatchEvent(new Event('resize'));   // 악보 크기 다시 맞춤
}

export function openTools(toolId) {
  if (tp && !document.contains(tp)) { tp = null; cleanup = null; }
  if (tp && !toolId) { closeTools(); return; }   // 다시 누르면 닫기
  if (!tp) build();
  tp.classList.remove('shrunk');
  toolId ? showTool(toolId) : showList();
}

function host() { return document.fullscreenElement || $('#modalRoot') || document.body; }

function build() {
  tp = h(`<div class="tool-float" role="dialog" aria-label="연주 도구">
    <div class="tf-bar">
      <span class="tf-grip"><i data-lucide="grip-horizontal"></i></span>
      <button class="tf-back" title="도구 목록" hidden><i data-lucide="chevron-left"></i></button>
      <b class="tf-title">🧰 연주 도구</b>
      <button class="tf-x" title="닫기"><i data-lucide="x"></i></button>
    </div>
    <div class="tf-body"></div>
  </div>`);
  host().appendChild(tp);
  const el = tp;
  ro = new ResizeObserver(() => fitStage()); ro.observe(el);
  ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'click', 'keydown'].forEach(t => el.addEventListener(t, e => e.stopPropagation()));   // 프리젠테이션 화면이 넘어가지 않게
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('tf-x')) closeTools();
    else if (b.classList.contains('tf-back')) showList();
    else if (b.dataset.tool) showTool(b.dataset.tool);
  });
  // 끌어서 옮기기(맨 위 막대)
  const bar = $('.tf-bar', el);
  bar.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    el.classList.add('moved'); el.style.left = r.left + 'px'; el.style.top = r.top + 'px';
    bar.setPointerCapture(e.pointerId); el.classList.add('dragging');
    const mv = ev => { el.style.left = Math.max(4, Math.min(ev.clientX - dx, innerWidth - r.width - 4)) + 'px'; el.style.top = Math.max(4, Math.min(ev.clientY - dy, innerHeight - el.offsetHeight - 4)) + 'px'; };
    const up = () => { fitStage(); bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); el.classList.remove('dragging'); };
    bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  });
  icons();
}

function showList() {
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  tp.dataset.view = 'list';
  $('.tf-title', tp).textContent = '🧰 연주 도구';
  $('.tf-back', tp).hidden = true;
  $('.tf-body', tp).innerHTML = `<div class="tf-grid">${TOOLS.map(t => `
    <button class="tf-tile" data-tool="${t.id}"><i data-lucide="${t.icon}"></i><b>${esc(t.name)}</b><small>${esc(t.desc)}</small></button>`).join('')}</div>`;
  icons();
}

function showTool(id) {
  const t = TOOLS.find(x => x.id === id); if (!t) return;
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  tp.dataset.view = id;
  $('.tf-title', tp).textContent = t.name;
  $('.tf-back', tp).hidden = false;
  const body = $('.tf-body', tp);
  if (RUNNERS[id]) { body.innerHTML = ''; cleanup = RUNNERS[id](body) || null; }
  else body.innerHTML = `<div class="tf-soon"><i data-lucide="${t.icon}"></i><b>${esc(t.name)}</b><span>준비 중이에요 · 곧 이 자리에서 쓸 수 있어요</span></div>`;
  icons();
}

// 자동 크기 전환: 도구 창을 만지면 도구가 크게, 악보(바깥)를 만지면 도구가 작아지고 악보가 크게
function setShrunk(on) {
  if (!tp || !document.contains(tp) || tp.classList.contains('shrunk') === on) return;
  tp.classList.toggle('shrunk', on);
  setTimeout(fitStage, 260);   // 크기 바뀐 뒤 악보 다시 맞춤(ResizeObserver도 함께)
}
document.addEventListener('pointerdown', e => {
  if (!tp || !document.contains(tp)) return;
  if (tp.contains(e.target)) { setShrunk(false); return; }
  if (e.target.closest && e.target.closest('.tools-btn, .modal-back, .toast')) return;
  setShrunk(true);
}, true);
// 전체 화면(프레젠테이션)이 켜지고 꺼질 때 창을 따라 옮김
document.addEventListener('fullscreenchange', () => { if (tp && document.contains(tp)) host().appendChild(tp); });
// 도구들 불러오기(서로 순환 참조라 맨 끝에서)
import('./metronome.js'); import('./tuner.js'); import('./piano.js'); import('./chordtrack.js');
// 어디서 눌러도 🧰 버튼이면 도구 창
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('.tools-btn');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  openTools();
}, true);
