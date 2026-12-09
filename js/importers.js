// 여러 형식의 악보 파일을 "악보 사진"으로 바꿔 주기
//  - 사진(JPG·PNG·HEIC·WEBP·GIF·BMP): 그대로
//  - PDF: 쪽마다 그림으로 그려서
//  - TIFF(스캔 파일): 쪽마다 그림으로
//  - MusicXML(.musicxml·.mxl·.xml): 악보를 그려서
//  - 문서(한글 HWP·HWPX, 워드 DOCX, 파워포인트 PPTX): 안에 붙여 넣은 악보 그림을 꺼내서
import { loadScript, canvasToBlob } from './util.js';

const ext = f => ((f.name || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
const IMG_EXT = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif'];
export const ACCEPT = 'image/*,.heic,.heif,.pdf,application/pdf,.tif,.tiff,.musicxml,.mxl,.xml,.hwp,.hwpx,.docx,.pptx';
const kindOf = f => {
  const e = ext(f), t = (f.type || '').toLowerCase();
  if (e === 'pdf' || t === 'application/pdf') return 'pdf';
  if (e === 'tif' || e === 'tiff' || t === 'image/tiff') return 'tiff';
  if (IMG_EXT.includes(e) || (t.startsWith('image/') && t !== 'image/tiff')) return 'image';
  if (e === 'musicxml' || e === 'mxl' || (e === 'xml' && /music|score/i.test(t + f.name)) || t.includes('musicxml')) return 'musicxml';
  if (e === 'xml') return 'musicxml';
  if (e === 'hwp') return 'hwp';
  if (['hwpx', 'docx', 'pptx'].includes(e)) return 'ooxml';
  if (['doc', 'ppt', 'xls'].includes(e)) return 'oldoffice';
  if (['mscz', 'mscx', 'mus', 'musx', 'sib', 'nwc'].includes(e)) return 'notation';
  return '';
};
export const isSupportedFile = f => !!kindOf(f) && !['oldoffice', 'notation'].includes(kindOf(f));
const base = f => (f.name || '악보').replace(/\.[^.]+$/, '');
const mkFile = (blob, name) => new File([blob], name, { type: blob.type || 'image/png' });

async function canvasFile(c, name) { return mkFile(await canvasToBlob(c, 'image/jpeg', 0.92), name + '.jpg'); }

// ---- PDF ----
let pdfjs = null;
async function loadPdfjs() {
  if (pdfjs) return pdfjs;
  pdfjs = await import(new URL('../lib/pdfjs/pdf.min.mjs', import.meta.url).href);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../lib/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  return pdfjs;
}
async function fromPdf(f, onStep) {
  const lib = await loadPdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise;
  const n = Math.min(doc.numPages, 80), out = [];
  for (let i = 1; i <= n; i++) {
    onStep(`PDF 쪽을 그림으로 바꾸는 중 (${i}/${n})`);
    const page = await doc.getPage(i);
    const v0 = page.getViewport({ scale: 1 });
    const scale = Math.min(3, Math.max(1, 1800 / v0.width));
    const v = page.getViewport({ scale });
    const c = document.createElement('canvas');
    c.width = Math.round(v.width); c.height = Math.round(v.height);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: v }).promise;
    out.push(await canvasFile(c, `${base(f)}_${i}`));
    page.cleanup();
  }
  doc.destroy();
  return out;
}

// ---- TIFF ----
async function fromTiff(f, onStep) {
  await loadScript('lib/pako.min.js'); await loadScript('lib/utif.js');
  const buf = await f.arrayBuffer();
  const ifds = window.UTIF.decode(buf).filter(d => d.t256 && d.t257);
  const out = [];
  for (let i = 0; i < Math.min(ifds.length, 80); i++) {
    onStep(`TIFF 쪽을 바꾸는 중 (${i + 1}/${ifds.length})`);
    window.UTIF.decodeImage(buf, ifds[i]);
    const rgba = window.UTIF.toRGBA8(ifds[i]), w = ifds[i].width, hh = ifds[i].height;
    const c = document.createElement('canvas'); c.width = w; c.height = hh;
    const ctx = c.getContext('2d');
    ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, w * hh * 4), w, hh), 0, 0);
    // 투명 배경은 흰색으로
    const c2 = document.createElement('canvas'); c2.width = w; c2.height = hh;
    const x2 = c2.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0, 0, w, hh); x2.drawImage(c, 0, 0);
    out.push(await canvasFile(c2, `${base(f)}_${i + 1}`));
  }
  return out;
}

// ---- MusicXML: 악보를 그려서 A4 비율 쪽으로 나누기 ----
async function fromMusicXml(f, onStep) {
  onStep('MusicXML 악보를 그리는 중…');
  await loadScript('lib/osmd.min.js');
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:1200px;background:#fff';
  document.body.appendChild(host);
  try {
    const osmd = new window.opensheetmusicdisplay.OpenSheetMusicDisplay(host, { autoResize: false, backend: 'svg', drawTitle: true, drawComposer: true, drawLyricist: true, newSystemFromXML: true, pageFormat: 'A4_P', pageBackgroundColor: '#FFFFFF' });
    let content;
    if (ext(f) === 'mxl') { const b = new Uint8Array(await f.arrayBuffer()); content = ''; for (let i = 0; i < b.length; i += 8192) content += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); }
    else content = await f.text();
    await osmd.load(content);
    osmd.zoom = 1.35;
    osmd.render();
    const svgs = [...host.querySelectorAll('svg')];
    const out = [];
    for (let i = 0; i < svgs.length; i++) {
      onStep(`MusicXML 쪽을 그림으로 바꾸는 중 (${i + 1}/${svgs.length})`);
      const svg = svgs[i];
      const w = svg.width.baseVal.value || svg.getBoundingClientRect().width, hh = svg.height.baseVal.value || svg.getBoundingClientRect().height;
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
      const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('악보 그림을 만들지 못했어요')); im.src = url; });
      const s = Math.max(1, 1800 / w);
      const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(hh * s);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      out.push(await canvasFile(c, `${base(f)}_${i + 1}`));
    }
    return out;
  } finally { host.remove(); }
}

// ---- 문서 속 그림 꺼내기 ----
const MEDIA_RE = /\.(png|jpe?g|gif|bmp|tiff?|webp|emf|wmf)$/i;
async function keepBig(blobs, name) {
  // 로고·아이콘 같은 작은 그림은 빼고 악보처럼 큰 그림만
  const out = [];
  for (const [b, nm] of blobs) {
    const e = (nm.match(MEDIA_RE) || [])[1] || '';
    if (/emf|wmf/i.test(e)) continue;
    let f = mkFile(b, nm);
    if (/tiff?/i.test(e)) { out.push(...await fromTiff(f, () => {})); continue; }
    try {
      const bmp = await createImageBitmap(b);
      const ok = bmp.width >= 500 && bmp.height >= 300 && bmp.width * bmp.height >= 400000;
      bmp.close && bmp.close();
      if (ok) out.push(f);
    } catch {}
  }
  return out;
}
const mimeOf = n => /png$/i.test(n) ? 'image/png' : /jpe?g$/i.test(n) ? 'image/jpeg' : /gif$/i.test(n) ? 'image/gif' : /bmp$/i.test(n) ? 'image/bmp' : /webp$/i.test(n) ? 'image/webp' : 'image/tiff';
async function fromOoxml(f, onStep) {
  onStep('문서 안의 악보 그림을 찾는 중…');
  await loadScript('lib/jszip.min.js');
  const zip = await window.JSZip.loadAsync(await f.arrayBuffer());
  const names = Object.keys(zip.files).filter(n => MEDIA_RE.test(n) && /(^|\/)(media|BinData)\//i.test(n))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const blobs = [];
  for (const n of names) blobs.push([new Blob([await zip.file(n).async('uint8array')], { type: mimeOf(n) }), `${base(f)}_${n.split('/').pop()}`]);
  return keepBig(blobs, f.name);
}
async function fromHwp(f, onStep) {
  onStep('한글 문서 안의 악보 그림을 찾는 중…');
  await loadScript('lib/cfb.min.js'); await loadScript('lib/pako.min.js');
  const cfb = window.CFB.read(new Uint8Array(await f.arrayBuffer()), { type: 'array' });
  const hdr = window.CFB.find(cfb, 'FileHeader');
  const compressed = hdr ? (hdr.content[36] & 1) === 1 : true;
  const entries = cfb.FullPaths.map((p, i) => [p, cfb.FileIndex[i]]).filter(([p, e]) => /BinData\//i.test(p) && e.type === 2 && MEDIA_RE.test(p))
    .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  const blobs = [];
  for (const [p, e] of entries) {
    let data = e.content instanceof Uint8Array ? e.content : new Uint8Array(e.content);
    if (compressed) { try { data = window.pako.inflateRaw(data); } catch {} }
    blobs.push([new Blob([data], { type: mimeOf(p) }), `${base(f)}_${p.split('/').pop()}`]);
  }
  return keepBig(blobs, f.name);
}

// 파일들 → 단위(파일 하나 = 한 묶음)별 악보 사진 목록
export async function expandFiles(files, onStep = () => {}) {
  const units = [], problems = [];
  for (const f of files) {
    const k = kindOf(f);
    try {
      let images;
      if (k === 'image') images = [f];
      else if (k === 'pdf') images = await fromPdf(f, onStep);
      else if (k === 'tiff') images = await fromTiff(f, onStep);
      else if (k === 'musicxml') images = await fromMusicXml(f, onStep);
      else if (k === 'ooxml') images = await fromOoxml(f, onStep);
      else if (k === 'hwp') images = await fromHwp(f, onStep);
      else if (k === 'oldoffice') { problems.push(`${f.name}: 예전 형식(doc·ppt)이라 열 수 없어요. 워드·파워포인트에서 PDF로 저장해서 올려 주세요`); continue; }
      else if (k === 'notation') { problems.push(`${f.name}: 사보 프로그램 파일은 열 수 없어요. 그 프로그램에서 PDF나 MusicXML로 내보내서 올려 주세요`); continue; }
      else { problems.push(`${f.name}: 이 형식은 올릴 수 없어요`); continue; }
      if (!images.length) { problems.push(`${f.name}: 안에서 악보 그림을 찾지 못했어요. 문서를 PDF로 저장해서 올려 주세요`); continue; }
      units.push({ name: f.name, kind: k, images });
    } catch (e) {
      console.error(e);
      problems.push(`${f.name}: 여는 중 문제가 생겼어요 (${e.message || e}). PDF로 저장해서 올려 보세요`);
    }
  }
  return { units, problems };
}
