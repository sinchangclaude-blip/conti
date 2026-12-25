// 악보에 음표·TAB 숫자·드럼을 넣을 때 그 소리를 짧게 들려줌 (Web Audio, 파일 없음)
let ac = null, master = null;
const on = () => localStorage.getItem('noteSound') !== '0';
export const soundOn = on;
export const setSoundOn = v => localStorage.setItem('noteSound', v ? '1' : '0');
function ctx() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

// 음 높이(MIDI 번호) — 피아노·기타처럼 들리게 두 겹 소리 + 빠른 감쇠
export function playMidi(m, { dur = 0.9, kind = 'piano' } = {}) {
  if (!on() || !isFinite(m)) return;
  if (kind === 'pad') return playPad(m, dur);
  try {
    const a = ctx(), t = a.currentTime;
    const g = a.createGain(); g.connect(master);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === 'bass' ? 0.9 : 0.7, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f = hz(m);
    [[kind === 'guitar' ? 'sawtooth' : 'triangle', 1, 1], ['sine', 2, 0.35]].forEach(([type, mul, lv]) => {
      const o = a.createOscillator(), og = a.createGain();
      o.type = type; o.frequency.value = f * mul; og.gain.value = lv;
      if (type === 'sawtooth') { const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 6, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + dur); o.connect(lp); lp.connect(og); }
      else o.connect(og);
      og.connect(g); o.start(t); o.stop(t + dur + 0.05);
    });
  } catch {}
}

// 건반 2(스트링·브라스 패드): 천천히 커지고 길게 울리는 디튠 톱니파 + 저역통과
function playPad(m, dur) {
  try {
    const a = ctx(), t = a.currentTime, f = hz(m), d = Math.max(0.6, dur);
    const g = a.createGain(); g.connect(master);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + Math.min(0.35, d * 0.3));
    g.gain.setValueAtTime(0.16, t + d * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.35);
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(4200, f * 4); lp.Q.value = 0.5; lp.connect(g);
    [-7, 0, 7].forEach(c => { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = c; o.connect(lp); o.start(t); o.stop(t + d + 0.4); });
  } catch {}
}

// 메트로놈 딸깍(첫 박은 높게)
export function playClick(accent = false) {
  if (!on()) return;
  try {
    const a = ctx(), t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = 'square'; o.frequency.value = accent ? 1760 : 1175;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(accent ? 0.32 : 0.2, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 600;
    o.connect(hp); hp.connect(g); g.connect(master); o.start(t); o.stop(t + 0.07);
  } catch {}
}

// 음이름(C4 등) → MIDI
export function nameToMidi(letter, oct, acc = 0) {
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter];
  return base == null ? NaN : 12 * (oct + 1) + base + acc;
}

// TAB: 줄 번호(0=1번 줄) + 프렛
const OPEN = { 6: [64, 59, 55, 50, 45, 40], 4: [43, 38, 33, 28] };
export function playTab(strings, k, fret) {
  const f = parseInt(fret, 10);
  if (!OPEN[strings] || k == null || !isFinite(f)) return;
  playMidi(OPEN[strings][k] + f, { kind: strings === 4 ? 'bass' : 'guitar', dur: strings === 4 ? 1.1 : 1.2 });
}

// 드럼: 파트별로 합성(실제 킷에 가깝게 — 킥 어택·바디, 스네어 몸통+스냅, 탐 피치 드롭, 금속성 심벌) + 짧은 룸 울림
let verb = null;
function room(a) {
  if (verb) return verb;
  const len = Math.floor(a.sampleRate * 0.9), ir = a.createBuffer(2, len, a.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  const cv = a.createConvolver(); cv.buffer = ir;
  const wet = a.createGain(); wet.gain.value = 0.16; cv.connect(wet); wet.connect(master);
  verb = cv; return verb;
}
function noise(a, dur) {
  const b = a.createBuffer(1, Math.max(1, Math.floor(a.sampleRate * dur)), a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource(); s.buffer = b; return s;
}
function drumHit(part, vel, t) {
  const a = ac, v = Math.max(0.08, Math.min(1.2, vel));
  const out = a.createGain(); out.gain.value = v; out.connect(master); out.connect(room(a));
  const env = (node, peak, dur, at = t, attack = 0.002) => { const g = a.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); node.connect(g); g.connect(out); return g; };
  const osc = (type, f0, f1, drop, dur, peak) => { const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + drop); env(o, peak, dur); o.start(t); o.stop(t + dur + 0.05); };
  const hiss = (dur, peak, type, freq, q = 0.8, attack = 0.001) => { const n = noise(a, dur + 0.05), fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = freq; fl.Q.value = q; n.connect(fl); env(fl, peak, dur, t, attack); n.start(t); };
  const metal = (dur, peak, hp, bp) => {   // 심벌: 서로 어긋난 사각파 6개 → 금속성 울림
    const mix = a.createGain(); mix.gain.value = 0.18;
    [2, 3, 4.16, 5.43, 6.79, 8.21].forEach(r => { const o = a.createOscillator(); o.type = 'square'; o.frequency.value = 40 * r * (1 + Math.random() * 0.01); o.connect(mix); o.start(t); o.stop(t + dur + 0.05); });
    const f1 = a.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = bp; f1.Q.value = 0.6;
    const f2 = a.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = hp;
    mix.connect(f1); f1.connect(f2); env(f2, peak, dur);
  };
  switch (part) {
    case 'bd': osc('sine', 160, 48, 0.09, 0.42, 1.2); osc('triangle', 95, 45, 0.06, 0.18, 0.4); hiss(0.012, 0.5, 'highpass', 3500); break;
    case 'sn': osc('triangle', 210, 175, 0.05, 0.12, 0.7); osc('sine', 340, 300, 0.04, 0.08, 0.35); hiss(0.2, 0.75, 'highpass', 1400); hiss(0.08, 0.4, 'bandpass', 4200, 1.2); break;
    case 'xs': osc('sine', 1650, 1500, 0.02, 0.05, 0.6); osc('triangle', 520, 480, 0.02, 0.04, 0.4); hiss(0.025, 0.3, 'bandpass', 3000, 2); break;
    case 't1': osc('sine', 330, 205, 0.06, 0.5, 1); hiss(0.03, 0.25, 'bandpass', 1500); break;
    case 't2': osc('sine', 250, 150, 0.07, 0.58, 1); hiss(0.03, 0.22, 'bandpass', 1200); break;
    case 'ft': osc('sine', 165, 92, 0.09, 0.75, 1.1); hiss(0.035, 0.2, 'bandpass', 900); break;
    case 'hh': metal(0.06, 0.55, 7000, 10000); hiss(0.04, 0.25, 'highpass', 8000); break;
    case 'hp': metal(0.05, 0.35, 7000, 9000); break;
    case 'ohh': metal(0.45, 0.45, 6500, 9500); hiss(0.4, 0.18, 'highpass', 7500); break;
    case 'ride': metal(1.1, 0.28, 4000, 6000); osc('sine', 2480, 2450, 0.5, 0.6, 0.08); break;
    case 'crash': metal(1.7, 0.42, 3500, 8000); hiss(1.5, 0.35, 'highpass', 4500, 0.7, 0.004); break;
    default: hiss(0.1, 0.3, 'bandpass', 3000);
  }
}
// vel: 0.25 고스트 · 0.7 보통 · 1 악센트 / flam: 바로 앞 꾸밈음
export function playDrum(part, vel = 0.8, flam = false) {
  if (!on()) return;
  try {
    const a = ctx(), t = a.currentTime + 0.005;
    if (flam) drumHit(part, vel * 0.35, t);
    drumHit(part, vel, t + (flam ? 0.028 : 0));
  } catch {}
}

// 조성(키)에 따른 조표: 글자 → +1(♯) / -1(♭)
const MAJ = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };
const MIN = { A: 0, E: 1, B: 2, 'F#': 3, 'C#': 4, 'G#': 5, 'D#': 6, 'A#': 7, D: -1, G: -2, C: -3, F: -4, Bb: -5, Eb: -6, Ab: -7 };
export function keyAccidentals(key, mode) {
  const k = String(key || '').trim().replace('♯', '#').replace('♭', 'b').replace(/m$/, '');
  if (!k) return {};
  const n = (mode === 'minor' ? MIN : MAJ)[k];
  if (n == null) return {};
  const out = {};
  if (n > 0) 'FCGDAEB'.slice(0, n).split('').forEach(L => out[L] = 1);
  if (n < 0) 'BEADGCF'.slice(0, -n).split('').forEach(L => out[L] = -1);
  return out;
}
