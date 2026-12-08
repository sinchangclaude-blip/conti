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
export async function renderComposite(img, objects, w, h, scale) {
  const el = document.createElement('canvas');
  const W = Math.round(w * scale), H = Math.round(h * scale);
  const sc = new fabric.StaticCanvas(el, { width: W, height: H, enableRetinaScaling: false, renderOnAddRemove: false, imageSmoothingEnabled: true });
  const ctx0 = sc.getContext();
  ctx0.imageSmoothingQuality = 'high';
  sc.setZoom(scale);
  sc.backgroundColor = '#ffffff';
  sc.setBackgroundImage(new fabric.Image(img, { left: 0, top: 0, scaleX: w / img.naturalWidth, scaleY: h / img.naturalHeight, objectCaching: false }), () => {});
  (await enliven(objects)).forEach(o => sc.add(o));
  sc.renderAll();
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  out.getContext('2d').drawImage(sc.lowerCanvasEl, 0, 0);
  sc.dispose();
  return out;
}

