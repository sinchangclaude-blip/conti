// B4 등 고해상도 인쇄용 내보내기 (PDF / PNG 묶음)
// - PDF: 원본 악보 사진을 다시 압축하지 않고 그대로 넣고, 주석은 300dpi로 새로 그려 위에 겹침 → 흐려지지 않음
// - PNG: 용지 크기 300dpi 이미지로 합성
import { $, $$, h, esc, toast, modal, keyName, fmtDate, canvasToBlob, download, safeName } from './util.js';
import { pageObjects, loadPageImage, renderAnnoLayer, renderComposite } from './render.js';
import { resolveItems } from './viewer.js';

const PAPERS = { B4: [257, 364], A4: [210, 297], A3: [297, 420] };
const DPI = 300;
const mm2px = mm => Math.round(mm / 25.4 * DPI);
const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

export async function exportDialog(conti, { single = false } = {}) {
  const items = await resolveItems(conti);
  if (!items.length) return toast('내보낼 곡이 없어요');
  const opt = JSON.parse(localStorage.getItem('exportOpt') || 'null') || { fmt: 'pdf', paper: 'B4', orient: 'portrait', margin: 10, anno: true, cover: true, header: true };
  const body = h(`<div class="export-form">
    <div class="field"><span>형식</span><div class="seg" data-o="fmt"><button data-v="pdf">PDF (인쇄 추천)</button><button data-v="png">PNG 이미지(ZIP)</button></div></div>
    <div class="field"><span>용지</span><div class="seg" data-o="paper"><button data-v="B4">B4</button><button data-v="A4">A4</button><button data-v="A3">A3</button></div></div>
    <div class="field"><span>방향</span><div class="seg" data-o="orient"><button data-v="portrait">세로</button><button data-v="landscape">가로</button></div></div>
    <div class="field"><span>여백</span><div class="seg" data-o="margin"><button data-v="5">좁게 5mm</button><button data-v="10">보통 10mm</button><button data-v="15">넓게 15mm</button></div></div>
    <div class="checks">
      <label><input type="checkbox" data-c="anno"> 주석(필기·메모) 포함</label>
      <label><input type="checkbox" data-c="header"> 위쪽에 곡 정보(순서·키·진행) 넣기</label>
      ${single ? '' : '<label><input type="checkbox" data-c="cover"> 첫 장에 콘티 순서표 넣기</label>'}
    </div>
    <div class="dpi-check"></div>
  </div>`);
  const paint = () => {
    $$('.seg[data-o]', body).forEach(s => $$('button', s).forEach(b => b.classList.toggle('on', String(opt[s.dataset.o]) === b.dataset.v)));
    $$('[data-c]', body).forEach(c => c.checked = !!opt[c.dataset.c]);
    dpiCheck(items, opt, $('.dpi-check', body));
  };
  body.addEventListener('click', e => {
    const b = e.target.closest('.seg[data-o] button'); if (!b) return;
    const k = b.parentElement.dataset.o; opt[k] = k === 'margin' ? +b.dataset.v : b.dataset.v; paint();
  });
  body.addEventListener('change', e => { if (e.target.dataset.c) { opt[e.target.dataset.c] = e.target.checked; } });
  paint();
  modal({
    title: '인쇄용 내보내기', body, actions: [
      { label: '취소', cls: 'ghost' },
      { label: '만들기', cls: 'primary', icon: 'download', onClick: async () => {
        localStorage.setItem('exportOpt', JSON.stringify(opt));
        await runExport(conti, items, { ...opt, cover: !single && opt.cover });
      } }
    ]
  });
}

function layout(opt, w, hh) {
  let [pw, ph] = PAPERS[opt.paper];
  if (opt.orient === 'landscape') [pw, ph] = [ph, pw];
  const m = opt.margin, head = opt.header ? 9 : 0;
  const aw = pw - 2 * m, ah = ph - 2 * m - head;
  const s = Math.min(aw / w, ah / hh); // mm per px
  const dw = w * s, dh = hh * s;
  return { pw, ph, m, head, x: m + (aw - dw) / 2, y: m + head, dw, dh, dpi: Math.round(w / (dw / 25.4)) };
}

function dpiCheck(items, opt, el) {
  const low = [];
  items.forEach(it => it.song.pages.forEach((p, i) => {
    if (!p.w) return;
    const L = layout(opt, p.w, p.h);
    if (L.dpi < 150) low.push(`${it.song.title}${it.song.pages.length > 1 ? ` ${i + 1}쪽` : ''} (약 ${L.dpi}dpi)`);
  }));
  el.innerHTML = low.length
    ? `<div class="warn"><b>⚠ 원본 사진 해상도가 낮은 악보가 있어요</b><br>${low.map(esc).join(', ')}<br><small>주석은 선명하게 나오지만, 사진 자체가 작아서 악보 글씨가 흐릴 수 있어요. 스캔하거나 더 가까이서 찍은 사진으로 바꾸면 좋아요.</small></div>`
    : `<div class="ok-note">✓ 모든 악보가 ${opt.paper} 인쇄에 충분한 해상도예요(150dpi 이상). 주석은 300dpi로 그려져요.</div>`;
}

function headerText(it, idx, song) {
  const k = it.key ? keyName(it.key, song.mode) + (it.key !== song.key ? ` (원키 ${keyName(song.key, song.mode)})` : '') : keyName(song.key, song.mode);
  return [`${idx + 1}. ${song.title}`, `Key ${k}`, song.bpm ? `${song.bpm} BPM` : '', (it.flow || song.songForm) ? `진행 ${it.flow || song.songForm}` : '', it.memo || ''].filter(Boolean).join('   ·   ');
}

function headerCanvas(text, wmm, hmm) {
  const c = document.createElement('canvas');
  c.width = mm2px(wmm); c.height = mm2px(hmm);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  let size = mm2px(4.2);
  ctx.font = `600 ${size}px ${FONT}`;
  while (ctx.measureText(text).width > c.width && size > mm2px(2.6)) { size -= 2; ctx.font = `600 ${size}px ${FONT}`; }
  ctx.fillStyle = '#1d2433'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, c.height * 0.45, c.width);
  ctx.fillStyle = '#c5cbd8'; ctx.fillRect(0, c.height - 4, c.width, 3);
  return c;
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
    ctx.fillStyle = '#4b45a6'; ctx.font = `800 ${6 * u}px ${FONT}`; ctx.fillText(String(i + 1).padStart(2, '0'), x, y);
    ctx.fillStyle = '#111827'; ctx.font = `700 ${6 * u}px ${FONT}`; ctx.fillText(s.title, x + 16 * u, y, W - 70 * u);
    ctx.fillStyle = '#4b45a6'; ctx.font = `700 ${5.2 * u}px ${FONT}`; ctx.textAlign = 'right';
    ctx.fillText((it.key ? keyName(it.key, s.mode) : keyName(s.key, s.mode)) + (s.bpm ? `  ·  ${s.bpm}` : ''), x + W, y + 0.6 * u);
    ctx.textAlign = 'left'; y += 8.5 * u;
    const sub = [it.flow || s.songForm, it.memo].filter(Boolean).join('   |   ');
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

async function runExport(conti, items, opt) {
  const total = items.reduce((n, it) => n + it.song.pages.length, 0) + (opt.cover ? 1 : 0);
  const prog = progressModal(total);
  try {
    await document.fonts.ready;
    const name = safeName(conti.title || items[0].song.title);
    if (opt.fmt === 'pdf') {
      const { jsPDF } = window.jspdf;
      let doc = null;
      const addPage = (pw, ph) => { const o = pw > ph ? 'l' : 'p'; if (!doc) doc = new jsPDF({ unit: 'mm', format: [pw, ph], orientation: o, compress: true }); else doc.addPage([pw, ph], o); };
      let n = 0;
      if (opt.cover) {
        const L = layout(opt, 1, 1);
        addPage(L.pw, L.ph);
        doc.addImage(coverCanvas(conti, items, L.pw, L.ph), 'PNG', 0, 0, L.pw, L.ph, undefined, 'FAST');
        prog(++n);
      }
      for (let idx = 0; idx < items.length; idx++) {
        const it = items[idx];
        for (let pi = 0; pi < it.song.pages.length; pi++) {
          const p = it.song.pages[pi];
          const { blob, img } = await loadPageImage(p);
          const w = p.w || img.naturalWidth, hh = p.h || img.naturalHeight;
          const L = layout(opt, w, hh);
          addPage(L.pw, L.ph);
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const fmt = blob.type === 'image/png' ? 'PNG' : 'JPEG';
          doc.addImage(bytes, fmt, L.x, L.y, L.dw, L.dh, 'img_' + p.id, 'NONE');
          if (opt.anno) {
            const objs = await pageObjects(it.song, it.annoId, pi);
            if (objs.length) {
              const scale = Math.min(mm2px(L.dw) / w, Math.sqrt(16e6 / (w * hh)));
              const layer = await renderAnnoLayer(objs, w, hh, scale);
              doc.addImage(layer, 'PNG', L.x, L.y, L.dw, L.dh, undefined, 'FAST');
            }
          }
          if (opt.header && pi === 0) doc.addImage(headerCanvas(headerText(it, idx, it.song), L.pw - 2 * L.m, 7), 'PNG', L.m, L.m, L.pw - 2 * L.m, 7, undefined, 'FAST');
          prog(++n);
          await new Promise(r => setTimeout(r, 0));
        }
      }
      download(doc.output('blob'), `${name}_${opt.paper}.pdf`);
    } else {
      const zip = new JSZip();
      let n = 0;
      if (opt.cover) {
        const L = layout(opt, 1, 1);
        zip.file('00_콘티순서.png', await canvasToBlob(coverCanvas(conti, items, L.pw, L.ph)));
        prog(++n);
      }
      for (let idx = 0; idx < items.length; idx++) {
        const it = items[idx];
        for (let pi = 0; pi < it.song.pages.length; pi++) {
          const p = it.song.pages[pi];
          const { img } = await loadPageImage(p);
          const w = p.w || img.naturalWidth, hh = p.h || img.naturalHeight;
          const L = layout(opt, w, hh);
          const page = document.createElement('canvas');
          page.width = mm2px(L.pw); page.height = mm2px(L.ph);
          const ctx = page.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, page.width, page.height);
          const objs = opt.anno ? await pageObjects(it.song, it.annoId, pi) : [];
          const comp = await renderComposite(img, objs, w, hh, mm2px(L.dw) / w);
          ctx.drawImage(comp, mm2px(L.x), mm2px(L.y), mm2px(L.dw), mm2px(L.dh));
          if (opt.header && pi === 0) ctx.drawImage(headerCanvas(headerText(it, idx, it.song), L.pw - 2 * L.m, 7), mm2px(L.m), mm2px(L.m));
          const fname = `${String(idx + 1).padStart(2, '0')}_${safeName(it.song.title)}${it.song.pages.length > 1 ? '_' + (pi + 1) : ''}.png`;
          zip.file(fname, await canvasToBlob(page));
          prog(++n);
        }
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
