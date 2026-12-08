// 코드(화음) 입력: 근음 + 종류(기본·7th·텐션·얼터드 재즈 코드) + 분수 코드 베이스, 곡의 키에 맞는 다이어토닉 코드
import { $, $$, h, esc, toast } from './util.js';

export const ROOTS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
export const QUALITY_GROUPS = [
  ['기본(3화음)', ['', 'm', 'dim', 'aug', 'sus2', 'sus4', '5']],
  ['6 · 7th', ['6', 'm6', '7', 'M7', 'm7', 'mM7', 'm7b5', 'dim7', '7sus4', 'aug7', 'augM7']],
  ['텐션 9 · 11 · 13', ['add9', 'madd9', '9', 'M9', 'm9', '6/9', 'm6/9', '9sus4', 'add11', '11', 'm11', 'M7#11', '13', 'M13', 'm13', '13sus4', 'add2', 'add4']],
  ['얼터드 · 재즈', ['7b5', '7#5', '7b9', '7#9', '7#11', '7b13', '7b9b13', '7#9b13', '7#5#9', '7b5b9', '7alt', '9#11', '9b13', '13b9', '13#11', 'm9b5', 'm7#5', 'dimM7', 'M7#5', 'M9#11', 'M13#11', 'm11b5']]
];
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const pc = n => { const i = SHARP.indexOf(n); return i >= 0 ? i : FLAT.indexOf(n); };

// 보기 좋게: b → ♭, # → ♯ (근음·베이스·텐션 모두)
export function pretty(name) {
  const acc = a => a === '#' ? '♯' : a === 'b' ? '♭' : '';
  const tens = t => t.replace(/b(?=\d)/g, '♭').replace(/#(?=\d)/g, '♯');
  const m = String(name).match(/^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/);
  if (!m) return tens(String(name));
  return m[1] + acc(m[2]) + tens(m[3]) + (m[4] ? '/' + m[4] + acc(m[5]) : '');
}
export const chordName = (root, q, bass) => root + q + (bass ? '/' + bass : '');

// 곡의 키 → 다이어토닉 코드(3화음 또는 7th)
export function diatonic(key, mode = 'major', sevenths = false) {
  if (!key) return [];
  const r = pc(key);
  if (r < 0) return [];
  const majRoot = mode === 'minor' ? (r + 3) % 12 : r;
  const useFlat = [5, 10, 3, 8, 1, 6].includes(majRoot) || key.includes('b');
  const names = useFlat ? FLAT : SHARP;
  const steps = mode === 'minor' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const tri = mode === 'minor' ? ['m', 'dim', '', 'm', 'm', '', ''] : ['', 'm', 'm', '', '', 'm', 'dim'];
  const sev = mode === 'minor' ? ['m7', 'm7b5', 'M7', 'm7', 'm7', 'M7', '7'] : ['M7', 'm7', 'm7', 'M7', '7', 'm7', 'm7b5'];
  const out = steps.map((s, i) => names[(r + s) % 12] + (sevenths ? sev[i] : tri[i]));
  if (mode === 'minor') out.splice(5, 0, names[(r + 7) % 12] + '7'); // 화성단음계 V7
  return out;
}

// 코드 만들기 창
export function openChordBuilder(anchor, { key, onPick }) {
  let root = key ? key.replace(/m$/, '') : 'C', q = '', bass = '';
  const mine = () => JSON.parse(localStorage.getItem('myChords') || '[]');
  const m = h(`<div class="chord-panel">
    <div class="cp-head"><div class="cp-preview"></div><button class="btn primary sm cp-use"><i data-lucide="check"></i>이 코드 넣기</button></div>
    <div class="cp-sec"><div class="sp-title">근음</div><div class="cp-grid roots">${ROOTS.map(r => `<button data-root="${r}">${pretty(r)}</button>`).join('')}</div></div>
    ${QUALITY_GROUPS.map(([g, list]) => `<div class="cp-sec"><div class="sp-title">${g}</div><div class="cp-grid q">${list.map(x => `<button data-q="${esc(x)}">${x === '' ? '(장)' : pretty('C' + x).slice(1)}</button>`).join('')}</div></div>`).join('')}
    <div class="cp-sec"><div class="sp-title">분수 코드 베이스 ( / )</div><div class="cp-grid roots">${['', ...ROOTS].map(r => `<button data-bass="${r}">${r ? '/' + pretty(r) : '없음'}</button>`).join('')}</div></div>
    <div class="cp-sec"><div class="sp-title">직접 입력</div>
      <div class="cp-free"><input class="input" placeholder="예) Csus4(9), G/B, E7(#9), N.C."><button class="btn ghost sm cp-free-use">넣기</button><button class="btn ghost sm cp-free-save" title="내 코드에 저장">+ 내 코드</button></div>
      <div class="cp-grid mine">${mine().map(c => `<button data-mine="${esc(c)}">${esc(pretty(c))}</button>`).join('')}</div>
    </div>
  </div>`);
  (document.fullscreenElement || document.body).appendChild(m); // 전체 화면일 때는 그 안에 띄워야 보임
  const place = () => {
    const r = anchor.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
    m.style.top = Math.max(8, Math.min(r.bottom + 6, innerHeight - m.offsetHeight - 8)) + 'px';
  };
  const paint = () => {
    $('.cp-preview', m).textContent = pretty(chordName(root, q, bass));
    $$('[data-root]', m).forEach(b => b.classList.toggle('on', b.dataset.root === root));
    $$('[data-q]', m).forEach(b => b.classList.toggle('on', b.dataset.q === q));
    $$('[data-bass]', m).forEach(b => b.classList.toggle('on', b.dataset.bass === bass));
  };
  const close = () => { m.remove(); document.removeEventListener('pointerdown', off, true); };
  const off = ev => { if (!m.contains(ev.target) && !anchor.contains(ev.target)) close(); };
  setTimeout(() => document.addEventListener('pointerdown', off, true));
  m.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.root !== undefined) root = b.dataset.root;
    else if (b.dataset.q !== undefined) q = b.dataset.q;
    else if (b.dataset.bass !== undefined) bass = b.dataset.bass;
    else if (b.classList.contains('cp-use')) { onPick(chordName(root, q, bass)); close(); return; }
    else if (b.dataset.mine) { onPick(b.dataset.mine); close(); return; }
    else if (b.classList.contains('cp-free-use') || b.classList.contains('cp-free-save')) {
      const v = $('.cp-free input', m).value.trim();
      if (!v) { toast('코드를 입력해 주세요'); return; }
      if (b.classList.contains('cp-free-save')) localStorage.setItem('myChords', JSON.stringify([...new Set([...mine(), v])]));
      onPick(v); close(); return;
    }
    paint();
  });
  $('.cp-free input', m).addEventListener('keydown', e => { if (e.key === 'Enter') $('.cp-free-use', m).click(); });
  paint(); place();
  if (window.lucide) lucide.createIcons();
  return m;
}
