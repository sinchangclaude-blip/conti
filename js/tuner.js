// 🧰 도구 · 튜너 — pitchy(McLeod 피치 방식, MIT)로 마이크 음높이 분석. 인터넷 없이 동작
import { $, $$, esc, toast } from './util.js';
import { registerTool } from './tools.js';

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const MODES = {
  chrom: { label: '크로매틱' },
  guitar: { label: '기타', strings: [['E', 2], ['A', 2], ['D', 3], ['G', 3], ['B', 3], ['E', 4]] },
  bass: { label: '베이스', strings: [['E', 1], ['A', 1], ['D', 2], ['G', 2]] },
};
const midiOf = (n, o) => NAMES.indexOf(n) + (o + 1) * 12;

registerTool('tuner', body => {
  let mode = localStorage.getItem('tunerMode') || 'chrom';
  let a4 = +localStorage.getItem('tunerA4') || 440;
  let stream = null, ac = null, an = null, det = null, buf = null, raf = 0, hist = [], lastSeen = 0;
  const hz = m => a4 * Math.pow(2, (m - 69) / 12);

  // 반원 눈금(−50 ~ +50 센트)
  const ticks = Array.from({ length: 21 }, (_, i) => {
    const c = -50 + i * 5, a = (c / 50) * 60 * Math.PI / 180, big = c % 25 === 0;
    const r1 = 92, r2 = big ? 78 : 84;
    return `<line x1="${110 + r1 * Math.sin(a)}" y1="${112 - r1 * Math.cos(a)}" x2="${110 + r2 * Math.sin(a)}" y2="${112 - r2 * Math.cos(a)}" class="${c === 0 ? 'zero' : big ? 'big' : ''}"/>`;
  }).join('');
  body.innerHTML = `<div class="tn">
    <div class="tn-modes">${Object.entries(MODES).map(([k, m]) => `<button data-mode="${k}">${m.label}</button>`).join('')}</div>
    <div class="tn-gauge">
      <svg viewBox="0 0 220 124">
        <path d="M ${110 - 92 * Math.sin(Math.PI / 3)} ${112 - 92 * Math.cos(Math.PI / 3)} A 92 92 0 0 1 ${110 + 92 * Math.sin(Math.PI / 3)} ${112 - 92 * Math.cos(Math.PI / 3)}" class="arc"/>
        <path d="M ${110 - 92 * Math.sin(Math.PI / 30)} ${112 - 92 * Math.cos(Math.PI / 30)} A 92 92 0 0 1 ${110 + 92 * Math.sin(Math.PI / 30)} ${112 - 92 * Math.cos(Math.PI / 30)}" class="ok"/>
        ${ticks}
        <text x="22" y="120">−50</text><text x="198" y="120" text-anchor="end">+50</text>
        <g class="needle"><line x1="110" y1="112" x2="110" y2="24"/><circle cx="110" cy="112" r="6"/></g>
      </svg>
    </div>
    <div class="tn-note"><b class="tn-name">—</b><sub class="tn-oct"></sub></div>
    <div class="tn-info">마이크를 켜고 한 음씩 소리를 내 주세요</div>
    <div class="tn-strings"></div>
    <div class="tn-row">
      <button class="tn-a4m" title="기준음 내리기">−</button><span class="tn-a4">A4 = ${a4}Hz</span><button class="tn-a4p" title="기준음 올리기">+</button>
      <button class="tn-mic"><i data-lucide="mic"></i><span>마이크 켜기</span></button>
    </div>
  </div>`;
  const el = body.firstElementChild, needle = $('.needle', el);
  const paintMode = () => {
    $$('.tn-modes button', el).forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    const st = MODES[mode].strings;
    $('.tn-strings', el).innerHTML = st ? st.map(([n, o], i) => `<span data-i="${i}">${n}<small>${o}</small></span>`).join('') : '';
  };
  paintMode();

  function show(freq) {
    const m = 69 + 12 * Math.log2(freq / a4);
    let target = Math.round(m), si = -1;
    const st = MODES[mode].strings;
    if (st) {   // 기타·베이스: 가장 가까운 줄 기준
      let best = 1e9; st.forEach(([n, o], i) => { const d = Math.abs(m - midiOf(n, o)); if (d < best) { best = d; si = i; } });
      target = midiOf(...st[si]);
    }
    const cents = Math.max(-50, Math.min(50, (m - target) * 100));
    const name = NAMES[((target % 12) + 12) % 12], oct = Math.floor(target / 12) - 1;
    const ok = Math.abs(cents) < 5;
    needle.style.transform = `rotate(${cents / 50 * 60}deg)`;
    el.classList.toggle('in-tune', ok); el.classList.add('live');
    $('.tn-name', el).textContent = name; $('.tn-oct', el).textContent = oct;
    $('.tn-info', el).textContent = `${freq.toFixed(1)} Hz · ${cents >= 0 ? '+' : ''}${cents.toFixed(0)} cent ${ok ? '✓ 맞았어요' : cents < 0 ? '↑ 조금 올리세요' : '↓ 조금 내리세요'}`;
    $$('.tn-strings span', el).forEach((s, i) => { s.classList.toggle('on', i === si); s.classList.toggle('ok', i === si && ok); });
  }
  function loop() {
    an.getFloatTimeDomainData(buf);
    let rms = 0; for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i]; rms = Math.sqrt(rms / buf.length);
    if (rms > 0.008) {
      const [p, clarity] = det.findPitch(buf, ac.sampleRate);
      if (clarity > 0.88 && p > 27 && p < 2000) {
        hist.push(p); if (hist.length > 5) hist.shift();
        const med = [...hist].sort((a, b) => a - b)[hist.length >> 1];   // 튀는 값 거르기(중앙값)
        show(med); lastSeen = performance.now();
      }
    }
    if (performance.now() - lastSeen > 1200) { el.classList.remove('live', 'in-tune'); hist = []; }
    raf = requestAnimationFrame(loop);
  }
  async function micOn() {
    try {
      const { PitchDetector } = await import('./vendor/pitchy.js');
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume();
      an = ac.createAnalyser(); an.fftSize = 4096;   // 베이스 낮은 E(41Hz)까지 잡히게 넉넉히
      ac.createMediaStreamSource(stream).connect(an);
      buf = new Float32Array(an.fftSize); det = PitchDetector.forFloat32Array(an.fftSize);
      const mb = $('.tn-mic', el); mb.classList.add('on'); mb.innerHTML = '<i data-lucide="mic-off"></i><span>마이크 끄기</span>'; window.lucide && lucide.createIcons();
      $('.tn-info', el).textContent = '듣는 중… 한 음씩 길게 소리를 내 주세요';
      loop();
    } catch (e) {
      toast(e && e.name === 'NotAllowedError' ? '마이크 권한을 허용해야 튜너를 쓸 수 있어요 (브라우저 주소창 옆 🔒 → 마이크 허용)' : '마이크를 켜지 못했어요: ' + (e.message || e), 'error');
      micOff();
    }
  }
  function micOff() {
    cancelAnimationFrame(raf); raf = 0;
    if (stream) stream.getTracks().forEach(t => t.stop()); stream = null;
    if (ac) ac.close().catch(() => {}); ac = null;
    el.classList.remove('live', 'in-tune');
    const mb = $('.tn-mic', el); if (mb) { mb.classList.remove('on'); mb.innerHTML = '<i data-lucide="mic"></i><span>마이크 켜기</span>'; window.lucide && lucide.createIcons(); }
  }
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mode) { mode = b.dataset.mode; localStorage.setItem('tunerMode', mode); paintMode(); hist = []; }
    else if (b.classList.contains('tn-mic')) stream ? micOff() : micOn();
    else if (b.classList.contains('tn-a4m') || b.classList.contains('tn-a4p')) {
      a4 = Math.max(430, Math.min(450, a4 + (b.classList.contains('tn-a4p') ? 1 : -1)));
      localStorage.setItem('tunerA4', a4); $('.tn-a4', el).textContent = `A4 = ${a4}Hz`;
    }
  });
  return micOff;
});
