// 🧰 도구 · 메트로놈 + 탭 템포 (Web Audio 정밀 스케줄러, 인터넷 없이 동작)
import { $, $$, esc, toast, tempoFromBpm } from './util.js';
import { registerTool, toolSong } from './tools.js';

const SIGS = [[2, '2/4'], [3, '3/4'], [4, '4/4'], [6, '6/8']];
const clamp = v => Math.max(40, Math.min(240, Math.round(v)));

registerTool('metro', body => {
  const song = toolSong();
  let bpm = clamp(+(song && song.bpm) || +localStorage.getItem('metroBpm') || 80);
  let beats = +localStorage.getItem('metroSig') || 4;
  let ac = null, timer = null, next = 0, beat = 0, running = false, raf = 0;
  const queue = [];   // [시간, 박] — 화면 깜빡임을 소리와 맞추려고

  body.innerHTML = `<div class="mt">
    <div class="mt-top">
      <button class="mt-pm" data-d="-1" title="1 느리게">−</button>
      <div class="mt-bpm"><b class="mt-num">${bpm}</b><small>BPM</small></div>
      <button class="mt-pm" data-d="1" title="1 빠르게">+</button>
    </div>
    <input class="mt-range" type="range" min="40" max="240" value="${bpm}" aria-label="BPM">
    <div class="mt-dots"></div>
    <div class="mt-sig">${SIGS.map(([n, l]) => `<button data-sig="${n}">${l}</button>`).join('')}</div>
    <div class="mt-row">
      <button class="mt-tap">TAP<small>박자에 맞춰 4번</small></button>
      <button class="mt-play" title="시작 / 멈춤"><i data-lucide="play"></i></button>
      <button class="mt-save" ${song ? '' : 'disabled'} title="${song ? esc(song.title) + ' 템포로 저장' : '악보를 열어 둔 상태에서 저장할 수 있어요'}"><i data-lucide="save"></i>곡 템포로 저장</button>
    </div>
    <div class="mt-hint">${song ? `<b>${esc(song.title)}</b> ${song.bpm ? '저장된 템포 ' + song.bpm : '저장된 템포 없음'}` : '유튜브를 틀어 놓고 박자에 맞춰 TAP을 누르면 템포가 나와요'}</div>
  </div>`;
  const el = body.firstElementChild, num = $('.mt-num', el), range = $('.mt-range', el), dots = $('.mt-dots', el);

  const paintDots = () => { dots.innerHTML = Array.from({ length: beats }, (_, i) => `<i class="${i === 0 ? 'acc' : ''}"></i>`).join(''); $$('.mt-sig button', el).forEach(b => b.classList.toggle('on', +b.dataset.sig === beats)); };
  const setBpm = v => { bpm = clamp(v); num.textContent = bpm; range.value = bpm; localStorage.setItem('metroBpm', bpm); };
  paintDots();

  // ---- 소리: 첫 박은 높고 크게(강세) ----
  function click(t, acc) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = acc ? 1760 : 1100; o.type = 'square';
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(acc ? 0.55 : 0.28, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + (acc ? 0.06 : 0.04));
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.08);
  }
  function schedule() {   // 25ms마다 0.12초 앞까지 미리 예약 → 화면이 바빠도 박자가 흔들리지 않음
    while (next < ac.currentTime + 0.12) {
      click(next, beat === 0); queue.push([next, beat]);
      next += (beats === 6 ? 30 : 60) / bpm;   // 6/8은 8분음표 기준(점4분 = BPM의 반)
      beat = (beat + 1) % beats;
    }
  }
  function draw() {
    let cur = null;
    while (queue.length && queue[0][0] <= ac.currentTime) cur = queue.shift();
    if (cur) {
      const ds = dots.children; [...ds].forEach((d, i) => d.classList.toggle('on', i === cur[1]));
      el.classList.toggle('flash-acc', cur[1] === 0); num.classList.remove('beat'); void num.offsetWidth; num.classList.add('beat');
    }
    raf = requestAnimationFrame(draw);
  }
  async function start() {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    await ac.resume();
    running = true; beat = 0; next = ac.currentTime + 0.06; queue.length = 0;
    timer = setInterval(schedule, 25); schedule(); raf = requestAnimationFrame(draw);
    $('.mt-play', el).innerHTML = '<i data-lucide="square"></i>'; $('.mt-play', el).classList.add('on'); window.lucide && lucide.createIcons();
  }
  function stop() {
    running = false; clearInterval(timer); cancelAnimationFrame(raf); queue.length = 0;
    [...dots.children].forEach(d => d.classList.remove('on'));
    const pb = $('.mt-play', el); if (pb) { pb.innerHTML = '<i data-lucide="play"></i>'; pb.classList.remove('on'); window.lucide && lucide.createIcons(); }
  }

  // ---- 탭 템포: 4번 이상 누르면 평균 간격으로 BPM ----
  let taps = [];
  function tap() {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
    taps.push(now); taps = taps.slice(-9);
    const tb = $('.mt-tap', el); tb.classList.remove('hit'); void tb.offsetWidth; tb.classList.add('hit');
    if (taps.length < 4) { $('small', tb).textContent = `${taps.length} / 4`; return; }
    const iv = []; for (let i = 1; i < taps.length; i++) iv.push(taps[i] - taps[i - 1]);
    setBpm(60000 / (iv.reduce((a, b) => a + b, 0) / iv.length));
    $('small', tb).textContent = `${taps.length}번 평균`;
    if (running) { next = Math.max(next, ac.currentTime + 0.02); }
  }

  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.d) setBpm(bpm + +b.dataset.d);
    else if (b.dataset.sig) { beats = +b.dataset.sig; localStorage.setItem('metroSig', beats); beat = 0; paintDots(); }
    else if (b.classList.contains('mt-play')) running ? stop() : start();
    else if (b.classList.contains('mt-save') && song) {
      try {
        const st = await import('./store.js');
        const s = await st.getSong(song.id); if (!s) throw new Error('곡을 찾지 못했어요');
        s.bpm = bpm; s.tempo = tempoFromBpm(bpm) || s.tempo; await st.saveSong(s);
        song.bpm = bpm; $('.mt-hint', el).innerHTML = `<b>${esc(song.title)}</b> 저장된 템포 ${bpm}`;
        toast(`「${song.title}」 템포를 ${bpm}으로 저장했어요`, 'ok');
      } catch (err) { toast('저장하지 못했어요: ' + (err.message || err), 'error'); }
    }
  });
  // TAP은 누르는 순간 바로(클릭보다 빠르게)
  $('.mt-tap', el).addEventListener('pointerdown', e => { e.preventDefault(); tap(); });
  // +/− 길게 누르면 계속 변경
  $$('.mt-pm', el).forEach(b => {
    let t1, t2;
    b.addEventListener('pointerdown', () => { t1 = setTimeout(() => { t2 = setInterval(() => setBpm(bpm + +b.dataset.d), 70); }, 400); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => { clearTimeout(t1); clearInterval(t2); }));
  });
  range.addEventListener('input', () => setBpm(+range.value));
  return () => { stop(); if (ac) ac.close().catch(() => {}); };
});
