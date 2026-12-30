// 공유 링크 보기 페이지: 앱 설치·비밀번호 없이 콘티 하나를 보기 전용으로 보여 줌
import { closeTools } from './tools.js';   // 🧰 도구 창
import { $, $$, h, esc, icons, toast, keyName, tempoLabel, fmtDate, base64ToBlob, blobToImage, canvasToBlob } from './util.js';
import { renderComposite, sfColorOf, withTempo, songFormInfo, songFormOf, sfBandText } from './compose.js';
import { createRefPanel, itemVideo, playVideo, closeVideo } from './media.js';
import './tooltip.js';
import { startFollower, liveActive, memoSender } from './live.js';
import { quickMemo } from './quickmemo.js';
import { cropCanvas } from './mix.js';

const params = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
// 카카오톡 안의 브라우저로 열렸으면 휴대폰의 기본 브라우저(새 창)로 다시 열기
if (/KAKAOTALK/i.test(navigator.userAgent) && !sessionStorage.getItem('kkOut')) {
  sessionStorage.setItem('kkOut', '1');
  location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href);
}
const DEP = params.get('s') || 'AKfycbwHOLKGkWo_qeHH8pbK66S5bIkETsMD5_46DlpMZIKf9pD-9MO1ZjtZKrTpaxzfk8L3Lw', CID = params.get('c'), TOK = params.get('t'), KIND = params.get('k') || '', AID = params.get('a') || '';
const API = DEP ? `https://script.google.com/macros/s/${DEP}/exec` : '';
const main = $('#shareMain');
let LIVE_C = CID;   // 실시간 따라가기 방 이름(곡 공유는 인도자가 그 곡만 프레젠테이션할 때의 이름 'one_곡id')
let showAnno = true;
const fileCache = new Map();
const annoCache = new Map();

// ---- 이 기기에 다운받기(앱 없이 링크로 볼 때도 인터넷 없이 열리게) ----
const ODB = 'sela-share-offline';
function idb() {
  return new Promise((ok, no) => { const r = indexedDB.open(ODB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
}
async function kv(mode, fn) {
  const d = await idb();
  return new Promise((ok, no) => { const t = d.transaction('kv', mode); const req = fn(t.objectStore('kv')); t.oncomplete = () => ok(req && req.result); t.onerror = () => no(t.error); });
}
const kvGet = k => kv('readonly', st => st.get(k)).catch(() => undefined);
const kvPut = (k, v) => kv('readwrite', st => st.put(v, k));
const OKEY = `${CID}:${TOK}`;
let offlineData = null;   // 다운받아 둔 콘티(인터넷 안 될 때 사용)

async function call(action, extra = {}) {
  const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, c: CID, t: TOK, k: KIND, a: AID, ...extra }) });
  const data = JSON.parse(await res.text());
  if (!data.ok) throw new Error(data.error || '불러오지 못했어요');
  return data;
}
function getFile(id) {
  if (!fileCache.has(id)) {
    const net = () => call('sharedFile', { id }).then(r => base64ToBlob(r.data, r.mime));
    // 다운받아 둔 파일이 있으면 그것부터(빠르고 인터넷 없어도 됨)
    const p = kvGet(`${OKEY}:f:${id}`).then(b => b || net());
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
  let data, fromSaved = false;
  const savedRec = await kvGet(`${OKEY}:data`);
  try { data = await call('shared'); }
  catch (e) {
    if (!savedRec) return fail(navigator.onLine ? e.message : '인터넷에 연결되어 있지 않아요. 이 콘티는 아직 이 기기에 다운받지 않았어요.');
    data = savedRec.data; fromSaved = true;
  }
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
  if (isSong) { document.body.classList.add('song-share'); LIVE_C = 'one_' + CID; }
  const s0 = isSong ? songsById.get(conti.items[0].songId) : null;
  main.innerHTML = `
    ${isSong ? `<nav class="song-tabs" role="tablist"><button role="tab" data-st="info" class="on"><i data-lucide="music"></i>곡 정보</button><button role="tab" data-st="live"><span class="lv-dot"></span>함께 보기</button></nav>
    <section class="card live-tab">
      <h1>${esc(conti.title || '')}</h1>
      <button class="btn present-big live-big" id="btnFollow"><span class="lv-dot"></span>함께 보기 시작<small class="lf-sub">인도자가 넘기는 화면을 함께 봐요</small></button>
      <ul class="jg-merits">
        <li><b>📄 악보가 저절로 넘어가요</b>인도자가 넘기는 대로 내 화면도 함께 넘어가요.</li>
        <li><b>✏️ 실시간 메모</b>인도자가 표시한 것이 내 화면에도 바로 보여요.</li>
        <li><b>↩️ 잠깐 다른 곳을 봐도 괜찮아요</b>「인도자 화면으로」를 누르면 다시 따라가요.</li>
      </ul>
    </section>` : ''}
    <section class="share-head card">
      <div class="sc-date">${isSong ? '악보 공유' + (s0 && s0.artist ? ' · ' + esc(s0.artist) : '') : esc(fmtDate(conti.date)) + (conti.service ? ' · ' + esc(conti.service) : '')}</div>
      <h1>${esc(conti.title || '찬양 콘티')}</h1>
      ${isSong && s0 ? `<div class="badges" style="margin-top:6px"><span class="badge key">${esc(keyName(s0.key, s0.mode))}</span>${s0.bpm ? `<span class="badge">${esc(s0.bpm)} BPM</span>` : ''}${s0.songForm ? `<span class="so-flow">${esc(s0.songForm)}</span>` : ''}</div>` : ''}
      ${conti.leader ? `<div class="sc-leader">인도 ${esc(conti.leader)}</div>` : ''}
      ${conti.memo ? `<p class="share-memo">${esc(conti.memo).replace(/\n/g, '<br>')}</p>` : ''}
      ${fromSaved ? `<div class="offline-note"><i data-lucide="wifi-off"></i>인터넷 없이 <b>${esc(new Date(savedRec.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</b>에 다운받아 둔 악보를 보여 주고 있어요</div>` : ''}
      <div class="present-row">
        <button class="btn primary present-big" id="btnPresent"><i data-lucide="monitor-play"></i>예배용 전자악보로 보기<small>전체 화면 · 화면 터치나 페달로 넘기기</small></button>
        <button class="btn present-big dl-big ${savedRec ? 'saved' : ''}" id="btnSaveOffline"><i data-lucide="${savedRec ? 'circle-check' : 'download'}"></i><span class="dl-t">${savedRec ? '이 기기에 다운받음' : '이 기기에 다운받기'}</span><small class="dl-sub">${savedRec ? '눌러서 최신 주석으로 다시 받기' : '인터넷이 안 될 때도 주석 있는 악보 보기'}</small></button>
        ${isSong ? '' : `<button class="btn present-big live-big" id="btnFollow"><span class="lv-dot"></span>실시간 따라가기<small class="lf-sub">인도자가 넘기는 화면을 함께 봐요</small></button>`}
      </div>
    </section>
    <div class="share-layout">
      <section class="card share-order">
        <h2><i data-lucide="list-music"></i>찬양 순서 <small>${items.length}곡</small></h2>
        <ol>${items.map((it, i) => {
          const s = songsById.get(it.songId);
          const flow = it.flow || songFormOf(s);
          return `<li>
            <span class="num">${i + 1}</span>
            <div class="so-body">
              <a href="#song-${i + 1}" class="so-title">${esc(s.title)}</a>
              <div class="badges"><span class="badge key">${esc(it.key ? keyName(it.key, s.mode) : keyName(s.key, s.mode))}</span>${s.bpm ? `<span class="badge">${esc(s.bpm)} BPM</span>` : ''}${s.tempo ? `<span class="badge tempo-${esc(s.tempo)}">${tempoLabel(s.tempo)}</span>` : ''}</div>
              ${flow ? `<div class="so-flow">${esc(flow)}</div>` : ''}
              ${it.memo ? `<div class="so-memo">💬 ${esc(it.memo)}</div>` : ''}
              ${(it.mix || []).map((m, mi) => { const ms = songsById.get(m.songId); return ms ? `<div class="so-mix"><span class="mix-no">${i + 1}-${mi + 2}</span><b>${esc(ms.title)}</b> <span class="badge key">${esc(keyName(m.key || ms.key, ms.mode))}</span></div>` : ''; }).join('')}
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
          <h3><span class="num">${(it.mix || []).length ? `${i + 1}-1` : i + 1}</span>${esc(s.title)} <span class="badge key">${esc(it.key ? keyName(it.key, s.mode) : keyName(s.key, s.mode))}</span></h3>
          ${s.pages.map((p, pi) => `<div class="ss-page" data-i="${i}" data-pi="${pi}"><div class="ss-ph" style="aspect-ratio:${p.w || 1000}/${p.h || 1400}"><span class="spinner"></span></div></div>`).join('')}
          ${(it.mix || []).map((m, mi) => { const ms = songsById.get(m.songId); if (!ms) return ''; const mpi = (m.crop && m.crop.pi) || 0, mp = ms.pages[mpi]; if (!mp) return ''; const cr = m.crop && m.crop.w < 0.999 ? m.crop : { w: 1, h: 1 };
            return `<h3 class="ss-mix"><span class="num mix">${i + 1}-${mi + 2}</span>${esc(ms.title)} <span class="badge key">${esc(keyName(m.key || ms.key, ms.mode))}</span></h3>
              <div class="ss-page" data-i="${i}" data-pi="${mpi}" data-m="${mi}"><div class="ss-ph" style="aspect-ratio:${(mp.w || 1000) * cr.w}/${(mp.h || 1400) * cr.h}"><span class="spinner"></span></div></div>`; }).join('')}
        </article>`;
      }).join('')}
    </section>
    <section class="card join-guide">
      ${isSong ? '' : `<h2><i data-lucide="list-ordered"></i>오늘 찬양 한눈에</h2>
      <ol class="jg-order">${items.map((it, i) => { const s = songsById.get(it.songId); return `<li><b>${esc(s.title)}</b> <span class="badge key">${esc(it.key ? keyName(it.key, s.mode) : keyName(s.key, s.mode))}</span>${(it.mix || []).map((m, mi) => { const ms = songsById.get(m.songId); return ms ? `<div class="so-mix"><span class="mix-no">${i + 1}-${mi + 2}</span>${esc(ms.title)} <span class="badge key">${esc(keyName(m.key || ms.key, ms.mode))}</span></div>` : ''; }).join('')}</li>`; }).join('')}</ol>
      <h2 class="jg-live-h"><span class="lv-dot"></span>실시간 예배로 함께 보기</h2>
      <p class="muted">예배가 시작되면 위의 <b>「실시간 따라가기」</b>만 누르세요. 앱 설치나 로그인 없이 이 링크로 바로 돼요.</p>
      <ul class="jg-merits">
        <li><b>📄 악보가 저절로 넘어가요</b>인도자가 넘기는 대로 모두의 화면이 함께 넘어가서, 지금 어디를 부르는지 찾느라 헤매지 않아요.</li>
        <li><b>✏️ 실시간 메모</b>인도자가 "여기서 반복", "한 키 올림"처럼 표시하면 <b>모두의 화면에 바로</b> 보여요. 단원이 표시한 것도 함께 보여서 즉석 소통이 돼요. (저장되지 않아요)</li>
        <li><b>↩️ 잠깐 다른 곳을 봐도 괜찮아요</b>직접 넘겨 보다가 「인도자 화면으로」를 누르면 다시 따라가요.</li>
        <li><b>🔒 예배에만 집중</b>화면이 꺼지지 않고, 오른쪽·왼쪽 터치나 블루투스 페달로도 넘길 수 있어요.</li>
        <li><b>📥 인터넷이 약한 곳도 OK</b>「이 기기에 다운받기」를 미리 눌러 두면 주석 있는 악보를 인터넷 없이 볼 수 있어요.</li>
      </ul>`}
      <div class="jg-app">
        <div><b>📲 셀라찬양단원이라면 앱으로 더 편하게 (선택)</b><p class="muted small">팀의 모든 악보·콘티 보기, 내 메모, 콘티 만들기, 레퍼런스 듣기를 한 곳에서. <b>비밀번호 없이</b> 열면 바로 연결돼요.<br>설치: 안드로이드 크롬 ⋮ → 「앱 설치」 · 아이폰 사파리 공유 → 「홈 화면에 추가」</p></div>
        <a class="btn primary" href="./#setup=${encodeURIComponent(DEP)}" target="_blank" rel="noopener"><i data-lucide="smartphone"></i>앱 열기·설치</a>
      </div>
    </section>`;
  icons();
  const setupLink = new URL(`./#setup=${DEP}`, location.href).href;
  { const oa = $('#openApp'); if (oa) oa.href = setupLink; }

  const ref = createRefPanel($('#shareRef'));
  ref.update(conti, songsById);
  if (!items.some(it => itemVideo(it, songsById.get(it.songId))) && !conti.playlist) $('#shareRef').remove();
  main.addEventListener('click', e => {
    const b = e.target.closest('.so-play');
    if (b) { const it = items[+b.dataset.i]; ref.play(itemVideo(it, songsById.get(it.songId)), it.title); $('#shareRef').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    const pg = e.target.closest('.ss-page img');
    if (pg) { const d = pg.closest('.ss-page').dataset; openLightbox(+d.i, +d.pi, d.m != null ? +d.m : undefined); }
  });

  const all = [];
  items.forEach((it, i) => {
    songsById.get(it.songId).pages.forEach((p, pi) => all.push([i, pi]));
    (it.mix || []).forEach((m, mi) => { const ms = songsById.get(m.songId); if (ms && ms.pages[(m.crop && m.crop.pi) || 0]) all.push([i, (m.crop && m.crop.pi) || 0, mi]); });   // 곡 믹스
  });
  // 번호: 믹스가 있는 곡은 1-1, 믹스된 곡은 1-2 …
  const noOf = (a, mi) => mi != null ? `${a + 1}-${mi + 2}` : ((items[a].mix || []).length ? `${a + 1}-1` : `${a + 1}`);
  const songAt = (a, mi) => songsById.get(mi != null ? items[a].mix[mi].songId : items[a].songId);
  const keyAt = (a, mi) => { const it = mi != null ? items[a].mix[mi] : items[a], sg = songAt(a, mi); return keyName(it.key || sg.key, sg.mode); };
  // 악보 그리기(화면에 보일 때 차례대로)
  const urls = new Map();
  async function draw(el) {
    const i = +el.dataset.i, pi = +el.dataset.pi, mi = el.dataset.m != null ? +el.dataset.m : null;
    const it = mi != null ? items[i].mix[mi] : items[i], s = songsById.get(it.songId), p = s.pages[pi];
    const crop = mi != null && it.crop && it.crop.w < 0.999 ? it.crop : null;
    const key = `${i}:${pi}:${showAnno}${mi != null ? ':m' + mi : ''}`;
    try {
      if (!urls.has(key)) {
        const blob = await getFile(p.id);
        const img = await blobToImage(blob);
        const w = p.w || img.naturalWidth, hh = p.h || img.naturalHeight;
        const objs = showAnno ? withTempo(((await annoContent(annoFor(it))).pages || {})[p.id] || [], mi != null ? null : s, pi, w) : [];
        const target = Math.min(2400, Math.max(1200, innerWidth * (devicePixelRatio || 1)));
        const sfI = songFormInfo(it, s, ((await annoContent(annoFor(it))).pages || {})[p.id] || [], { mix: mi != null, pi });
        let c = await renderComposite(img, objs, w, hh, Math.min(crop ? 1.6 : 1, target / (crop ? w * crop.w : w)),
          crop ? { plain: true } : { sf: sfI.text || sfI.head ? sfI : false });
        if (crop) c = cropCanvas(c, crop);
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

  $('#btnPresent').onclick = () => openPresenter(0);
  // 곡 공유: 「곡 정보」 / 「함께 보기」 탭
  const setTab = t => { document.body.classList.toggle('st-live', t === 'live'); $$('.song-tabs [data-st]').forEach(b => b.classList.toggle('on', b.dataset.st === t)); scrollTo(0, 0); };
  if (isSong) { $$('.song-tabs [data-st]').forEach(b => b.onclick = () => setTab(b.dataset.st)); setTab(params.get('live') === '1' ? 'live' : 'info'); }
  if (params.get('live') === '1') setTimeout(() => openPresenter(0, { follow: true }), 300);   // 카톡 카드의 「실시간 따라가기」
  else if (params.get('present') === '1') setTimeout(() => openPresenter(0), 300);   // 카톡 카드의 「콘티·악보 보기」: 바로 전자악보(프리젠테이션)
  // 이 기기에 다운받기: 콘티 정보 + 악보 사진 + 주석 파일을 브라우저 저장소에
  $('#btnSaveOffline').onclick = async () => {
    const b = $('#btnSaveOffline'), sub = $('.dl-sub', b);
    if (!navigator.onLine || fromSaved) return toast(savedRec ? '이미 이 기기에 다운받아 두었어요. 인터넷이 될 때 다시 누르면 최신으로 받아요' : '인터넷에 연결된 뒤 눌러 주세요');
    b.disabled = true;
    const ids = [];
    items.forEach(it => { [it.songId, ...(it.mix || []).map(m => m.songId)].forEach(sid => { const s = songsById.get(sid); if (s) s.pages.forEach(p => ids.push(p.id)); }); });
    annos.forEach(a => ids.push('anno_' + a.id));
    let n = 0, bad = 0;
    for (const id of ids) {
      try { const blob = await call('sharedFile', { id }).then(r => base64ToBlob(r.data, r.mime)); await kvPut(`${OKEY}:f:${id}`, blob); fileCache.set(id, Promise.resolve(blob)); }
      catch { bad++; }
      sub.textContent = `받는 중… ${++n} / ${ids.length}`;
    }
    annoCache.clear(); urls.clear();
    if (bad) { sub.textContent = `${bad}개를 받지 못했어요 — 다시 눌러 주세요`; b.disabled = false; return; }
    await kvPut(`${OKEY}:data`, { at: Date.now(), data });
    try { navigator.storage && navigator.storage.persist && await navigator.storage.persist(); } catch {}
    b.classList.add('saved'); b.innerHTML = '<i data-lucide="circle-check"></i><span class="dl-t">이 기기에 다운받음</span><small class="dl-sub">인터넷 없이 이 링크를 열어도 주석 있는 악보가 보여요</small>';
    icons(); b.disabled = false;
    toast('다운받기 완료! 인터넷이 안 될 때도 이 링크로 볼 수 있어요', 'ok');
  };
  if ($('#btnFollow')) {
    $('#btnFollow').onclick = () => openPresenter(0, { follow: true });
    // 지금 진행 중인지 가끔 확인해서 알려 주기
    const peek = async () => {
      if (document.querySelector('.presenter')) return;
      try {
        const r = await call('liveGet', { c: LIVE_C });
        const on = liveActive(r.live, r.now);
        $('#btnFollow').classList.toggle('on-air', on);
        $('.lf-sub').textContent = on ? `지금 ${r.live.lead || '인도자'}님이 진행 중이에요 · 눌러서 함께 보기` : '인도자가 넘기는 화면을 함께 봐요';
      } catch (e) { if (/알 수 없는 요청|팀 비밀번호/.test(e.message)) { clearInterval(peekT); } }
    };
    peek(); const peekT = setInterval(peek, 20000);
  }
  $('#presentTop')?.addEventListener('click', () => openPresenter(0));

  // ---- 예배용 전자악보(프리젠테이션 모드) ----
  const NEXT_KEYS = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'MediaTrackNext', 'n', 'N'];
  const PREV_KEYS = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'MediaTrackPrevious', 'p', 'P'];
  // 전자악보(프리젠테이션)용: 앱과 똑같이 송폼은 악보 그림에서 빼고 위쪽 띠에 굵은 파란 글씨로
  const presCache = new Map();
  function presPage(a, b, mi) {
    const key = `P${a}:${b}:${mi}:${showAnno}`;
    if (!presCache.has(key)) presCache.set(key, (async () => {
      const mx = mi != null ? items[a].mix[mi] : null;
      const it = mx ? { ...mx, flow: songsById.get(mx.songId).title } : items[a], s = songsById.get(it.songId), p = s.pages[b];
      const crop = mx && mx.crop && mx.crop.w < 0.999 ? mx.crop : null;
      const img = await blobToImage(await getFile(p.id));
      const w = p.w || img.naturalWidth, hh = p.h || img.naturalHeight;
      const all0 = withTempo(((await annoContent(annoFor(it))).pages || {})[p.id] || [], mx ? null : s, b, w);
      const sfo = all0.find(o => o.sf);
      const objs = showAnno ? all0.filter(o => !o.sf) : [];
      if (sfo && !crop) objs.push(sfo);
      const sfInfo = songFormInfo(it, s, all0, { mix: !!mx, pi: b }), sfText = sfInfo.text;
      const target = Math.min(2600, Math.max(1200, Math.max(innerWidth, innerHeight) * (devicePixelRatio || 1)));
      // 편집기와 똑같이: 송폼 글자상자·악보 밖 주석까지 한 그림으로 (곡 믹스 부분만 띠로 따로)
      let c = await renderComposite(img, objs, w, hh, Math.min(crop ? 1.6 : 1, target / Math.max(crop ? w * crop.w : w, crop ? hh * crop.h : hh)), crop ? { plain: true } : { sf: sfText || sfInfo.head ? sfInfo : false });
      if (crop) c = cropCanvas(c, crop);
      return { url: URL.createObjectURL(await canvasToBlob(c, 'image/jpeg', 0.9)), sf: crop ? sfBandText(sfInfo) : '', pos: sfInfo.pos, color: sfInfo.color };
    })());
    const pr = presCache.get(key); pr.catch(() => presCache.delete(key)); return pr;
  }
  async function pageUrl(a, b) {
    const key = `${a}:${b}:${showAnno}`;
    if (!urls.has(key)) await draw($(`.ss-page[data-i="${a}"][data-pi="${b}"]`));
    return urls.get(key) || '';
  }
  function openPresenter(startSong = 0, { follow = false } = {}) {
    let k = Math.max(0, all.findIndex(([a]) => a === startSong));
    let two = localStorage.getItem('shPresTwo') === '1';
    const pv = h(`<div class="presenter">
      <div class="v-ctitle">${esc([data.conti && data.conti.date, data.conti && data.conti.title].filter(Boolean).join(' · '))}</div>
      <div class="pr-stage"><div class="pr-pages"></div></div>
      <div class="pr-zone prev" aria-label="이전 쪽"></div><div class="pr-zone next" aria-label="다음 쪽"></div>
      <div class="pr-bar top">
        <button class="pr-btn pr-close" title="닫기"><i data-lucide="x"></i></button>
        <div class="pr-info"></div>
        <button class="pr-btn pr-list" title="곡 목록"><i data-lucide="list-music"></i><span>곡 목록</span></button>
        <button class="pr-btn tools-btn" title="연주 도구: 메트로놈·튜너·건반·코드 따기"><span class="tb-emoji" aria-hidden="true">🧰</span><span>연주</span></button>
        ${items.some(it => itemVideo(it, songsById.get(it.songId))) ? '<button class="pr-btn pr-listen" title="이 곡 레퍼런스 듣기(크게·작게·소리만)"><i data-lucide="headphones"></i><span>듣기</span></button>' : ''}
        <button class="pr-btn pr-anno" title="주석 켜기/끄기"><i data-lucide="pen-line"></i><span></span></button>
        <button class="pr-btn pr-two" title="가로 화면에서 두 쪽씩 보기"><i data-lucide="book-open"></i><span>두 쪽</span></button>
        <button class="pr-btn pr-full" title="전체 화면"><i data-lucide="maximize"></i></button>
      </div>
      <div class="pr-bar bottom"><span class="pr-count"></span><span class="pr-next"></span></div>
      <div class="pr-drawer" hidden><b>곡 목록</b>${items.map((it, i) => { const s = songsById.get(it.songId); return `<button data-song="${i}"><span class="num">${i + 1}</span>${esc(s.title)}<span class="badge key">${esc(it.key ? keyName(it.key, s.mode) : keyName(s.key, s.mode))}</span></button>`; }).join('')}</div>
      ${follow ? '<div class="v-live follow"><span class="lv-dot"></span><span class="lv-text">인도자 화면에 연결하는 중…</span><button class="lv-back" hidden>인도자 화면으로</button></div>' : ''}
      <div class="pr-hint">${follow ? '인도자가 넘기면 자동으로 넘어가요 · 직접 넘겨 봐도 「인도자 화면으로」를 누르면 다시 따라가요' : '화면 오른쪽을 누르면 다음 쪽, 왼쪽은 이전 쪽 · 가운데를 누르면 메뉴'}</div>
    </div>`);
    document.body.appendChild(pv); document.body.classList.add('no-scroll'); icons();
    let memoOut = null;
    const qm = quickMemo(pv, $('.pr-stage', pv), { canDraw: follow, label: '실시간 메모', onChange: () => { if (memoOut) memoOut.send(qm.packAll()); } });   // 실시간 메모: 모두의 표시를 함께 봄
    let wake = null;
    const lockWake = async () => { try { wake = await navigator.wakeLock?.request('screen'); } catch {} };
    lockWake();
    const onVis = () => { if (document.visibilityState === 'visible') lockWake(); };
    document.addEventListener('visibilitychange', onVis);
    const twoNow = () => two && innerWidth > innerHeight * 1.15;
    let barT = null;
    const showBars = (ms = 3200) => { pv.classList.add('bars'); clearTimeout(barT); barT = setTimeout(() => { if (!$('.pr-drawer', pv).hidden) return; pv.classList.remove('bars'); }, ms); };
    const show = async () => {
      const step = twoNow() ? 2 : 1;
      const [a, , mi] = all[k], it = mi != null ? items[a].mix[mi] : items[a], s = songAt(a, mi);
      const flow = mi != null ? songFormOf(s, it.part) : (it.flow || songFormOf(s));   // 믹스 곡은 그 곡 자체 송폼만(부분 이름 C 등은 빼고)
      $('.pr-info', pv).innerHTML = `<b>${noOf(a, mi)}. ${esc(s.title)}</b><span class="badge key">${esc(keyAt(a, mi))}</span>${flow ? `<span class="flow">${esc(flow)}</span>` : ''}`;
      const ks = [k]; if (step === 2 && all[k + 1]) ks.push(k + 1);
      $('.pr-count', pv).textContent = `${ks.map(x => x + 1).join('–')} / ${all.length}`;
      const nx = all[ks[ks.length - 1] + 1];
      { const isNew = nx && (nx[0] !== a || nx[2] !== mi);   // 다음 곡 또는 이어 부를 믹스 부분
        $('.pr-next', pv).innerHTML = isNew ? `다음 <b>${noOf(nx[0], nx[2])}. ${esc(songAt(nx[0], nx[2]).title)}</b> <span class="pk pr-key">${esc(keyAt(nx[0], nx[2]))}</span>` : (nx ? '' : '마지막 쪽이에요'); }
      $('.pr-anno span', pv).textContent = showAnno ? '주석 끄기' : '주석 켜기';
      $('.pr-two', pv).classList.toggle('on', two);
      $$('.pr-drawer [data-song]', pv).forEach(b => b.classList.toggle('on', +b.dataset.song === a));
      const box = $('.pr-pages', pv);
      box.classList.toggle('two', ks.length === 2);
      const rs = await Promise.all(ks.map(x => presPage(...all[x])));
      box.innerHTML = rs.map(r => `<div class="pr-page ${r.pos === 'bottom' ? 'sf-bottom' : ''}">${r.sf ? `<div class="v-sf" style="color:${esc(r.color)}">${esc(r.sf)}</div>` : ''}<img src="${r.url}" alt=""></div>`).join('');
      qm.attach($$('img', box).map((img, n) => { const [ia, ib, im] = all[ks[n]], sg = songAt(ia, im); return { img, key: sg.id + ':' + ((sg.pages[ib] || {}).id || ib) + (im != null ? ':m' + (im + 2) : '') }; }));
      // 다음 쪽 미리 그려 두기
      [ks[ks.length - 1] + 1, ks[ks.length - 1] + 2].forEach(x => { if (all[x]) presPage(...all[x]).catch(() => {}); });
    };
    const go = (d, auto) => {
      if (!auto) userNav();
      const step = twoNow() ? 2 : 1, nk = k + d * step;
      if (nk < 0) { k = 0; toast('첫 쪽이에요'); return; }
      if (nk > all.length - 1) { toast('마지막 쪽이에요'); return; }
      k = nk; show();
    };
    const close = fromPop => {
      pv.remove(); document.body.classList.remove('no-scroll');
      document.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop); document.removeEventListener('visibilitychange', onVis);
      if (memoOut && qm.packAll()) memoOut.clear();
      if (follower) follower.stop();
      qm.destroy(); closeVideo(); closeTools();
      try { wake && wake.release(); } catch {}
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      if (fromPop !== true) history.back();
    };
    const onPop = () => close(true);
    history.pushState({ pr: 1 }, '', location.href); window.addEventListener('popstate', onPop);
    const onKey = e => {
      if (NEXT_KEYS.includes(e.key)) { e.preventDefault(); go(1); }
      else if (PREV_KEYS.includes(e.key)) { e.preventDefault(); go(-1); }
      else if (e.key === 'Escape' && !document.fullscreenElement) close();
    };
    document.addEventListener('keydown', onKey);
    $('.pr-zone.prev', pv).onclick = () => go(-1);
    $('.pr-zone.next', pv).onclick = () => go(1);
    $('.pr-stage', pv).onclick = () => { if (pv.classList.contains('bars')) pv.classList.remove('bars'); else showBars(); };
    $('.pr-close', pv).onclick = () => close();
    const lb = $('.pr-listen', pv);
    if (lb) lb.onclick = e => { e.stopPropagation(); const [a, , mi] = all[k], it = mi != null ? items[a].mix[mi] : items[a], s = songAt(a, mi), v = itemVideo(it, s); if (v) playVideo(v, `${noOf(a, mi)}. ${s.title}`); else toast('이 곡에는 레퍼런스 영상이 없어요'); };
    $('.pr-list', pv).onclick = () => { const d = $('.pr-drawer', pv); d.hidden = !d.hidden; showBars(); };
    $('.pr-drawer', pv).onclick = e => { const b = e.target.closest('[data-song]'); if (!b) return; userNav(); k = all.findIndex(([a]) => a === +b.dataset.song); $('.pr-drawer', pv).hidden = true; show(); showBars(1500); };
    $('.pr-anno', pv).onclick = () => { showAnno = !showAnno; paintAnnoBtn(); show(); showBars(); };
    $('.pr-two', pv).onclick = () => { two = !two; localStorage.setItem('shPresTwo', two ? '1' : '0'); if (two && innerWidth <= innerHeight * 1.15) toast('두 쪽 보기는 화면을 가로로 돌렸을 때 적용돼요'); show(); showBars(); };
    $('.pr-full', pv).onclick = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else pv.requestFullscreen?.().catch(() => toast('이 기기에서는 전체 화면을 지원하지 않아요')); };
    let sx = null, sy = null;
    pv.addEventListener('touchstart', e => { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } else sx = null; }, { passive: true });
    pv.addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1); sx = null; });
    addEventListener('resize', () => pv.isConnected && show());
    // ---- 실시간 따라가기 ----
    let follower = null, paused = false, lastLive = null, liveErr = '';
    const lv = $('.v-live', pv);
    function paintLive() {
      if (!lv) return;
      $('.lv-text', lv).textContent = liveErr ? liveErr : !lastLive ? '인도자가 시작하기를 기다리는 중…' : lastLive.end ? '인도자가 실시간을 끝냈어요' : paused ? '직접 넘겨 보는 중' : `LIVE · ${lastLive.lead || '인도자'} 화면을 따라가는 중`;
      lv.classList.toggle('paused', !!(paused || !lastLive || lastLive.end));
      lv.classList.toggle('err', !!liveErr);
      $('.lv-back', lv).hidden = !(paused && lastLive && !lastLive.end);
    }
    function userNav() { if (follow && !paused && lastLive && !lastLive.end) { paused = true; paintLive(); } }
    const followTo = l => {
      let t = l.p < 0 ? all.findIndex(([a, b, mi]) => a === l.i && mi === -l.p - 2) : all.findIndex(([a, b, mi]) => mi == null && songsById.get(items[a].songId).id === l.sid && b === l.p);
      if (t < 0) t = all.findIndex(([a, b, mi]) => mi == null && a === l.i && b === l.p);
      if (t >= 0 && t !== k) { k = t; show(); }
    };
    if (follow) {
      follower = startFollower({ call: (a, p) => call(a, p), contiId: LIVE_C,
        onLive: l => { lastLive = l; if (l && !l.end && !paused) followTo(l); if (!l || l.end) qm.setRemotes({}); paintLive(); },
        onMemos: m => { const o = { ...m }; delete o[follower && follower.me]; qm.setRemotes(o); },
        onStatus: st => { liveErr = st.ok ? '' : st.needUpdate ? '인도자 쪽 서버가 아직 실시간 기능을 지원하지 않아요' : '연결이 불안정해요 · 다시 연결하는 중…'; paintLive(); } });
      memoOut = memoSender({ call: (a, p) => call(a, p), contiId: LIVE_C, me: follower.me, onFail: e => { if (!pv._mw) { pv._mw = 1; toast('실시간 메모를 보내지 못했어요', 'error'); } } });
      $('.lv-back', lv).onclick = e => { e.stopPropagation(); paused = false; if (lastLive) followTo(lastLive); paintLive(); };
      paintLive();
    }
    const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
    if (!standalone && pv.requestFullscreen && !document.fullscreenElement) pv.requestFullscreen().catch(() => {});
    show(); showBars(4500);
    setTimeout(() => $('.pr-hint', pv)?.remove(), 4500);
  }

  // 주석 보이기/숨기기(악보에 적어 둔 코드·메모·표시) — 버튼 모양으로 지금 상태를 알 수 있게
  const paintAnnoBtn = () => { const b = $('#toggleAnno'); b.classList.toggle('on', showAnno); b.innerHTML = `<i data-lucide="${showAnno ? 'eye' : 'eye-off'}"></i><span>${showAnno ? '주석 켜짐' : '주석 꺼짐'}</span>`; icons(); };
  $('#toggleAnno').onclick = () => {
    showAnno = !showAnno; paintAnnoBtn();
    $$('.ss-page').forEach(el => { if (el.dataset.loading) queue = queue.then(() => draw(el)); });
    toast(showAnno ? '주석을 다시 보여 줘요' : '주석을 숨기고 악보만 보여 줘요');
  };

  // 크게 보기(좌우로 넘기기)
  function openLightbox(i, pi, m) {
    let k = all.findIndex(([a, b, mi]) => a === i && b === pi && mi === m);
    const lb = h(`<div class="viewer"><div class="v-top"><button class="icon-btn v-close"><i data-lucide="x"></i></button><div class="v-info"></div></div>
      <div class="v-stage"><img alt=""></div>
      <button class="v-nav prev"><i data-lucide="chevron-left"></i></button><button class="v-nav next"><i data-lucide="chevron-right"></i></button><div class="v-dots"></div></div>`);
    document.body.appendChild(lb); document.body.classList.add('no-scroll'); icons();
    const show = async () => {
      const [a, b, mi] = all[k], it = mi != null ? items[a].mix[mi] : items[a], s = songAt(a, mi);
      $('.v-info', lb).innerHTML = `<b>${noOf(a, mi)}. ${esc(s.title)}</b><span class="badge key">${esc(it.key ? keyName(it.key, s.mode) : keyName(s.key, s.mode))}</span>${(mi != null ? songFormOf(s, it.part) : (it.flow || songFormOf(s))) ? `<span class="flow">${esc(mi != null ? songFormOf(s, it.part) : (it.flow || songFormOf(s)))}</span>` : ''}`;
      $('.v-dots', lb).textContent = `${k + 1} / ${all.length}`;
      $('.prev', lb).style.visibility = k > 0 ? 'visible' : 'hidden';
      $('.next', lb).style.visibility = k < all.length - 1 ? 'visible' : 'hidden';
      const mk = mi != null ? ':m' + mi : '';
      const el = $(`.ss-page[data-i="${a}"][data-pi="${b}"]${mi != null ? `[data-m="${mi}"]` : ':not([data-m])'}`);
      if (!urls.has(`${a}:${b}:${showAnno}${mk}`)) await draw(el);
      $('.v-stage img', lb).src = urls.get(`${a}:${b}:${showAnno}${mk}`) || '';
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
// 인터넷 없이 이 링크를 다시 열 수 있도록 페이지 파일도 저장
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
  // 새 버전이 깔리면(카톡으로 다시 열 때 예전 화면이 남지 않게) 열자마자 한 번만 새로 고침
  const had = !!navigator.serviceWorker.controller, t0 = Date.now();
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && Date.now() - t0 < 30000 && !sessionStorage.getItem('swReloaded')) { sessionStorage.setItem('swReloaded', '1'); location.reload(); } });
}
start();
