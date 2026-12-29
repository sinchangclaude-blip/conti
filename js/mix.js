// 곡 믹스: 콘티의 한 곡 뒤에 다른 곡의 일부(후렴·벌스 등)를 잘라 붙여 이어 부르기
// 콘티 항목 it.mix = [{ id, songId, title, key, part, annoId, crop: { pi, x, y, w, h } }]  (x·y·w·h 는 0~1 비율)
import { $, $$, h, esc, icons, toast, modal, keyName, KEYS, KEY_LABEL, uid, blobToImage } from './util.js';

export const MIX_PARTS = ['Intro', 'V1', 'V2', 'Pre', 'C', 'B', 'Interlude', 'Tag', 'Outro'];

// 번호: 믹스가 있는 곡은 1-1, 믹스된 곡은 1-2, 1-3 …
export const itemNo = (i, it) => (it && it.mix && it.mix.length) ? `${i + 1}-1` : `${i + 1}`;
export const mixNo = (i, k) => `${i + 1}-${k + 2}`;

// 잘라 낸 부분만 새 캔버스로
export function cropCanvas(src, crop) {
  if (!crop) return src;
  const W = src.width, H = src.height;
  const x = Math.round(crop.x * W), y = Math.round(crop.y * H), w = Math.max(1, Math.round(crop.w * W)), hh = Math.max(1, Math.round(crop.h * H));
  const out = document.createElement('canvas'); out.width = w; out.height = hh;
  const c = out.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, w, hh);
  c.drawImage(src, x, y, w, hh, 0, 0, w, hh);
  return out;
}

// 곡 하나 고르기(라이브러리 카드 목록을 그대로 씀)
export function pickSong({ songs, title = '믹스할 곡 고르기', songCard, fillThumbs, filterBarFor, newFilter, applyFilter, allThemes, gridClass, listHead, setViewCtx }) {
  return new Promise(res => {
    const f = newFilter();
    const body = h(`<div class="picker"><div class="mix-pick-head"><p class="muted small" style="margin:0">라이브러리에서 이어 부를 곡을 누르거나, <b>새 악보를 올려서</b> 믹스할 수 있어요. 고른 뒤 <b>부를 부분(후렴·벌스 등)</b>을 잘라요.</p>
      <label class="btn primary-soft sm mix-up"><i data-lucide="upload"></i>새 악보 올리기<input type="file" multiple hidden></label></div><div class="pf"></div><div class="plist"></div></div>`);
    let picked = null;
    const m = modal({ title, body, wide: true, className: 'picker-modal', actions: [{ label: '취소', cls: 'ghost' }], onClose: () => res(picked) });
    const draw = () => {
      setViewCtx(f);
      const list = applyFilter(songs, f).slice(0, 200);
      $('.plist', body).innerHTML = list.length ? `<div class="${gridClass()}">${listHead()}${list.map(s => songCard(s, f, { pick: true })).join('')}</div>` : '<div class="empty small"><p>검색 결과가 없어요</p></div>';
      icons(); fillThumbs(body, new Map(songs.map(s => [s.id, s])));
    };
    $('.pf', body).appendChild(filterBarFor(f, allThemes, draw, songs));
    draw();
    // 새 악보 올리기: 평소 「악보 올리기」처럼 자동 등록한 뒤 그 곡을 바로 고름
    const fin = $('.mix-up input', body);
    import('./importers.js').then(m => { fin.accept = m.ACCEPT; });
    fin.onchange = async () => {
      const files = [...fin.files]; fin.value = '';
      if (!files.length) return;
      const { importSharedFiles } = await import('./library.js');
      const made = await importSharedFiles(files);
      if (made && made.length) {
        const { getSong } = await import('./store.js');
        picked = (await getSong(made[0].id)) || made[0];
        m.close();
      }
    };
    body.addEventListener('click', e => {
      const card = e.target.closest('.song-card'); if (!card) return;
      picked = songs.find(x => x.id === card.dataset.id) || null;
      m.close();
    });
  });
}

// 부를 부분 잘라 고르기: 악보 위에서 끌어서 네모를 그림(네모 안을 끌면 옮기기, 모서리를 끌면 크기)
export function cropDialog(song, init = {}) {
  return new Promise(async res => {
    const pages = song.pages || [];
    if (!pages.length) { toast('이 곡에는 악보 사진이 없어요'); return res(null); }
    let pi = Math.min(init.crop ? init.crop.pi : 0, pages.length - 1);
    let rect = init.crop ? { ...init.crop } : null;
    let part = init.part || 'C', key = init.key || '';
    const body = h(`<div class="mix-crop">
      <p class="muted small" style="margin:0 0 8px"><b>${esc(song.title)}</b>에서 이어 부를 부분을 <b>손가락이나 마우스로 끌어서 네모로</b> 고르세요. 네모 안을 끌면 옮겨지고, 오른쪽 아래 모서리를 끌면 크기가 바뀌어요.</p>
      ${pages.length > 1 ? `<div class="seg mc-pages">${pages.map((p, k) => `<button type="button" data-p="${k}">${k + 1}쪽</button>`).join('')}</div>` : ''}
      <div class="mc-stage"><img alt=""><div class="mc-rect" hidden><span class="mc-h"></span></div><div class="mc-load"><span class="spinner"></span></div></div>
      <div class="field"><span>부분 이름 (송폼 띠에 보여요)</span><div class="chips mc-part">${MIX_PARTS.map(p => `<button type="button" class="chip sm" data-part="${p}">${p}</button>`).join('')}<input class="input mc-part-in" style="max-width:140px" placeholder="직접 입력" value="${esc(MIX_PARTS.includes(part) ? '' : part)}"></div></div>
      <label class="mini" style="margin-top:6px">이번 키 <select class="mc-key"><option value="">원키 (${esc(keyName(song.key, song.mode))})</option>${KEYS.map(k => `<option value="${k}" ${key === k ? 'selected' : ''}>${KEY_LABEL[k] || k}${song.mode === 'minor' ? 'm' : ''}</option>`).join('')}</select></label>
    </div>`);
    let result = null;
    modal({ title: '🎵 곡 믹스 · 부를 부분 고르기', body, wide: true, className: 'mix-modal', actions: [
      { label: '취소', cls: 'ghost' },
      { label: '전체 쪽 쓰기', cls: 'ghost', onClick: () => { rect = { x: 0, y: 0, w: 1, h: 1 }; result = done(); } },
      { label: '이 부분 넣기', cls: 'primary', icon: 'check', onClick: () => { if (!rect || rect.w < 0.03 || rect.h < 0.02) { toast('악보 위를 끌어서 부를 부분을 네모로 골라 주세요', 'error'); return false; } result = done(); } }
    ], onClose: () => res(result) });
    icons();
    const stage = $('.mc-stage', body), img = $('img', stage), box = $('.mc-rect', stage);
    const done = () => ({ crop: { pi, x: +rect.x.toFixed(4), y: +rect.y.toFixed(4), w: +rect.w.toFixed(4), h: +rect.h.toFixed(4) }, part: ($('.mc-part-in', body).value.trim() || part), key: $('.mc-key', body).value });
    const paint = () => {
      $$('.mc-pages button', body).forEach(b => b.classList.toggle('on', +b.dataset.p === pi));
      $$('.mc-part [data-part]', body).forEach(b => b.classList.toggle('on', b.dataset.part === part && !$('.mc-part-in', body).value.trim()));
      box.hidden = !rect;
      if (rect) Object.assign(box.style, { left: rect.x * 100 + '%', top: rect.y * 100 + '%', width: rect.w * 100 + '%', height: rect.h * 100 + '%' });
    };
    const loadPage = async () => {
      $('.mc-load', stage).style.display = 'flex';
      try { const { getFile } = await import('./store.js'); const b = await getFile(pages[pi].id); if (b) img.src = URL.createObjectURL(b); } catch (e) { toast('악보를 불러오지 못했어요: ' + e.message, 'error'); }
      img.onload = () => { $('.mc-load', stage).style.display = 'none'; };
    };
    body.addEventListener('click', e => {
      const pb = e.target.closest('[data-p]'); if (pb) { if (+pb.dataset.p !== pi) { pi = +pb.dataset.p; rect = null; loadPage(); } paint(); return; }
      const cb = e.target.closest('[data-part]'); if (cb) { part = cb.dataset.part; $('.mc-part-in', body).value = ''; paint(); }
    });
    $('.mc-part-in', body).addEventListener('input', paint);
    // 끌기
    const pt = e => { const r = img.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
    let drag = null;
    stage.addEventListener('pointerdown', e => {
      if (!img.naturalWidth) return;
      e.preventDefault(); stage.setPointerCapture(e.pointerId);
      const [x, y] = pt(e);
      if (rect && e.target.closest('.mc-h')) drag = { mode: 'size', x0: x, y0: y, r0: { ...rect } };
      else if (rect && e.target.closest('.mc-rect')) drag = { mode: 'move', x0: x, y0: y, r0: { ...rect } };
      else { drag = { mode: 'new', x0: x, y0: y }; rect = { x, y, w: 0, h: 0 }; }
      paint();
    });
    stage.addEventListener('pointermove', e => {
      if (!drag) return;
      const [x, y] = pt(e);
      if (drag.mode === 'new') rect = { x: Math.min(x, drag.x0), y: Math.min(y, drag.y0), w: Math.abs(x - drag.x0), h: Math.abs(y - drag.y0) };
      else if (drag.mode === 'move') { const r = drag.r0; rect = { ...r, x: Math.max(0, Math.min(1 - r.w, r.x + x - drag.x0)), y: Math.max(0, Math.min(1 - r.h, r.y + y - drag.y0)) }; }
      else { const r = drag.r0; rect = { ...r, w: Math.max(0.03, Math.min(1 - r.x, r.w + x - drag.x0)), h: Math.max(0.02, Math.min(1 - r.y, r.h + y - drag.y0)) }; }
      paint();
    });
    const up = () => { drag = null; };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    paint(); loadPage();
  });
}

// 바로 위 곡 다음에 이어지는 믹스 항목 만들기
export const newMix = (song, r) => ({ id: uid(), songId: song.id, title: song.title, key: r.key || '', part: r.part || '', annoId: '', crop: r.crop });

// 고른 부분을 잘라 라이브러리에 「원래제목(믹스)」 곡으로 따로 저장(라이브러리에서 구별되게). 이미 있으면 그 곡을 고침
export async function saveMixSong(src, r, existing = null) {
  const { getFile, addFile, saveSong, trashFiles } = await import('./store.js');
  const { makeThumb, canvasToBlob } = await import('./util.js');
  const page = src.pages[(r.crop && r.crop.pi) || 0];
  const blob = await getFile(page.id);
  if (!blob) throw new Error('악보 사진을 불러오지 못했어요');
  const img = await blobToImage(blob);
  const c = r.crop || { x: 0, y: 0, w: 1, h: 1 };
  const W = img.naturalWidth, H = img.naturalHeight;
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(W * c.w)); cv.height = Math.max(1, Math.round(H * c.h));
  const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
  x.drawImage(img, Math.round(W * c.x), Math.round(H * c.y), cv.width, cv.height, 0, 0, cv.width, cv.height);
  const out = await canvasToBlob(cv, 'image/jpeg', 0.92);
  const pid = await addFile(out);
  const thumbId = await addFile(await makeThumb(out));
  const base = src;
  const title = `${(base.title || '').replace(/\s*\(믹스\)$/, '')}(믹스)`;
  if (existing) {
    const old = [...(existing.pages || []).map(p => p.id), existing.thumbId].filter(Boolean);
    Object.assign(existing, { pages: [{ id: pid, w: cv.width, h: cv.height }], thumbId, mixPart: r.part || '', mixCrop: r.crop || null, songForm: existing.songForm === existing.mixPart ? '' : (existing.songForm || '') });
    await saveSong(existing);
    trashFiles(old).catch(() => {});
    return existing;
  }
  const song = {
    title, artist: src.artist || '', key: src.key || '', mode: src.mode || 'major', bpm: src.bpm || null, tempo: src.tempo || '',
    themes: [...(src.themes || [])], folders: [], lyrics: '', songForm: '', youtube: src.youtube || '',
    pages: [{ id: pid, w: cv.width, h: cv.height }], thumbId, af: 'done',
    mixOf: src.id, mixPart: r.part || '', mixCrop: r.crop || null, createdAt: Date.now()
  };
  await saveSong(song);
  return song;
}
