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
export const SF_DEFAULT = '#3b3790';
export const sfColorOf = o => (o && o.sfColorSet && o.fill) || SF_DEFAULT;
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
  let list = (objects || []).filter(o => !(o.sf && (opts.plain || opts.sf === false)));
  const objs = await enliven(list);
  let sfo = objs.find(o => o.sf);
  const want = !opts.plain && opts.sf && opts.sf.text ? opts.sf : null;
  if (want && !sfo) {   // 주석엔 없고 곡 송폼만 있을 때: 편집기에서 「송폼 넣기」 한 것과 같은 모양
    sfo = new fabric.Textbox(want.text, { fontFamily: SF_FONT, fontWeight: '900', textAlign: 'center', backgroundColor: 'rgba(255,255,255,0.9)', fill: want.color || SF_DEFAULT, fontSize: w / 1000 * 40, objectCaching: false });
    sfo.sf = true; placeSf(sfo, w, h, want.pos || 'top'); objs.push(sfo);
  } else if (want && sfo && want.text !== sfo.text) {   // 콘티에서 진행을 따로 적었으면 그 글자로
    sfo.set('text', want.text); placeSf(sfo, w, h, sfo.sfPos || (sfo.top > h / 2 ? 'bottom' : 'top'));
  }
  // 그릴 범위: 악보 + 악보 밖으로 나간 주석(위·아래 최대 40%, 좌우 15%)
  let x0 = 0, y0 = 0, x1 = w, y1 = h;
  if (!opts.plain) for (const o of objs) {
    if (o.visible === false) continue;
    let r; try { r = o.getBoundingRect(true, true); } catch { continue; }
    if (!isFinite(r.top)) continue;
    x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.left + r.width); y1 = Math.max(y1, r.top + r.height);
  }
  const pad = (y0 < 0 || y1 > h) ? h * 0.006 : 0;
  x0 = Math.max(x0, -w * 0.15); x1 = Math.min(x1, w * 1.15); y0 = Math.max(y0 - (y0 < 0 ? pad : 0), -h * 0.4); y1 = Math.min(y1 + (y1 > h ? pad : 0), h * 1.4);
  const k = Math.min(w / (x1 - x0), h / (y1 - y0)), z = scale * k;
  const ox = (W - (x1 - x0) * z) / 2 - x0 * z, oy = -y0 * z;
  const sc = new fabric.StaticCanvas(el, { width: W, height: H, enableRetinaScaling: false, renderOnAddRemove: false, imageSmoothingEnabled: true });
  const ctx0 = sc.getContext();
  ctx0.imageSmoothingQuality = 'high';
  sc.setViewportTransform([z, 0, 0, z, ox, oy]);
  sc.backgroundColor = '#ffffff';
  sc.setBackgroundImage(new fabric.Image(img, { left: 0, top: 0, scaleX: w / img.naturalWidth, scaleY: h / img.naturalHeight, objectCaching: false }), () => {});
  // 송폼은 맨 아래 레이어: 그 위에 적은 주석이 가려지지 않게
  [...objs.filter(o => o.sf), ...objs.filter(o => !o.sf)].forEach(o => sc.add(o));
  sc.renderAll();
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const c = out.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.drawImage(sc.lowerCanvasEl, 0, 0);
  sc.dispose();
  return out;
}
