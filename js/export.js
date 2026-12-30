// 고해상도 인쇄용 내보내기 (PDF / PNG 묶음)
// - 연주 순서 번호, 한 페이지에 여러 곡 자동 배치(곡 수 또는 전체 페이지 수 선택)
// - PDF: 원본 악보 사진을 다시 압축하지 않고 넣고, 주석은 300dpi로 새로 그려 위에 겹침
import { $, $$, h, esc, toast, modal, keyName, fmtDate, canvasToBlob, download, safeName } from './util.js';
import { pageObjects, loadPageImage, renderAnnoLayer, renderComposite } from './render.js';
import { songFormInfo, songFormOf, sfBandText, bandOnTop } from './compose.js';
import { resolveItems, flatPages, pageNo } from './viewer.js';
import { cropCanvas } from './mix.js';
import { getLayers, viewLabel } from './parts.js';

const PAPERS = { B4: [257, 364], A4: [210, 297], A3: [297, 420] };
const DPI = 300;
const mm2px = mm => Math.round(mm / 25.4 * DPI);
const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const GAP = 5; // 악보 사이 간격(mm)
const DEFAULT = { layered: true, fmt: 'pdf', paper: 'B4', orient: 'auto', margin: 10, mode: 'per', per: 1, pages: 1, anno: true, number: true, header: true, cover: false };

/* ---------- 배치 계산 ---------- */
function tilesOf(items) {
  const tiles = [];
  // 곡 믹스로 잘라 낸 부분은 그 부분 크기로
  flatPages(items).forEach(pg => tiles.push({ ...pg, w: (pg.p.w || 1000) * (pg.crop ? pg.crop.w : 1), h: (pg.p.h || 1400) * (pg.crop ? pg.crop.h : 1) }));
  return tiles;
}
const capHeight = (n, opt) => (!opt.number && !opt.header) ? 0 : n <= 1 ? 9 : n <= 2 ? 8 : n <= 4 ? 7 : 6;

// 칸 나누기(가로 c칸 × 세로 r줄) 중에서 악보가 가장 크게 보이는 배치를 고름
function bestGrid(tiles, pw, ph, opt) {
  const n = tiles.length;
  const W = pw - 2 * opt.margin, H = ph - 2 * opt.margin;
  const cap = capHeight(n, opt);
  let best = null;
  for (let c = 1; c <= n; c++) {
    const r = Math.ceil(n / c);
    const cw = (W - (c - 1) * GAP) / c, chAll = (H - (r - 1) * GAP) / r, ch = chAll - cap;
    if (cw <= 10 || ch <= 10) continue;
    let score = 0;
    tiles.forEach(t => { const s = Math.min(cw / t.w, ch / t.h); score += s * s * t.w * t.h; });
    if (!best || score > best.score) best = { c, r, cw, ch, chAll, cap, score, pw, ph };
  }
  return best;
}

export function planSheets(items, opt) {
  const tiles = tilesOf(items);
  const n = opt.mode === 'fit' ? Math.max(1, Math.ceil(tiles.length / Math.max(1, opt.pages))) : Math.max(1, opt.per);
  const sheets = [];
  for (let i = 0; i < tiles.length; i += n) {
    const group = tiles.slice(i, i + n);
    let [pw, ph] = PAPERS[opt.paper];
    let g;
    if (opt.orient === 'auto') {
      const a = bestGrid(group, pw, ph, opt), b = bestGrid(group, ph, pw, opt);
      g = (!b || (a && a.score >= b.score * 1.02)) ? a : b; // 비슷하면 세로를 우선
    } else {
      if (opt.orient === 'landscape') [pw, ph] = [ph, pw];
      g = bestGrid(group, pw, ph, opt);
    }
    const cells = group.map((t, k) => {
      const col = k % g.c, row = Math.floor(k / g.c);
      const x = opt.margin + col * (g.cw + GAP), y = opt.margin + row * (g.chAll + GAP);
      const s = Math.min(g.cw / t.w, g.ch / t.h);
      const dw = t.w * s, dh = t.h * s;
      return { ...t, x, y, cw: g.cw, cap: g.cap, ix: x + (g.cw - dw) / 2, iy: y + g.cap, dw, dh, dpi: Math.round(t.w / (dw / 25.4)) };
    });
    sheets.push({ pw: g.pw, ph: g.ph, cells, per: n });
  }
  return sheets;
}

/* ---------- 대화상자 ---------- */
export async function exportDialog(conti) {
  const items = await resolveItems(conti);
  if (!items.length) return toast('내보낼 곡이 없어요');
  const saved = JSON.parse(localStorage.getItem('exportOpt2') || 'null');
  const opt = { ...DEFAULT, ...(saved || {}) };
  const nTiles = tilesOf(items).length;
  const body = h(`<div class="export-form">
    <div class="field"><span>배치</span>
      <div class="seg" data-o="mode"><button data-v="per">한 페이지에 곡 수 정하기</button><button data-v="fit">전체 페이지 수 정하기</button></div>
      <div class="chips mode-per" style="margin-top:8px">${[1, 2, 3, 4, 5, 6].map(n => `<button class="chip" data-per="${n}">${n}곡</button>`).join('')}</div>
      <div class="chips mode-fit" style="margin-top:8px">${[1, 2, 3, 4].map(n => `<button class="chip" data-pages="${n}">${n}페이지에 모두</button>`).join('')}</div>
      ${nTiles !== items.length ? `<small class="muted">※ 악보가 여러 장인 곡은 장 수만큼 자리를 차지해요 (${items.length}곡 · 악보 ${nTiles}장)</small>` : ''}
    </div>
    <div class="layout-preview"></div>
    <div class="field"><span>용지</span><div class="seg" data-o="paper"><button data-v="B4">B4</button><button data-v="A4">A4</button><button data-v="A3">A3</button></div></div>
    <div class="field"><span>방향</span><div class="seg" data-o="orient"><button data-v="auto">자동</button><button data-v="portrait">세로</button><button data-v="landscape">가로</button></div></div>
    <div class="field"><span>여백</span><div class="seg" data-o="margin"><button data-v="5">좁게</button><button data-v="10">보통</button><button data-v="15">넓게</button></div></div>
    <div class="field"><span>형식</span><div class="seg" data-o="fmt"><button data-v="pdf">PDF (인쇄 추천)</button><button data-v="png">PNG 이미지(ZIP)</button></div></div>
    <div class="checks">
      <label><input type="checkbox" data-c="number"> 연주 순서 번호 붙이기</label>
      <label><input type="checkbox" data-c="header"> 곡 정보(제목·키·송폼) 함께 넣기</label>
      <label><input type="checkbox" data-c="anno"> 주석(필기·메모) 포함</label>
      <label><input type="checkbox" data-c="layered"> 보기 설정대로 주석 겹쳐 인쇄 <small class="muted">(지금: ${viewLabel()} — 프리젠테이션의 '보기' 버튼에서 바꿔요)</small></label>
      <label><input type="checkbox" data-c="cover"> 첫 장에 콘티 순서표 넣기</label>
    </div>
    <div class="dpi-check"></div>
  </div>`);
  const paint = () => {
    $$('.seg[data-o]', body).forEach(s => $$('button', s).forEach(b => b.classList.toggle('on', String(opt[s.dataset.o]) === b.dataset.v)));
    $$('[data-per]', body).forEach(b => b.classList.toggle('on', +b.dataset.per === opt.per));
    $$('[data-pages]', body).forEach(b => b.classList.toggle('on', +b.dataset.pages === opt.pages));
    $('.mode-per', body).hidden = opt.mode !== 'per';
    $('.mode-fit', body).hidden = opt.mode !== 'fit';
    $$('[data-c]', body).forEach(c => c.checked = !!opt[c.dataset.c]);
    const sheets = planSheets(items, opt);
    preview(sheets, opt, $('.layout-preview', body));
    dpiCheck(sheets, $('.dpi-check', body));
  };
  body.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.per) opt.per = +b.dataset.per;
    else if (b.dataset.pages) opt.pages = +b.dataset.pages;
    else if (b.parentElement.dataset.o) { const k = b.parentElement.dataset.o; opt[k] = k === 'margin' ? +b.dataset.v : b.dataset.v; }
    else return;
    paint();
  });
  body.addEventListener('change', e => { if (e.target.dataset.c) { opt[e.target.dataset.c] = e.target.checked; paint(); } });
  paint();
  modal({
    title: '인쇄용 내보내기', body, wide: true, actions: [
      { label: '취소', cls: 'ghost' },
      { label: '만들기', cls: 'primary', icon: 'download', onClick: async () => {
        localStorage.setItem('exportOpt2', JSON.stringify(opt));
        await runExport(conti, items, opt);
      } }
    ]
  });
}

function preview(sheets, opt, el) {
  const total = sheets.length + (opt.cover ? 1 : 0);
  const show = sheets.slice(0, 8);
  el.innerHTML = `<div class="lp-sum"><b>${opt.paper} · 총 ${total}페이지</b>${opt.cover ? ' (순서표 1장 포함)' : ''} <span class="muted">— 미리보기</span></div>
    <div class="lp-sheets">${show.map((sh, i) => {
      const sc = 96 / Math.max(sh.pw, sh.ph);
      return `<div class="lp-sheet" style="width:${sh.pw * sc}px;height:${sh.ph * sc}px">${sh.cells.map(c =>
        `<div class="lp-cell" style="left:${c.ix / sh.pw * 100}%;top:${c.iy / sh.ph * 100}%;width:${c.dw / sh.pw * 100}%;height:${c.dh / sh.ph * 100}%"><span>${pageNo(c)}${!c.mx && c.pi ? `<small>·${c.pi + 1}쪽</small>` : ''}</span></div>`).join('')}<i>${i + 1 + (opt.cover ? 1 : 0)}</i></div>`;
    }).join('')}${sheets.length > show.length ? `<div class="lp-more">+${sheets.length - show.length}</div>` : ''}</div>`;
}

function dpiCheck(sheets, el) {
  const low = [];
  sheets.forEach(sh => sh.cells.forEach(c => { if (c.dpi < 150) low.push(`${c.idx + 1}. ${c.it.song.title}${c.it.song.pages.length > 1 ? ` ${c.pi + 1}쪽` : ''} (약 ${c.dpi}dpi)`); }));
  el.innerHTML = low.length
    ? `<div class="warn"><b>⚠ 원본 사진 해상도가 낮은 악보가 있어요</b><br>${low.map(esc).join(', ')}<br><small>번호·글자·주석은 선명하지만, 사진 자체가 작아 악보가 흐릴 수 있어요. 한 페이지에 넣는 곡 수를 늘리면(악보가 작아지면) 더 선명해져요.</small></div>`
    : `<div class="ok-note">✓ 모든 악보가 이 배치로 선명하게 인쇄돼요(150dpi 이상). 번호·글자·주석은 300dpi로 그려져요.</div>`;
}

/* ---------- 그리기 도우미 ---------- */
const songKey = (it, song) => it.key ? keyName(it.key, song.mode) : keyName(song.key, song.mode);

// 악보 위 머리줄: ①번호 + 제목 + 키·BPM·송폼
function captionCanvas(c, opt) {
  const W = mm2px(c.cw), H = mm2px(c.cap);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const s = c.it.song;
  let x = 0;
  const mid = H * 0.48;
  if (opt.number) {
    const r = H * 0.42;
    ctx.fillStyle = '#4b45a6';
    ctx.beginPath(); ctx.arc(r, mid, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const no = pageNo(c);
    ctx.font = `800 ${r * (no.length >= 4 ? 0.72 : no.length >= 2 ? 1.0 : 1.25)}px ${FONT}`;
    ctx.fillText(no, r, mid + r * 0.06);
    x = r * 2 + H * 0.22;
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const title = c.mx ? s.title : s.title + (s.pages.length > 1 ? ` (${c.pi + 1}/${s.pages.length})` : '');
  const avail = W - x;
  let size = H * 0.5;
  ctx.font = `800 ${size}px ${FONT}`;
  let tw = ctx.measureText(title).width;
  const limit = opt.header ? avail * 0.62 : avail;
  while (tw > limit && size > H * 0.3) { size -= 2; ctx.font = `800 ${size}px ${FONT}`; tw = ctx.measureText(title).width; }
  ctx.fillStyle = '#1b1a2e'; ctx.fillText(title, x, mid, limit);
  if (opt.header) {
    const info = [`Key ${songKey(c.it, s)}`, s.bpm ? `${s.bpm} BPM` : '', c.mx ? songFormOf(s, c.it.part) : (c.it.flow || songFormOf(s))].filter(Boolean).join('  ·  ');
    let isz = H * 0.36;
    ctx.font = `600 ${isz}px ${FONT}`;
    const ix = x + Math.min(tw, limit) + H * 0.35, room = W - ix;
    while (ctx.measureText(info).width > room && isz > H * 0.22) { isz -= 2; ctx.font = `600 ${isz}px ${FONT}`; }
    ctx.fillStyle = '#5b55bd'; ctx.fillText(info, ix, mid + H * 0.02, Math.max(10, room));
  }
  ctx.fillStyle = '#d6d3e6'; ctx.fillRect(0, H - Math.max(2, H * 0.04), W, Math.max(2, H * 0.04));
  return cv;
}

function coverCanvas(conti, items, pw, ph) {
  const c = document.createElement('canvas');
  c.width = mm2px(pw); c.height = mm2px(ph);
  const ctx = c.getContext('2d');
  const u = mm2px(1);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  let y = 28 * u; const x = 22 * u, W = c.width - 44 * u;
  ctx.fillStyle = '#4b45a6'; ctx.fillRect(x, y - 10 * u, 18 * u, 1.6 * u);
  ctx.fillStyle = '#111827'; ctx.font = `800 ${11 * u}px ${FONT}`; ctx.textBaseline = 'top';
  wrap(ctx, conti.title || '찬양 콘티', x, y, W, 13 * u, 2); y += ctx._lines * 13 * u + 4 * u;
  ctx.fillStyle = '#4b5563'; ctx.font = `500 ${4.8 * u}px ${FONT}`;
  ctx.fillText([fmtDate(conti.date), conti.service, conti.leader ? '인도 ' + conti.leader : ''].filter(Boolean).join('   ·   '), x, y); y += 12 * u;
  if (conti.memo) { ctx.fillStyle = '#374151'; ctx.font = `400 ${4.2 * u}px ${FONT}`; wrap(ctx, conti.memo, x, y, W, 6.4 * u, 6); y += ctx._lines * 6.4 * u + 8 * u; }
  ctx.strokeStyle = '#d1d5db'; ctx.lineWidth = 0.4 * u; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + W, y); ctx.stroke(); y += 8 * u;
  items.forEach((it, i) => {
    const s = it.song;
    ctx.fillStyle = '#4b45a6'; ctx.beginPath(); ctx.arc(x + 4.5 * u, y + 3.2 * u, 4.5 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `800 ${5 * u}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), x + 4.5 * u, y + 0.6 * u); ctx.textAlign = 'left';
    ctx.fillStyle = '#111827'; ctx.font = `700 ${6 * u}px ${FONT}`; ctx.fillText(s.title, x + 16 * u, y, W - 70 * u);
    ctx.fillStyle = '#4b45a6'; ctx.font = `700 ${5.2 * u}px ${FONT}`; ctx.textAlign = 'right';
    ctx.fillText(songKey(it, s) + (s.bpm ? `  ·  ${s.bpm}` : ''), x + W, y + 0.6 * u);
    ctx.textAlign = 'left'; y += 8.5 * u;
    const sub = [it.flow || songFormOf(s), it.memo].filter(Boolean).join('   |   ');
    if (sub) { ctx.fillStyle = '#6b7280'; ctx.font = `400 ${4 * u}px ${FONT}`; ctx.fillText(sub, x + 16 * u, y, W - 16 * u); y += 7 * u; }
    y += 4 * u;
  });
  ctx.fillStyle = '#9ca3af'; ctx.font = `400 ${3.2 * u}px ${FONT}`; ctx.fillText('창녕중앙교회 셀라찬양단 콘티메이커', x, c.height - 16 * u);
  return c;
}
function wrap(ctx, text, x, y, w, lh, max) {
  const lines = [];
  String(text).split('\n').forEach(par => {
    let line = '';
    for (const ch of par) { if (ctx.measureText(line + ch).width > w && line) { lines.push(line); line = ch; } else line += ch; }
    lines.push(line);
  });
  const out = lines.slice(0, max);
  out.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  ctx._lines = out.length;
}

// 그림 비율을 지키며 칸(c.ix, c.iy, c.dw, c.dh) 안에 가운데로(믹스 제목 띠가 붙어 비율이 달라질 때)
function fitIn(cv, c) {
  const k = Math.min(c.dw / cv.width, c.dh / cv.height), w = cv.width * k, h = cv.height * k;
  return Math.abs(w - c.dw) < 0.01 && Math.abs(h - c.dh) < 0.01 ? { x: c.ix, y: c.iy, w: c.dw, h: c.dh } : { x: c.ix + (c.dw - w) / 2, y: c.iy, w, h };
}
/* ---------- 만들기 ---------- */
async function runExport(conti, items, opt) {
  const sheets = planSheets(items, opt);
  const total = sheets.reduce((n, s) => n + s.cells.length, 0) + (opt.cover ? 1 : 0);
  const prog = progressModal(total);
  try {
    await document.fonts.ready;
    const name = safeName(conti.title || items[0].song.title);
    let n = 0;
    if (opt.fmt === 'pdf') {
      const { jsPDF } = window.jspdf;
      let doc = null;
      const addPage = (pw, ph) => { const o = pw > ph ? 'l' : 'p'; if (!doc) doc = new jsPDF({ unit: 'mm', format: [pw, ph], orientation: o, compress: true }); else doc.addPage([pw, ph], o); };
      if (opt.cover) {
        const [pw, ph] = PAPERS[opt.paper];
        addPage(pw, ph);
        doc.addImage(coverCanvas(conti, items, pw, ph), 'PNG', 0, 0, pw, ph, undefined, 'FAST');
        prog(++n);
      }
      for (const sh of sheets) {
        addPage(sh.pw, sh.ph);
        for (const c of sh.cells) {
          const { blob, img } = await loadPageImage(c.p);
          const w = c.p.w || img.naturalWidth, hh = c.p.h || img.naturalHeight;
          const objs0 = opt.anno ? await pageObjects(c.it.song, c.it.annoId, c.pi, { layers: opt.layered ? getLayers() : null }) : [];
          const outside = o => o.sf || (o.top != null && (o.top < 0 || o.top > hh || o.left < 0 || o.left > w));   // 악보 밖에 넣은 주석
          const sfI = songFormInfo(c.it, c.it.song, await pageObjects(c.it.song, c.it.annoId, c.pi, {}), { mix: !!c.mx, pi: c.pi });
          if (c.crop || objs0.some(outside) || sfI.text || sfI.head) {
            // 송폼·곡 믹스(잘라 낸 부분)·악보 밖 주석은 합쳐서 한 장 그림으로(화면과 같은 송폼)
            const scale = Math.min(mm2px(c.dw) / (c.crop ? w * c.crop.w : w), Math.sqrt(16e6 / (w * hh)));
            let comp = await renderComposite(img, objs0, w, hh, scale, c.crop ? { plain: true } : { sf: sfI.text || sfI.head ? sfI : false });
            if (c.crop) comp = bandOnTop(cropCanvas(comp, c.crop), sfBandText(sfI), sfI.color);
            { const f = fitIn(comp, c); doc.addImage(comp.toDataURL('image/jpeg', 0.92), 'JPEG', f.x, f.y, f.w, f.h, undefined, 'FAST'); }
          } else {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          doc.addImage(bytes, blob.type === 'image/png' ? 'PNG' : 'JPEG', c.ix, c.iy, c.dw, c.dh, 'img_' + c.p.id, 'NONE');
          }
          if (opt.anno && !(c.crop || objs0.some(outside) || sfI.text || sfI.head)) {
            const objs = await pageObjects(c.it.song, c.it.annoId, c.pi, { layers: opt.layered ? getLayers() : null });
            if (objs.length) {
              const scale = Math.min(mm2px(c.dw) / w, Math.sqrt(16e6 / (w * hh)));
              doc.addImage(await renderAnnoLayer(objs, w, hh, scale), 'PNG', c.ix, c.iy, c.dw, c.dh, undefined, 'FAST');
            }
          }
          if (c.cap) doc.addImage(captionCanvas(c, opt), 'PNG', c.x, c.y, c.cw, c.cap, undefined, 'FAST');
          prog(++n);
          await new Promise(r => setTimeout(r, 0));
        }
      }
      download(doc.output('blob'), `${name}_${opt.paper}.pdf`);
    } else {
      const zip = new JSZip();
      if (opt.cover) {
        const [pw, ph] = PAPERS[opt.paper];
        zip.file('00_콘티순서.png', await canvasToBlob(coverCanvas(conti, items, pw, ph)));
        prog(++n);
      }
      let si = 0;
      for (const sh of sheets) {
        si++;
        const page = document.createElement('canvas');
        page.width = mm2px(sh.pw); page.height = mm2px(sh.ph);
        const ctx = page.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, page.width, page.height);
        for (const c of sh.cells) {
          const { img } = await loadPageImage(c.p);
          const w = c.p.w || img.naturalWidth, hh = c.p.h || img.naturalHeight;
          const objs = opt.anno ? await pageObjects(c.it.song, c.it.annoId, c.pi, { layers: opt.layered ? getLayers() : null }) : [];
          const sfI = songFormInfo(c.it, c.it.song, await pageObjects(c.it.song, c.it.annoId, c.pi, {}), { mix: !!c.mx, pi: c.pi });
          let comp = await renderComposite(img, objs, w, hh, mm2px(c.dw) / (c.crop ? w * c.crop.w : w), c.crop ? { plain: true } : { sf: sfI.text || sfI.head ? sfI : false });
          if (c.crop) comp = bandOnTop(cropCanvas(comp, c.crop), sfBandText(sfI), sfI.color);
          { const f = fitIn(comp, c); ctx.drawImage(comp, mm2px(f.x), mm2px(f.y), mm2px(f.w), mm2px(f.h)); }
          if (c.cap) ctx.drawImage(captionCanvas(c, opt), mm2px(c.x), mm2px(c.y));
          prog(++n);
        }
        const label = [...new Set(sh.cells.map(c => c.idx + 1))].join('-');
        zip.file(`${String(si).padStart(2, '0')}쪽_${label}번.png`, await canvasToBlob(page));
      }
      download(await zip.generateAsync({ type: 'blob' }), `${name}_${opt.paper}_300dpi.zip`);
    }
    toast('파일을 만들었어요. 내려받기 폴더를 확인하세요', 'ok');
  } catch (e) {
    console.error(e);
    toast('내보내기 실패: ' + e.message, 'error');
  } finally { prog(null); }
}

function progressModal(total) {
  const el = h(`<div class="modal-back"><div class="modal small"><div class="modal-body center"><span class="spinner big"></span><p class="pm">고해상도로 만드는 중… <b>0</b> / ${total}</p><div class="bar"><i></i></div></div></div></div>`);
  $('#modalRoot').appendChild(el);
  return n => { if (n === null) return el.remove(); $('b', el).textContent = n; $('.bar i', el).style.width = (n / total * 100) + '%'; };
}
