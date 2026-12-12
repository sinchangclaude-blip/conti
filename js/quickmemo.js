// 프리젠테이션 중 빠른 메모: 악보 위에 손가락·펜으로 바로 체크·표시
// 주석으로 저장되지 않고, 프리젠테이션을 보는 동안에만 보여요. 실시간 예배에선 인도자 메모가 단원 화면에도 바로 보임
import { $, $$, h, icons, toast } from './util.js';
const PENS = [['#e03131', '빨강'], ['#1c64f2', '파랑'], ['#111111', '검정']];

export function quickMemo(root, stage, { onChange = () => {}, canDraw = true, label = '메모' } = {}) {
  let on = false, tool = 'pen', color = localStorage.getItem('qmColor') || '#e03131';
  const all = {};          // 이 화면에서 쓴 메모(닫으면 사라짐)
  const remote = {};       // 인도자 메모(실시간 예배)
  const saveAll = () => onChange();
  let boards = [];   // [{ key, img, cv }]

  const btn = h(`<button class="v-qm" title="빠른 메모: 악보에 바로 체크하기(저장되지 않고 지금만 보여요)"><i data-lucide="pencil-line"></i><span>${label}</span></button>`);
  if (!canDraw) btn.hidden = true;
  const bar = h(`<div class="qm-bar" hidden>
    ${PENS.map(([c, n]) => `<button class="qm-c" data-c="${c}" title="${n} 펜" style="--c:${c}"><span></span></button>`).join('')}
    <button class="qm-t" data-t="hl" title="형광펜"><i data-lucide="highlighter"></i></button>
    <button class="qm-t" data-t="erase" title="지우개: 누른 줄을 지워요"><i data-lucide="eraser"></i></button>
    <button data-a="undo" title="되돌리기"><i data-lucide="undo-2"></i></button>
    <button data-a="clear" title="이 쪽 메모 모두 지우기"><i data-lucide="trash-2"></i></button>
    <button data-a="done" class="qm-done" title="메모 끝내기">완료</button>
  </div>`);
  root.append(btn, bar);

  const paintBar = () => {
    $$('.qm-c', bar).forEach(b => b.classList.toggle('on', tool === 'pen' && b.dataset.c === color));
    $$('.qm-t', bar).forEach(b => b.classList.toggle('on', b.dataset.t === tool));
  };
  const setOn = v => {
    on = v; root.classList.toggle('qm-on', on); bar.hidden = !on; btn.classList.toggle('on', on);
    boards.forEach(b => b.cv.style.pointerEvents = on ? 'auto' : 'none');
    if (on) { paintBar(); icons(); }
  };
  btn.onclick = e => { e.stopPropagation(); setOn(!on); if (on && !boards.length) toast('악보가 열린 뒤 다시 눌러 주세요'); };
  bar.addEventListener('pointerdown', e => e.stopPropagation());
  bar.addEventListener('pointerup', e => e.stopPropagation());
  bar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.c) { tool = 'pen'; color = b.dataset.c; localStorage.setItem('qmColor', color); }
    else if (b.dataset.t) tool = tool === b.dataset.t ? 'pen' : b.dataset.t;
    else if (b.dataset.a === 'undo') { for (const bd of boards.slice().reverse()) { const s = all[bd.key]; if (s && s.length) { s.pop(); saveAll(); draw(bd); break; } } }
    else if (b.dataset.a === 'clear') { if (!boards.some(bd => (all[bd.key] || []).length)) return; if (!confirm('이 쪽의 빠른 메모를 모두 지울까요?')) return; boards.forEach(bd => { delete all[bd.key]; draw(bd); }); saveAll(); }
    else if (b.dataset.a === 'done') setOn(false);
    paintBar();
  });

  function draw(bd) {
    const { cv } = bd, ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const s of remote[bd.key] || []) stroke(ctx, cv, s);
    for (const s of all[bd.key] || []) stroke(ctx, cv, s);
  }
  function stroke(ctx, cv, s) {
    const W = cv.width, H = cv.height, base = Math.min(W, H);
    ctx.save();
    ctx.globalAlpha = s.hl ? 0.35 : 1; ctx.strokeStyle = s.c; ctx.lineWidth = base * (s.hl ? 0.03 : 0.006);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    s.p.forEach(([x, y], k) => k ? ctx.lineTo(x * W, y * H) : ctx.moveTo(x * W, y * H));
    if (s.p.length === 1) ctx.lineTo(s.p[0][0] * W + 0.5, s.p[0][1] * H);
    ctx.stroke(); ctx.restore();
  }
  // 그림(악보) 위에 같은 크기로 캔버스를 얹음
  function place(bd) {
    const { img, cv } = bd, page = img.parentElement;
    const r = img.getBoundingClientRect(), pr = page.getBoundingClientRect();
    if (!r.width) return;
    cv.style.left = (r.left - pr.left) + 'px'; cv.style.top = (r.top - pr.top) + 'px';
    cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(r.width * dpr), hh = Math.round(r.height * dpr);
    if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
    draw(bd);
  }
  function bind(bd) {
    const { cv } = bd;
    let cur = null;
    const pt = e => { const r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
    cv.addEventListener('pointerdown', e => {
      if (!on) return;
      e.stopPropagation(); e.preventDefault();
      const p = pt(e);
      if (tool === 'erase') { eraseAt(bd, p); return; }
      cur = { c: tool === 'hl' ? '#ffd43b' : color, hl: tool === 'hl', p: [p] };
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', e => {
      if (!on) return;
      e.stopPropagation();
      if (tool === 'erase' && e.buttons) { eraseAt(bd, pt(e)); return; }
      if (!cur) return;
      cur.p.push(pt(e).map(v => Math.round(v * 10000) / 10000));
      draw(bd); stroke(cv.getContext('2d'), cv, cur);
    });
    const end = e => {
      if (!on) return;
      e.stopPropagation();
      if (!cur) return;
      (all[bd.key] = all[bd.key] || []).push(cur); cur = null; saveAll(); draw(bd);
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    // 메모 중엔 넘기기(누르기·밀기)가 일어나지 않게
    ['click', 'touchstart', 'touchmove', 'touchend'].forEach(t => cv.addEventListener(t, e => { if (on) e.stopPropagation(); }, { passive: true }));
  }
  function eraseAt(bd, [x, y]) {
    const s = all[bd.key]; if (!s) return;
    const r = 0.025;
    const k = s.findIndex(st => st.p.some(([a, b]) => Math.hypot(a - x, b - y) < r));
    if (k >= 0) { s.splice(k, 1); saveAll(); draw(bd); }
  }

  // 쪽이 바뀌면 viewer가 불러 줌: [{ key, img }]
  function attach(list) {
    boards.forEach(b => b.cv.remove());
    boards = list.map(({ key, img }) => {
      const cv = document.createElement('canvas');
      cv.className = 'qm-cv'; cv.style.pointerEvents = on ? 'auto' : 'none';
      img.parentElement.style.position = 'relative';
      img.parentElement.appendChild(cv);
      const bd = { key, img, cv };
      bind(bd);
      const go = () => place(bd);
      if (img.complete) requestAnimationFrame(go); else img.addEventListener('load', go, { once: true });
      return bd;
    });
  }
  const relayout = () => boards.forEach(place);
  window.addEventListener('resize', relayout);
  stage.addEventListener('scroll', relayout, { passive: true });
  icons();
  // 실시간: 보이는 쪽의 메모를 짧게 묶어 보냄 / 받은 인도자 메모 그리기
  const packAll = () => {
    const o = {};
    for (const [k, st] of Object.entries(all)) if (st && st.length) o[k] = st.map(x => ({ c: x.c, hl: x.hl ? 1 : 0, p: x.p.map(([a, b2]) => [Math.round(a * 1000) / 1000, Math.round(b2 * 1000) / 1000]) }));
    const t = JSON.stringify(o);
    return t === '{}' ? '' : t.length > 60000 ? '' : t;
  };
  const pack = () => {
    const o = {};
    boards.forEach(b => { const st = all[b.key]; if (st && st.length) o[b.key] = st.map(x => ({ c: x.c, hl: x.hl ? 1 : 0, p: x.p.map(([a, b2]) => [Math.round(a * 1000) / 1000, Math.round(b2 * 1000) / 1000]) })); });
    const t = JSON.stringify(o);
    return t.length > 60000 ? '' : t === '{}' ? '' : t;
  };
  const setRemote = text => setRemotes(text ? { lead: text } : {});
  // 다른 사람들 메모 모두(사람id → 메모 글자). 자기 것은 빼고 넘겨 줌
  const setRemotes = map => {
    Object.keys(remote).forEach(k => delete remote[k]);
    for (const text of Object.values(map || {})) {
      let o = {}; try { o = text ? JSON.parse(text) : {}; } catch {}
      for (const [k, st] of Object.entries(o)) (remote[k] = remote[k] || []).push(...st);
    }
    boards.forEach(draw);
  };
  const setLabel = t => { const sp = btn.querySelector('span'); if (sp) sp.textContent = t; btn.title = '실시간 메모: 내가 쓴 표시를 함께 보는 모두에게 보여 줘요(저장되지 않아요)'; };
  return { attach, relayout, pack, packAll, setRemote, setRemotes, setLabel, get on() { return on; }, off: () => setOn(false), destroy: () => { window.removeEventListener('resize', relayout); btn.remove(); bar.remove(); } };
}
