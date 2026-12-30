// 악보 사진 + 주석 합성(앱과 공유 페이지가 함께 씀). 다른 모듈에 기대지 않음
// 지우개로 일부 지운 선은 캐시를 거쳐 그려지므로, 인쇄 해상도에서도 흐려지지 않게 캐시 한도를 넉넉히
if (window.fabric) { fabric.perfLimitSizeTotal = 16777216; fabric.maxCacheSideLimit = 8192; }

export function enliven(objects) {
  return new Promise(res => fabric.util.enlivenObjects(objects || [], objs => { objs.forEach(o => { o.objectCaching = false; }); res(objs); }));
}

// 주석만 투명 배경으로 렌더링 (image 좌표계 → scale배)
export async function renderAnnoLayer(objects, w, h, scale) {
  const el = document.createElement('canvas');
  const sc = new fabric.StaticCanvas(el, { width: Math.round(w * scale), height: Math.round(h * scale), enableRetinaScaling: false, renderOnAddRemove: false });
  sc.setZoom(scale);
  (await enliven(objects)).forEach(o => sc.add(o));
  sc.renderAll();
  const out = document.createElement('canvas');
  out.width = el.width; out.height = el.height;
  out.getContext('2d').drawImage(sc.lowerCanvasEl, 0, 0);
  sc.dispose();
  return out;
}

// 악보 + 주석 합성 (형광펜 곱하기 효과 포함)
export const SF_DEFAULT = '#3b3790';   // 송폼 글자 기본 색: 템포(♩=) 표시와 같은 색
// 색을 따로 고른 송폼만 그 색(잠깐 기본이던 파란색 #1c64f2는 기본으로 봄)
export const sfColorOf = o => (o && o.sfColorSet && o.fill && o.fill.toLowerCase() !== '#1c64f2' && o.fill) || SF_DEFAULT;
// 곡 믹스로 만든 곡의 「부분 이름」(C 등)은 송폼이 아님
// part: 콘티에서 그 믹스에 고른 부분 이름(예전 믹스 곡은 곡에 mixPart가 없어서 이것으로도 걸러 냄)
export const songFormOf = (s, part) => { if (!s) return ''; const f = String(s.songForm || '').trim(); if (s.mixOf && (f === String(s.mixPart || '').trim() || (part && f === String(part).trim()))) return ''; return f; };
// 송폼 한 가지 규칙(편집 화면·프레젠테이션·출력·인쇄·카톡 따라보기 모두 같게):
//  · 곡의 첫 쪽에만 · 글자: 콘티에 따로 적은 진행 → 곡 정보 송폼 → 악보에 넣은 송폼 글자 (믹스 곡은 그 곡 자체 송폼만)
//  · 자리·색: 악보에 넣은 송폼 글자를 따르고, 없으면 곡 정보 자리 · 기본 파란색
export function songFormInfo(item, song, objs, { mix = false, pi = 0 } = {}) {
  let sfo = (objs || []).find(o => o.sf);
  const part = mix && item ? item.part : '';
  if (sfo && song && song.mixOf && [String(song.mixPart || ''), String(part || '')].filter(Boolean).includes(String(sfo.text || '').trim())) sfo = null;   // 예전에 자동으로 들어간 믹스 부분 이름
  const text = pi !== 0 ? '' : String((mix ? '' : (item && item.flow) || '') || songFormOf(song, part) || (sfo && sfo.text) || '').trim();
  // 믹스 곡은 첫 쪽 악보 바로 위에 「원래 곡 제목(믹스)」 줄(송폼과 따로, 송폼이 없어도 · 송폼은 그 위)
  const head = mix && pi === 0 && song ? String(song.title || '').trim() : '';
  return { text, head, pos: (sfo && sfo.sfPos) || (song && song.songFormPos) || 'top', color: sfColorOf(sfo) };
}
// 잘라 낸 믹스 부분처럼 그림 밖 띠로 보여 줄 때: 제목 줄 + 송폼 줄
// 그림 위에 띠(믹스 제목·송폼) 붙이기 — 출력에서 잘라 낸 믹스 부분용
export function bandOnTop(cv, text, color = SF_DEFAULT) {
  if (!text) return cv;
  const lines = String(text).split('\n'), fs = Math.max(14, cv.width * 0.034), lh = fs * 1.3, bh = Math.round(lines.length * lh + fs * 0.5);
  const out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height + bh;
  const x = out.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, out.width, out.height);
  x.fillStyle = color; x.font = `900 ${fs}px Pretendard Variable, Pretendard, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => x.fillText(l, out.width / 2, fs * 0.25 + lh * (i + 0.5), out.width * 0.96));
  x.drawImage(cv, 0, bh); return out;
}
export const sfBandText = sf => [sf && sf.text, sf && sf.head].filter(Boolean).join('\n');   // 송폼(위) → 믹스 곡 제목(아래)
// 편집기와 똑같이: 송폼(sf) 글자상자와 악보 밖(위·아래)에 넣은 주석까지 모두 담아,
// 같은 크기(w×h 비율) 안에 들어오도록 조금 줄여서 그림.
//  opts.sf: undefined=주석에 있는 그대로 · false=송폼 빼기 · { text, pos, color }=이 글자로(없으면 편집기 기본 모양으로 새로 만듦)
//  opts.plain: 곡 믹스(잘라 낸 부분)처럼 악보 좌표 그대로 그려야 할 때(송폼 빼고, 넓히지 않음)
const SF_FONT = 'Pretendard Variable, Pretendard, sans-serif';
function placeSf(o, w, h, pos) {
  o.set({ width: w * 0.92, left: w * 0.04 });
  o.initDimensions && o.initDimensions();
  const margin = h * 0.01;
  o.set('top', pos === 'bottom' ? h + margin : -(o.height * (o.scaleY || 1) + margin));
  o.sfPos = pos; o.setCoords();
}
export async function renderComposite(img, objects, w, h, scale, opts = {}) {
  const el = document.createElement('canvas');
  const W = Math.round(w * scale), H = Math.round(h * scale);
  let list = (objects || []).filter(o => !(o.sf && (opts.plain || opts.sf === false || (opts.sf && !opts.sf.text))));
  const objs = await enliven(list);
  objs.forEach(o => { if (o.pageExt) o.set({ stroke: null, strokeWidth: 0, strokeDashArray: null }); });   // 늘린 여백: 점선 없이 흰 종이로
  let sfo = objs.find(o => o.sf);
  const want = !opts.plain && opts.sf && opts.sf.text ? opts.sf : null;
  const headT = !opts.plain && opts.sf && opts.sf.head ? opts.sf.head : '';
  if (want && !sfo) {   // 주석엔 없고 곡 송폼만 있을 때: 편집기에서 「송폼 넣기」 한 것과 같은 모양
    sfo = new fabric.Textbox(want.text, { fontFamily: SF_FONT, fontWeight: '900', textAlign: 'center', backgroundColor: 'rgba(255,255,255,0.9)', fill: want.color || SF_DEFAULT, fontSize: w / 1000 * 40, objectCaching: false });
    sfo.sf = true; placeSf(sfo, w, h, want.pos || 'top'); objs.push(sfo);
  } else if (want && sfo) {   // 콘티에서 진행을 따로 적었으면 그 글자로 · 기본색은 지금 기본(파란색)으로
    if (want.text !== sfo.text) sfo.set('text', want.text);
    sfo.set('fill', sfColorOf(sfo));
    placeSf(sfo, w, h, sfo.sfPos || (sfo.top > h / 2 ? 'bottom' : 'top'));
  }
  if (headT) {   // 믹스 곡 제목 줄: 악보 바로 위(위쪽 송폼은 그 위로)
    const hb = new fabric.Textbox(headT, { fontFamily: SF_FONT, fontWeight: '900', textAlign: 'center', fill: (opts.sf && opts.sf.color) || SF_DEFAULT, fontSize: w / 1000 * 34, objectCaching: false, width: w * 0.92, left: w * 0.04 });
    hb.initDimensions && hb.initDimensions();
    hb.set('top', -hb.height - h * 0.006); hb.mixHead = true; objs.push(hb);   // 악보 바로 위
    if (sfo && (sfo.sfPos || 'top') === 'top') { sfo.set('top', hb.top - sfo.height * (sfo.scaleY || 1) - h * 0.006); sfo.setCoords(); }   // 송폼은 그 위(맨 위)
  }
  // 그릴 범위: 악보 + 위·아래로 나간 주석(최대 40%)
  let x0 = 0, y0 = 0, x1 = w, y1 = h;
  if (!opts.plain) for (const o of objs) {
    if (o.visible === false) continue;
    let r; try { r = o.getBoundingRect(true, true); } catch { continue; }
    if (!isFinite(r.top)) continue;
    x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.left + r.width); y1 = Math.max(y1, r.top + r.height);
  }
  const pad = (y0 < 0 || y1 > h) ? h * 0.006 : 0;
  x0 = 0; x1 = w;
  for (const o of objs) if (o.pageExt) { x0 = Math.min(x0, o.left); x1 = Math.max(x1, o.left + o.width * (o.scaleX || 1)); }   // 왼쪽·오른쪽으로 늘린 여백(좌우는 편집기 화면처럼 악보 폭 그대로)
  const extT = Math.max(0, ...objs.filter(o => o.pageExt && o.top < 0).map(o => -o.top)), extB = Math.max(0, ...objs.filter(o => o.pageExt && o.top >= h - 1).map(o => o.height * (o.scaleY || 1)));
  y0 = Math.max(y0 - (y0 < 0 ? pad : 0), -Math.max(h * 0.4, extT)); y1 = Math.min(y1 + (y1 > h ? pad : 0), h + Math.max(h * 0.4, extB));
  const k = Math.min(w / (x1 - x0), h / (y1 - y0)), z = scale * k;
  const ox = (W - (x1 - x0) * z) / 2 - x0 * z, oy = -y0 * z;
  const sc = new fabric.StaticCanvas(el, { width: W, height: H, enableRetinaScaling: false, renderOnAddRemove: false, imageSmoothingEnabled: true });
  const ctx0 = sc.getContext();
  ctx0.imageSmoothingQuality = 'high';
  sc.setViewportTransform([z, 0, 0, z, ox, oy]);
  sc.backgroundColor = '#ffffff';
  sc.setBackgroundImage(new fabric.Image(img, { left: 0, top: 0, scaleX: w / img.naturalWidth, scaleY: h / img.naturalHeight, objectCaching: false }), () => {});
  // 송폼은 맨 아래 레이어: 그 위에 적은 주석이 가려지지 않게
  [...objs.filter(o => o.sf || o.mixHead), ...objs.filter(o => !o.sf && !o.mixHead)].forEach(o => sc.add(o));   // 송폼·믹스 제목은 맨 아래 레이어
  sc.renderAll();
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const c = out.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.drawImage(sc.lowerCanvasEl, 0, 0);
  sc.dispose();
  return out;
}

// 곡 정보에 템포가 있으면 첫 페이지 왼쪽 위에 「♩ = 67」 자동 주석(편집기·프레젠테이션·공유·인쇄 공통)
//  · 주석에 이미 템포 표시(tempo)가 있으면 글자만 지금 템포로 맞춤 · song.tempoMark === false면(편집기에서 지움) 안 넣음
export const tempoText = bpm => `♩=${Math.round(bpm)}`;
export function tempoObject(song, w) {
  return { type: 'i-text', version: '5.3.0', text: tempoText(song.bpm), left: w * 0.02, top: w * 0.012, originX: 'left', originY: 'top',
    fontSize: w / 1000 * 34, fontWeight: '900', fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fill: '#3b3790',
    backgroundColor: 'rgba(255,255,255,0.88)', styles: [], tempo: true };
}
export function withTempo(objs, song, pageIndex, w) {
  if (!song || pageIndex !== 0 || !(+song.bpm > 0)) return objs;
  let has = false;
  const out = (objs || []).map(o => { if (o && o.tempo) { has = true; return { ...o, text: tempoText(song.bpm), styles: [] }; } return o; });
  if (!has && song.tempoMark !== false && w) out.push(tempoObject(song, w));
  return out;
}
