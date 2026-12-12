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
export async function renderComposite(img, objects, w, h, scale) {
  const el = document.createElement('canvas');
  const W = Math.round(w * scale), H = Math.round(h * scale);
  // 송폼은 악보 위(아래)에 따로 띠를 두고 굵게 — 같은 크기 안에서 악보를 조금 줄여 자리를 만듦(제목을 가리지 않게)
  const sfo = (objects || []).find(o => o.sf && o.text);
  const rest = sfo ? objects.filter(o => o !== sfo) : objects;
  const bandH = sfo ? Math.max(h * 0.035, (sfo.fontSize || 40) * (sfo.scaleY || 1) * 1.55) : 0;   // 이미지 좌표
  const k = h / (h + bandH), z = scale * k;
  const ox = (W - w * z) / 2, oy = sfo && sfo.sfPos !== 'bottom' ? bandH * z : 0;
  const sc = new fabric.StaticCanvas(el, { width: W, height: H, enableRetinaScaling: false, renderOnAddRemove: false, imageSmoothingEnabled: true });
  const ctx0 = sc.getContext();
  ctx0.imageSmoothingQuality = 'high';
  sc.setViewportTransform([z, 0, 0, z, ox, oy]);
  sc.backgroundColor = '#ffffff';
  sc.setBackgroundImage(new fabric.Image(img, { left: 0, top: 0, scaleX: w / img.naturalWidth, scaleY: h / img.naturalHeight, objectCaching: false }), () => {});
  (await enliven(rest)).forEach(o => sc.add(o));
  sc.renderAll();
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const c = out.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.drawImage(sc.lowerCanvasEl, 0, 0);
  sc.dispose();
  if (sfo) {
    const bh = bandH * z, by = sfo.sfPos === 'bottom' ? H - bh : 0;
    c.fillStyle = '#fff'; c.fillRect(0, by, W, bh);
    c.fillStyle = '#e6e4f0'; c.fillRect(0, sfo.sfPos === 'bottom' ? by : by + bh - Math.max(1, bh * 0.04), W, Math.max(1, bh * 0.04));
    let fs = bh * 0.62;
    const font = s => `900 ${s}px "Pretendard Variable", Pretendard, "Noto Sans KR", sans-serif`;
    c.font = font(fs);
    while (c.measureText(sfo.text).width > W * 0.94 && fs > 8) { fs -= 1; c.font = font(fs); }
    c.fillStyle = sfColorOf(sfo); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(sfo.text, W / 2, by + bh / 2);
  }
  return out;
}

