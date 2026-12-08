// 보기 모드: 예배 중 태블릿 전체화면으로 콘티 넘겨 보기
import { $, h, esc, icons, toast, keyName, canvasToBlob } from './util.js';
import { getSong } from './store.js';
import { openListen, itemVideo } from './media.js';
import { pageObjects, loadPageImage, renderComposite } from './render.js';

export async function resolveItems(conti) {
  const out = [];
  for (const it of conti.items || []) {
    const s = await getSong(it.songId);
    if (s && !s.deleted) out.push({ ...it, song: s });
  }
  return out;
}

export async function openViewer(conti, { onExport } = {}) {
  const items = await resolveItems(conti);
  if (!items.length) return toast('보여줄 곡이 없어요');
  const pages = [];
  items.forEach((it, idx) => it.song.pages.forEach((p, pi) => pages.push({ it, idx, p, pi })));
  let i = 0;
  const cache = new Map();
  const el = h(`<div class="viewer">
    <div class="v-top">
      <button class="icon-btn v-close" title="닫기"><i data-lucide="x"></i></button>
      <div class="v-info"></div>
      <button class="icon-btn v-listen" title="레퍼런스 영상 듣기"><i data-lucide="headphones"></i></button>
      <button class="icon-btn v-anno on" title="주석 보기/숨기기"><i data-lucide="pen-line"></i></button>
      ${onExport ? '<button class="icon-btn v-export" title="인쇄·내보내기"><i data-lucide="printer"></i></button>' : ''}
      <button class="icon-btn v-full" title="전체 화면"><i data-lucide="maximize"></i></button>
    </div>
    <div class="v-stage"><img alt=""><div class="v-loading"><span class="spinner"></span></div></div>
    <button class="v-nav prev" aria-label="이전"><i data-lucide="chevron-left"></i></button>
    <button class="v-nav next" aria-label="다음"><i data-lucide="chevron-right"></i></button>
    <div class="v-dots"></div>
  </div>`);
  document.body.appendChild(el);
  document.body.classList.add('no-scroll');
  icons();
  let showAnno = true;
  const img = $('.v-stage img', el);

  async function render(k) {
    const pg = pages[k];
    const key = k + ':' + showAnno;
    if (cache.has(key)) return cache.get(key);
    const pr = (async () => {
      const { img: im } = await loadPageImage(pg.p);
      const w = pg.p.w || im.naturalWidth, hh = pg.p.h || im.naturalHeight;
      const target = Math.min(2600, Math.max(innerWidth, innerHeight) * (devicePixelRatio || 1));
      const scale = Math.min(1, target / Math.max(w, hh));
      const objs = showAnno ? await pageObjects(pg.it.song, pg.it.annoId, pg.pi) : [];
      const c = await renderComposite(im, objs, w, hh, scale);
      return URL.createObjectURL(await canvasToBlob(c, 'image/jpeg', 0.9));
    })();
    cache.set(key, pr);
    pr.catch(() => cache.delete(key));
    return pr;
  }
  async function show(k) {
    i = Math.max(0, Math.min(pages.length - 1, k));
    const pg = pages[i], it = pg.it, s = it.song;
    const pk = it.key ? keyName(it.key, s.mode) : keyName(s.key, s.mode);
    $('.v-info', el).innerHTML = `<b>${pg.idx + 1}. ${esc(s.title)}</b><span class="badge key">${esc(pk)}</span>${it.key && it.key !== s.key ? `<small>원키 ${esc(keyName(s.key, s.mode))}</small>` : ''}${(it.flow || s.songForm) ? `<span class="flow">${esc(it.flow || s.songForm)}</span>` : ''}${s.pages.length > 1 ? `<small>${pg.pi + 1}/${s.pages.length}쪽</small>` : ''}${it.memo ? `<span class="v-memo">💬 ${esc(it.memo)}</span>` : ''}`;
    $('.v-dots', el).textContent = `${i + 1} / ${pages.length}`;
    $('.prev', el).style.visibility = i > 0 ? 'visible' : 'hidden';
    $('.next', el).style.visibility = i < pages.length - 1 ? 'visible' : 'hidden';
    $('.v-loading', el).style.display = 'flex';
    try {
      const url = await render(i);
      if (pages[i] === pg) { img.src = url; $('.v-loading', el).style.display = 'none'; }
    } catch (e) { toast(e.message, 'error'); $('.v-loading', el).style.display = 'none'; }
    if (i + 1 < pages.length) render(i + 1).catch(() => {});
  }
  const close = () => {
    document.removeEventListener('keydown', onKey);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    cache.forEach(p => p.then(u => URL.revokeObjectURL(u)).catch(() => {}));
    el.remove(); document.body.classList.remove('no-scroll');
  };
  const onKey = e => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); show(i + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); show(i - 1); }
    else if (e.key === 'Escape' && !document.fullscreenElement) close();
  };
  document.addEventListener('keydown', onKey);
  $('.v-close', el).onclick = close;
  $('.prev', el).onclick = () => show(i - 1);
  $('.next', el).onclick = () => show(i + 1);
  $('.v-full', el).onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else { if (el.requestFullscreen) el.requestFullscreen().catch(() => toast('이 기기에서는 전체 화면을 지원하지 않아요')); else toast('아이폰은 홈 화면에 앱을 설치하면 주소창 없이 크게 볼 수 있어요'); } };
  $('.v-anno', el).onclick = e => { showAnno = !showAnno; e.currentTarget.classList.toggle('on', showAnno); show(i); };
  if (onExport) $('.v-export', el).onclick = () => onExport();
  const songsById = new Map(items.map(it => [it.song.id, it.song]));
  const hasVid = items.some(it => itemVideo(it, it.song)) || conti.playlist;
  if (!hasVid) $('.v-listen', el).remove(); else $('.v-listen', el).onclick = () => openListen(conti, songsById);
  // 스와이프
  let sx = null, sy = 0;
  const stage = $('.v-stage', el);
  stage.addEventListener('touchstart', e => { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } else sx = null; }, { passive: true });
  stage.addEventListener('touchend', e => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) show(i + (dx < 0 ? 1 : -1));
    sx = null;
  });
  stage.addEventListener('click', e => {
    const x = e.clientX / innerWidth;
    if (x > 0.75) show(i + 1); else if (x < 0.25) show(i - 1);
  });
  show(0);
}
