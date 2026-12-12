// 송폼 만들기: 구간을 칩으로 보여 주고, 끌어서 순서 바꾸기 · 고른 구간 뒤에 끼워 넣기 · 빼기
import { $, h, esc } from './util.js';

export const SF_PARTS = ['Intro', 'V', 'V1', 'V2', 'V3', 'Pre', 'C', 'C2', 'B', 'Interlude', 'Tag', 'Outro', 'Ending', '(마디추가)', '전조'];
export const DEFAULT_SF = 'Intro - V1 - C - V2 - C - B - C ×2 - Outro';   // 예시로 보여 주던 순서 = 기본 송폼
export const parseSF = t => String(t || '').split(/\s+-\s+|\s*→\s*|\s*,\s*|\s+–\s+/).map(s => s.trim()).filter(Boolean);

// input: 송폼 글자가 들어 있는 input/textarea. 칩을 고치면 글자도 함께 바뀌고, 글자를 고치면 칩도 바뀜
export function sfBuilder(input, { parts = SF_PARTS } = {}) {
  let toks = parseSF(input.value), sel = -1, writing = false;
  const el = h(`<div class="sfb">
    <div class="sfb-seq" aria-label="송폼 순서"></div>
    <div class="sfb-hint muted small"></div>
    <div class="sfb-base"><button type="button" class="btn sm sfb-def" data-def title="${esc(DEFAULT_SF)}"><span>기본 송폼</span><small>${esc(DEFAULT_SF)}</small></button></div>
    <div class="sfb-parts">${parts.map(p => `<button type="button" class="chip sm" data-add="${esc(p)}">${esc(p)}</button>`).join('')}<button type="button" class="chip sm sfb-x2" data-x2>×2 반복</button></div>
  </div>`);
  const seq = $('.sfb-seq', el), hint = $('.sfb-hint', el);
  const write = () => { writing = true; input.value = toks.join(' - '); input.dispatchEvent(new Event('input', { bubbles: true })); writing = false; };
  const draw = () => {
    seq.innerHTML = toks.length
      ? toks.map((t, i) => `<span class="sfb-tok ${i === sel ? 'on' : ''}" data-i="${i}" title="누르면 골라져요(그 뒤에 넣기 · × 빼기) · 끌어서 순서 바꾸기"><span class="lbl">${esc(t)}</span><button type="button" class="x" data-del="${i}" aria-label="${esc(t)} 빼기" title="빼기">×</button></span>`).join('')
      : '<span class="sfb-empty">아래 버튼을 눌러 송폼을 만들어요</span>';
    hint.innerHTML = sel >= 0 ? `<b>"${esc(toks[sel])}"</b> 뒤에 넣어요 · 같은 구간을 다시 누르면 맨 끝에 넣어요` : '구간을 누르면 <b>그 뒤에</b> 끼워 넣을 수 있어요 · 칩을 <b>끌어서</b> 순서를 바꿔요';
  };
  el.addEventListener('click', e => {
    if (e.target.closest('[data-def]')) { toks = parseSF(DEFAULT_SF); sel = -1; write(); draw(); return; }
    const del = e.target.closest('[data-del]');
    if (del) { const i = +del.dataset.del; toks.splice(i, 1); if (sel === i) sel = -1; else if (sel > i) sel--; write(); draw(); return; }
    const tok = e.target.closest('.sfb-tok');
    if (tok) { const i = +tok.dataset.i; sel = sel === i ? -1 : i; draw(); return; }
    const add = e.target.closest('[data-add]');
    if (add) { const at = sel >= 0 ? sel + 1 : toks.length; toks.splice(at, 0, add.dataset.add); sel = at; write(); draw(); return; }
    if (e.target.closest('[data-x2]')) {
      const i = sel >= 0 ? sel : toks.length - 1; if (i < 0) return;
      toks[i] = /\s*×\s*2$/.test(toks[i]) ? toks[i].replace(/\s*×\s*2$/, '') : toks[i] + ' ×2';
      write(); draw();
    }
  });
  input.addEventListener('input', () => { if (writing) return; toks = parseSF(input.value); sel = -1; draw(); });
  if (window.Sortable) {
    window.Sortable.create(seq, {
      animation: 150, draggable: '.sfb-tok', filter: '.x', preventOnFilter: false, delay: 120, delayOnTouchOnly: true, forceFallback: true, fallbackTolerance: 6, fallbackOnBody: true,
      onEnd: ev => {
        if (ev.oldIndex === ev.newIndex) return;
        const [m] = toks.splice(ev.oldIndex, 1); toks.splice(ev.newIndex, 0, m);
        if (sel === ev.oldIndex) sel = ev.newIndex;
        else if (sel > ev.oldIndex && sel <= ev.newIndex) sel--;
        else if (sel < ev.oldIndex && sel >= ev.newIndex) sel++;
        write(); draw();
      }
    });
  }
  draw();
  return el;
}
