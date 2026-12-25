// 프리젠테이션 모드: 예배 중 콘티를 곡 순서대로 전체화면에 한 장씩
// 넘기기: 화면 오른쪽/왼쪽 누르기, 밀기(스와이프), 키보드, 블루투스 페이지 터너(화살표·PageUp/Down·스페이스 등)
import { withTempo } from './compose.js';
import { closeTools, setToolSong } from './tools.js';   // 🧰 도구 창
import { $, $$, h, esc, icons, toast, keyName, canvasToBlob } from './util.js';
import { getSong } from './store.js';
import { pageObjects, loadPageImage, renderComposite } from './render.js';
import { openListen, itemVideo, playVideo, closeVideo } from './media.js';
import { getLayers, layerPicker, viewLabel } from './parts.js';
import { listAnnos, api } from './store.js';
import { startLeader, startFollower, memoSender } from './live.js';
import { quickMemo } from './quickmemo.js';
import { sfColorOf } from './compose.js';
import { cropCanvas } from './mix.js';

// 지워진 (믹스) 곡 대신 쓸 수 있는, 같은 원곡에서 만든 다른 (믹스) 곡
async function mixSibling(dead) {
  const { listSongs } = await import('./store.js');
  const alive = (await listSongs()).filter(x => x.mixOf === dead.mixOf && !x.deleted);
  return alive.find(x => x.mixPart === dead.mixPart) || alive[0] || null;
}
export async function resolveItems(conti) {
  const out = [];
  for (const it of conti.items || []) {
    const s = await getSong(it.songId);
    if (!s || s.deleted) continue;
    const mix = [];
    for (const m of it.mix || []) {
      let ms = await getSong(m.songId);
      if (ms && ms.deleted && ms.mixOf) ms = await mixSibling(ms) || ms;   // 믹스 곡을 지웠으면 같은 원곡의 다른 (믹스) 곡으로
      if (ms && !ms.deleted) mix.push({ ...m, songId: ms.id, song: ms });
    }
    out.push({ ...it, song: s, mix });
  }
  return out;
}
// 보여 줄 쪽 순서: 곡의 쪽들 → 그 곡에 믹스된 부분(잘라 낸 쪽)들 → 다음 곡
// 믹스 쪽: { it: 믹스 곡(자기 송폼 띠는 부분 이름), idx: 원래 곡 번호, p, pi, mx: 2·3…, crop }
export function flatPages(items) {
  const pages = [];
  items.forEach((it, idx) => {
    it.song.pages.forEach((p, pi) => pages.push({ it, idx, p, pi }));
    (it.mix || []).forEach((m, k) => {
      const pi = (m.crop && m.crop.pi) || 0, p = m.song.pages[pi];
      if (!p) return;
      const mit = { ...m, song: m.song, flow: m.part ? `${m.part} · ${m.song.title}` : m.song.title, memo: '', youtube: m.youtube || '' };
      pages.push({ it: mit, idx, p, pi, mx: k + 2, crop: m.crop && m.crop.w < 0.999 ? m.crop : null, parent: it });
    });
  });
  return pages;
}
export const pageNo = pg => pg.mx ? `${pg.idx + 1}-${pg.mx}` : (pg.it.mix && pg.it.mix.length ? `${pg.idx + 1}-1` : `${pg.idx + 1}`);

// 페이지 터너·키보드 키 → 동작
export const NEXT_KEYS = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'MediaTrackNext', 'MediaPlayPause', 'n', 'N'];
export const PREV_KEYS = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'MediaTrackPrevious', 'p', 'P'];

const PREF_KEY = 'presentPrefs';
const loadPrefs = () => ({ sfBand: true, fit: 'page', twoUp: false, anno: true, mine: true, autoHide: true, ...(JSON.parse(localStorage.getItem(PREF_KEY) || '{}')) });

export async function openViewer(conti, { onExport, start = 0, live = '' } = {}) {
  const items = await resolveItems(conti);
  if (!items.length) return toast('보여줄 곡이 없어요');
  const pages = flatPages(items);
  const prefs = loadPrefs();
  const save = () => localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  let i = Math.min(start, pages.length - 1);
  const cache = new Map();

  const el = h(`<div class="viewer present">
    <div class="v-top">
      <button class="icon-btn v-close" title="끝내기 (Esc)"><i data-lucide="x"></i></button>
      <div class="v-info"></div>
      <div class="v-tools">
        <button class="v-btn tools-btn" title="연주 도구: 메트로놈·튜너·건반·코드 따기"><span class="tb-emoji" aria-hidden="true">🧰</span><span>연주 도구</span></button>
        <button class="v-btn v-fit" title="화면 맞춤 / 너비 맞춤"><i data-lucide="maximize-2"></i><span></span></button>
        <button class="v-btn v-two" title="두 쪽씩 보기(가로 화면)"><i data-lucide="book-open"></i><span>두 쪽</span></button>
        <button class="v-btn v-sfb" title="송폼 띠 보기/숨기기"><i data-lucide="list-ordered"></i><span>송폼</span></button>
        <button class="v-btn v-anno" title="주석 보기/숨기기"><i data-lucide="pen-line"></i><span>주석</span></button>
        <button class="v-btn v-layers" title="보기 설정: 기본 주석 / 모든 주석 / 선택한 주석"><i data-lucide="layers"></i><span class="vl"></span></button>
        <button class="v-btn v-list" title="곡 목록"><i data-lucide="list-music"></i><span>목록</span></button>
        <button class="v-btn v-listen" title="레퍼런스 듣기"><i data-lucide="headphones"></i></button>
        ${onExport ? '<button class="v-btn v-export" title="인쇄"><i data-lucide="printer"></i></button>' : ''}
        <button class="v-btn v-full" title="전체 화면"><i data-lucide="maximize"></i></button>
      </div>
    </div>
    <div class="v-ctitle">${esc([conti.date, conti.title].filter(Boolean).join(' · ') || '')}</div>
    <div class="v-stage"><div class="v-pages"></div><div class="v-loading"><span class="spinner"></span></div></div>
    <div class="v-next"></div>
    <div class="v-dots"></div>
    <div class="v-flash"></div>
    ${live ? `<div class="v-live ${live}"><span class="lv-dot"></span><span class="lv-text"></span><button class="lv-back" hidden>인도자 화면으로</button></div>` : ''}
  </div>`);
  document.body.appendChild(el);
  document.body.classList.add('no-scroll');
  icons();
  const stage = $('.v-stage', el), pagesEl = $('.v-pages', el);
  // 빠른 메모(저장 안 됨). 실시간 인도자면 단원 화면에도 바로 보냄
  let lastPos = null;
  // 실시간 예배면 '실시간 메모': 인도자·단원 누구의 메모든 모두에게 보임
  let memoOut = null;
  const qm = quickMemo(el, stage, { label: live ? '실시간 메모' : '메모', onChange: () => { if (memoOut) memoOut.send(qm.packAll()); } });
  if (live) qm.setLabel('실시간 메모');

  // ---- 화면 꺼짐 방지 ----
  let wake = null;
  const lockWake = async () => { try { wake = await navigator.wakeLock?.request('screen'); } catch {} };
  const onVis = () => { if (document.visibilityState === 'visible') lockWake(); };
  lockWake(); document.addEventListener('visibilitychange', onVis);

  // ---- 그리기 ----
  // 보기 설정 + 이 기기에서 내가 쓴 개인(파트) 주석은 늘 함께(편집기에서 넣은 것이 프레젠테이션에 그대로 보이게)
  const viewLayers = () => {
    const L = getLayers();
    let mine = []; try { mine = JSON.parse(localStorage.getItem('myOwners') || '[]'); } catch {}
    if (!prefs.mine || !mine.length || L.mode === 'all') return L;
    return { mode: 'pick', base: L.mode === 'base' ? true : L.base, parts: [...new Set([...(L.mode === 'pick' ? L.parts : []), ...mine])] };
  };
  async function render(k) {
    const pg = pages[k];
    const key = k + ':' + prefs.anno + ':' + prefs.fit + ':' + prefs.sfBand + ':' + JSON.stringify(viewLayers());
    if (cache.has(key)) return cache.get(key);
    const pr = (async () => {
      const { img: im } = await loadPageImage(pg.p);
      const w = pg.p.w || im.naturalWidth, hh = pg.p.h || im.naturalHeight;
      const target = Math.min(3000, Math.max(innerWidth, innerHeight) * (devicePixelRatio || 1) * (prefs.fit === 'width' ? 1.3 : 1));
      // 잘라 낸 부분(곡 믹스)은 그 부분이 화면에 크게 오도록
      const cw = pg.crop ? w * pg.crop.w : w, ch = pg.crop ? hh * pg.crop.h : hh;
      const scale = Math.min(pg.crop ? 1.6 : 1, target / Math.max(cw, ch));
      const objs = prefs.anno ? withTempo(await pageObjects(pg.it.song, pg.it.annoId, pg.pi, { layers: viewLayers() }), pg.it.song, pg.pi, w) : [];
      // 송폼 넣기로 들어간 글자는 악보 그림에서 빼고, 화면 위/아래 띠로 크게 따로 보여줌
      const all = await pageObjects(pg.it.song, pg.it.annoId, pg.pi, { layers: { mode: 'all', base: true, parts: [] } });
      const sfo = all.find(o => o.sf);
      const sf = { text: pg.mx ? pg.it.flow : pg.it.flow || pg.it.song.songForm || (sfo && sfo.text) || '', pos: (sfo && sfo.sfPos) || pg.it.song.songFormPos || 'top', color: sfColorOf(sfo) };
      // 편집기와 똑같이: 송폼 글자상자·악보 밖 주석까지 한 그림으로 (곡 믹스 부분만 띠로 따로)
      const objs2 = objs.filter(o => !o.sf);
      if (!pg.crop && prefs.sfBand && sfo) objs2.push(sfo);
      let c = await renderComposite(im, objs2, w, hh, scale, pg.crop ? { plain: true } : { sf: prefs.sfBand && sf.text ? sf : false });
      if (pg.crop) c = cropCanvas(c, pg.crop);
      return { url: URL.createObjectURL(await canvasToBlob(c, 'image/jpeg', 0.9)), sf: pg.crop ? sf : { ...sf, text: '' } };
    })();
    cache.set(key, pr);
    pr.catch(() => cache.delete(key));
    return pr;
  }
  const twoUp = () => prefs.twoUp && innerWidth > innerHeight && prefs.fit === 'page';
  async function show(k, { fromEnd = false } = {}) {
    i = Math.max(0, Math.min(pages.length - 1, k));
    const pg = pages[i], it = pg.it, s = it.song;
    setToolSong(s);
    lastPos = { i: pg.idx, p: pg.mx ? -pg.mx : pg.pi, sid: s.id };   // 믹스 쪽은 p 를 -2, -3 … 으로
    if (leader) leader.update({ ...lastPos });
    const pk = keyName(it.key || s.key, s.mode);
    const flow = it.flow || s.songForm;
    $('.v-info', el).innerHTML = `<b><span class="v-num">${pageNo(pg)}</span>${esc(s.title)}</b><span class="badge key">${esc(pk)}</span>${it.key && it.key !== s.key ? `<small>원키 ${esc(keyName(s.key, s.mode))}</small>` : ''}${flow ? `<span class="flow">${esc(flow)}</span>` : ''}${!pg.mx && s.pages.length > 1 ? `<small>${pg.pi + 1}/${s.pages.length}쪽</small>` : ''}${it.memo ? `<span class="v-memo">💬 ${esc(it.memo)}</span>` : ''}`;
    const show2 = twoUp() && i + 1 < pages.length;
    $('.v-dots', el).textContent = `${i + 1}${show2 ? '–' + (i + 2) : ''} / ${pages.length}`;
    // 다음 곡 안내
    const nextIdx = pages.findIndex((x, n) => n > (show2 ? i + 1 : i) && (x.mx ? true : x.pi === 0) && (x.idx !== pg.idx || x.mx !== pg.mx));   // 다음 곡(또는 이어 부를 믹스 부분)
    const nx = nextIdx >= 0 ? pages[nextIdx].it : null;
    $('.v-next', el).innerHTML = nx ? `다음 <b>${pageNo(pages[nextIdx])}. ${esc(nx.song.title)}</b> <span>${esc(keyName(nx.key || nx.song.key, nx.song.mode))}</span>` : '마지막 곡이에요';
    el.classList.toggle('fit-width', prefs.fit === 'width');
    el.classList.toggle('two-up', show2);
    $('.v-loading', el).style.display = 'flex';
    try {
      const urls = await Promise.all([render(i), show2 ? render(i + 1) : null]);
      if (pages[i] !== pg) return;
      pagesEl.innerHTML = urls.filter(Boolean).map(r => {
        const band = prefs.sfBand && r.sf.text ? `<div class="v-sf" style="color:${esc(r.sf.color)}">${esc(r.sf.text)}</div>` : '';
        return `<div class="v-page ${r.sf.pos === 'bottom' ? 'sf-bottom' : ''}">${band}<img src="${r.url}" alt="" draggable="false"></div>`;
      }).join('');
      $('.v-loading', el).style.display = 'none';
      const shown = [pg, show2 ? pages[i + 1] : null].filter(Boolean);
      qm.attach($$('.v-page img', pagesEl).map((img, n) => ({ img, key: shown[n].it.song.id + ':' + shown[n].p.id + (shown[n].mx ? ':m' + shown[n].mx : '') })));
      stage.scrollTop = fromEnd && prefs.fit === 'width' ? stage.scrollHeight : 0;
    } catch (e) { toast(e.message, 'error'); $('.v-loading', el).style.display = 'none'; }
    for (const n of [i + 1, i + 2, i - 1]) if (n >= 0 && n < pages.length) render(n).catch(() => {});
  }

  // ---- 넘기기(너비 맞춤일 때는 먼저 아래로 스크롤) ----
  const flash = dir => { const f = $('.v-flash', el); f.className = 'v-flash ' + dir; void f.offsetWidth; f.classList.add('go'); };
  function next() {
    userNav();
    if (prefs.fit === 'width' && stage.scrollTop + stage.clientHeight < stage.scrollHeight - 4) {
      stage.scrollBy({ top: stage.clientHeight * 0.85, behavior: 'smooth' }); return;
    }
    if (i < pages.length - 1) { flash('right'); show(i + 1); }
    else toast('마지막 페이지예요');
  }
  function prev() {
    userNav();
    if (prefs.fit === 'width' && stage.scrollTop > 4) { stage.scrollBy({ top: -stage.clientHeight * 0.85, behavior: 'smooth' }); return; }
    if (i > 0) { flash('left'); show(i - 1, { fromEnd: true }); }
  }

  // ---- 위쪽 막대 자동 숨김 ----
  let hideT;
  const showUi = () => { el.classList.remove('ui-hidden'); clearTimeout(hideT); if (prefs.autoHide) hideT = setTimeout(() => el.classList.add('ui-hidden'), 3000); };
  el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') showUi(); });

  // ---- 키보드·페이지 터너 ----
  const onKey = e => {
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    if (NEXT_KEYS.includes(e.key)) { e.preventDefault(); next(); }
    else if (PREV_KEYS.includes(e.key)) { e.preventDefault(); prev(); }
    else if (e.key === 'Home') { e.preventDefault(); userNav(); show(0); }
    else if (e.key === 'End') { e.preventDefault(); show(pages.length - 1); }
    else if (/^[1-9]$/.test(e.key)) { const t = pages.findIndex(x => x.idx === +e.key - 1 && x.pi === 0); if (t >= 0) show(t); }
    else if (e.key === 'Escape' && !document.fullscreenElement) close();
  };
  document.addEventListener('keydown', onKey);

  // ---- 터치: 오른쪽 1/3 누르면 다음, 왼쪽 1/3 이전, 가운데는 메뉴 보이기, 밀어서 넘기기 ----
  let sx = null, sy = 0, st = 0, moved = false;
  stage.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; st = Date.now(); moved = false; });
  stage.addEventListener('pointermove', e => { if (sx !== null && Math.hypot(e.clientX - sx, e.clientY - sy) > 12) moved = true; });
  stage.addEventListener('pointerup', e => {
    if (sx === null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) { dx < 0 ? next() : prev(); return; }
    if (moved || Date.now() - st > 600) return;
    const x = e.clientX / innerWidth;
    if (x > 0.66) next(); else if (x < 0.33) prev(); else { el.classList.contains('ui-hidden') ? showUi() : el.classList.add('ui-hidden'); }
  });

  // ---- 버튼 ----
  const paintBtns = () => {
    $('.v-fit span', el).textContent = prefs.fit === 'width' ? '너비 맞춤' : '화면 맞춤';
    $('.v-two', el).classList.toggle('on', prefs.twoUp);
    $('.v-anno', el).classList.toggle('on', prefs.anno);
    $('.v-sfb', el).classList.toggle('on', prefs.sfBand);
    $('.v-layers .vl', el).textContent = viewLabel();

  };
  $('.v-fit', el).onclick = () => { prefs.fit = prefs.fit === 'page' ? 'width' : 'page'; save(); paintBtns(); show(i); toast(prefs.fit === 'width' ? '너비 맞춤: 악보를 크게, 넘기면 아래로 먼저 내려가요' : '화면 맞춤: 한 장이 화면에 다 보여요'); };
  $('.v-two', el).onclick = () => { prefs.twoUp = !prefs.twoUp; if (prefs.twoUp) prefs.fit = 'page'; save(); paintBtns(); show(i); if (prefs.twoUp && innerWidth <= innerHeight) toast('기기를 가로로 돌리면 두 쪽씩 보여요'); };
  $('.v-sfb', el).onclick = () => { prefs.sfBand = !prefs.sfBand; save(); paintBtns(); show(i); };
  $('.v-anno', el).onclick = () => { prefs.anno = !prefs.anno; save(); paintBtns(); show(i); };
  $('.v-layers', el).onclick = async e => {
    const anchor = e.currentTarget; // await 뒤에는 e.currentTarget 이 비어 버리므로 먼저 잡아 둠
    if (document.querySelector('.layer-pop')) { document.querySelector('.layer-pop').remove(); return; }
    const owners = new Set();
    for (const it of items) (await listAnnos(it.song.id)).forEach(a => a.owner && owners.add(a.owner));
    layerPicker(anchor, { owners: [...owners], dark: true, onChange: () => { paintBtns(); show(i); } });
  };
  $('.v-list', el).onclick = () => {
    const units = pages.map((x, k) => ({ x, k })).filter(({ x }) => x.mx || x.pi === 0);
    const box = h(`<div class="v-songlist">${units.map(({ x, k }) => `<button data-k="${k}" class="${(pages[i].idx === x.idx && pages[i].mx === x.mx) ? 'on' : ''} ${x.mx ? 'is-mix' : ''}"><span class="v-num">${pageNo(x)}</span><b>${esc(x.it.song.title)}${x.mx && x.it.part ? ` · ${esc(x.it.part)}` : ''}</b><small>${esc(keyName(x.it.key || x.it.song.key, x.it.song.mode))}</small></button>`).join('')}</div>`);
    el.appendChild(box);
    const off = ev => { if (!box.contains(ev.target)) { box.remove(); document.removeEventListener('pointerdown', off, true); } };
    setTimeout(() => document.addEventListener('pointerdown', off, true));
    box.onclick = ev => { const b = ev.target.closest('[data-k]'); if (!b) return; box.remove(); document.removeEventListener('pointerdown', off, true); userNav(); show(+b.dataset.k); };
  };
  if (onExport) $('.v-export', el).onclick = () => onExport();
  const songsById = new Map(items.map(it => [it.song.id, it.song]));
  if (!(items.some(it => itemVideo(it, it.song)) || conti.playlist)) $('.v-listen', el).remove();
  // 듣기: 지금 곡의 레퍼런스 영상을 떠 있는 플레이어(크게·작게·소리만)로 — 악보를 보면서 들을 수 있게
  else $('.v-listen', el).onclick = () => {
    const it = pages[i].it, v = itemVideo(it, it.song);
    if (v) playVideo(v, `${pageNo(pages[i])}. ${it.song.title}`);
    else if (conti.playlist) openListen(conti, songsById);
    else toast('이 곡에는 레퍼런스 영상이 없어요');
  };
  $('.v-full', el).onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => toast('이 기기에서는 전체 화면을 지원하지 않아요'));
    else toast('아이폰·아이패드는 홈 화면에 앱을 설치하면 주소창 없이 크게 볼 수 있어요');
  };
  let rzT;
  const onResize = () => { clearTimeout(rzT); rzT = setTimeout(() => show(i), 200); };
  window.addEventListener('resize', onResize);

  function close() {
    if (follower && memoOut && qm.packAll()) memoOut.clear();   // 단원이 나가면 그 사람 메모도 사라짐
    if (leader) leader.stop();
    qm.destroy();
    closeVideo(); closeTools(); setToolSong(null);
    if (follower) follower.stop();
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('resize', onResize);
    clearTimeout(hideT);
    try { wake && wake.release(); } catch {}
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    cache.forEach(p => p.then(r => URL.revokeObjectURL(r.url)).catch(() => {}));
    ['modalRoot', 'toastRoot'].forEach(id => { const n = el.querySelector('#' + id); if (n) document.body.appendChild(n); });   // 창·알림 자리는 지우지 않고 되돌림
    el.remove(); document.body.classList.remove('no-scroll');
  }
  $('.v-close', el).onclick = close;

  // ---- 실시간 예배 ----
  let memoWarned = false;
  const memoFail = e => { if (memoWarned) return; memoWarned = true; toast(/알 수 없는 요청/.test(e.message) ? '실시간 메모를 함께 보려면 Apps Script를 새 버전으로 배포해야 해요' : '실시간 메모를 보내지 못했어요: ' + e.message, 'error'); };
  let leader = null, follower = null, paused = false, lastLive = null, viewers = 0, liveErr = '';
  const lv = $('.v-live', el);
  const paintLive = () => {
    if (!lv) return;
    let t;
    if (liveErr) t = liveErr;
    else if (live === 'lead') t = `LIVE 인도 중 · 따라보는 사람 ${viewers}명`;
    else if (!lastLive) t = '인도자가 시작하기를 기다리는 중…';
    else if (lastLive.end) t = '인도자가 실시간을 끝냈어요';
    else if (paused) t = '직접 넘겨 보는 중';
    else t = `LIVE · ${lastLive.lead || '인도자'} 화면을 따라가는 중`;
    $('.lv-text', lv).textContent = t;
    lv.classList.toggle('paused', live === 'follow' && (paused || !lastLive || !!lastLive.end));
    lv.classList.toggle('err', !!liveErr);
    $('.lv-back', lv).hidden = !(live === 'follow' && paused && lastLive && !lastLive.end);
  };
  const followTo = l => {
    const t = l.p < 0 ? pages.findIndex(x => x.idx === l.i && x.mx === -l.p) : pages.findIndex(x => !x.mx && x.it.song.id === l.sid && x.pi === l.p);
    const k = t >= 0 ? t : pages.findIndex(x => !x.mx && x.idx === l.i && x.pi === l.p);
    if (k >= 0 && k !== i) { flash(k > i ? 'right' : 'left'); show(k); }
  };
  function userNav() { if (live === 'follow' && !paused && lastLive && !lastLive.end) { paused = true; paintLive(); } }
  const errText = st => st.needUpdate ? '실시간 기능을 쓰려면 앱스 스크립트 코드를 새 버전으로 업데이트해야 해요 (설정 → 안내)' : '연결이 불안정해요 · 다시 연결하는 중…';
  if (live === 'lead') {
    leader = startLeader({ call: (a, p) => api(a, p, { timeout: 15000 }), contiId: conti.id, name: conti.leader || '인도자',
      onStatus: st => { liveErr = st.ok ? '' : errText(st); if (st.ok) viewers = st.viewers; paintLive();
      },
      onMemos: m => { const o = { ...m }; delete o[leader && leader.me]; qm.setRemotes(o); } });
    memoOut = memoSender({ call: (a, p) => api(a, p, { timeout: 15000 }), contiId: conti.id, me: leader.me, onFail: memoFail });
  } else if (live === 'follow') {
    follower = startFollower({ call: (a, p) => api(a, p, { timeout: 15000 }), contiId: conti.id,
      onLive: l => { lastLive = l; if (l && !l.end && !paused) followTo(l); if (!l || l.end) qm.setRemotes({}); paintLive(); },
      onMemos: m => { const o = { ...m }; delete o[follower && follower.me]; qm.setRemotes(o); },
      onStatus: st => { liveErr = st.ok ? '' : errText(st); paintLive(); } });
    memoOut = memoSender({ call: (a, p) => api(a, p, { timeout: 15000 }), contiId: conti.id, me: follower.me, onFail: memoFail });
  }
  if (lv) $('.lv-back', lv).onclick = () => { paused = false; if (lastLive) followTo(lastLive); paintLive(); };
  paintLive();

  paintBtns();
  // 시작하면 바로 전체 화면(지원하는 기기)
  // 설치한 앱에선 이미 화면이 꽉 차서, 자동 전체 화면을 하지 않음(안드로이드가 띄우는 '전체 화면 종료' 안내 창이 안 뜨게)
  const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
  if (!standalone && el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {});
  show(i);
  // 처음엔 악보만 크게: 메뉴·곡 정보는 숨기고, 가운데를 누르면 나타남(몇 번만 안내)
  el.classList.add('ui-hidden');

}
