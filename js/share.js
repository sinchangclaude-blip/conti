// 공유 링크 보기 페이지: 앱 설치·비밀번호 없이 콘티 하나를 보기 전용으로 보여 줌
import { $, $$, h, esc, icons, toast, keyName, tempoLabel, fmtDate, base64ToBlob, blobToImage, canvasToBlob } from './util.js';
import { renderComposite } from './compose.js';
import { createRefPanel, itemVideo } from './media.js';
import './tooltip.js';

const params = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
const DEP = params.get('s'), CID = params.get('c'), TOK = params.get('t'), KIND = params.get('k') || '', AID = params.get('a') || '';
const API = DEP ? `https://script.google.com/macros/s/${DEP}/exec` : '';
const main = $('#shareMain');
let showAnno = true;
const fileCache = new Map();
const annoCache = new Map();

async function call(action, extra = {}) {
  const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, c: CID, t: TOK, k: KIND, a: AID, ...extra }) });
  const data = JSON.parse(await res.text());
  if (!data.ok) throw new Error(data.error || '불러오지 못했어요');
  return data;
}
function getFile(id) {
  if (!fileCache.has(id)) {
    const p = call('sharedFile', { id }).then(r => base64ToBlob(r.data, r.mime));
    p.catch(() => fileCache.delete(id));
    fileCache.set(id, p);
  }
  return fileCache.get(id);
}
async function annoContent(a) {
  if (!a) return { pages: {} };
  if (!annoCache.has(a.id)) annoCache.set(a.id, getFile('anno_' + a.id).then(b => b.text()).then(JSON.parse).catch(() => ({ pages: {} })));
  return annoCache.get(a.id);
}

function fail(msg) {
  main.innerHTML = `<div class="empty"><i data-lucide="link-2-off"></i><h3>콘티를 열 수 없어요</h3><p>${esc(msg)}</p></div>`;
  icons();
}

async function start() {
  if (!API || !CID || !TOK) return fail('링크 주소가 잘못되었어요. 받은 링크 전체를 다시 눌러 주세요.');
  let data;
  try { data = await call('shared'); } catch (e) { return fail(e.message); }
  const { conti, songs, annos } = data;
  const songsById = new Map(songs.map(s => [s.id, s]));
  const items = (conti.items || []).filter(it => songsById.has(it.songId));
  document.title = `${conti.title || '찬양 콘티'} · 셀라찬양단${conti.isSong ? ' 악보' : ''}`;
  const annoFor = it => {
    const s = songsById.get(it.songId);
    const list = annos.filter(a => a.songId === s.id).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    return list.find(a => a.id === it.annoId) || list.find(a => a.id === s.activeAnnoId) || list[0] || null;
  };

  const isSong = !!conti.isSong;
  if (isSong) document.body.classList.add('song-share');
  const s0 = isSong ? songsById.get(conti.items[0].songId) : null;
  main.innerHTML = `
    <section class="share-head card">
      <div class="sc-date">${isSong ? '악보 공유' + (s0 && s0.artist ? ' · ' + esc(s0.artist) : '') : esc(fmtDate(conti.date)) + (conti.service ? ' · ' + esc(conti.service) : '')}</div>
      <h1>${esc(conti.title || '찬양 콘티')}</h1>
      ${isSong && s0 ? `<div class="badges" style="margin-top:6px"><span class="badge key">${esc(keyName(s0.key, s0.mode))}</span>${s0.bpm ? `<span class="badge">${esc(s0.bpm)} BPM</span>` : ''}${s0.songForm ? `<span class="so-flow">${esc(s0.songForm)}</span>` : ''}</div>` : ''}
      ${conti.leader ? `<div class="sc-leader">인도 ${esc(conti.leader)}</div>` : ''}
      ${conti.memo ? `<p class="share-memo">${esc(conti.memo).replace(/\n/g, '<br>')}</p>` : ''}
    </section>
    <div class="share-layout">
      <section class="card share-order">
        <h2><i data-lucide="list-music"></i>찬양 순서 <small>${items.length}곡</small></h2>
        <ol>${items.map((it, i) => {
          const s = songsById.get(it.songId);
          const flow = it.flow || s.songForm;
          return `<li>
            <span class="num">${i + 1}</span>
            <div class="so-body">
              <a href="#song-${i + 1}" class="so-title">${esc(s.title)}</a>
              <div class="badges"><span class="badge key">${esc(it.key ? keyName(it.key, s.mode) : keyName(s.key, s.mode))}</span>${s.bpm ? `<span class="badge">${esc(s.bpm)} BPM</span>` : ''}${s.tempo ? `<span class="badge tempo-${esc(s.tempo)}">${tempoLabel(s.tempo)}</span>` : ''}</div>
              ${flow ? `<div class="so-flow">${esc(flow)}</div>` : ''}
              ${it.memo ? `<div class="so-memo">💬 ${esc(it.memo)}</div>` : ''}
            </div>
            ${itemVideo(it, s) ? `<button class="btn ghost sm so-play" data-i="${i}"><i data-lucide="play"></i>듣기</button>` : ''}
          </li>`;
        }).join('')}</ol>
      </section>
      <aside class="card conti-side" id="shareRef"></aside>
    </div>
    <section class="share-scores">
      ${isSong ? '' : '<h2 class="ss-head"><i data-lucide="music"></i>악보</h2>'}
      ${items.map((it, i) => {
        const s = songsById.get(it.songId);
        return `<article class="ss-song" id="song-${i + 1}">
          <h3><span class="num">${i + 1}</span>${esc(s.title)} <span class="badge key">${esc(it.key ? keyName(it.key, s.mode) : keyName(s.key, s.mode))}</span></h3>
          ${s.pages.map((p, pi) => `<div class="ss-page" data-i="${i}" data-pi="${pi}"><div class="ss-ph" style="aspect-ratio:${p.w || 1000}/${p.h || 1400}"><span class="spinner"></span></div></div>`).join('')}
        </article>`;
      }).join('')}
    </section>`;
  icons();

  const ref = createRefPanel($('#shareRef'));
  ref.update(conti, songsById);
  if (!items.some(it => itemVideo(it, songsById.get(it.songId))) && !conti.playlist) $('#shareRef').remove();
  main.addEventListener('click', e => {
    const b = e.target.closest('.so-play');
    if (b) { const it = items[+b.dataset.i]; ref.play(itemVideo(it, songsById.get(it.songId)), it.title); $('#shareRef').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    const pg = e.target.closest('.ss-page img');
    if (pg) openLightbox(+pg.closest('.ss-page').dataset.i, +pg.closest('.ss-page').dataset.pi);
  });

  // 악보 그리기(화면에 보일 때 차례대로)
  const urls = new Map();
  async function draw(el) {
    const i = +el.dataset.i, pi = +el.dataset.pi, it = items[i], s = songsById.get(it.songId), p = s.pages[pi];
    const key = `${i}:${pi}:${showAnno}`;
    try {
      if (!urls.has(key)) {
        const blob = await getFile(p.id);
        const img = await blobToImage(blob);
        const w = p.w || img.naturalWidth, hh = p.h || img.naturalHeight;
        const objs = showAnno ? (((await annoContent(annoFor(it))).pages || {})[p.id] || []) : [];
        const target = Math.min(2400, Math.max(1200, innerWidth * (devicePixelRatio || 1)));
        const c = await renderComposite(img, objs, w, hh, Math.min(1, target / w));
        urls.set(key, URL.createObjectURL(await canvasToBlob(c, 'image/jpeg', 0.9)));
      }
      el.innerHTML = `<img src="${urls.get(key)}" alt="${esc(s.title)} 악보 ${pi + 1}쪽">`;
    } catch (e) { el.innerHTML = `<div class="warn">악보를 불러오지 못했어요: ${esc(e.message)}</div>`; }
  }
  let queue = Promise.resolve();
  const io = new IntersectionObserver(ents => ents.forEach(en => {
    if (!en.isIntersecting || en.target.dataset.loading) return;
    en.target.dataset.loading = '1';
    queue = queue.then(() => draw(en.target));
  }), { rootMargin: '600px 0px' });
  $$('.ss-page').forEach(el => io.observe(el));

  $('#toggleAnno').onclick = () => {
    showAnno = !showAnno;
    $('#toggleAnno span').textContent = showAnno ? '주석 끄기' : '주석 켜기';
    $$('.ss-page').forEach(el => { if (el.dataset.loading) queue = queue.then(() => draw(el)); });
  };

  // 크게 보기(좌우로 넘기기)
  const all = [];
  items.forEach((it, i) => songsById.get(it.songId).pages.forEach((p, pi) => all.push([i, pi])));
  function openLightbox(i, pi) {
    let k = all.findIndex(([a, b]) => a === i && b === pi);
    const lb = h(`<div class="viewer"><div class="v-top"><button class="icon-btn v-close"><i data-lucide="x"></i></button><div class="v-info"></div></div>
      <div class="v-stage"><img alt=""></div>
      <button class="v-nav prev"><i data-lucide="chevron-left"></i></button><button class="v-nav next"><i data-lucide="chevron-right"></i></button><div class="v-dots"></div></div>`);
    document.body.appendChild(lb); document.body.classList.add('no-scroll'); icons();
    const show = async () => {
      const [a, b] = all[k], it = items[a], s = songsById.get(it.songId);
      $('.v-info', lb).innerHTML = `<b>${a + 1}. ${esc(s.title)}</b><span class="badge key">${esc(it.key ? keyName(it.key, s.mode) : keyName(s.key, s.mode))}</span>${(it.flow || s.songForm) ? `<span class="flow">${esc(it.flow || s.songForm)}</span>` : ''}`;
      $('.v-dots', lb).textContent = `${k + 1} / ${all.length}`;
      $('.prev', lb).style.visibility = k > 0 ? 'visible' : 'hidden';
      $('.next', lb).style.visibility = k < all.length - 1 ? 'visible' : 'hidden';
      const el = $(`.ss-page[data-i="${a}"][data-pi="${b}"]`);
      if (!urls.has(`${a}:${b}:${showAnno}`)) await draw(el);
      $('.v-stage img', lb).src = urls.get(`${a}:${b}:${showAnno}`) || '';
    };
    const go = d => { k = Math.max(0, Math.min(all.length - 1, k + d)); show(); };
    const close = (fromPop) => { lb.remove(); document.body.classList.remove('no-scroll'); document.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop); if (fromPop !== true) history.back(); };
    const onPop = () => close(true);
    history.pushState({ lb: 1 }, '', location.href); window.addEventListener('popstate', onPop);
    const onKey = e => { if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    $('.v-close', lb).onclick = () => close(); $('.prev', lb).onclick = () => go(-1); $('.next', lb).onclick = () => go(1);
    let sx = null;
    lb.addEventListener('touchstart', e => { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    lb.addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); sx = null; });
    show();
  }
}
start();
