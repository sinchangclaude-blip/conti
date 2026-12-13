// 🧰 도구 · 건반 — 2옥타브 터치 건반(여러 손가락 · 미끄러지며 치기), 인터넷 없이 소리(Web Audio 합성)
import { $, $$, esc } from './util.js';
import { registerTool, toolSong } from './tools.js';
import { diatonic, pretty } from './chords.js';

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const pcOf = n => { const i = SHARP.indexOf(n); return i >= 0 ? i : FLAT.indexOf(n); };
// 코드 종류 → 근음에서 반음 간격
const Q = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], sus4: [0, 5, 7], sus2: [0, 2, 7],
  add9: [0, 4, 7, 14], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], M9: [0, 4, 7, 11, 14],
  dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8], '7sus4': [0, 5, 7, 10], mM7: [0, 3, 7, 11],
};
const QLIST = ['', 'm', '7', 'M7', 'm7', 'sus4', 'sus2', 'add9', '6', '9', 'dim', 'm7b5', 'aug', '7sus4'];
const qLabel = q => q === '' ? 'M' : q;

// 코드 이름 풀기: "D/F#", "Bm7", "Gsus4" …
function parseChord(name) {
  const m = String(name).match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/); if (!m) return null;
  const q = m[2] === 'maj7' ? 'M7' : m[2] === 'min' ? 'm' : m[2];
  if (!(q in Q) || pcOf(m[1]) < 0) return null;
  return { root: m[1], q, bass: m[3] || '' };
}

let ac = null, master = null;
function audio() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master = ac.createGain(); master.gain.value = 0.55; master.connect(comp).connect(ac.destination);
  }
  ac.resume(); return ac;
}
// 피아노 비슷한 소리: 배음 몇 개 + 빠른 어택, 높은 음일수록 짧게 사라짐, 밝기 필터가 점점 닫힘
function playNote(midi, vel = 0.9, dur = 0) {
  const a = audio(), t = a.currentTime, f = 440 * Math.pow(2, (midi - 69) / 12);
  const decay = Math.max(0.9, 3.2 - (midi - 48) * 0.045);
  const out = a.createGain(), lp = a.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(12000, f * 9), t); lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 2), t + decay);
  out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.32 * vel, t + 0.006);
  out.gain.exponentialRampToValueAtTime(0.12 * vel, t + 0.25); out.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  lp.connect(out).connect(master);
  const oscs = [[1, 'triangle', 1], [2, 'sine', 0.45], [3, 'sine', 0.18], [4, 'sine', 0.08]].map(([h, type, g]) => {
    const o = a.createOscillator(), og = a.createGain(); o.type = type; o.frequency.value = f * h; o.detune.value = (h - 1) * 1.5;
    og.gain.value = g; o.connect(og).connect(lp); o.start(t); o.stop(t + decay + 0.05); return o;
  });
  const v = { stop(rel = 0.25) { const n = a.currentTime; out.gain.cancelScheduledValues(n); out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), n); out.gain.exponentialRampToValueAtTime(0.0001, n + rel); oscs.forEach(o => { try { o.stop(n + rel + 0.05); } catch {} }); } };
  if (dur) setTimeout(() => v.stop(0.4), dur * 1000);
  return v;
}

registerTool('piano', body => {
  const song = toolSong();
  let oct = +localStorage.getItem('pianoOct') || 3;          // 왼쪽 끝 C의 옥타브
  let root = localStorage.getItem('pianoRoot') || (song && song.key) || 'C', q = localStorage.getItem('pianoQ') ?? '', bass = '';
  if (pcOf(root) < 0) root = 'C';
  const useFlat = /b/.test(root);
  const names = () => (useFlat ? FLAT : SHARP);
  const dia = song && song.key ? diatonic(song.key, song.mode || 'major') : [];

  body.innerHTML = `<div class="pn">
    <div class="pn-top">
      <button class="pn-oct" data-d="-1" title="한 옥타브 낮게"><i data-lucide="chevron-left"></i></button>
      <b class="pn-range"></b>
      <button class="pn-oct" data-d="1" title="한 옥타브 높게"><i data-lucide="chevron-right"></i></button>
      <span class="pn-sp"></span>
      <button class="pn-clear" title="표시 지우기">지우기</button>
    </div>
    ${dia.length ? `<div class="pn-dia"><small>${esc(song.title)} (${esc(song.key)}) 코드</small>${dia.map(c => `<button data-ch="${esc(c)}">${esc(pretty(c))}</button>`).join('')}</div>` : ''}
    <div class="pn-roots">${SHARP.map((n, i) => `<button data-root="${n}">${(useFlat ? FLAT : SHARP)[i]}</button>`).join('')}</div>
    <div class="pn-qs">${QLIST.map(x => `<button data-q="${x}">${qLabel(x)}</button>`).join('')}</div>
    <div class="pn-chord"><b class="pn-cname"></b><span class="pn-notes"></span></div>
    <div class="pn-keys" aria-label="건반"></div>
    <button class="pn-play"><i data-lucide="play"></i>코드 듣기</button>
  </div>`;
  const el = body.firstElementChild, keys = $('.pn-keys', el);

  function buildKeys() {
    const lo = 12 * (oct + 1), hi = lo + 24;   // C(oct) ~ C(oct+2)
    let w = 0, html = '';
    for (let m = lo; m <= hi; m++) {
      const p = m % 12, black = [1, 3, 6, 8, 10].includes(p);
      if (black) html += `<div class="pk b" data-m="${m}" style="left:calc(${w} * var(--ww) - var(--bw) / 2)"><span></span></div>`;
      else { html += `<div class="pk w" data-m="${m}" style="left:calc(${w} * var(--ww))">${p === 0 ? `<em>C${m / 12 - 1}</em>` : ''}<span></span></div>`; w++; }
    }
    keys.style.setProperty('--n', w); keys.innerHTML = html;
    $('.pn-range', el).textContent = `C${oct} – C${oct + 2}`;
    mark();
  }
  // 코드 구성음 표시: 지금 보이는 건반 안에서 근음부터 자연스러운 자리(가운데 쪽)에
  function chordMidis() {
    const r = pcOf(root), iv = Q[q] || Q[''], lo = 12 * (oct + 1);
    let base = lo + r; if (base < lo + 3 && r < 5) base += 12;   // 너무 왼쪽 끝이면 한 옥타브 위로
    if (base + iv[iv.length - 1] > lo + 24) base -= 12;
    const ms = iv.map(i => base + i);
    if (bass) { let b = lo + pcOf(bass); while (b >= ms[0]) b -= 12; if (b >= lo) ms.unshift(b); }
    return ms;
  }
  function mark() {
    const ms = new Set(chordMidis()), nm = names();
    $$('.pk', keys).forEach(k => {
      const m = +k.dataset.m, on = ms.has(m);
      k.classList.toggle('in', on); k.classList.toggle('root', on && m % 12 === pcOf(root));
      $('span', k).textContent = on ? nm[m % 12] : '';
    });
    const name = root + q + (bass ? '/' + bass : '');
    $('.pn-cname', el).textContent = pretty(name);
    $('.pn-notes', el).textContent = chordMidis().map(m => nm[m % 12]).join(' · ');
    $$('.pn-roots button', el).forEach(b => b.classList.toggle('on', pcOf(b.dataset.root) === pcOf(root)));
    $$('.pn-qs button', el).forEach(b => b.classList.toggle('on', b.dataset.q === q));
    $$('.pn-dia button', el).forEach(b => b.classList.toggle('on', b.dataset.ch === name));
  }
  function setChord(r, qq, b = '') { root = r; q = qq; bass = b; localStorage.setItem('pianoRoot', r); localStorage.setItem('pianoQ', qq); mark(); }
  function strum() { chordMidis().forEach((m, i) => setTimeout(() => playNote(m, 0.8, 1.6), i * 35)); }

  // ---- 건반 누르기: 여러 손가락 + 미끄러지며 치기 ----
  const held = new Map();   // pointerId → { m, voice, key }
  const keyAt = (x, y) => { const t = document.elementFromPoint(x, y); return t && t.closest && t.closest('.pk'); };
  function press(id, k) {
    const cur = held.get(id); if (cur && cur.key === k) return;
    if (cur) { cur.voice.stop(); cur.key.classList.remove('down'); }
    if (!k) { held.delete(id); return; }
    k.classList.add('down'); held.set(id, { key: k, voice: playNote(+k.dataset.m) });
  }
  const release = id => { const cur = held.get(id); if (cur) { cur.voice.stop(0.5); cur.key.classList.remove('down'); held.delete(id); } };
  keys.addEventListener('pointerdown', e => { e.preventDefault(); keys.setPointerCapture(e.pointerId); press(e.pointerId, keyAt(e.clientX, e.clientY)); });
  keys.addEventListener('pointermove', e => { if (held.has(e.pointerId)) press(e.pointerId, keyAt(e.clientX, e.clientY)); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => keys.addEventListener(t, e => release(e.pointerId)));

  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.d) { oct = Math.max(1, Math.min(5, oct + +b.dataset.d)); localStorage.setItem('pianoOct', oct); buildKeys(); }
    else if (b.dataset.root) { setChord(useFlat ? FLAT[pcOf(b.dataset.root)] : b.dataset.root, q); strum(); }
    else if ('q' in b.dataset) { setChord(root, b.dataset.q, bass); strum(); }
    else if (b.dataset.ch) { const c = parseChord(b.dataset.ch); if (c) { setChord(c.root, c.q, c.bass); strum(); } }
    else if (b.classList.contains('pn-play')) strum();
    else if (b.classList.contains('pn-clear')) { $$('.pk', keys).forEach(k => { k.classList.remove('in', 'root'); $('span', k).textContent = ''; }); $('.pn-cname', el).textContent = ''; $('.pn-notes', el).textContent = '건반을 눌러 쳐 보세요'; $$('.pn-roots button, .pn-qs button, .pn-dia button', el).forEach(x => x.classList.remove('on')); }
  });
  buildKeys();
  return () => { held.forEach((_, id) => release(id)); };
});
