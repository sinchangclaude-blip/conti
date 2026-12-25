// ✨ AI 반주 — 곡에 맞는 인트로 · 인터루드 · 엔딩을 파트별(건반 라인 · 일렉 솔로 · 베이스 라인 · 드럼)로
// 1) 서버(Gemini)가 악보 그림·키·코드·박자를 보고 작곡(서버 'arrange' 기능이 있을 때)
// 2) 안 되면 앱 안 규칙(화성·리듬 패턴 + 드럼 필인 프리셋)으로 바로 만들기
// 결과: { ts, bars, key, chords:[마디별 "G" 또는 "G D"], keys:[[박, 길이, "E5"]], guitar:[...], bass:[...], drums:[[박, 파트, 길이, 세기, 플램]], via }
//  박은 4분음표=1(6/8·12/8도 같음), 처음부터 센 값.
import { FILLS, meterInfo } from './drumfills.js';
import { api } from './store.js';

export const ARR_KINDS = [['intro', 'AI 인트로'], ['inter', 'AI 인터루드'], ['ending', 'AI 엔딩']];
export const ARR_PARTS = [['keys', '메인 건반 (오른손·왼손)'], ['pad', '세컨 건반 (스트링·브라스)'], ['guitar', '일렉 솔로'], ['bass', '베이스'], ['drums', '드럼']];
export const ARR_FEELS = [['soft', '잔잔하게'], ['mid', '보통'], ['big', '힘있게']];
export const DURS = { w: 4, hd: 3, h: 2, qd: 1.5, q: 1, ed: 0.75, e: 0.5, s: 0.25 };

// ---------- 음이름 ----------
const SH = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const pcOf = n => { n = String(n || '').replace('♯', '#').replace('♭', 'b'); const i = SH.indexOf(n); return i >= 0 ? i : FL.indexOf(n); };
const flatKey = (key, mode) => { const r = pcOf(String(key || 'C').replace(/m$/, '')); const maj = mode === 'minor' ? (r + 3) % 12 : r; return [5, 10, 3, 8, 1, 6].includes(maj) || /b/.test(key || ''); };
export const midiName = (m, flat) => (flat ? FL : SH)[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
export const nameMidi = s => { const m = String(s || '').match(/^([A-G])([#b]?)(-?\d)$/); if (!m) return NaN; return 12 * (+m[3] + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };

// 전조: 코드 목록을 fromKey → toKey로 옮기기(새 키에 맞는 ♯·♭ 표기)
export const KEY_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export function keyShift(fromKey, toKey) { const a = pcOf(String(fromKey || 'C').replace(/m$/, '')), b = pcOf(String(toKey || 'C').replace(/m$/, '')); return a < 0 || b < 0 ? 0 : ((b - a) % 12 + 12) % 12; }
export function transposeChords(list, fromKey, toKey, mode) {
  const sh = keyShift(fromKey, toKey); if (!sh || !list) return list;
  const names = flatKey(toKey, mode) ? FL : SH, mv = n => { const i = pcOf(n); return i < 0 ? n : names[(i + sh) % 12]; };
  return list.map(bar => String(bar).split(/\s+/).map(c => { const m = c.replace('♯', '#').replace('♭', 'b').match(/^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/); return m ? mv(m[1]) + m[2] + (m[3] ? '/' + mv(m[3]) : '') : c; }).join(' '));
}

// 코드 이름 → { root, tones(반음 간격), bass }
export function parseChord(c) {
  const m = String(c || '').replace('♯', '#').replace('♭', 'b').replace(/\s/g, '').match(/^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/);
  if (!m) return null;
  const root = pcOf(m[1]); if (root < 0) return null;
  const q = m[2];
  let t = [0, 4, 7];
  if (/^(m(?!aj)|min|-)/.test(q)) t = [0, 3, 7];
  if (/dim|°/.test(q)) t = [0, 3, 6];
  if (/aug|\+/.test(q)) t = [0, 4, 8];
  if (/sus4|sus(?!2)/.test(q)) t = [0, 5, 7];
  if (/sus2/.test(q)) t = [0, 2, 7];
  if (/m7b5|ø/.test(q)) t = [0, 3, 6, 10];
  else if (/(M|maj|Δ)7/.test(q)) t = [...t, 11];
  else if (/7|9|11|13/.test(q)) t = [...t, 10];
  if (/6/.test(q) && !/7/.test(q)) t = [...t, 9];
  if (/add9|9/.test(q)) t = [...t, 14];
  return { root, tones: t, bass: m[3] ? pcOf(m[3]) : root, name: m[0] };
}

// 키의 다이아토닉 코드(1~7도)
function degreeChords(key, mode) {
  const r = pcOf(String(key || 'C').replace(/m$/, '')), fl = flatKey(key, mode), names = fl ? FL : SH;
  const steps = mode === 'minor' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const tri = mode === 'minor' ? ['m', 'dim', '', 'm', 'm', '', ''] : ['', 'm', 'm', '', '', 'm', 'dim'];
  return steps.map((s, i) => names[(r + s) % 12] + tri[i]);
}
// 기본 진행(악보에서 코드를 못 찾았을 때)
function defaultProgression(kind, bars, key, mode) {
  const D = degreeChords(key, mode), d = i => D[i - 1];
  const sus = c => c.replace(/m$/, '') + 'sus4';
  let base;
  if (mode === 'minor') base = kind === 'ending' ? [d(6), d(7), d(1), d(1)] : kind === 'inter' ? [d(6), d(7), d(3), d(1)] : [d(1), d(6), d(3), d(7)];
  else base = kind === 'ending' ? [d(4), d(5), d(6), d(1)] : kind === 'inter' ? [d(4), d(5), d(3), d(6)] : [d(1), d(5), d(6), d(4)];
  const out = [];
  while (out.length < bars) out.push(...base);
  out.length = bars;
  if (kind === 'ending') { out[bars - 2] = mode === 'minor' ? d(7) : `${sus(d(5))} ${d(5)}`; out[bars - 1] = d(1); if (bars >= 8) out[bars - 3] = d(4); }
  else if (bars >= 4) out[bars - 1] = mode === 'minor' ? d(5).replace(/m$/, '') : `${sus(d(5))} ${d(5)}`;   // 다음 섹션으로 넘기는 V
  return out;
}
// 찾은 코드 목록(마디별)을 원하는 길이로
function fitChords(src, kind, bars, key, mode) {
  const list = (src || []).map(x => String(x || '').trim()).filter(Boolean).filter(x => x.split(/\s+/).every(c => parseChord(c)));
  if (list.length < 2) return defaultProgression(kind, bars, key, mode);
  let use = kind === 'intro' || kind === 'ending' ? list.slice(-Math.min(list.length, bars >= 8 ? 8 : 4)) : list.slice(0, Math.min(list.length, 8));
  const out = []; while (out.length < bars) out.push(...use); out.length = bars;
  const D = degreeChords(key, mode);
  if (kind === 'ending') { out[bars - 1] = D[0]; if (bars >= 2) out[bars - 2] = mode === 'minor' ? D[6] : `${D[4]}sus4 ${D[4]}`; }
  else if (bars >= 4) out[bars - 1] = mode === 'minor' ? D[4].replace(/m$/, '') : D[4];
  return out;
}

// 마디 → [시작박, 길이, 코드]
function segments(chords, B) {
  const segs = [];
  chords.forEach((bar, i) => { const cs = bar.split(/\s+/).filter(Boolean); const L = B / cs.length; cs.forEach((c, j) => segs.push([i * B + j * L, L, c, i])); });
  return segs;
}
const nearest = (cands, target) => cands.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a), cands[0]);
const inRange = (pcs, lo, hi) => { const out = []; for (let m = lo; m <= hi; m++) if (pcs.includes(((m % 12) + 12) % 12)) out.push(m); return out; };

// ---------- 규칙으로 만들기 ----------
export function localArrange({ kind = 'intro', bars = 4, ts = '4/4', key = 'C', mode = 'major', feel = 'mid', parts = ['keys', 'pad', 'guitar', 'bass', 'drums'], chords: src = null, seed = Math.random() }) {
  const B = meterInfo(ts).bpb, cmp = meterInfo(ts).compound, fl = flatKey(key, mode);
  let rnd = seed * 9973; const rand = () => { rnd = (rnd * 16807 + 11) % 2147483647; return (rnd % 10000) / 10000; };
  const chords = fitChords(src, kind, bars, key, mode);
  const segs = segments(chords, B), last = bars - 1;
  const out = { ts, bars, key, mode, chords, keys: [], keysL: [], pad: [], guitar: [], bass: [], drums: [], via: 'rule' };
  const N = m => midiName(m, fl);
  // 메인 건반: 오른손(코드 보이싱 + 위 음이 멜로디처럼 이어짐) · 왼손(근음·5도·옥타브 반주) — 그대로 반주할 수 있게
  if (parts.includes('keys')) {
    let prevTop = 72;
    const voice = (pcs, top) => {   // 위 음 top 아래로 코드톤 2개 더(2도 겹침은 빼기)
      const v = [top]; for (let m = top - 1; m >= top - 12 && v.length < 3; m--) if (pcs.includes(((m % 12) + 12) % 12) && v[v.length - 1] - m >= 3) v.push(m);
      return v.reverse();
    };
    segs.forEach(([s, L, c, bi]) => {
      const p = parseChord(c); if (!p) return;
      const pcs = [...new Set(p.tones.map(t => (p.root + t) % 12))];
      const tops = inRange(pcs.slice(0, 4), 67, 79), top = nearest(tops, prevTop), alt = nearest(tops.filter(m => m !== top), top + (rand() < 0.5 ? 3 : -3)) ?? top;
      prevTop = top;
      const ch = voice(pcs, top), ch2 = voice(pcs, alt);
      const finalBar = kind === 'ending' && bi === last;
      let rh;
      if (finalBar) rh = [[0, L >= 4 ? 'w' : L >= 3 ? 'hd' : 'h', ch]];
      else if (cmp) rh = L >= 3 ? (feel === 'soft' ? [[0, 'hd', ch]].slice(0, 1) : [[0, 'qd', ch], [1.5, 'qd', ch2]]) : [[0, 'qd', ch]];
      else if (feel === 'soft') rh = L >= 4 ? [[0, 'h', ch], [2, 'h', ch2]] : L >= 3 ? [[0, 'hd', ch]] : [[0, L >= 2 ? 'h' : 'q', ch]];
      else if (feel === 'big') rh = L >= 4 ? [[0, 'q', ch], [1, 'e', ch], [1.5, 'q', ch2], [2.5, 'e', ch2], [3, 'q', ch]] : L >= 3 ? [[0, 'q', ch], [1, 'q', ch2], [2, 'q', ch]] : [[0, 'q', ch], [1, 'q', ch2]];
      else rh = L >= 4 ? [[0, 'qd', ch], [1.5, 'e', ch2], [2, 'h', ch]] : L >= 3 ? [[0, 'h', ch], [2, 'q', ch2]] : [[0, 'qd', ch], [1.5, 'e', ch2]];
      rh.forEach(([o, d, notes]) => { if (o < L) notes.forEach(m => out.keys.push([+(s + o).toFixed(4), d, N(m)])); });
      // 왼손
      const root = nearest(inRange([p.bass], 36, 48), 43), fifth = root + 7, oct = root + 12;
      let lh;
      if (finalBar) lh = [[0, L >= 4 ? 'w' : L >= 3 ? 'hd' : 'h', [root, oct]]];
      else if (cmp) lh = L >= 3 ? [[0, 'e', [root]], [0.5, 'e', [fifth]], [1, 'e', [oct]], [1.5, 'e', [oct + 4 - (pcs.includes((p.root + 3) % 12) ? 1 : 0)]], [2, 'e', [oct]], [2.5, 'e', [fifth]]] : [[0, 'qd', [root]]];
      else if (feel === 'soft') lh = L >= 4 ? [[0, 'w', [root, fifth]]] : L >= 3 ? [[0, 'hd', [root, fifth]]] : [[0, L >= 2 ? 'h' : 'q', [root, fifth]]];
      else if (feel === 'big') lh = L >= 4 ? [[0, 'e', [root, oct]], [0.5, 'e', [root, oct]], [1, 'q', [root, oct]], [2, 'e', [root, oct]], [2.5, 'e', [root, oct]], [3, 'q', [root, oct]]] : L >= 3 ? [[0, 'q', [root, oct]], [1, 'q', [root, oct]], [2, 'q', [root, oct]]] : [[0, 'q', [root, oct]], [1, 'q', [root, oct]]];
      else lh = L >= 4 ? [[0, 'qd', [root]], [1.5, 'e', [fifth]], [2, 'h', [oct]]] : L >= 3 ? [[0, 'q', [root]], [1, 'q', [fifth]], [2, 'q', [oct]]] : [[0, 'qd', [root]], [1.5, 'e', [fifth]]];
      if (cmp && L >= 6) lh = [...lh, ...lh.map(([o, d, n]) => [o + 3, d, n])];
      lh.forEach(([o, d, notes]) => { if (o < L) notes.forEach(m => out.keysL.push([+(s + o).toFixed(4), d, N(m)])); });
    });
  }
  // 건반 2: 스트링·브라스 패드 — 코드를 길게(3음, 가까운 자리로 이어 가기)
  if (parts.includes('pad')) {
    let center = 64;
    const durOf = L => L >= 4 ? 'w' : L >= 3 ? 'hd' : L >= 2 ? 'h' : L >= 1.5 ? 'qd' : 'q';
    segs.forEach(([s, L, c, bi]) => {
      const p = parseChord(c); if (!p) return;
      const pcs = [...new Set(p.tones.map(t => (p.root + t) % 12))].slice(0, 4);
      const pool = inRange(pcs, 55, 76);
      const start = nearest(pool.filter(m => pcs.slice(0, 3).includes(m % 12)), center - 4);
      const v = []; for (const m of pool) { if (m < start) continue; if (v.length && m - v[v.length - 1] < 3) continue; v.push(m); if (v.length === 3) break; }
      if (!v.length) return;
      center = v[1] ?? v[0];
      const parts2 = L >= 6 ? [[0, L / 2], [L / 2, L / 2]] : [[0, L]];
      parts2.forEach(([o, l]) => v.forEach(m => out.pad.push([+(s + o).toFixed(4), durOf(l), N(m)])));
      if (feel === 'big' && !(kind === 'ending' && bi === last) && L >= 4) v.forEach(m => out.pad.push([+(s + L - 0.5).toFixed(4), 'e', N(m)]));   // 브라스 푸시
    });
    out.pad.sort((x, y) => x[0] - y[0]);
  }
  // 베이스: 근음 중심 + 다음 코드로 이어 주는 음
  if (parts.includes('bass')) {
    segs.forEach(([s, L, c, bi], i) => {
      const p = parseChord(c); if (!p) return;
      const root = nearest(inRange([p.bass], 31, 45), 38), fifth = nearest(inRange([(p.root + 7) % 12], 31, 50), root + 7);
      const nx = segs[i + 1] && parseChord(segs[i + 1][2]), nroot = nx ? nearest(inRange([nx.bass], 31, 45), 38) : root;
      const appr = nroot > root ? nroot - (fl ? 1 : 2) : nroot < root ? nroot + 2 : fifth;
      const finalBar = kind === 'ending' && bi === last;
      let pat;
      if (finalBar) pat = [[0, L >= 4 ? 'w' : L >= 3 ? 'hd' : 'h', root]];
      else if (cmp) pat = L >= 6 ? [[0, 'qd', root], [1.5, 'qd', root], [3, 'qd', fifth], [4.5, 'qd', appr]] : L >= 3 ? [[0, 'qd', root], [1.5, 'qd', feel === 'soft' ? root : fifth]] : [[0, 'qd', root]];
      else if (feel === 'soft') pat = L >= 4 ? [[0, 'h', root], [2, 'h', fifth]] : L >= 3 ? [[0, 'h', root], [2, 'q', fifth]] : [[0, 'h', root]];
      else if (feel === 'big') pat = L >= 4 ? [[0, 'e', root], [0.5, 'e', root], [1, 'e', root], [1.5, 'e', root], [2, 'e', root], [2.5, 'e', root], [3, 'e', fifth], [3.5, 'e', appr]] : L >= 3 ? [[0, 'e', root], [0.5, 'e', root], [1, 'e', root], [1.5, 'e', root], [2, 'q', appr]] : [[0, 'e', root], [0.5, 'e', root], [1, 'e', root], [1.5, 'e', appr]];
      else pat = L >= 4 ? [[0, 'qd', root], [1.5, 'e', root], [2, 'q', fifth], [3, 'q', appr]] : L >= 3 ? [[0, 'h', root], [2, 'q', appr]] : [[0, 'qd', root], [1.5, 'e', appr]];
      pat.forEach(([o, d, m]) => { if (o < L) out.bass.push([+(s + o).toFixed(4), d, N(m)]); });
    });
  }
  // 일렉: 펜타토닉 + 코드톤 멜로디(4마디마다 숨 쉬기)
  if (parts.includes('guitar')) {
    const kr = pcOf(String(key).replace(/m$/, '')), penta = (mode === 'minor' ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]).map(x => (kr + x) % 12);
    const scale = inRange(penta, 64, 81);
    let prev = 74;
    for (let bi = 0; bi < bars; bi++) {
      const bs = segs.filter(x => x[3] === bi), p = parseChord(bs[0][2]); if (!p) continue;
      const ct = inRange(p.tones.map(t => (p.root + t) % 12), 64, 81);
      const o = bi * B, phraseEnd = bi % 4 === 3 || bi === last;
      let rh;
      if (kind === 'ending' && bi === last) rh = [[0, B >= 4 ? 'w' : B >= 3 ? 'hd' : 'h', 'ct']];
      else if (phraseEnd) rh = cmp ? (B >= 6 ? [[0, 'qd', 'ct'], [1.5, 'e', 's'], [2, 'e', 's'], [2.5, 'e', 's'], [3, 'qd', 'ct']] : [[0, 'qd', 'ct'], [1.5, 'qd', 'ct']]) : B >= 4 ? [[0, 'h', 'ct'], [2, 'qd', 's'], [3.5, 'e', 's']] : [[0, 'h', 'ct'], [2, 'q', 's']];
      else if (cmp) rh = B >= 6 ? [[0, 'qd', 'ct'], [1.5, 'e', 's'], [2, 'e', 's'], [2.5, 'e', 's'], [3, 'qd', 'ct'], [4.5, 'e', 's'], [5, 'e', 's'], [5.5, 'e', 's']] : [[0, 'qd', 'ct'], [1.5, 'e', 's'], [2, 'e', 's'], [2.5, 'e', 's']];
      else if (B >= 4) rh = feel === 'soft' ? [[0, 'qd', 'ct'], [1.5, 'e', 's'], [2, 'h', 'ct']] : [[0, 'q', 'ct'], [1, 'e', 's'], [1.5, 'e', 's'], [2, 'qd', 'ct'], [3.5, 'e', 's']];
      else rh = [[0, 'q', 'ct'], [1, 'e', 's'], [1.5, 'e', 's'], [2, 'q', 'ct']];
      const dir = rand() < 0.5 ? -1 : 1;
      rh.forEach(([oo, d, kindN], k) => {
        let m;
        if (kindN === 'ct') m = nearest(ct, prev + (k === 0 ? dir * 2 : 0));
        else { const i = scale.indexOf(nearest(scale, prev)); m = scale[Math.max(0, Math.min(scale.length - 1, i + dir))]; }
        prev = m; out.guitar.push([+(o + oo).toFixed(4), d, N(m)]);
      });
    }
  }
  // 드럼: 그루브 + 4마디마다 필인(프리셋에서) + 끝 착지
  if (parts.includes('drums')) {
    const GR = { '4/4': { bd: feel === 'big' ? [0, 1.5, 2, 2.5] : [0, 2.5], sn: [1, 3] }, '3/4': { bd: [0, 1.5], sn: [2] }, '6/8': { bd: [0], sn: [1.5] }, '12/8': { bd: [0, 2.5, 3], sn: [1.5, 4.5] } }[ts] || { bd: [0, 2], sn: [1, 3] };
    const sn = feel === 'soft' ? 'xs' : 'sn', cy = feel === 'big' ? 'ride' : 'hh';
    const cands = cat => FILLS.filter(f => f.ts === ts && f.len === 0.5 && f.cat === cat);
    for (let bi = 0; bi < bars; bi++) {
      const o = bi * B;
      if (kind === 'ending' && bi === last) { out.drums.push([o, 'crash', B >= 4 ? 'w' : 'hd', 1, 0], [o, 'bd', B >= 4 ? 'w' : 'hd', 1, 0]); continue; }
      const fillBar = (bi % 4 === 3 || bi === last) && feel !== 'soft' || (feel === 'soft' && bi === last);
      let fillFrom = B, fh = [];
      if (fillBar) {
        const list = cands(kind === 'ending' && bi === last - 1 ? 'ending' : 'build').filter(f => !/당김/.test(f.name));
        const f = list[Math.floor(rand() * list.length)] || null;
        if (f) {
          const hits = f.hits.filter(h => h[0] < B - 1e-6);
          const grooveParts = ['hh', 'ride'];
          // 필 시작 = 하이햇 그루브가 끝나는 자리
          const lastHh = Math.max(-1, ...hits.filter(h => grooveParts.includes(h[1])).map(h => h[0]));
          fillFrom = hits.filter(h => h[0] > lastHh && !grooveParts.includes(h[1])).reduce((a, h) => Math.min(a, h[0]), B);
          fh = hits.filter(h => h[0] >= fillFrom - 1e-6).map(h => [+(o + h[0]).toFixed(4), h[1] === 'sn' && feel === 'soft' ? 'xs' : h[1], h[2], h[3], h[4] || 0]);
        }
      }
      const startCrash = (bi === 0 && feel !== 'soft' && kind !== 'intro') || (bi > 0 && bi % 4 === 0 && feel !== 'soft');
      for (let b = 0; b < fillFrom - 1e-6; b += 0.5) out.drums.push([+(o + b).toFixed(4), startCrash && b === 0 ? 'crash' : cy, 'e', (cmp ? b % 1.5 < 1e-6 : b % 1 < 1e-6) ? 0.6 : 0.42, 0]);
      GR.bd.forEach(b => b < fillFrom - 1e-6 && out.drums.push([+(o + b).toFixed(4), 'bd', 'e', 0.85, 0]));
      GR.sn.forEach(b => b < fillFrom - 1e-6 && out.drums.push([+(o + b).toFixed(4), sn, 'e', feel === 'soft' ? 0.65 : 0.9, 0]));
      out.drums.push(...fh);
    }
  }
  return out;
}

// ---------- AI 결과 검사·정리 ----------
const PARTS = ['crash', 'ride', 'hh', 'ohh', 'hp', 't1', 't2', 'sn', 'xs', 'ft', 'bd'];
const normDur = d => { d = String(d || '').toLowerCase().replace('.', 'd').replace(/^dotted ?/, ''); return DURS[d] ? d : { '1': 'w', '2': 'h', '4': 'q', '8': 'e', '16': 's', 'whole': 'w', 'half': 'h', 'quarter': 'q', 'eighth': 'e', 'sixteenth': 's' }[d] || 'q'; };
function cleanNotes(list, total, lo, hi) {
  return (Array.isArray(list) ? list : []).map(x => Array.isArray(x) ? x : [x.beat ?? x.b, x.dur ?? x.d, x.note ?? x.n]).map(([b, d, n]) => {
    const m = nameMidi(String(n || '').replace('♯', '#').replace('♭', 'b'));
    if (!isFinite(+b) || +b < 0 || +b >= total || !isFinite(m)) return null;
    let mm = m; while (mm < lo) mm += 12; while (mm > hi) mm -= 12;
    return [+(+b).toFixed(4), normDur(d), mm === m ? String(n).replace('♯', '#').replace('♭', 'b') : midiName(mm, /b/.test(n))];
  }).filter(Boolean).sort((a, b) => a[0] - b[0]);
}
export function cleanArrangement(o, spec) {
  const B = meterInfo(spec.ts).bpb, total = spec.bars * B;
  const chords = (Array.isArray(o.chords) ? o.chords : []).slice(0, spec.bars).map(c => String(c || '').split(/\s+/).filter(x => parseChord(x)).slice(0, 4).join(' ')).filter(Boolean);
  const drums = (Array.isArray(o.drums) ? o.drums : []).map(x => Array.isArray(x) ? x : [x.beat ?? x.b, x.part ?? x.p, x.dur ?? x.d, x.vel ?? x.v, x.flam]).filter(([b, p]) => isFinite(+b) && +b >= 0 && +b < total + 1e-6 && PARTS.includes(String(p))).map(([b, p, d, v, f]) => [+(+b).toFixed(4), String(p), normDur(d), Math.max(0.2, Math.min(1, +v || 0.8)), f ? 1 : 0]).sort((a, b) => a[0] - b[0]);
  return {
    ts: spec.ts, bars: spec.bars, key: spec.key, mode: spec.mode,
    chords: chords.length === spec.bars ? chords : fitChords(chords, spec.kind, spec.bars, spec.key, spec.mode),
    keys: spec.parts.includes('keys') ? cleanNotes(o.keys, total, 55, 88) : [],
    keysL: spec.parts.includes('keys') ? cleanNotes(o.keysL || o.left || o.lh, total, 28, 64) : [],
    pad: spec.parts.includes('pad') ? cleanNotes(o.pad, total, 52, 81) : [],
    guitar: spec.parts.includes('guitar') ? cleanNotes(o.guitar, total, 52, 88) : [],
    bass: spec.parts.includes('bass') ? cleanNotes(o.bass, total, 28, 55) : [],
    drums: spec.parts.includes('drums') ? drums : [],
    via: 'ai', comment: String(o.comment || '').slice(0, 200),
  };
}

// 서버 AI로 만들기 → 실패하면 규칙으로. 반환에 via('ai' | 'rule')와 why(규칙으로 만든 이유)
export async function makeArrangement(spec, { images = [], useAI = true } = {}) {
  if (!useAI) return localArrange(spec);
  let r;
  try { r = await api('arrange', { spec: { ...spec, seed: undefined }, images: images.slice(0, 2) }, { timeout: 200000 }); }
  catch (e) {
    const msg = String(e && e.message || '');
    const why = /알 수 없는 요청/.test(msg) ? '서버(Code.gs)를 새로 배포하면 AI가 악보를 보고 만들어요. 지금은 앱 안 규칙으로 만들었어요'
      : e && e.code === 'NO_AI' ? 'AI 키가 없어서 앱 안 규칙으로 만들었어요'
      : /연결되지 않았/.test(msg) ? '구글 시트가 연결되지 않아 앱 안 규칙으로 만들었어요'
      : `AI가 답하지 못해 앱 안 규칙으로 만들었어요 (${msg.slice(0, 60)})`;
    return { ...localArrange(spec), why };
  }
  if (r && r.result) {
    const a = cleanArrangement(r.result, spec);
    const got = spec.parts.filter(p => (a[p] || []).length);
    if (got.length) {
      const miss = spec.parts.filter(p => !(a[p] || []).length);   // 빠진 파트는 규칙으로 채움
      if (spec.parts.includes('keys') && !(a.keysL || []).length && !miss.includes('keys')) { a.keysL = localArrange({ ...spec, parts: ['keys'], chords: a.chords }).keysL; }
      if (miss.length) { const l = localArrange({ ...spec, parts: miss, chords: a.chords }); miss.forEach(p => { a[p] = l[p]; if (p === 'keys') a.keysL = l.keysL; }); }
      return a;
    }
  }
  return { ...localArrange(spec), why: 'AI 답이 비어 있어 앱 안 규칙으로 만들었어요' };
}
