// 음표·쉼표·임시표 모양 만들기(fabric 도형). 음표 머리(또는 기호 가운데)가 (0,0)
// g = 오선 줄 간격
export const NOTE_TYPES = [
  ['w', '온음표'], ['h', '2분음표'], ['q', '4분음표'], ['e', '8분음표'], ['s', '16분음표'],
  ['hd', '점2분음표'], ['qd', '점4분음표'], ['ed', '점8분음표'], ['ee', '8분음표 2개(묶음)'], ['ssss', '16분음표 4개(묶음)'],
  ['rw', '온쉼표'], ['rh', '2분쉼표'], ['rq', '4분쉼표'], ['re', '8분쉼표'], ['rs', '16분쉼표'],
  ['sharp', '올림표 ♯'], ['flat', '내림표 ♭'], ['nat', '제자리표 ♮'], ['dot', '점'], ['tie', '붙임줄'], ['bar', '마디선(마디 나누기)'], ['fermata', '늘임표'],
  ['gclef', '높은음자리표'], ['fclef', '낮은음자리표'], ['pclef', '드럼(타악기) 음자리표'], ['dbar', '겹세로줄'], ['fbar', '끝세로줄'], ['rpts', '도돌이표 시작'], ['rpte', '도돌이표 끝']
];
export const NOTE_GROUPS = [
  ['음표', ['w', 'h', 'q', 'e', 's', 'hd', 'qd', 'ed', 'ee', 'ssss']],
  ['쉼표', ['rw', 'rh', 'rq', 're', 'rs']],
  ['음자리·마디', ['gclef', 'fclef', 'pclef', 'bar', 'dbar', 'fbar', 'rpts', 'rpte']],
  ['기호', ['sharp', 'flat', 'nat', 'dot', 'tie', 'fermata']]
];
// 한 박 안의 묶음 리듬(8분·16분 조합). 'ed' = 점8분, 're'·'rs' = 쉼표
export const FIGS = {
  ee: ['8분음표 2개', ['e', 'e']], eds: ['점8분 + 16분', ['ed', 's']], sed: ['16분 + 점8분', ['s', 'ed']],
  ess: ['8분 + 16분 2개', ['e', 's', 's']], sse: ['16분 2개 + 8분', ['s', 's', 'e']], ses: ['16분 + 8분 + 16분 (당김)', ['s', 'e', 's']],
  ssss: ['16분음표 4개', ['s', 's', 's', 's']], eeee: ['8분음표 4개 (2박)', ['e', 'e', 'e', 'e']],
  trip: ['8분 셋잇단음표', ['e', 'e', 'e'], 3], strip: ['16분 셋잇단음표', ['s', 's', 's'], 3],
  rsss: ['16분쉼표 + 16분 3개', ['rs', 's', 's', 's']], rss: ['8분쉼표 + 16분 2개', ['re', 's', 's']],
  re_e: ['8분쉼표 + 8분', ['re', 'e']], e_re: ['8분 + 8분쉼표', ['e', 're']]
};
export const FIG_ORDER = ['ee', 'eds', 'sed', 'ess', 'sse', 'ses', 'ssss', 'eeee', 'trip', 'strip', 're_e', 'e_re', 'rss', 'rsss'];
export const isFig = t => !!FIGS[t];
export const isRest = t => t[0] === 'r' && !FIGS[t];
export const hasStem = t => ['h', 'q', 'e', 's', 'hd', 'qd', 'ed'].includes(t) || !!FIGS[t];

// 드럼 악보 파트: [이름, 줄 위치(맨 윗줄=0, 반 칸 단위로 아래로 +), 머리 모양, 기둥 아래로?, 짧은 이름]
export const DRUMS = [
  ['crash', '크래쉬', -2, 'x', false, 'Crash'], ['ride', '라이드', 0, 'x', false, 'Ride'], ['hh', '하이햇', -1, 'x', false, 'H.H'],
  ['ohh', '오픈 하이햇', -1, 'x', false, 'Open'], ['t1', '하이 탐', 1, 'n', false, 'Tom1'], ['t2', '미드 탐', 2, 'n', false, 'Tom2'],
  ['sn', '스네어', 3, 'n', false, 'Snare'], ['xs', '크로스 스틱', 3, 'xo', false, 'X-stick'], ['ft', '플로어 탐', 5, 'n', false, 'F.Tom'],
  ['bd', '킥(베이스드럼)', 7, 'n', true, 'Kick'], ['hp', '하이햇 페달', 9, 'x', true, 'H.H발']
];
export const DRUM_RHYTHMS = ['q', 'e', 's', 'h', 'qd', 'ed', 'ee', 'ssss', 'eds', 'sed', 'ess', 'sse', 'ses', 'trip', 're_e', 'rss'];
export const DRUM_MARKS = ['rq', 're', 'rs', 'accent'];

// 묶음 리듬 안 음표 자리(머리 x 좌표, 줄 간격 단위)
export function figLayout(type) {
  const seq = FIGS[type] ? FIGS[type][1] : [];
  let x = 0; const out = [];
  seq.forEach((d, i) => { out.push({ i, d, x, rest: d[0] === 'r' }); x += d === 'ed' ? 2.3 : 1.9; });
  return out;
}

export function buildNote(type, g, { color = '#111', down = false, head: headShape = 'n', ys = null } = {}) {
  const F = window.fabric;
  const out = [];
  const st = (w) => ({ stroke: color, strokeWidth: w * g, fill: '', strokeLineCap: 'round', strokeLineJoin: 'round', selectable: false });
  const line = (x1, y1, x2, y2, w = 0.12) => out.push(new F.Line([x1 * g, y1 * g, x2 * g, y2 * g], st(w)));
  const path = (d, w = 0.14, fill = '') => out.push(new F.Path(d.replace(/(-?\d*\.?\d+)/g, n => String(+n * g)), { ...st(w), fill: fill || '' }));
  const head = (x, y, kind) => {
    if (!kind && headShape !== 'n') {                  // 드럼: ✕ 머리 (xo = 동그라미 친 ✕)
      const a = 0.46;
      out.push(new F.Line([(x - a) * g, (y - a) * g, (x + a) * g, (y + a) * g], st(0.16)), new F.Line([(x - a) * g, (y + a) * g, (x + a) * g, (y - a) * g], st(0.16)));
      if (headShape === 'xo') out.push(new F.Circle({ left: x * g, top: y * g, radius: 0.72 * g, originX: 'center', originY: 'center', fill: '', stroke: color, strokeWidth: 0.12 * g, selectable: false }));
      return;
    }
    if (kind === 'whole') out.push(new F.Ellipse({ left: x * g, top: y * g, rx: 0.66 * g, ry: 0.4 * g, originX: 'center', originY: 'center', fill: '', stroke: color, strokeWidth: 0.26 * g, selectable: false }));
    else if (kind === 'open') out.push(new F.Ellipse({ left: x * g, top: y * g, rx: 0.52 * g, ry: 0.33 * g, angle: -22, originX: 'center', originY: 'center', fill: '', stroke: color, strokeWidth: 0.19 * g, selectable: false }));
    else out.push(new F.Ellipse({ left: x * g, top: y * g, rx: 0.62 * g, ry: 0.42 * g, angle: -22, originX: 'center', originY: 'center', fill: color, stroke: color, strokeWidth: 0.02 * g, selectable: false }));
  };
  const dot = (x, y) => out.push(new F.Circle({ left: x * g, top: y * g, radius: 0.16 * g, originX: 'center', originY: 'center', fill: color, selectable: false }));
  const sx = (down ? -1 : 1) * (headShape === 'n' ? 0.57 : 0.46), sy = down ? 1 : -1;          // 기둥 쪽·방향
  const stem = (x = 0) => line(x + sx, 0.1 * sy, x + sx, 3.4 * sy, 0.12);
  const flag = (x = 0, k = 0) => {
    const tx = x + sx, ty = (3.4 - k * 0.75) * sy;
    path(`M ${tx} ${ty} C ${tx + 0.1} ${ty - 1.0 * sy} ${tx + 1.15} ${ty - 1.25 * sy} ${tx + 0.75} ${ty - 2.45 * sy}`, 0.2);
  };
  const beam = (x1, x2, k = 0) => {
    const y = (3.4 - k * 0.7) * sy, h = 0.42 * sy;
    out.push(new F.Polygon([{ x: (x1 + sx) * g, y: y * g }, { x: (x2 + sx) * g, y: y * g }, { x: (x2 + sx) * g, y: (y - h) * g }, { x: (x1 + sx) * g, y: (y - h) * g }], { fill: color, stroke: color, strokeWidth: 0.02 * g, selectable: false }));
  };
  if (FIGS[type]) {                                   // 묶음 리듬 그리기
    const [, seq, tup] = FIGS[type];
    const xs = []; let x = 0;
    seq.forEach(d => { xs.push(x); x += d === 'ed' ? 2.3 : 1.9; });
    const notes = seq.map((d, i) => ({ d, x: xs[i], y: (ys && +ys[i]) || 0 })).filter(n => n.d[0] !== 'r');
    const hy = notes.map(n => n.y), by = down ? Math.max(0, ...hy) + 3.4 : Math.min(0, ...hy) - 3.4;   // 빔 높이(가장 바깥 음표 기준)
    seq.forEach((d, i) => {
      if (d[0] === 'r') {                               // 쉼표는 자기 자리에
        const objs = buildNote(d, g, { color });
        objs.forEach(o => o.set({ left: o.left + xs[i] * g }));
        out.push(...objs);
      }
    });
    const fbeam = (x1, x2, k = 0) => {
      const y = by - k * 0.7 * sy, h = 0.42 * sy;
      out.push(new F.Polygon([{ x: (x1 + sx) * g, y: y * g }, { x: (x2 + sx) * g, y: y * g }, { x: (x2 + sx) * g, y: (y - h) * g }, { x: (x1 + sx) * g, y: (y - h) * g }], { fill: color, stroke: color, strokeWidth: 0.02 * g, selectable: false }));
    };
    notes.forEach(n => {
      head(n.x, n.y);
      line(n.x + sx, n.y + 0.1 * sy, n.x + sx, notes.length > 1 ? by : n.y + 3.4 * sy, 0.12);
      if (n.d === 'ed') dot(n.x + 1.05, n.y - 0.3);
    });
    if (notes.length === 1) {
      const n = notes[0], fl = k => { const tx = n.x + sx, ty = n.y + (3.4 - k * 0.75) * sy; path(`M ${tx} ${ty} C ${tx + 0.1} ${ty - 1.0 * sy} ${tx + 1.15} ${ty - 1.25 * sy} ${tx + 0.75} ${ty - 2.45 * sy}`, 0.2); };
      fl(0); if (n.d === 's') fl(1);
    }
    else if (notes.length > 1) {
      const beam = fbeam;
      beam(notes[0].x, notes[notes.length - 1].x, 0);
      notes.forEach((n, k) => {
        if (n.d !== 's') return;
        const nx = notes[k + 1], pv = notes[k - 1];
        if (nx && nx.d === 's') beam(n.x, nx.x, 1);
        else if (!(pv && pv.d === 's')) {               // 혼자인 16분: 짧은 꺾인 빔
          if (!nx) beam(n.x - 0.9, n.x, 1); else beam(n.x, n.x + 0.9, 1);
        }
      });
    }
    if (tup) {
      const mid = (notes[0].x + notes[notes.length - 1].x) / 2 + sx;
      out.push(new F.Text(String(tup), { left: mid * g, top: (by + (down ? 1.1 : -1.1)) * g, originX: 'center', originY: 'center', fontSize: 1.25 * g, fontStyle: 'italic', fontWeight: '700', fontFamily: 'Georgia, serif', fill: color, selectable: false }));
    }
    return out;
  }
  switch (type) {
    case 'w': head(0, 0, 'whole'); break;
    case 'h': case 'hd': head(0, 0, 'open'); stem(); if (type === 'hd') dot(1.05, -0.3); break;
    case 'q': case 'qd': head(0, 0); stem(); if (type === 'qd') dot(1.05, -0.3); break;
    case 'e': case 'ed': head(0, 0); stem(); flag(); if (type === 'ed') dot(1.05, -0.3); break;
    case 's': head(0, 0); stem(); flag(0, 0); flag(0, 1); break;
    case 'rw': out.push(new F.Rect({ left: -0.6 * g, top: 0, width: 1.2 * g, height: 0.5 * g, fill: color, selectable: false })); line(-0.95, 0, 0.95, 0, 0.1); break;
    case 'rh': out.push(new F.Rect({ left: -0.6 * g, top: -0.5 * g, width: 1.2 * g, height: 0.5 * g, fill: color, selectable: false })); line(-0.95, 0, 0.95, 0, 0.1); break;
    case 'rq': path('M -0.25 -1.55 L 0.38 -0.85 L -0.15 -0.25 L 0.38 0.38 C -0.3 0.05 -0.38 0.75 0.12 1.2', 0.24); break;
    case 're': dot(-0.32, -0.55); path('M -0.32 -0.5 Q 0.05 -0.2 0.42 -0.72 L -0.05 1.0', 0.16); break;
    case 'rs': dot(-0.25, -0.55); dot(-0.45, 0.35); path('M -0.25 -0.5 Q 0.12 -0.2 0.5 -0.72 L -0.2 1.9', 0.16); path('M -0.45 0.4 Q -0.05 0.7 0.3 0.18', 0.16); break;
    case 'sharp': line(-0.22, -1.15, -0.22, 1.25, 0.1); line(0.22, -1.25, 0.22, 1.15, 0.1); line(-0.5, -0.25, 0.5, -0.5, 0.24); line(-0.5, 0.5, 0.5, 0.25, 0.24); break;
    case 'flat': line(-0.3, -1.8, -0.3, 0.5, 0.12); path('M -0.3 0.5 C 0.75 -0.05 0.45 -0.75 -0.3 -0.1', 0.16); break;
    case 'nat': line(-0.25, -1.15, -0.25, 0.45, 0.1); line(0.25, -0.45, 0.25, 1.15, 0.1); line(-0.25, -0.2, 0.25, -0.4, 0.22); line(-0.25, 0.4, 0.25, 0.2, 0.22); break;
    case 'dot': dot(0, 0); break;
    case 'tie': path('M 0 0 Q 1.2 0.95 2.4 0', 0.16); break;
    case 'bar': line(0, -2, 0, 2, 0.14); break;
    case 'accent': path('M -0.75 -0.4 L 0.75 0 L -0.75 0.4', 0.17); break;
    case 'gclef':                                     // 오선 가운데 줄 = 0
      path('M 1.42 1.32 C 1.0 1.42 0.82 0.85 1.2 0.6 C 1.85 0.25 2.42 1.05 2.0 1.72 C 1.55 2.42 0.3 2.25 0.22 1.2 C 0.15 0.1 1.35 -0.45 1.72 -1.45 C 2.0 -2.25 1.88 -3.45 1.45 -3.5 C 1.02 -3.55 0.86 -2.4 1.06 -1.4 L 1.7 3.05 C 1.8 3.75 1.05 3.95 0.75 3.5', 0.24);
      out.push(new F.Circle({ left: 0.9 * g, top: 3.35 * g, radius: 0.3 * g, originX: 'center', originY: 'center', fill: color, selectable: false })); break;
    case 'fclef':
      path('M 0.3 -0.85 C 0.25 -1.7 1.1 -2.1 1.75 -1.65 C 2.45 -1.15 2.1 0.5 0.25 1.55', 0.26);
      [[0.45, -0.9, 0.34], [2.55, -1.5, 0.17], [2.55, -0.5, 0.17]].forEach(([cx, cy, r]) => out.push(new F.Circle({ left: cx * g, top: cy * g, radius: r * g, originX: 'center', originY: 'center', fill: color, selectable: false })));
      break;
    case 'pclef': case 'fbar': case 'rpts': case 'rpte': {
      const R = (x, w, y1 = -2, y2 = 2) => out.push(new F.Rect({ left: x * g, top: y1 * g, width: w * g, height: (y2 - y1) * g, fill: color, selectable: false }));
      const D = (x, y) => out.push(new F.Circle({ left: x * g, top: y * g, radius: 0.22 * g, originX: 'center', originY: 'center', fill: color, selectable: false }));
      if (type === 'pclef') { R(-0.5, 0.32, -1, 1); R(0.15, 0.32, -1, 1); }
      if (type === 'fbar') { line(-0.55, -2, -0.55, 2, 0.12); R(-0.1, 0.48); }
      if (type === 'rpts') { R(-0.6, 0.48); line(0.25, -2, 0.25, 2, 0.12); D(0.8, -0.5); D(0.8, 0.5); }
      if (type === 'rpte') { R(0.12, 0.48); line(-0.25, -2, -0.25, 2, 0.12); D(-0.8, -0.5); D(-0.8, 0.5); }
      break;
    }
    case 'dbar': line(-0.3, -2, -0.3, 2, 0.12); line(0.3, -2, 0.3, 2, 0.12); break;
    case 'fermata': path('M -0.9 0.3 C -0.8 -0.9 0.8 -0.9 0.9 0.3', 0.18); dot(0, 0.05); break;
  }
  return out;
}

// 아이콘용 SVG(팔레트 버튼)
export function noteIconSVG(type) {
  const F = window.fabric;
  const g = 10, objs = buildNote(type, g, { color: '#123456', down: false });
  const grp = new F.Group(objs);
  const pad = 3, w = grp.width + pad * 2, h = grp.height + pad * 2;
  const svg = grp.toSVG().replace(/rgb\(18,52,86\)|#123456/gi, 'currentColor');
  return `<svg viewBox="${(grp.left - pad).toFixed(1)} ${(grp.top - pad).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" aria-hidden="true">${svg}</svg>`;
}
