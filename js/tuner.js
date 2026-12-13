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

// 정밀 튜너(크로매틱)와 같은 12음 원판: 맨 위 C, 시계 방향으로 C# D … B. 음 하나 30°, 1센트 0.3°
function wheelSvg() {
  const C = 200, polar = (deg, r) => { const a = deg * Math.PI / 180; return [C + r * Math.sin(a), C - r * Math.cos(a)]; };
  let s = `<defs>
    <linearGradient id="twBezel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8f89ff" stop-opacity=".6"/><stop offset=".3" stop-color="#77738f" stop-opacity=".9"/><stop offset=".62" stop-color="#1d1a38"/><stop offset="1" stop-color="#8f89ff" stop-opacity=".4"/></linearGradient>
    <radialGradient id="twFace" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="#26224a"/><stop offset="1" stop-color="#0f0d24"/></radialGradient></defs>
    <path class="tw-bezel" fill-rule="evenodd" d="M${C} 2A198 198 0 1 1 ${C - 0.01} 2ZM${C} 40A160 160 0 1 0 ${C + 0.01} 40Z"/>
    <circle cx="${C}" cy="${C}" r="197" class="tw-line"/><circle cx="${C}" cy="${C}" r="160" class="tw-face"/><circle cx="${C}" cy="${C}" r="160" class="tw-line"/>`;
  for (let i = 0; i < 120; i++) {   // 10센트마다 눈금(음 가운데는 길게, 50센트는 중간)
    const deg = i * 3, major = i % 10 === 0, half = i % 10 === 5, len = major ? 20 : half ? 12 : 7, w = major ? 3.2 : half ? 2 : 1.3;
    const [x, y] = polar(deg, 154);
    s += `<rect x="${x - w / 2}" y="${y}" width="${w}" height="${len}" rx="${w / 2}" class="tw-tick${major ? ' major' : ''}" transform="rotate(${deg} ${x} ${y})"/>`;
  }
  NAMES.forEach((n, i) => {
    const [x, y] = polar(i * 30, 179);
    const t = cls => `<text x="${x}" y="${y}" class="tw-label ${cls}" data-pc="${i}">${n[0]}${n[1] ? '<tspan font-size="16" dy="-7">#</tspan>' : ''}</text>`;
    s += t('dim') + t('lit');
  });
  return s;
}

registerTool('tuner', body => {
  let mode = localStorage.getItem('tunerMode') || 'chrom';
  let a4 = +localStorage.getItem('tunerA4') || 440;
  let stream = null, ac = null, an = null, det = null, buf = null, raf = 0, hist = [], lastSeen = 0;
  // 원판 바늘: 스프링처럼 부드럽게(정밀 튜너와 같은 방식) — 힘 = k×남은 거리 − c×빠르기
  let wheelTarget = null, ang = 0, vel = 0, lastT = 0, wasOk = false;
  const K = 150, D = 2 * 0.7 * Math.sqrt(K);
  function spring() {
    const now = performance.now(), dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016); lastT = now;
    if (wheelTarget != null) {
      let tgt = (((wheelTarget % 12) + 12) % 12) * 30, diff = tgt - ang;
      diff = ((diff + 180) % 360 + 360) % 360 - 180; tgt = ang + diff;   // B→C로 넘어갈 때 거꾸로 한 바퀴 돌지 않게
      const n = Math.ceil(dt / (1 / 240)), h = dt / n;
      for (let i = 0; i < n; i++) { vel += (K * (tgt - ang) - D * vel) * h; ang += vel * h; }
    } else vel *= Math.exp(-6 * dt);
    const nd = $('.tw-needle', el); if (nd) nd.style.transform = `rotate(${ang.toFixed(2)}deg)`;
  }
  const hz = m => a4 * Math.pow(2, (m - 69) / 12);

  // 반원 눈금(−50 ~ +50 센트) — 촘촘한 안쪽 눈금 + 가운데 초록으로 빛나는 굵은 호
  const CX = 120, CY = 128, R = 100, deg = c => (c / 50) * 62 * Math.PI / 180;
  const pt = (r, c) => [CX + r * Math.sin(deg(c)), CY - r * Math.cos(deg(c))];
  const arc = (r, c1, c2) => { const [x1, y1] = pt(r, c1), [x2, y2] = pt(r, c2); return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`; };
  const ticks = Array.from({ length: 41 }, (_, i) => {
    const c = -50 + i * 2.5, big = c % 25 === 0, [x1, y1] = pt(R - 12, c), [x2, y2] = pt(R - (big ? 24 : 18), c);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${big ? 'big' : ''}"/>`;
  }).join('');
  body.innerHTML = `<div class="tn">
    <div class="tn-modes">${Object.entries(MODES).map(([k, m]) => `<button data-mode="${k}">${m.label}</button>`).join('')}</div>
    <div class="tn-gauge">
      <svg viewBox="0 0 240 138">
        <defs>
          <linearGradient id="tnGrad" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stop-color="#3a3566"/><stop offset=".36" stop-color="#3a3566"/>
            <stop offset=".5" stop-color="#34e08a"/>
            <stop offset=".64" stop-color="#3a3566"/><stop offset="1" stop-color="#3a3566"/>
          </linearGradient>
          <filter id="tnGlow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <path d="${arc(R, -50, 50)}" class="arc"/>
        <path d="${arc(R, -9, 9)}" class="ok" filter="url(#tnGlow)"/>
        ${ticks}
        <text x="${CX}" y="${CY - R - 9}" text-anchor="middle" class="zero">0</text>
        <text x="${pt(R + 12, -50)[0]}" y="${pt(R + 12, -50)[1] + 14}" text-anchor="middle">−50</text>
        <text x="${pt(R + 12, 50)[0]}" y="${pt(R + 12, 50)[1] + 14}" text-anchor="middle">+50</text>
        <g class="needle"><line x1="${CX}" y1="${CY - R + 30}" x2="${CX}" y2="${CY - R - 7}"/></g>
      </svg>
      <div class="tn-note"><b class="tn-name">–</b><sub class="tn-oct"></sub></div>
    </div>
    <div class="tn-wheel">
      <div class="tw-glow"></div>
      <svg viewBox="0 0 400 400">${wheelSvg()}</svg>
      <div class="tw-needle"><svg viewBox="0 0 400 400">
        <defs><radialGradient id="twHub" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#f1eefc"/><stop offset=".55" stop-color="#8a86a8"/><stop offset="1" stop-color="#24203f"/></radialGradient></defs>
        ${['body', 'flat', 'sharp', 'ok'].map(c => `<path class="twn-${c}" d="M193 200L198.4 50H201.6L207 200Z"/>`).join('')}
        <circle cx="200" cy="200" r="20" class="twn-hub"/></svg></div>
      <div class="tw-center"><b class="tw-name">–</b><sub class="tw-oct"></sub><span class="tw-hz">— Hz</span></div>
    </div>
    <div class="tn-info">마이크를 켜고 한 음씩 소리를 내 주세요</div>
    <div class="tn-strings"></div>
    <button class="tn-mic"><i data-lucide="mic"></i><span>마이크 켜기</span></button>
    <div class="tn-a4row"><button class="tn-a4m" title="기준음 내리기">−</button><span class="tn-a4">기준음 A4 = ${a4}Hz</span><button class="tn-a4p" title="기준음 올리기">+</button></div>
  </div>`;
  const el = body.firstElementChild, needle = $('.needle', el);
  const paintMode = () => {
    el.dataset.mode = mode;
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
    needle.style.transform = `rotate(${cents / 50 * 62}deg)`;
    // 원판(크로매틱): 들어온 음의 정확한 높이를 각도로
    wheelTarget = m; el.dataset.state = ok ? 'tuned' : cents < 0 ? 'flat' : 'sharp';
    if (ok && !wasOk) { const g = $('.tw-glow', el); g.classList.remove('go'); void g.offsetWidth; g.classList.add('go'); }
    wasOk = ok;
    const pc = ((target % 12) + 12) % 12;
    $$('.tw-label.lit', el).forEach(t => t.classList.toggle('on', +t.dataset.pc === pc));
    $('.tw-name', el).textContent = name; $('.tw-oct', el).textContent = oct; $('.tw-hz', el).textContent = freq.toFixed(1) + ' Hz';
    el.classList.toggle('in-tune', ok); el.classList.add('live');
    $('.tn-name', el).textContent = name; $('.tn-oct', el).textContent = oct;
    $('.tn-info', el).innerHTML = `${freq.toFixed(1)} Hz · ${cents >= 0 ? '+' : ''}${cents.toFixed(0)} cents <em>${ok ? '✓ 맞았어요' : cents < 0 ? '↑ 조금 올리세요' : '↓ 조금 내리세요'}</em>`;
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
    if (performance.now() - lastSeen > 1200) { el.classList.remove('live', 'in-tune'); el.dataset.state = 'idle'; hist = []; wheelTarget = null; wasOk = false; }
    spring();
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
    el.classList.remove('live', 'in-tune'); el.dataset.state = 'idle'; wheelTarget = null;
    const mb = $('.tn-mic', el); if (mb) { mb.classList.remove('on'); mb.innerHTML = '<i data-lucide="mic"></i><span>마이크 켜기</span>'; window.lucide && lucide.createIcons(); }
  }
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mode) { mode = b.dataset.mode; localStorage.setItem('tunerMode', mode); paintMode(); hist = []; }
    else if (b.classList.contains('tn-mic')) stream ? micOff() : micOn();
    else if (b.classList.contains('tn-a4m') || b.classList.contains('tn-a4p')) {
      a4 = Math.max(430, Math.min(450, a4 + (b.classList.contains('tn-a4p') ? 1 : -1)));
      localStorage.setItem('tunerA4', a4); $('.tn-a4', el).textContent = `기준음 A4 = ${a4}Hz`;
    }
  });
  return micOff;
});
