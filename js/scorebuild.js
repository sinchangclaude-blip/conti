// 새 악보 만들기(사보): 제목·작사·작곡·편곡, 음자리표·조표·박자, 마디 수만큼 빈 악보를 그려 새 곡으로 등록
import { $, $$, h, esc, toast, modal, makeThumb, tempoFromBpm } from './util.js';
import { saveSong, addFile, saveAnnoContent } from './store.js';
import { buildNote } from './notes.js';

// 조표: [표시 이름, 키, 장/단조, 올림(+)/내림(-) 개수]
const KEY_SIGS = [
  ['C (조표 없음)', 'C', 'major', 0], ['G (♯1)', 'G', 'major', 1], ['D (♯2)', 'D', 'major', 2], ['A (♯3)', 'A', 'major', 3], ['E (♯4)', 'E', 'major', 4],
  ['B (♯5)', 'B', 'major', 5], ['F# (♯6)', 'F#', 'major', 6], ['F (♭1)', 'F', 'major', -1], ['Bb (♭2)', 'Bb', 'major', -2], ['Eb (♭3)', 'Eb', 'major', -3],
  ['Ab (♭4)', 'Ab', 'major', -4], ['Db (♭5)', 'C#', 'major', -5],
  ['Am (조표 없음)', 'A', 'minor', 0], ['Em (♯1)', 'E', 'minor', 1], ['Bm (♯2)', 'B', 'minor', 2], ['F#m (♯3)', 'F#', 'minor', 3], ['C#m (♯4)', 'C#', 'minor', 4],
  ['Dm (♭1)', 'D', 'minor', -1], ['Gm (♭2)', 'G', 'minor', -2], ['Cm (♭3)', 'C', 'minor', -3], ['Fm (♭4)', 'F', 'minor', -4]
];
const CLEFS = [['treble', '높은음자리표 (멜로디·보컬)'], ['bass', '낮은음자리표 (베이스)'], ['grand', '큰보표 (피아노: 높은음+낮은음)'], ['drum', '드럼 악보']];
const TIMES = ['4/4', '3/4', '6/8', '2/4', '12/8', '2/2'];
// 맨 윗줄 = 0, 반 칸씩 아래로 +1 (높은음자리표 기준). 낮은음자리표는 +2
const SHARP_POS = [0, 3, -1, 2, 5, 1, 4], FLAT_POS = [4, 1, 5, 2, 6, 3, 7];

const PW = 1240, PH = 1754, ML = 96, MR = 96, GAP = 13;
const FONT = 'Pretendard Variable, Pretendard, sans-serif';

function clefObjs(type, x, top, g, F) {
  const P = (d, w, fill) => new F.Path(d.replace(/(-?\d*\.?\d+)/g, n => String(+n * g)), { left: 0, top: 0, stroke: '#111', strokeWidth: w * g, fill: fill || '', strokeLineCap: 'round', strokeLineJoin: 'round' });
  const place = (objs) => objs.map(o => { o.set({ left: o.left + x, top: o.top + top }); return o; });
  if (type === 'treble') {
    const p = P('M 1.42 3.32 C 1.0 3.42 0.82 2.85 1.2 2.6 C 1.85 2.25 2.42 3.05 2.0 3.72 C 1.55 4.42 0.3 4.25 0.22 3.2 C 0.15 2.1 1.35 1.55 1.72 0.55 C 2.0 -0.25 1.88 -1.45 1.45 -1.5 C 1.02 -1.55 0.86 -0.4 1.06 0.6 L 1.7 5.05 C 1.8 5.75 1.05 5.95 0.75 5.5', 0.24);
    const dot = new F.Circle({ radius: 0.3 * g, fill: '#111', originX: 'center', originY: 'center', left: 0.9 * g, top: 5.35 * g });
    // Path 좌표는 왼쪽 위 기준으로 놓이므로 원래 자리에 맞추기
    p.set({ left: p.pathOffset.x - p.width / 2, top: p.pathOffset.y - p.height / 2 });
    return place([p, dot]);
  }
  if (type === 'bass') {
    const p = P('M 0.3 1.15 C 0.25 0.3 1.1 -0.1 1.75 0.35 C 2.45 0.85 2.1 2.5 0.25 3.55', 0.26);
    p.set({ left: p.pathOffset.x - p.width / 2, top: p.pathOffset.y - p.height / 2 });
    const c = (cx, cy, r) => new F.Circle({ radius: r * g, fill: '#111', originX: 'center', originY: 'center', left: cx * g, top: cy * g });
    return place([p, c(0.45, 1.1, 0.34), c(2.55, 0.5, 0.17), c(2.55, 1.5, 0.17)]);
  }
  // 드럼: 굵은 세로 막대 두 개
  const r = (lx) => new F.Rect({ left: lx * g, top: 1 * g, width: 0.32 * g, height: 2 * g, fill: '#111' });
  return place([r(0.5), r(1.1)]);
}

function keySigObjs(n, clef, x, top, g) {
  if (!n || clef === 'drum') return { objs: [], w: 0 };
  const sharp = n > 0, list = (sharp ? SHARP_POS : FLAT_POS).slice(0, Math.abs(n));
  const shift = clef === 'bass' ? 2 : 0, out = [];
  list.forEach((pos, i) => {
    const y = top + (pos + shift) * g / 2 + (sharp ? 0 : -0.15 * g);
    buildNote(sharp ? 'sharp' : 'flat', g).forEach(o => { o.set({ left: o.left + x + (i * 1.05 + 0.6) * g, top: o.top + y }); out.push(o); });
  });
  return { objs: out, w: list.length * 1.05 * g + 0.6 * g };
}

function timeObjs(ts, x, top, g, F) {
  const [a, b] = ts.split('/');
  const t = (s, y) => new F.Text(s, { left: x, top: top + y * g, originX: 'center', originY: 'center', fontSize: 2.35 * g, fontWeight: '900', fontFamily: 'Georgia, "Times New Roman", serif', fill: '#111' });
  return [t(a, 1), t(b, 3)];
}

function braceObj(x, y1, y2, F) {
  const h2 = (y2 - y1) / 2, m = y1 + h2, w = 9;
  const d = `M ${x} ${y1} C ${x - w} ${y1 + h2 * 0.2} ${x + w * 0.4} ${m - h2 * 0.25} ${x - w} ${m} C ${x + w * 0.4} ${m + h2 * 0.25} ${x - w} ${y2 - h2 * 0.2} ${x} ${y2}`;
  return new F.Path(d, { stroke: '#111', strokeWidth: 3.2, fill: '', strokeLineCap: 'round' });
}

// 한 줄(단)의 높이
const sysH = clef => clef === 'grand' ? 46 + 4 * GAP + 74 + 4 * GAP + 44 : 46 + 4 * GAP + 74;

// 마디를 쪽·단으로 나누기
function layout(spec) {
  const total = spec.bars, per = spec.perLine;
  const systems = [];
  for (let s = 0, b = 0; b < total; s++, b += per) systems.push({ start: b, n: Math.min(per, total - b) });
  const pages = []; let cur = null, y = 0;
  const firstTop = spec.title ? 300 : 150, nextTop = 110, bottom = PH - 70, hgt = sysH(spec.clef);
  systems.forEach((sy, i) => {
    if (!cur || y + hgt > bottom) { cur = { systems: [] }; pages.push(cur); y = pages.length === 1 ? firstTop : nextTop; }
    cur.systems.push({ ...sy, y, idx: i }); y += hgt;
  });
  return pages;
}

async function renderPage(spec, pg, pageNo, pageCount) {
  const F = window.fabric;
  const c = new F.StaticCanvas(null, { width: PW, height: PH, backgroundColor: '#ffffff', renderOnAddRemove: false, enableRetinaScaling: false });
  const add = (...o) => o.forEach(x => c.add(x));
  const T = (s, o) => new F.Text(s, { fontFamily: FONT, fill: '#111', ...o });
  const staves = [], lyricSlots = [];
  if (pageNo === 0) {
    if (spec.title) add(T(spec.title, { left: PW / 2, top: 112, originX: 'center', originY: 'center', fontSize: 54, fontWeight: '800' }));
    if (spec.subtitle) add(T(spec.subtitle, { left: PW / 2, top: 168, originX: 'center', originY: 'center', fontSize: 25, fontWeight: '500', fill: '#444' }));
    const cr = [spec.lyricist && `작사 ${spec.lyricist}`, spec.composer && `작곡 ${spec.composer}`, spec.arranger && `편곡 ${spec.arranger}`].filter(Boolean);
    cr.forEach((s, i) => add(T(s, { left: PW - MR, top: 205 + i * 29, originX: 'right', fontSize: 21, fontWeight: '600', fill: '#333' })));
    let lx = ML;
    if (spec.bpm) {                                       // 빠르기: 4분음표 = 88
      buildNote('q', 7.5).forEach(o => { o.set({ left: o.left + lx + 6, top: o.top + 254 }); add(o); });
      const t = T(`= ${spec.bpm}`, { left: lx + 18, top: 234, fontSize: 21, fontWeight: '700' }); add(t); lx += 40 + t.width;
    }
    if (spec.keyLabel && spec.clef !== 'drum') add(T(`Key: ${spec.keyLabel}`, { left: lx, top: 234, fontSize: 21, fontWeight: '700' }));
  } else if (spec.title) add(T(`${spec.title} (${pageNo + 1}/${pageCount})`, { left: ML, top: 48, fontSize: 18, fontWeight: '600', fill: '#666' }));
  const g = GAP, lw = 1.4;
  const L = (x1, y1, x2, y2, w = lw) => new F.Line([x1, y1, x2, y2], { stroke: '#111', strokeWidth: w });
  pg.systems.forEach(sy => {
    const staffTops = spec.clef === 'grand' ? [sy.y + 46, sy.y + 46 + 4 * g + 74] : [sy.y + 46];
    const clefs = spec.clef === 'grand' ? ['treble', 'bass'] : [spec.clef];
    let x0 = ML + (spec.clef === 'grand' ? 16 : 0);
    // 머리(음자리표·조표·박자) 너비
    const first = sy.idx === 0;
    let headW = 0;
    staffTops.forEach((top, k) => {
      for (let i = 0; i < 5; i++) add(L(x0, top + i * g, PW - MR, top + i * g));
      add(...clefObjs(clefs[k], x0 + 0.5 * g, top, g, F));
      const ks = keySigObjs(spec.sig, clefs[k], x0 + 3.4 * g, top, g);
      add(...ks.objs);
      let w = 3.6 * g + ks.w;
      if (first) { add(...timeObjs(spec.time, x0 + w + 1.4 * g, top, g, F)); w += 3.0 * g; }
      headW = Math.max(headW, w + 0.8 * g);
    });
    const yTop = staffTops[0], yBot = staffTops[staffTops.length - 1] + 4 * g;
    add(L(x0, yTop, x0, yBot, 1.6));
    if (spec.clef === 'grand') add(braceObj(x0 - 7, yTop, yBot, F));
    // 마디선
    const bx0 = x0 + headW, bw = (PW - MR - bx0) / sy.n;
    for (let b = 1; b <= sy.n; b++) {
      const x = bx0 + b * bw, last = sy.start + b === spec.bars;
      if (last) { add(L(x - 6, yTop, x - 6, yBot, 1.4), L(x - 1.5, yTop, x - 1.5, yBot, 5)); }
      else staffTops.forEach(top => add(L(x, top, x, top + 4 * g, 1.4)));
      if (spec.clef === 'grand' && !last) add(L(x, yTop, x, yBot, 1.4));
    }
    if (sy.idx > 0) add(T(String(sy.start + 1), { left: x0 + 2, top: yTop - 26, fontSize: 15, fontStyle: 'italic', fontWeight: '600', fill: '#555' }));
    staffTops.forEach((top, k) => staves.push({ x0: Math.round(bx0 - 0.5 * g), x1: PW - MR, top, gap: g, drum: spec.clef === 'drum' || undefined }));
    // 가사 자리(위 오선 아래)
    lyricSlots.push({ idx: sy.idx, y: staffTops[0] + 4 * g + 34, x: bx0, bw, n: sy.n });
  });
  c.renderAll();
  const blob = await new Promise(r => c.lowerCanvasEl.toBlob(r, 'image/png'));
  c.dispose();
  return { blob, staves, lyricSlots };
}

// 가사 한 줄 → 한 단. '/'로 나누면 마디마다 맞춰 넣기
function lyricObjs(lines, slots) {
  const F = window.fabric, out = [];
  slots.forEach(sl => {
    const line = (lines[sl.idx] || '').trim();
    if (!line) return;
    const parts = line.includes('/') ? line.split('/').map(s => s.trim()) : [line];
    parts.slice(0, parts.length > 1 ? sl.n : 1).forEach((t, i) => {
      if (!t) return;
      const o = new F.IText(t, { left: sl.x + i * sl.bw + 10, top: sl.y, originX: 'left', originY: 'center', fontSize: 25, fontWeight: '500', fill: '#111111', fontFamily: FONT });
      out.push(o.toObject());
    });
  });
  return out;
}

export function openComposer() {
  return new Promise(res => {
    const last = JSON.parse(localStorage.getItem('composeLast') || '{}');
    const body = h(`<div class="compose">
      <div class="cp-grid">
        <label class="cp-wide">악보 제목<input class="input cp-title" placeholder="예: 주님의 사랑" maxlength="80"></label>
        <label class="cp-wide">부제 (선택)<input class="input cp-sub" placeholder="예: 2027 성탄 특송" maxlength="80"></label>
        <label>작사<input class="input cp-lyr" maxlength="40"></label>
        <label>작곡<input class="input cp-com" maxlength="40"></label>
        <label>편곡<input class="input cp-arr" maxlength="40" value="${esc(last.arranger || '')}"></label>
        <label>빠르기 (BPM)<input class="input cp-bpm" type="number" min="30" max="260" placeholder="예: 88" value="${esc(last.bpm || '')}"></label>
      </div>
      <div class="cp-sec">악보 종류</div>
      <div class="cp-seg cp-clef">${CLEFS.map(([k, n], i) => `<button type="button" data-v="${k}" class="${(last.clef || 'treble') === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="cp-grid">
        <label>조표 (키)<select class="input cp-key">${KEY_SIGS.map((k, i) => `<option value="${i}">${k[0]}</option>`).join('')}</select></label>
        <label>박자<select class="input cp-time">${TIMES.map(t => `<option ${t === (last.time || '4/4') ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>전체 마디 수<input class="input cp-bars" type="number" min="1" max="400" value="${esc(last.bars || 16)}"></label>
        <label>한 줄에 마디<select class="input cp-per">${[2, 3, 4, 5, 6, 8].map(n => `<option ${n === (last.perLine || 4) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      <div class="cp-sec">가사 <small class="muted">— 한 줄이 악보 한 단이에요. <b>/</b> 로 나누면 마디마다 맞춰 들어가요 (넣은 뒤 끌어서·화살표로 옮길 수 있어요)</small></div>
      <textarea class="input cp-lyrics" rows="5" placeholder="예)&#10;빛 되신 / 주 내 길 / 밝히시 / 네&#10;어둠 속에 / 노래하 / 리 / 라"></textarea>
      <div class="cp-info muted small"></div>
    </div>`);
    const seg = $('.cp-clef', body);
    seg.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; $$('[data-v]', seg).forEach(x => x.classList.toggle('on', x === b)); info(); };
    const info = () => {
      const spec = readSpec(); if (!spec) return;
      const pages = layout(spec), lines = pages.reduce((n, p) => n + p.systems.length, 0);
      $('.cp-info', body).textContent = `${spec.bars}마디 → ${lines}단, 악보 ${pages.length}쪽이 만들어져요. 만든 뒤 그림판에서 음표·드럼·코드·기호를 넣으면 돼요.`;
    };
    const readSpec = () => {
      const k = KEY_SIGS[+$('.cp-key', body).value] || KEY_SIGS[0];
      const clef = ($('[data-v].on', seg) || {}).dataset?.v || 'treble';
      return {
        title: $('.cp-title', body).value.trim(), subtitle: $('.cp-sub', body).value.trim(),
        lyricist: $('.cp-lyr', body).value.trim(), composer: $('.cp-com', body).value.trim(), arranger: $('.cp-arr', body).value.trim(),
        bpm: Math.max(0, Math.min(300, +$('.cp-bpm', body).value || 0)) || null,
        clef, key: k[1], mode: k[2], sig: k[3], keyLabel: k[1] + (k[2] === 'minor' ? 'm' : ''), time: $('.cp-time', body).value,
        bars: Math.max(1, Math.min(400, Math.round(+$('.cp-bars', body).value || 16))), perLine: +$('.cp-per', body).value || 4,
        lyrics: $('.cp-lyrics', body).value
      };
    };
    body.addEventListener('input', info); body.addEventListener('change', info);
    let made = null;
    const m = modal({
      title: '새 악보 만들기', body, wide: true, className: 'compose-modal',
      actions: [
        { label: '취소', cls: 'ghost' },
        { label: '악보 만들기', cls: 'primary', icon: 'file-music', onClick: async (mel) => {
          const spec = readSpec();
          if (!spec.title) { toast('악보 제목을 적어 주세요', 'error'); $('.cp-title', body).focus(); return false; }
          const btn = $('.modal-foot .primary', mel); btn.disabled = true; btn.textContent = '만드는 중…';
          try {
            made = await createScore(spec);
            localStorage.setItem('composeLast', JSON.stringify({ clef: spec.clef, time: spec.time, bars: spec.bars, perLine: spec.perLine, bpm: spec.bpm || '', arranger: spec.arranger }));
            return true;
          } catch (e) { console.error(e); toast('악보를 만들지 못했어요: ' + e.message, 'error'); btn.disabled = false; btn.textContent = '악보 만들기'; return false; }
        } }
      ],
      onClose: () => res(made)
    });
    info();
    setTimeout(() => $('.cp-title', body).focus(), 50);
  });
}

export async function createScore(spec) {
  if (!window.fabric) throw new Error('그림 도구를 불러오지 못했어요');
  try { await Promise.all([document.fonts.load(`800 54px "Pretendard Variable"`), document.fonts.load(`500 25px "Pretendard Variable"`)]); } catch {}
  const plan = layout(spec);
  const lines = spec.lyrics.split(/\r?\n/);
  const pages = [], annoPages = {};
  let thumb = null;
  for (let i = 0; i < plan.length; i++) {
    const r = await renderPage(spec, plan[i], i, plan.length);
    const id = await addFile(r.blob);
    pages.push({ id, w: PW, h: PH, mime: 'image/png', staves: r.staves });
    const lo = lyricObjs(lines, r.lyricSlots);
    if (lo.length) annoPages[id] = lo;
    if (!thumb) thumb = r.blob;
  }
  const thumbId = await addFile(await makeThumb(thumb));
  const credit = [spec.composer && `작곡 ${spec.composer}`, spec.arranger && `편곡 ${spec.arranger}`].filter(Boolean).join(' · ');
  const song = {
    title: spec.title, artist: credit || spec.lyricist || '', key: spec.key, mode: spec.mode, bpm: spec.bpm, tempo: tempoFromBpm(spec.bpm),
    themes: [], folders: [], lyrics: lines.map(l => l.replace(/\s*\/\s*/g, ' ').trim()).filter(Boolean).join('\n'), songForm: '', youtube: '',
    pages, thumbId, composed: { ...spec, lyrics: undefined }, createdAt: Date.now()
  };
  await saveSong(song);
  const saved = song;
  if (saved && Object.keys(annoPages).length) await saveAnnoContent({ songId: saved.id, name: '기본' }, { pages: annoPages });
  toast(`"${spec.title}" 악보를 만들었어요 — 이제 음표를 넣어 보세요`, 'ok');
  return saved;
}
