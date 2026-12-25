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

// 드럼: 파트별로 합성
function noise(a, dur) {
  const b = a.createBuffer(1, Math.max(1, Math.floor(a.sampleRate * dur)), a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource(); s.buffer = b; return s;
}
export function playDrum(part) {
  if (!on()) return;
  try {
    const a = ctx(), t = a.currentTime;
    const env = (node, peak, dur) => { const g = a.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); node.connect(g); g.connect(master); return g; };
    const tone = (f0, f1, dur, peak) => { const o = a.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); env(o, peak, dur); o.start(t); o.stop(t + dur + 0.02); };
    const hiss = (dur, peak, freq, type = 'highpass') => { const n = noise(a, dur), fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = freq; n.connect(fl); env(fl, peak, dur); n.start(t); };
    switch (part) {
      case 'bd': tone(140, 45, 0.35, 1); break;
      case 'sn': tone(220, 160, 0.12, 0.5); hiss(0.18, 0.6, 1800, 'bandpass'); break;
      case 'xs': tone(900, 700, 0.05, 0.5); hiss(0.04, 0.3, 2500, 'bandpass'); break;
      case 't1': tone(260, 180, 0.3, 0.8); break;
      case 't2': tone(200, 140, 0.32, 0.8); break;
      case 'ft': tone(130, 90, 0.4, 0.9); break;
      case 'hh': case 'hp': hiss(0.06, 0.45, 7000); break;
      case 'ohh': hiss(0.35, 0.4, 6500); break;
      case 'ride': hiss(0.5, 0.25, 5000, 'bandpass'); tone(3200, 3000, 0.4, 0.06); break;
      case 'crash': hiss(1.1, 0.45, 4000); break;
      default: hiss(0.1, 0.3, 3000);
    }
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
