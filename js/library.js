// 악보 라이브러리: 목록·검색·필터(키/빠르기/주제/가사), 업로드, 곡 정보 입력, 가사 인식(OCR)
import { $, $$, h, esc, icons, toast, modal, confirmDialog, promptDialog, parseYouTube, KEYS, KEY_LABEL, keyName, TEMPOS, tempoLabel, tempoFromBpm, THEMES, textMatch, lyricSnippet, normalizeImage, makeThumb, uid, loadScript, blobToImage } from './util.js';
import { listSongs, saveSong, deleteSong, getFile, addFile, trashFiles, getSong, cfg as storeCfg } from './store.js';
import { shareDialog } from './shareui.js';
import { ytButton } from './media.js';
import { sfBuilder } from './sfbuilder.js';
import { analyzeScore, findYouTube, ytSearchUrl, cleanVideoTitle, videoSongForm, pageJpeg, aiReady, AI_HINT, lastVideoMeta } from './autofill.js';
import { polishLyrics, aiLyricsFromImages } from './lyrics.js';

/* ---------- 썸네일 ---------- */
const thumbUrls = new Map();
export async function thumbUrl(song) {
  const id = song.thumbId;
  if (!id) return '';
  if (thumbUrls.has(id)) return thumbUrls.get(id);
  try {
    const b = await getFile(id);
    if (!b) return '';
    const u = URL.createObjectURL(b);
    thumbUrls.set(id, u);
    return u;
  } catch { return ''; }
}
// 썸네일은 화면에 보일 때만 불러옴(곡이 수천 곡이어도 가볍게)
let thumbIO = null;
const thumbSongs = new WeakMap();
async function loadThumb(img) {
  const s = thumbSongs.get(img); if (!s) return;
  const u = await thumbUrl(s);
  if (u) { img.src = u; img.classList.add('loaded'); }
}
export function fillThumbs(root, songsById) {
  if (!thumbIO && 'IntersectionObserver' in window) thumbIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { thumbIO.unobserve(e.target); loadThumb(e.target); } }), { rootMargin: '400px' });
  $$('img[data-thumb]', root).forEach(img => {
    const s = songsById.get(img.dataset.thumb);
    if (!s || img.dataset.thumbOn) return;
    img.dataset.thumbOn = '1'; thumbSongs.set(img, s);
    if (thumbIO) thumbIO.observe(img); else loadThumb(img);
  });
}
// 긴 목록은 나눠서 보여 줌
export const PAGE_SIZE = 150;
export function cardsPaged(arr, f, opts, limit) {
  const shown = arr.slice(0, limit);
  return shown.map(s => songCard(s, f, opts)).join('') + (arr.length > limit ? `<button class="btn ghost more-cards" type="button">${arr.length - limit}곡 더 보기</button>` : '');
}

/* ---------- 필터 ---------- */
export const FAV = '즐겨찾기';
export function newFilter() {
  return { folder: '', q: '', scope: 'all', keys: new Set(), mode: '', tempos: new Set(), themes: new Set(), sort: 'title', group: '' };
}

/* ---------- 통합 검색: 제목·아티스트·가사·주제·폴더·송폼·키·빠르기 ----------
   여러 낱말은 모두 맞는 곡만(예: "G 빠름 감사"). 키·BPM·빠르기 낱말은 뜻으로 찾음 */
const ENH = { DB: 'C#', 'D#': 'Eb', GB: 'F#', 'G#': 'Ab', 'A#': 'Bb', CB: 'B', 'E#': 'F', FB: 'E', 'B#': 'C' };
function keyToken(t) {
  const m = t.replace(/[♯＃]/g, '#').replace(/♭/g, 'b').replace(/^키|키$/g, '').match(/^([A-Ga-g])([#b]?)(m|min|minor)?$/);
  if (!m) return null;
  let k = m[1].toUpperCase() + m[2];
  k = ENH[k.toUpperCase()] || k;
  if (!KEYS.includes(k)) return null;
  return { key: k, minor: !!m[3] };
}
const TEMPO_WORDS = { slow: ['느림', '느린', '느리게', '슬로우', 'slow', '발라드'], mid: ['보통', '중간', '미디엄', 'mid', 'medium'], fast: ['빠름', '빠른', '빠르게', '패스트', 'fast', '신나는'] };
const MODE_WORDS = { minor: ['단조', '마이너', 'minor'], major: ['장조', '메이저', 'major'] };
function songText(s) {
  return [s.title, s.artist, s.lyrics, s.songForm, (s.themes || []).join(' '), (s.folders || []).join(' '), keyName(s.key, s.mode), s.bpm ? s.bpm + 'bpm' : '', tempoLabel(s.tempo)].filter(Boolean).join(' ¦ ');
}
function tokenMatch(s, t) {
  const low = t.toLowerCase();
  const k = keyToken(t);
  if (k) return s.key === k.key && ((s.mode || 'major') === 'minor') === k.minor;
  for (const [id, ws] of Object.entries(TEMPO_WORDS)) if (ws.includes(low)) return s.tempo === id || (s.bpm && tempoFromBpm(s.bpm) === id);
  for (const [id, ws] of Object.entries(MODE_WORDS)) if (ws.includes(low)) return (s.mode || 'major') === id && !!s.key;
  let m = low.match(/^(\d{2,3})\s*(?:bpm)?$/);
  if (m) return s.bpm === +m[1] || textMatch(songText(s), t);
  m = low.match(/^(\d{2,3})\s*[~-]\s*(\d{2,3})(?:bpm)?$/);
  if (m) return !!s.bpm && s.bpm >= +m[1] && s.bpm <= +m[2];
  return textMatch(songText(s), t);
}
const PH = { all: '제목·가사·주제·코드·빠르기 검색 (예: G 빠름 감사, ㅇㄹㄷ)', key: '코드(키) 검색 (예: G, Am, Bb — 여러 개는 띄어서)', title: '제목·아티스트 검색 (초성 가능: ㅈㄴㅇ)', lyrics: '가사 검색 (예: 은혜 놀라워)' };
export function searchMatch(s, q, scope = 'all') {
  q = q.trim(); if (!q) return true;
  if (scope === 'key') {
    const toks = q.split(/[\s,]+/).filter(Boolean);
    return toks.some(t => { const k = keyToken(t); return k ? s.key === k.key && ((s.mode || 'major') === 'minor') === k.minor : textMatch(keyName(s.key, s.mode), t); });
  }
  if (scope === 'title') return textMatch(s.title + ' ' + (s.artist || ''), q);
  if (scope === 'lyrics') return textMatch(s.lyrics, q) || q.split(/\s+/).every(t => textMatch(s.lyrics, t));
  if (textMatch(songText(s), q)) return true;   // 붙어 있는 문구 그대로
  return q.split(/\s+/).filter(Boolean).every(t => tokenMatch(s, t));
}

export function applyFilter(songs, f) {
  const q = f.q.trim();
  let list = songs.filter(s => {
    if (q && !searchMatch(s, q, f.scope)) return false;
    if (f.keys.size && !f.keys.has(s.key)) return false;
    if (f.mode && (s.mode || 'major') !== f.mode) return false;
    if (f.tempos.size && !f.tempos.has(s.tempo)) return false;
    if (f.themes.size && !(s.themes || []).some(t => f.themes.has(t))) return false;
    if (f.folder && !(s.folders || []).includes(f.folder)) return false;
    return true;
  });
  const by = {
    title: (a, b) => a.title.localeCompare(b.title, 'ko'),
    recent: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
    used: (a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0),
    bpm: (a, b) => (a.bpm || 999) - (b.bpm || 999),
    key: (a, b) => KEYS.indexOf(a.key) - KEYS.indexOf(b.key)
  };
  return list.sort(by[f.sort] || by.title);
}

const activeCount = f => f.keys.size + f.tempos.size + f.themes.size + (f.mode ? 1 : 0);

function filterBar(f, allThemes, onChange, { compact = false, songs = [], onNewFolder, onManageFolder } = {}) {
  const el = h(`<div class="filters ${compact ? 'compact' : ''}">
    <div class="filter-top">
      <div class="search-box"><i data-lucide="search"></i><input type="search" enterkeyhint="search" placeholder="${esc(PH[f.scope] || PH.all)}" value="${esc(f.q)}"></div>
      <div class="seg scope">
        <button data-scope="all">전체</button><button data-scope="key">코드</button><button data-scope="title">제목</button><button data-scope="lyrics">가사</button>
      </div>
      <button class="btn ghost toggle-filters"><i data-lucide="sliders-horizontal"></i>필터 <b class="fcount"></b></button>
    </div>
    <div class="folder-row chips"></div>
    <div class="filter-panel">
      <div class="frow"><span class="flabel">키(Key)</span><div class="chips keys">
        ${KEYS.map(k => `<button class="chip" data-key="${k}">${KEY_LABEL[k] || k}</button>`).join('')}
        <span class="sep"></span>
        <button class="chip" data-mode="major">장조</button><button class="chip" data-mode="minor">단조</button>
      </div></div>
      <div class="frow"><span class="flabel">빠르기</span><div class="chips">
        ${TEMPOS.map(t => `<button class="chip" data-tempo="${t.id}">${t.label} <small>${t.range}</small></button>`).join('')}
      </div></div>
      <div class="frow"><span class="flabel">주제</span><div class="chips themes">
        ${allThemes.map(t => `<button class="chip" data-theme="${esc(t)}">${esc(t)}</button>`).join('')}
      </div></div>
      <div class="frow tools">
        <label class="mini">정렬 <select class="sort">
          <option value="title">제목순</option><option value="recent">최근 추가순</option><option value="used">최근 사용순</option><option value="bpm">빠르기(BPM)순</option><option value="key">키순</option>
        </select></label>
        ${compact ? '' : `<label class="mini">묶어 보기 <select class="group">
          <option value="">없음</option><option value="key">키별</option><option value="tempo">빠르기별</option><option value="theme">주제별</option>
        </select></label>`}
        <button class="btn text reset"><i data-lucide="rotate-ccw"></i>필터 초기화</button>
      </div>
    </div>
  </div>`);
  const sync = () => {
    $$('[data-scope]', el).forEach(b => b.classList.toggle('on', b.dataset.scope === f.scope));
    const si = $('.search-box input', el); if (si) si.placeholder = PH[f.scope] || PH.all;
    $$('[data-key]', el).forEach(b => b.classList.toggle('on', f.keys.has(b.dataset.key)));
    $$('[data-mode]', el).forEach(b => b.classList.toggle('on', f.mode === b.dataset.mode));
    $$('[data-tempo]', el).forEach(b => b.classList.toggle('on', f.tempos.has(b.dataset.tempo)));
    $$('[data-theme]', el).forEach(b => b.classList.toggle('on', f.themes.has(b.dataset.theme)));
    $('.sort', el).value = f.sort;
    if ($('.group', el)) $('.group', el).value = f.group;
    const n = activeCount(f);
    $('.fcount', el).textContent = n ? n : '';
  };
  const toggle = (set, v) => set.has(v) ? set.delete(v) : set.add(v);
  let t;
  $('input', el).addEventListener('input', e => { f.q = e.target.value; clearTimeout(t); t = setTimeout(onChange, 150); });
  // 자판의 「검색」(엔터)을 누르면 자판을 내리고 결과 목록이 보이게
  $('input', el).addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault(); clearTimeout(t); f.q = e.target.value; onChange(); e.target.blur();
    setTimeout(() => el.dispatchEvent(new CustomEvent('search-submit', { bubbles: true })), 120);
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.folder !== undefined) { f.folder = f.folder === b.dataset.folder ? '' : b.dataset.folder; el.setFolders(); onChange(); return; }
    if (b.classList.contains('add-folder')) { onNewFolder && onNewFolder(); return; }
    if (b.classList.contains('folder-menu')) { onManageFolder && onManageFolder(f.folder); return; }
    if (b.dataset.scope) f.scope = b.dataset.scope;
    else if (b.dataset.key) toggle(f.keys, b.dataset.key);
    else if (b.dataset.mode) f.mode = f.mode === b.dataset.mode ? '' : b.dataset.mode;
    else if (b.dataset.tempo) toggle(f.tempos, b.dataset.tempo);
    else if (b.dataset.theme) toggle(f.themes, b.dataset.theme);
    else if (b.classList.contains('reset')) { Object.assign(f, newFilter(), { q: f.q, scope: f.scope }); }
    else if (b.classList.contains('toggle-filters')) { el.classList.toggle('open'); return; }
    else return;
    sync(); onChange();
  });
  $('.sort', el).onchange = e => { f.sort = e.target.value; onChange(); };
  if ($('.group', el)) $('.group', el).onchange = e => { f.group = e.target.value; onChange(); };
  // 폴더(즐겨찾기) 줄
  let lastSongs = songs;
  el.setFolders = (list = lastSongs) => {
    lastSongs = list;
    const folders = allFoldersOf(list);
    if (f.folder && !folders.includes(f.folder)) f.folder = '';
    const count = n => list.filter(s => (s.folders || []).includes(n)).length;
    $('.folder-row', el).innerHTML = `<span class="flabel">폴더</span>
      <button class="chip fchip ${!f.folder ? 'on' : ''}" data-folder="">전체 <small>${list.length}</small></button>` +
      folders.map(n => `<button class="chip fchip ${f.folder === n ? 'on' : ''}" data-folder="${esc(n)}">${n === FAV ? '★' : '📁'} ${esc(n)} <small>${count(n)}</small></button>`).join('') +
      (compact ? '' : `<button class="chip add-folder"><i data-lucide="folder-plus"></i>새 폴더</button>`) +
      (!compact && f.folder ? `<button class="chip folder-menu"><i data-lucide="settings-2"></i>폴더 관리</button>` : '');
    icons();
  };
  el.setFolders(songs);
  sync();
  return el;
}

export const filterBarFor = (f, themes, onChange, songs = []) => filterBar(f, themes, onChange, { compact: true, songs });

export function allFoldersOf(songs) {
  const set = new Set();
  songs.forEach(s => (s.folders || []).forEach(x => set.add(x)));
  set.delete(FAV);
  return [FAV, ...[...set].sort((a, b) => a.localeCompare(b, 'ko'))];
}

// 보기 방식: 목록(제목·키·첫 가사) / 사진
// 둘러볼 때는 악보 사진, 검색·필터 결과는 목록이 기본(각각 바꾸면 기억)
let viewCtx = 'browse';
export const isSearching = f => !!(f && (f.q.trim() || f.keys.size || f.mode || f.tempos.size || f.themes.size));
export const setViewCtx = f => { viewCtx = isSearching(f) ? 'search' : 'browse'; };
export const libView = () => localStorage.getItem('libView_' + viewCtx) || (viewCtx === 'search' ? 'list' : 'grid');
export const setLibView = v => localStorage.setItem('libView_' + viewCtx, v);
export const viewToggle = () => `<div class="seg view-toggle" role="group" aria-label="보기 방식"><button type="button" data-view="list" class="${libView() === 'list' ? 'on' : ''}" title="목록으로 보기"><i data-lucide="list"></i>목록</button><button type="button" data-view="grid" class="${libView() === 'grid' ? 'on' : ''}" title="악보 사진으로 보기"><i data-lucide="layout-grid"></i>사진</button></div>`;
export const gridClass = () => 'song-grid' + (libView() === 'list' ? ' as-list' : '');
const firstLine = t => (String(t || '').split('\n').map(l => l.trim()).find(l => l.length >= 2) || '');
function markTitle(title, f) {
  const t = esc(title);
  if (!f || !f.q || f.scope === 'lyrics' || f.scope === 'key') return t;
  for (const w of f.q.trim().split(/\s+/)) {
    if (!w || keyToken(w) || /^[ㄱ-ㅎ]+$/.test(w)) continue;
    const i = title.toLowerCase().indexOf(w.toLowerCase());
    if (i >= 0) return esc(title.slice(0, i)) + '<mark>' + esc(title.slice(i, i + w.length)) + '</mark>' + esc(title.slice(i + w.length));
  }
  return t;
}
function songRow(s, f, { pick, inConti }) {
  const snip = f && f.q && f.scope !== 'title' && f.scope !== 'key' ? (lyricSnippet(s.lyrics, f.q) || f.q.trim().split(/\s+/).map(t => keyToken(t) || /^\d/.test(t) ? '' : lyricSnippet(s.lyrics, t)).find(Boolean) || '') : '';
  const lyric = snip || esc(firstLine(s.lyrics).slice(0, 70));
  const fav = (s.folders || []).includes(FAV);
  const meta = [s.bpm ? s.bpm + ' BPM' : '', s.tempo ? tempoLabel(s.tempo) : '', (s.pages || []).length > 1 ? s.pages.length + '장' : ''].filter(Boolean).join(' · ');
  const keyHit = f && f.q && (f.scope === 'key' || (f.scope === 'all' && f.q.trim().split(/\s+/).some(keyToken)));
  return `<div class="song-card row" data-id="${esc(s.id)}" title="눌러서 악보 보기">
    ${pick ? `<span class="fav-mark c-star">${fav ? '★' : ''}</span>` : `<button class="star c-star ${fav ? 'on' : ''}" title="즐겨찾기(★)">★</button>`}
    <span class="c-key"><span class="badge key ${keyHit ? 'hit' : ''}">${esc(s.key ? keyName(s.key, s.mode) : '—')}</span></span>
    <div class="c-main">
      <div class="c-title"><b>${markTitle(s.title, f)}</b>${inConti ? '<span class="in-conti">콘티에 있음</span>' : ''}</div>
      <div class="c-lyric">${lyric ? '♪ ' + lyric : '<span class="muted">가사 없음</span>'}</div>
      ${s.artist ? `<div class="c-artist">${esc(s.artist)}</div>` : ''}
    </div>
    <span class="c-meta">${esc(meta)}</span>
    <span class="c-yt">${ytButton(s)}</span>
    <span class="c-act">${pick ? `<button class="btn primary sm pick-btn"><i data-lucide="plus"></i>추가</button>` : `<button class="icon-btn more" aria-label="곡 정보 수정" title="곡 정보 수정"><i data-lucide="pencil"></i></button><button class="icon-btn present-one" aria-label="프레젠테이션 보기" title="이 곡만 프레젠테이션 보기"><i data-lucide="presentation"></i></button><button class="icon-btn share-one" aria-label="공유" title="이 곡 공유"><i data-lucide="share-2"></i></button><button class="icon-btn live-one" aria-label="함께 보기" title="함께 보기(인도자·회중)"><i data-lucide="radio"></i></button>`}</span>
  </div>`;
}
export const listHead = () => libView() === 'list' ? `<div class="list-head"><span class="c-star"></span><span class="c-key">코드</span><span class="c-main">제목 · 첫 가사 · 아티스트</span><span class="c-meta">빠르기</span><span class="c-yt">영상</span><span class="c-act"></span></div>` : '';

export function songCard(s, f, { pick = false, inConti = false } = {}) {
  if (libView() === 'list') return songRow(s, f, { pick, inConti });
  const snip = f && f.q && f.scope !== 'title' ? (lyricSnippet(s.lyrics, f.q) || f.q.trim().split(/\s+/).map(t => keyToken(t) || /^\d/.test(t) ? '' : lyricSnippet(s.lyrics, t)).find(Boolean) || '') : '';
  return `<div class="song-card" data-id="${esc(s.id)}">
    <div class="thumb"><img data-thumb="${esc(s.id)}" alt="">${pick ? ((s.folders || []).includes(FAV) ? '<span class="fav-mark">★</span>' : '') : `<button class="star ${(s.folders || []).includes(FAV) ? 'on' : ''}" title="즐겨찾기(★)">★</button>`}<span class="pages">${(s.pages || []).length > 1 ? (s.pages.length + '장') : ''}</span>${parseYouTube(s.youtube) ? ytButton(s, { cls: 'on-thumb' }) : ''}</div>
    <div class="info">
      <div class="title">${esc(s.title)}</div>
      <div class="artist">${esc(s.artist || '')}</div>
      <div class="badges"><span class="badge key">${esc(keyName(s.key, s.mode))}</span>${s.bpm ? `<span class="badge">${esc(s.bpm)} BPM</span>` : ''}${s.tempo ? `<span class="badge tempo-${s.tempo}">${tempoLabel(s.tempo)}</span>` : ''}</div>
      ${(s.themes || []).length ? `<div class="theme-tags">${s.themes.slice(0, 4).map(t => `<span>#${esc(t)}</span>`).join('')}</div>` : ''}
      ${snip ? `<div class="snippet">♪ ${snip}</div>` : ''}
      ${inConti ? '<div class="in-conti">콘티에 있음</div>' : ''}
    </div>
    ${pick ? `<button class="btn primary pick-btn"><i data-lucide="plus"></i>추가</button>` : `<span class="c-acts"><button class="icon-btn more" aria-label="곡 정보 수정"><i data-lucide="pencil"></i></button><button class="icon-btn present-one" aria-label="프레젠테이션 보기" title="이 곡만 프레젠테이션 보기"><i data-lucide="presentation"></i></button><button class="icon-btn share-one" aria-label="공유" title="이 곡 공유"><i data-lucide="share-2"></i></button><button class="icon-btn live-one" aria-label="함께 보기" title="함께 보기(인도자·회중)"><i data-lucide="radio"></i></button></span>`}
  </div>`;
}

export function groupSongs(list, group) {
  if (!group) return [['', list]];
  const map = new Map();
  const add = (k, s) => { if (!map.has(k)) map.set(k, []); map.get(k).push(s); };
  for (const s of list) {
    if (group === 'key') add(s.key ? keyName(s.key, s.mode) : '키 미정', s);
    else if (group === 'tempo') add(s.tempo ? tempoLabel(s.tempo) : '빠르기 미정', s);
    else if (group === 'theme') { if ((s.themes || []).length) s.themes.forEach(t => add('#' + t, s)); else add('주제 없음', s); }
  }
  let entries = [...map.entries()];
  if (group === 'key') entries.sort((a, b) => keyOrder(a[0]) - keyOrder(b[0]));
  if (group === 'tempo') entries.sort((a, b) => ['느림', '보통', '빠름'].indexOf(a[0]) - ['느림', '보통', '빠름'].indexOf(b[0]));
  if (group === 'theme') entries.sort((a, b) => a[0].localeCompare(b[0], 'ko'));
  return entries;
}
const keyOrder = k => { const base = k.replace(/m$/, ''); const i = KEYS.indexOf(base); return i < 0 ? 99 : i * 2 + (k.endsWith('m') ? 1 : 0); };

export async function allThemesOf(songs) {
  const set = new Set(THEMES);
  songs.forEach(s => (s.themes || []).forEach(t => set.add(t)));
  return [...set];
}

// 한 곡만 프레젠테이션(콘티처럼 큰 화면·넘기기·메모·유튜브)
export async function presentSong(s, { live = '' } = {}) {
  const { openViewer } = await import('./viewer.js');
  openViewer({ id: 'one_' + s.id, title: s.title, date: '', leader: localStorage.getItem('leadName') || '', items: [{ id: 'one', songId: s.id, title: s.title, key: '', flow: '', memo: '', annoId: '', youtube: '' }] }, { live });
}

// 함께 보기: 인도자(팀 비밀번호로 연결된 기기) / 회중(따라 보기)
export async function togetherSong(s) {
  const { liveDialog } = await import('./livedlg.js');
  liveDialog({ id: 'one_' + s.id, title: s.title }, (c, { live }) => presentSong(s, { live }), { song: true });
}

/* ---------- 곡 미리 보기(기본 주석까지 들어간 악보를 작은 창으로) ---------- */
export async function previewSongModal(s, { actions, note = '' } = {}) {
  const n = (s.pages || []).length;
  const body = h(`<div class="pv">
    <div class="pv-meta">${s.key ? `<span class="badge key">${esc(keyName(s.key, s.mode))}</span>` : ''}${s.bpm ? `<span class="badge">♩=${s.bpm}</span>` : ''}${s.artist ? `<span class="badge">${esc(s.artist)}</span>` : ''}${s.songForm ? `<span class="pv-form">${esc(s.songForm)}</span>` : ''}</div>
    <div class="pv-pages">${(s.pages || []).map((p, i) => `<div class="pv-page" data-i="${i}"><div class="pv-load">불러오는 중…</div>${n > 1 ? `<span class="pv-no">${i + 1}/${n}</span>` : ''}</div>`).join('') || '<p class="muted">악보 사진이 없어요</p>'}</div>
    ${note ? `<p class="pv-warn">${esc(note)}</p>` : ''}
  </div>`);
  const urls = [];
  const m = modal({ title: s.title, body, className: 'pv-modal', onClose: () => urls.forEach(u => URL.revokeObjectURL(u)), actions });
  const { pageObjects, loadPageImage, renderComposite } = await import('./render.js');
  for (const [i, p] of (s.pages || []).entries()) {
    if (!document.contains(m.el)) break;
    const box = $(`.pv-page[data-i="${i}"]`, body);
    try {
      const { img } = await loadPageImage(p);
      const w = p.w || img.naturalWidth, hh = p.h || img.naturalHeight;
      const objs = await pageObjects(s, '', i).catch(() => []);
      const c = await renderComposite(img, objs, w, hh, Math.min(1, 900 / w), { sf: false });
      const url = URL.createObjectURL(await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85))); urls.push(url);
      $('.pv-load', box).outerHTML = `<img src="${url}" alt="${esc(s.title)} ${i + 1}쪽">`;
    } catch (e) { const l = $('.pv-load', box); if (l) l.textContent = '악보를 불러오지 못했어요'; }
  }
}

/* ---------- 라이브러리 화면 ---------- */
export function createLibrary({ onOpen }) {
  const f = newFilter();
  const listEl = $('#libraryList');
  // 검색창 고정: 위 막대 높이·검색창 높이를 재서 CSS에 알려 줌 + 붙어 있을 때 그림자
  (() => {
    const tb = $('.topbar'), fw = $('#libraryFilters'), root = document.documentElement;
    const barH = () => { if (!tb) return 0; const r = tb.getBoundingClientRect(); return r.width < innerWidth * 0.6 || getComputedStyle(tb).position !== 'sticky' ? 0 : tb.offsetHeight; };   // PC에서는 위 막대가 왼쪽 세로 메뉴가 되므로 0
    const measure = () => { root.style.setProperty('--topbar-h', barH() + 'px'); if (fw) root.style.setProperty('--lf-h', fw.offsetHeight + 'px'); };
    measure(); addEventListener('resize', measure); if (window.ResizeObserver) { const ro = new ResizeObserver(measure); tb && ro.observe(tb); fw && ro.observe(fw); }
    addEventListener('scroll', () => { if (fw) fw.classList.toggle('stuck', fw.getBoundingClientRect().top <= barH() + 1 && scrollY > 10); }, { passive: true });
    // 자판의 「검색」을 누르면 결과 맨 위로(검색창 바로 아래)
    fw && fw.addEventListener('search-submit', () => listEl.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  })();
  let songs = [];
  async function render() {
    songs = await listSongs();
    const filterWrap = $('#libraryFilters');
    if (!filterWrap.firstChild || filterWrap.dataset.themes !== String((await allThemesOf(songs)).length)) {
      const themes = await allThemesOf(songs);
      filterWrap.dataset.themes = themes.length;
      filterWrap.innerHTML = '';
      filterWrap.appendChild(filterBar(f, themes, draw, { songs, onNewFolder: newFolder, onManageFolder: manageFolder }));
    }
    filterWrap.firstChild.setFolders(songs);
    draw();
  }
  let shownLimit = {}, lastKey = '';
  function draw() {
    setViewCtx(f);
    const list = applyFilter(songs, f);
    const key = JSON.stringify([f.q, f.scope, f.folder, f.group, f.sort, [...f.keys], f.mode, [...f.tempos], [...f.themes]]);
    if (key !== lastKey) { shownLimit = {}; lastKey = key; }
    drawGroups = groupSongs(list, f.group);
    if (!songs.length) {
      listEl.innerHTML = `<div class="empty"><i data-lucide="music-4"></i><h3>아직 악보가 없어요</h3><p>위의 <b>악보 올리기</b>를 눌러 첫 악보를 등록해 보세요.<br>사진(JPG·PNG·HEIC), PDF, 스캔(TIFF), MusicXML, 한글·워드·파워포인트 문서 속 악보 그림까지 올릴 수 있어요.</p></div>`;
      icons(); return;
    }
    const groups = groupSongs(list, f.group);
    const filtering = f.q.trim() || activeCount(f) || f.folder;
    const recentAdd = [...songs].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 10);
    const recentUse = songs.filter(s => s.lastUsedAt).sort((a, b) => b.lastUsedAt - a.lastUsedAt).slice(0, 10);
    const oftenUse = songs.filter(s => (s.usedIn || []).length >= 2).sort((a, b) => b.usedIn.length - a.usedIn.length || (b.lastUsedAt || 0) - (a.lastUsedAt || 0)).slice(0, 10);
    const strip = (title, icon, arr, dateOf) => arr.length ? `<section class="recent">
        <h3 class="recent-head"><i data-lucide="${icon}"></i>${title}</h3>
        <div class="recent-row">${arr.map(s => `<div class="song-card mini" data-id="${esc(s.id)}">
          <div class="thumb"><img data-thumb="${esc(s.id)}" alt=""></div>
          <div class="info"><div class="title">${esc(s.title)}</div>
            <div class="badges"><span class="badge key">${esc(keyName(s.key, s.mode))}</span><small>${esc(dateOf(s))}</small></div></div></div>`).join('')}</div>
      </section>` : '';
    const md = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
    const recents = filtering || songs.length < 3 ? '' :
      strip('자주 사용한 곡', 'flame', oftenUse, s => `콘티 ${s.usedIn.length}번`) +
      strip('최근에 사용한 곡', 'history', recentUse, s => md(s.lastUsedAt) + ' 사용') +
      strip('최근에 추가한 곡', 'sparkles', recentAdd, s => s.createdAt ? md(s.createdAt) + ' 추가' : '');
    listEl.innerHTML = recents + (recents ? '<h3 class="recent-head all-head"><i data-lucide="library"></i>전체 악보</h3>' : '') + `<div class="result-bar"><div class="result-count">${list.length}곡${list.length !== songs.length ? ` / 전체 ${songs.length}곡` : ''}</div><button type="button" class="btn ghost sm tidy-btn" title="잘못 올렸거나 중복된 악보 삭제"><i data-lucide="trash-2"></i>악보 정리</button>${viewToggle()}</div>` +
      (list.length ? groups.map(([g, arr], gi) => `${g ? `<h3 class="group-head">${esc(g)} <small>${arr.length}곡</small></h3>` : ''}<div class="${gridClass()}" data-g="${gi}">${listHead()}${cardsPaged(arr, f, {}, shownLimit[gi] || PAGE_SIZE)}</div>`).join('')
        : `<div class="empty small"><p>조건에 맞는 곡이 없어요. 검색어나 필터를 바꿔 보세요.</p></div>`);
    icons();
    fillThumbs(listEl, new Map(songs.map(s => [s.id, s])));
  }
  let drawGroups = [];
  listEl.addEventListener('click', async e => {
    const vt = e.target.closest('[data-view]');
    if (vt) { setLibView(vt.dataset.view); shownLimit = {}; draw(); return; }
    const more = e.target.closest('.more-cards');
    if (more) {
      const grid = more.closest('.song-grid'), gi = +grid.dataset.g;
      shownLimit[gi] = (shownLimit[gi] || PAGE_SIZE) + PAGE_SIZE * 3;
      const arr = drawGroups[gi][1];
      grid.innerHTML = listHead() + cardsPaged(arr, f, {}, shownLimit[gi]); icons();
      fillThumbs(grid, new Map(songs.map(s => [s.id, s])));
      return;
    }
    if (e.target.closest('.tidy-btn')) { const { tidyDialog } = await import('./tidy.js'); tidyDialog({ onDone: () => render() }); return; }
    const card = e.target.closest('.song-card'); if (!card) return;
    const s = songs.find(x => x.id === card.dataset.id); if (!s) return;
    if (e.target.closest('.star')) {
      const fs = new Set(s.folders || []);
      fs.has(FAV) ? fs.delete(FAV) : fs.add(FAV);
      s.folders = [...fs]; await saveSong(s);
      toast(fs.has(FAV) ? `★ 즐겨찾기에 넣었어요: ${s.title}` : '즐겨찾기에서 뺐어요');
      render(); return;
    }
    if (e.target.closest('.present-one')) { presentSong(s); return; }
    if (e.target.closest('.share-one')) { shareDialog(s, { kind: 'song', annoId: s.activeAnnoId || '' }); return; }
    if (e.target.closest('.live-one')) { togetherSong(s); return; }
    if (e.target.closest('.more')) { await editSongInfo(s); render(); }
    else previewSongModal(s, { actions: [   // 먼저 미리 보기 → 고르면 편집
      { label: '삭제', cls: 'danger ghost left', icon: 'trash-2', onClick: async () => { const { deleteSongsFlow } = await import('./tidy.js'); if (await deleteSongsFlow([s])) { render(); return true; } return false; } },
      { label: '닫기', cls: 'ghost' },
      { label: '곡 정보', cls: 'ghost', icon: 'info', onClick: async () => { await editSongInfo(s); render(); } },
      { label: '프레젠테이션', cls: 'ghost', icon: 'presentation', onClick: () => { presentSong(s); } },
      { label: '공유', cls: 'ghost', icon: 'share-2', onClick: () => { shareDialog(s, { kind: 'song', annoId: s.activeAnnoId || '' }); return false; } },
      { label: '함께 보기', cls: 'ghost', icon: 'radio', onClick: () => { togetherSong(s); } },
      { label: '악보 편집 · 주석', cls: 'primary', icon: 'pencil', onClick: () => { onOpen(s); } }] });
  });
  // ---- 폴더 만들기·관리 ----
  async function newFolder() {
    const name = (await promptDialog('새 폴더 이름 (예: 인도자 이름 김현호, 성탄절, 청년부)', '', { title: '새 즐겨찾기 폴더', ok: '다음' }) || '').trim().replace(/^[★📁]\s*/, '');
    if (!name) return;
    if (name === FAV || allFoldersOf(songs).includes(name)) { toast('이미 있는 폴더예요. 그 폴더를 골라 "폴더 관리"에서 곡을 넣으세요', 'error'); return; }
    if (await pickSongsFor(name)) { f.folder = name; render(); }
  }
  async function manageFolder(name) {
    const body = h(`<div class="menu-list">
      <button class="btn ghost" data-m="pick"><i data-lucide="list-checks"></i>곡 넣기 / 빼기</button>
      ${name === FAV ? '' : `<button class="btn ghost" data-m="rename"><i data-lucide="pencil"></i>폴더 이름 바꾸기</button>
      <button class="btn ghost danger" data-m="delete"><i data-lucide="folder-x"></i>폴더 지우기 (곡은 그대로)</button>`}
    </div>`);
    const m = modal({ title: `${name === FAV ? '★' : '📁'} ${name}`, body });
    body.addEventListener('click', async e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      m.close();
      if (b.dataset.m === 'pick') { await pickSongsFor(name); render(); }
      else if (b.dataset.m === 'rename') {
        const nn = (await promptDialog('새 이름', name, { title: '폴더 이름 바꾸기' }) || '').trim();
        if (!nn || nn === name) return;
        for (const s of songs.filter(x => (x.folders || []).includes(name))) { s.folders = [...new Set(s.folders.map(x => x === name ? nn : x))]; await saveSong(s); }
        f.folder = nn; toast('이름을 바꿨어요'); render();
      } else if (b.dataset.m === 'delete') {
        if (!(await confirmDialog(`"${name}" 폴더를 지울까요?\n폴더만 없어지고 악보는 그대로 남아요.`, { ok: '지우기', danger: true }))) return;
        for (const s of songs.filter(x => (x.folders || []).includes(name))) { s.folders = s.folders.filter(x => x !== name); await saveSong(s); }
        f.folder = ''; toast('폴더를 지웠어요'); render();
      }
    });
  }
  // 폴더에 넣을 곡 고르기(체크)
  function pickSongsFor(name) {
    return new Promise(res => {
      const chosen = new Set(songs.filter(s => (s.folders || []).includes(name)).map(s => s.id));
      const pf = newFilter();
      const body = h(`<div class="picker folder-picker"><div class="pf"></div><p class="muted small fp-count"></p><div class="plist"></div></div>`);
      const draw2 = () => {
        const list = applyFilter(songs, pf);
        $('.fp-count', body).textContent = `${chosen.size}곡 선택됨 · 눌러서 넣거나 빼세요`;
        $('.plist', body).innerHTML = `<div class="song-grid">${list.map(s => `<div class="song-card pickable ${chosen.has(s.id) ? 'chosen' : ''}" data-id="${esc(s.id)}">
          <div class="thumb"><img data-thumb="${esc(s.id)}" alt=""><span class="check">✓</span></div>
          <div class="info"><div class="title">${esc(s.title)}</div><div class="badges"><span class="badge key">${esc(keyName(s.key, s.mode))}</span></div></div></div>`).join('')}</div>`;
        fillThumbs(body, new Map(songs.map(s => [s.id, s])));
      };
      allThemesOf(songs).then(th => { $('.pf', body).appendChild(filterBarFor(pf, th, draw2, songs)); draw2(); });
      body.addEventListener('click', e => {
        const c = e.target.closest('.song-card.pickable'); if (!c) return;
        chosen.has(c.dataset.id) ? chosen.delete(c.dataset.id) : chosen.add(c.dataset.id);
        c.classList.toggle('chosen'); $('.fp-count', body).textContent = `${chosen.size}곡 선택됨 · 눌러서 넣거나 빼세요`;
      });
      let saved = false;
      modal({ title: `${name === FAV ? '★' : '📁'} ${name} — 곡 고르기`, body, wide: true, className: 'picker-modal', actions: [
        { label: '취소', cls: 'ghost' },
        { label: '저장', cls: 'primary', icon: 'check', onClick: async () => {
          for (const s of songs) {
            const has = (s.folders || []).includes(name), want = chosen.has(s.id);
            if (has === want) continue;
            s.folders = want ? [...(s.folders || []), name] : s.folders.filter(x => x !== name);
            await saveSong(s);
          }
          saved = true; toast(`"${name}" 폴더에 ${chosen.size}곡`, 'ok');
        } }
      ], onClose: () => res(saved) });
    });
  }

  // 업로드
  const fileInput = $('#fileInput');
  $('#btnUpload').onclick = () => fileInput.click();
  $('#btnCompose').onclick = async () => { const { openComposer } = await import('./scorebuild.js'); const s = await openComposer(); render(); if (s) onOpen(s); };
  $('#btnBulk').onclick = async () => { const { openBulkImport } = await import('./bulk.js'); openBulkImport(() => render()); };
  fileInput.onchange = async () => { const files = [...fileInput.files]; fileInput.value = ''; if (files.length) { await importSharedFiles(files, () => render()); render(); } };
  const dz = $('#view-library');
  dz.addEventListener('dragover', e => { e.preventDefault(); $('#dropZone').classList.add('on'); });
  dz.addEventListener('dragleave', e => { if (!dz.contains(e.relatedTarget)) $('#dropZone').classList.remove('on'); });
  dz.addEventListener('drop', async e => {
    e.preventDefault(); $('#dropZone').classList.remove('on');
    const files = [...e.dataTransfer.files];
    if (files.length) { await importSharedFiles(files, () => render()); render(); }
  });
  return { render };
}

const isImageFile = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif|tiff?)$/i.test(f.name);

async function preparePages(files) {
  const pages = [];
  const prog = toastProgress('사진을 준비하는 중…');
  for (let i = 0; i < files.length; i++) {
    prog(`사진을 준비하는 중… (${i + 1}/${files.length})`);
    try {
      const r = await normalizeImage(files[i]);
      pages.push({ id: uid(), w: r.w, h: r.h, mime: r.mime, _blob: r.blob, _name: files[i].name, _i: i });
    } catch (e) { toast(`${files[i].name}: ${e.message}`, 'error'); }
  }
  prog(null);
  return pages;
}

function toastProgress(msg) {
  const el = h(`<div class="toast show sticky"><span class="spinner"></span><span class="t"></span></div>`);
  $('#toastRoot').appendChild(el);
  const set = m => { if (m === null) el.remove(); else $('.t', el).textContent = m; };
  set(msg);
  return set;
}

// 악보 올리기·사진첩 공유로 받은 악보 사진 → 자동 스캔해서 바로 등록(입력 창 없이)
export async function importSharedFiles(files, onProgress = () => {}) {
  const { expandFiles } = await import('./importers.js');
  const conv = toastProgress('파일을 읽는 중…');
  let units, problems;
  try { ({ units, problems } = await expandFiles(files, m => conv(m))); } finally { conv(null); }
  problems.forEach((m, i) => setTimeout(() => toast(m, 'error'), i * 2600));
  if (!units.length) return;
  const total = units.reduce((n, u) => n + u.images.length, 0);
  const multi = units.some(u => u.images.length > 1);
  // 묶는 방법: file(파일마다 한 곡) · each(쪽마다 다른 곡) · all(전부 한 곡)
  let mode = 'file';
  if (total > 1) {
    const desc = units.length === 1 ? `「${esc(units[0].name)}」 ${total}쪽` : `파일 ${units.length}개 · 악보 ${total}쪽`;
    const acts = units.length === 1
      ? [{ label: '쪽마다 다른 곡 (악보집)', cls: 'ghost', value: 'each' }, { label: '한 곡의 여러 페이지', cls: 'primary', value: 'file' }]
      : multi
        ? [{ label: '쪽마다 다른 곡', cls: 'ghost', value: 'each' }, { label: '전부 한 곡', cls: 'ghost', value: 'all' }, { label: '파일마다 한 곡', cls: 'primary', value: 'file' }]
        : [{ label: '각각 다른 곡', cls: 'ghost', value: 'each' }, { label: '한 곡의 여러 페이지', cls: 'primary', value: 'all' }];
    const q = units.length === 1 ? '이 악보가 <b>한 곡의 여러 페이지</b>인가요, 아니면 <b>쪽마다 다른 곡</b>이 든 악보집인가요?'
      : multi ? '<b>파일마다 한 곡</b>(여러 쪽 PDF는 한 곡으로)으로 등록할까요?' : '이 사진들이 <b>한 곡의 여러 페이지</b>인가요, 아니면 <b>각각 다른 곡</b>인가요?';
    mode = await new Promise(res => modal({
      title: desc, body: `<p class="confirm-msg">${q}<br><span class="muted small">고르면 자동으로 읽어서 바로 등록해요.</span></p>`,
      actions: acts, onClose: v => res(v)
    }));
    if (!mode) return;
  }
  const flat = units.flatMap(u => u.images.map(f => ({ f, u })));
  const pagesAll = await preparePages(flat.map(x => x.f));
  if (!pagesAll.length) return;
  const unitOf = p => flat[p._i] && flat[p._i].u;
  let groups;
  if (mode === 'each') groups = pagesAll.map(p => [p]);
  else if (mode === 'all') groups = [pagesAll];
  else { const m = new Map(); pagesAll.forEach(p => { const u = unitOf(p); if (!m.has(u)) m.set(u, []); m.get(u).push(p); }); groups = [...m.values()]; }
  const { fillOne } = await import('./afqueue.js');
  const prog = toastProgress('악보를 등록하는 중…');
  const done = [], later = [];
  for (let i = 0; i < groups.length; i++) {
    const tag = groups.length > 1 ? ` (${i + 1}/${groups.length})` : '';
    prog(`악보 저장 중${tag}…`);
    const pg = groups[i];
    for (const p of pg) { await addFile(p._blob, p.id); }
    const thumbId = await addFile(await makeThumb(pg[0]._blob));
    pg.forEach(p => { delete p._blob; delete p._name; delete p._i; });
    const song = { title: '새 악보 (제목 확인 중)', needsTitle: true, artist: '', key: '', mode: 'major', bpm: null, tempo: '', themes: [], folders: [], lyrics: '', songForm: '', youtube: '',
      pages: pg, thumbId, af: 'pending', src: 'share', createdAt: Date.now() };
    await saveSong(song);
    try {
      const s = await fillOne(song.id, { serverOnly: false, onStep: m => prog(`자동 스캔 중${tag} · ${m}`) });
      if (s && s.needsTitle) { s.title = '새 악보 (제목을 적어 주세요)'; await saveSong(s); }
      done.push(s || song);
    } catch (e) {
      later.push(song);
      if (/QUOTA|NO_SERVER/.test(e.message || '')) prog('AI 사용량이 부족해요 · 나머지 정보는 나중에 자동으로 채워요');
    }
    onProgress();
  }
  prog(null);
  const names = done.map(s => `"${s.title}"${s.key ? ' ' + keyName(s.key, s.mode) : ''}`).slice(0, 3).join(', ');
  if (done.length) toast(`${done.length}곡을 자동으로 등록했어요: ${names}${done.length > 3 ? ' …' : ''}${later.length ? ` · ${later.length}곡은 악보만 먼저 올리고 정보는 나중에 채워요` : ''}`, 'ok');
  else if (later.length) toast(`${later.length}곡의 악보를 먼저 올렸어요. 제목·키·가사는 연결되면 자동으로 채워요`, 'ok');
  if (done.some(s => s.title.startsWith('새 악보'))) setTimeout(() => toast('제목을 읽지 못한 곡이 있어요. 「새 악보」 카드를 눌러 제목을 적어 주세요'), 3500);
  return [...done, ...later];   // 곡 믹스에서 방금 올린 곡을 바로 고를 수 있게
}
async function handleUpload(files) {
  files = files.filter(isImageFile);
  if (!files.length) return toast('사진 파일만 올릴 수 있어요', 'error');
  let together = false;
  if (files.length > 1) {
    together = await new Promise(res => modal({
      title: `사진 ${files.length}장을 올려요`,
      body: `<p class="confirm-msg">이 사진들이 <b>한 곡의 여러 페이지</b>인가요, 아니면 <b>각각 다른 곡</b>인가요?</p>`,
      actions: [{ label: '각각 다른 곡', cls: 'ghost', value: false }, { label: '한 곡의 여러 페이지', cls: 'primary', value: true }],
      onClose: v => res(v)
    }));
    if (together === undefined) return;
  }
  const pages = await preparePages(files);
  if (!pages.length) return;
  const groups = together ? [pages] : pages.map(p => [p]);
  for (let i = 0; i < groups.length; i++) {
    const title = groups[i][0]._name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const draft = { title, artist: '', key: '', mode: 'major', bpm: null, tempo: '', themes: [], lyrics: '', pages: groups[i] };
    const saved = await songForm(draft, { isNew: true, step: groups.length > 1 ? `${i + 1}/${groups.length}` : '' });
    if (saved === 'stop') break;
  }
}

export async function editSongInfo(song, { lockPages = false } = {}) {
  const copy = JSON.parse(JSON.stringify(song));
  return songForm(copy, { isNew: false, lockPages });
}

/* ---------- 곡 정보 입력 ---------- */
async function songForm(song, { isNew, step, lockPages = false }) {
  const origPages = (song.pages || []).map(p => p.id);
  const allSongs0 = await listSongs();
  const allThemes = await allThemesOf(allSongs0);
  const allFolders = allFoldersOf(allSongs0);
  const folders = new Set(song.folders || []);
  const body = h(`<form class="song-form" onsubmit="return false">
    <div class="sf-pages"></div>
    <div class="sf-fields">
      <div class="af-bar full"><button type="button" class="btn primary-soft sm af-run"><i data-lucide="sparkles"></i>악보에서 자동 채우기</button><span class="af-msg muted small">제목·주제·아티스트·영상을 찾고, 영상을 들어 키·빠르기·송폼까지 — 저장하면 악보에 송폼·템포·섹션 표시도 넣어요</span></div>
      <label class="field full"><span>곡 제목 *</span><input name="title" required value="${esc(song.title)}"></label>
      <label class="field full"><span>아티스트 / 출처</span><input name="artist" value="${esc(song.artist || '')}" placeholder="예) 마커스워십, 어노인팅"></label>
      <div class="field full sf-field"><span class="row-between">송폼 (진행 순서) <button type="button" class="btn text vf-run" title="레퍼런스 영상을 AI가 듣고 실제 연주 순서를 적어요"><i data-lucide="clapperboard"></i>영상에서 송폼 가져오기</button></span>
        <small class="vf-msg muted">${song.songFormSrc === 'video' ? '🎬 레퍼런스 영상에서 가져온 송폼이에요' + (song.songFormScore ? ` (악보에 적힌 순서: ${esc(song.songFormScore)})` : '') : song.vf === 'pending' ? '<span class="spinner"></span> 레퍼런스 영상에서 송폼 확인 중… (닫아도 계속돼요)' : ''}</small><input name="songForm" value="${esc(song.songForm || '')}" placeholder="예) Intro - V1 - C - V2 - C - B - C ×2 - Outro"><div class="sf-builder-slot"></div></div>
      <label class="field full"><span>레퍼런스 영상 (유튜브 링크)</span><input name="youtube" inputmode="url" value="${esc(song.youtube || '')}" placeholder="https://youtu.be/…  — 콘티에 넣으면 단원들이 바로 들을 수 있어요"><small class="yt-check"></small><div class="yt-cands"></div></label>
      <div class="field full"><span>키(Key)</span>
        <div class="chips single keypick">${KEYS.map(k => `<button type="button" class="chip" data-k="${k}">${KEY_LABEL[k] || k}</button>`).join('')}</div>
        <div class="seg modepick"><button type="button" data-m="major">장조</button><button type="button" data-m="minor">단조(m)</button></div>
      </div>
      <div class="field"><span>빠르기 BPM</span><input name="bpm" type="number" min="30" max="250" inputmode="numeric" value="${song.bpm || ''}" placeholder="예) 72"></div>
      <div class="field"><span>빠르기 분류</span><div class="seg tempopick">${TEMPOS.map(t => `<button type="button" data-t="${t.id}">${t.label}</button>`).join('')}</div></div>
      <div class="field full"><span>즐겨찾기 폴더</span>
        <div class="chips folderpick">${allFolders.map(n => `<button type="button" class="chip" data-fo="${esc(n)}">${n === FAV ? '★' : '📁'} ${esc(n)}</button>`).join('')}
          <button type="button" class="chip add-fo"><i data-lucide="folder-plus"></i>새 폴더</button></div>
      </div>
      <div class="field full"><span>주제 (여러 개 선택)</span>
        <div class="chips themepick">${allThemes.map(t => `<button type="button" class="chip" data-th="${esc(t)}">${esc(t)}</button>`).join('')}
          <button type="button" class="chip add-theme"><i data-lucide="plus"></i>직접 추가</button></div>
      </div>
      <div class="field full"><span class="row-between">가사 <button type="button" class="btn text ocr"><i data-lucide="scan-text"></i>사진에서 가사 인식</button></span>
        <textarea name="lyrics" rows="7" placeholder="가사를 붙여넣으면 가사로 곡을 찾을 수 있어요">${esc(song.lyrics || '')}</textarea>
      </div>
    </div>
  </form>`);
  const themes = new Set(song.themes || []);
  const paint = () => {
    $$('[data-k]', body).forEach(b => b.classList.toggle('on', b.dataset.k === song.key));
    $$('[data-m]', body).forEach(b => b.classList.toggle('on', b.dataset.m === (song.mode || 'major')));
    $$('[data-t]', body).forEach(b => b.classList.toggle('on', b.dataset.t === song.tempo));
    $$('[data-th]', body).forEach(b => b.classList.toggle('on', themes.has(b.dataset.th)));
    $$('[data-fo]', body).forEach(b => b.classList.toggle('on', folders.has(b.dataset.fo)));
  };
  body.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.k) song.key = song.key === b.dataset.k ? '' : b.dataset.k;
    else if (b.dataset.m) song.mode = b.dataset.m;
    else if (b.dataset.t) song.tempo = song.tempo === b.dataset.t ? '' : b.dataset.t;
    else if (b.dataset.th) themes.has(b.dataset.th) ? themes.delete(b.dataset.th) : themes.add(b.dataset.th);
    else if (b.dataset.fo) folders.has(b.dataset.fo) ? folders.delete(b.dataset.fo) : folders.add(b.dataset.fo);
    else if (b.classList.contains('add-fo')) {
      const n = (await promptDialog('새 폴더 이름 (예: 김현호, 최문창)', '', { title: '새 폴더' }) || '').trim();
      if (n) { folders.add(n); if (!$(`[data-fo="${CSS.escape(n)}"]`, body)) b.before(h(`<button type="button" class="chip" data-fo="${esc(n)}">📁 ${esc(n)}</button>`)); }
    }
    else if (b.classList.contains('add-theme')) {
      const v = prompt('추가할 주제를 입력하세요 (예: 어린이, 결혼식)');
      if (v && v.trim()) {
        const t = v.trim().replace(/^#/, '');
        themes.add(t);
        if (!$(`[data-th="${CSS.escape(t)}"]`, body)) b.before(h(`<button type="button" class="chip" data-th="${esc(t)}">${esc(t)}</button>`));
      }
    } else if (b.classList.contains('ocr')) { await runOcr(song, body, b); return; }
    else return;
    paint();
  });
  const ytIn = $('[name=youtube]', body);
  const ytCheck = () => { const v = ytIn.value.trim(); $('.yt-check', body).textContent = !v ? '' : parseYouTube(v) ? '✓ 유튜브 링크 확인됨' : '⚠ 유튜브 링크가 아닌 것 같아요'; };
  ytIn.addEventListener('input', ytCheck); ytCheck();
  $('.sf-builder-slot', body).append(sfBuilder($('[name=songForm]', body)));
  const sfIn = $('[name=songForm]', body), sfInit = sfIn.value;
  let sfSrc = song.songFormSrc || '';
  sfIn.addEventListener('input', () => { if (!sfIn._vf) sfSrc = ''; });
  $('.vf-run', body).onclick = async () => {
    const v = ytIn.value.trim(), msg = $('.vf-msg', body), btn = $('.vf-run', body);
    if (!parseYouTube(v)) return toast('먼저 레퍼런스 영상(유튜브 링크)을 넣어 주세요', 'error');
    if (!storeCfg.connected) return toast('팀 자료에 연결되어 있어야 해요');
    if ((await aiReady()) === false) { msg.textContent = '영상에서 송폼을 가져오려면 AI 키가 필요해요. 관리자가 설정 → 「AI 인식 켜기」에서 Gemini 키를 넣어 주세요.'; return; }
    btn.disabled = true; msg.innerHTML = '<span class="spinner"></span> 영상을 듣고 송폼을 찾는 중… 1~2분 걸릴 수 있어요';
    const f = await videoSongForm(v, { title: $('[name=title]', body).value, lyrics: $('[name=lyrics]', body).value, hint: sfIn.value });
    btn.disabled = false;
    // 영상에서 들은 템포·키로 빈칸 채우기
    const vgot = [];
    if (lastVideoMeta.bpm && !$('[name=bpm]', body).value) { $('[name=bpm]', body).value = lastVideoMeta.bpm; markAuto('bpm'); vgot.push('템포 ' + lastVideoMeta.bpm); }
    if (lastVideoMeta.key && !song.key) { const { keyFromName } = await import('./autocomplete.js'); const k = keyFromName(lastVideoMeta.key); if (k) { song.key = k.key; song.mode = k.mode; paint(); $('.keypick', body).closest('.field').classList.add('auto'); vgot.push('키 ' + lastVideoMeta.key); } }
    if (!f) { msg.textContent = vgot.length ? `🎬 영상에서 ${vgot.join(' · ')}을 채웠어요 (송폼은 확실하지 않아 그대로 둠)` : '영상에서 송폼을 확실히 알아내지 못했어요. 다른 영상이거나 AI 키 설정을 확인해 주세요.'; return; }
    if (sfIn.value.trim() && sfIn.value.trim() !== f) song.songFormScore = sfIn.value.trim();
    sfIn._vf = true; sfIn.value = f; sfIn.dispatchEvent(new Event('input', { bubbles: true })); sfIn._vf = false;
    sfSrc = 'video'; markAuto('songForm');
    msg.textContent = '🎬 영상에서 가져왔어요' + (vgot.length ? ` (${vgot.join(' · ')}도)` : '') + ' — 칩을 끌어서 고칠 수 있어요';
  };
  // ---- 악보에서 자동 채우기 ----
  const initTitle = song.title;
  const markAuto = name => { const f = $(`[name=${name}]`, body)?.closest('.field'); if (f) f.classList.add('auto'); };
  let autoRan = false;
  async function autoFill() {
    autoRan = true;
    const btn = $('.af-run', body), msg = $('.af-msg', body);
    btn.disabled = true;
    const step = t => msg.innerHTML = `<span class="spinner"></span> ${esc(t)}`;
    try {
      const p0 = song.pages[0];
      const blob = p0 && (p0._blob || await getFile(p0.id));
      if (!blob) throw new Error('악보 사진이 없어요');
      const { r, via, titleCands, keyFrom, note } = await analyzeScore(blob, step);
      const got = [];
      const setIf = (name, val, force) => { const el = $(`[name=${name}]`, body); if (!el || !val) return; if (!el.value.trim() || force) { el.value = val; markAuto(name); got.push(name); } };
      const tEl = $('[name=title]', body);
      const titleFree = tEl.value.trim() === initTitle || !tEl.value.trim();
      setIf('title', r.title, titleFree);
      setIf('artist', r.artist); setIf('songForm', r.songForm); setIf('lyrics', r.lyrics);
      if (r.bpm && !$('[name=bpm]', body).value) { $('[name=bpm]', body).value = r.bpm; markAuto('bpm'); song.tempo = r.tempo; got.push('bpm'); }
      if (r.key && !song.key) {
        song.key = r.key; song.mode = r.mode; const kf = $('.keypick', body).closest('.field'); kf.classList.add('auto'); got.push('key');
        const hint = { written: '악보에 적힌 키', chords: '코드 진행으로 짐작한 키', first: '첫 코드로 짐작한 키 — 꼭 확인', ai: 'AI가 읽은 키' }[keyFrom];
        let k = $('.key-hint', kf); if (!k) { k = h('<small class="key-hint muted"></small>'); kf.append(k); } k.textContent = hint ? '🎼 ' + hint : '';
      }
      if (r.themes.length && !themes.size) { r.themes.forEach(t => { themes.add(t); if (!$(`[data-th="${CSS.escape(t)}"]`, body)) $('.themepick .add-theme', body)?.before(h(`<button type="button" class="chip" data-th="${esc(t)}">${esc(t)}</button>`)); }); $('.themepick', body).closest('.field').classList.add('auto'); got.push('themes'); }
      paint();
      const showTitleCands = list => {
        list = [...new Set(list.filter(Boolean))].filter(t => t !== tEl.value.trim()).slice(0, 4);
        let box = $('.title-cands', body);
        if (!box) { box = h('<div class="title-cands"></div>'); tEl.closest('.field').append(box); }
        box.innerHTML = list.length ? `<small class="muted">제목 후보:</small>` + list.map(t => `<button type="button" class="chip sm tcand">${esc(t)}</button>`).join('') : '';
      };
      if (titleFree) showTitleCands(titleCands.slice(1));
      // 유튜브: 제목+아티스트 → 제목 → 가사 첫 줄
      const title = tEl.value.trim(), artist = $('[name=artist]', body).value.trim().split(',')[0];
      const firstLyric = ($('[name=lyrics]', body).value.split('\n').find(l => l.trim().length >= 6) || '').trim().slice(0, 40);
      const yIn = $('[name=youtube]', body), box = $('.yt-cands', body);
      if (!yIn.value.trim() && (title || firstLyric)) {
        step('유튜브에서 레퍼런스 영상 찾는 중…');
        const res = await findYouTube([title && artist && `${title} ${artist}`, title && `${title} 찬양`, firstLyric && `${firstLyric} 찬양`]);
        if (res && res.items.length) {
          yIn.value = 'https://youtu.be/' + res.items[0].id; markAuto('youtube'); got.push('youtube'); ytCheck();
          box.innerHTML = `<small class="muted">다른 영상 고르기:</small>` + res.items.map(it => `<button type="button" class="yt-cand ${yIn.value.includes(it.id) ? 'on' : ''}" data-yt="${esc(it.id)}" data-vt="${esc(it.title)}"><img src="https://i.ytimg.com/vi/${esc(it.id)}/default.jpg" alt=""><span><b>${esc(it.title || '영상')}</b><small>${esc(it.channel)}</small></span></button>`).join('');
          if (titleFree) showTitleCands([...titleCands.slice(1), ...res.items.slice(0, 2).map(it => cleanVideoTitle(it.title))]);
        } else {
          box.innerHTML = `<a class="btn ghost sm" target="_blank" rel="noopener" href="${ytSearchUrl((title || firstLyric) + ' 찬양')}"><i data-lucide="youtube"></i>유튜브에서 찾기</a><small class="muted">찾은 영상 주소를 복사해 위 칸에 붙여넣으세요</small>`;
          icons();
        }
      }
      const viaTxt = { ai: 'AI 인식', google: '구글 인식', device: '기기 인식' }[via];
      if (via !== 'ai') toast(AI_HINT);
      else if (got.includes('youtube')) setTimeout(() => $('.vf-run', body)?.click(), 300);   // 찾은 영상에서 실제 송폼도 이어서 가져오기
      msg.innerHTML = (got.length ? `✨ ${got.length}가지를 채웠어요 (${viaTxt}) — <b>노란 칸</b>을 확인하고 고쳐 주세요` : '악보에서 정보를 찾지 못했어요. 직접 입력해 주세요') + (note ? `<br><small>💡 ${esc(note)}</small>` : '');
    } catch (e) { msg.textContent = '자동 채우기 실패: ' + e.message; }
    btn.disabled = false;
  }
  $('.af-run', body).onclick = autoFill;
  body.addEventListener('click', e => {
    const tc = e.target.closest('.tcand');
    if (tc) { const t = $('[name=title]', body), old = t.value; t.value = tc.textContent; markAuto('title'); tc.textContent = old; return; }
    const b = e.target.closest('.yt-cand'); if (!b) return;
    $('[name=youtube]', body).value = 'https://youtu.be/' + b.dataset.yt; ytCheck();
    $$('.yt-cand', body).forEach(x => x.classList.toggle('on', x === b));
  });
  body.addEventListener('input', e => { const f = e.target.closest('.field.auto'); if (f) f.classList.remove('auto'); });
  if (isNew && localStorage.getItem('autoFill') !== '0') setTimeout(autoFill, 300);
  $('[name=bpm]', body).addEventListener('input', e => { const v = Number(e.target.value); if (v) { song.tempo = tempoFromBpm(v); paint(); } });

  // 페이지 관리
  const pagesEl = $('.sf-pages', body);
  if (lockPages) pagesEl.hidden = true;
  const pageUrls = new Map();
  async function drawPages() {
    pagesEl.innerHTML = song.pages.map((p, i) => `<div class="sf-page" data-i="${i}"><img alt=""><span class="pn">${i + 1}</span>
      <div class="pbtns">${i > 0 ? `<button type="button" class="icon-btn sm" data-up="${i}" title="앞으로"><i data-lucide="chevron-left"></i></button>` : ''}
      ${song.pages.length > 1 ? `<button type="button" class="icon-btn sm" data-del="${i}" title="이 페이지 빼기"><i data-lucide="trash-2"></i></button>` : ''}</div></div>`).join('') +
      `<label class="sf-page add"><i data-lucide="image-plus"></i><span>페이지 추가</span><input type="file" accept="image/*,.heic,.heif" multiple hidden></label>`;
    icons();
    $$('.sf-page[data-i]', pagesEl).forEach(async el => {
      const p = song.pages[el.dataset.i];
      let u = pageUrls.get(p.id);
      if (!u) { const b = p._blob || await getFile(p.id).catch(() => null); if (b) { u = URL.createObjectURL(b); pageUrls.set(p.id, u); } }
      if (u) $('img', el).src = u;
    });
    $('input', pagesEl).onchange = async ev => {
      const more = await preparePages([...ev.target.files]);
      song.pages.push(...more); drawPages();
    };
  }
  pagesEl.addEventListener('click', e => {
    const up = e.target.closest('[data-up]'), del = e.target.closest('[data-del]');
    if (up) { const i = +up.dataset.up; [song.pages[i - 1], song.pages[i]] = [song.pages[i], song.pages[i - 1]]; drawPages(); }
    if (del) { song.pages.splice(+del.dataset.del, 1); drawPages(); }
  });
  drawPages();
  paint();

  return new Promise(res => {
    const actions = [];
    if (!isNew && !lockPages) actions.push({ label: '곡 삭제', cls: 'danger ghost left', icon: 'trash-2', onClick: async () => {
      const { requireAdmin } = await import('./admin.js');
      if (!(await requireAdmin('곡 삭제'))) return false;
      const { listContis } = await import('./store.js');
      const used = (await listContis()).filter(c => (c.items || []).some(it => it.songId === song.id || (it.mix || []).some(m => m.songId === song.id)));
      const usedMsg = used.length ? `\n\n⚠ 이 곡은 콘티 ${used.length}개(${used.slice(0, 3).map(c => c.title || c.date || '').join(', ')}${used.length > 3 ? ' …' : ''})에 들어 있어요. 지우면 그 콘티의 프리젠테이션·인쇄에서 빠져요.` : '';
      if (!(await confirmDialog(`"${song.title}" 악보를 삭제할까요?\n주석도 함께 지워지고 되돌릴 수 없어요.${usedMsg}`, { ok: '삭제', danger: true }))) return false;
      await deleteSong(song); toast('삭제했어요'); res('deleted');
    } });
    if (!isNew) actions.push({ label: '공유', cls: 'ghost', icon: 'share-2', onClick: () => { shareDialog(song, { kind: 'song', annoId: song.activeAnnoId || '' }); return false; } });
    if (step) actions.push({ label: '여기서 그만', cls: 'ghost', onClick: () => res('stop') });
    actions.push({ label: isNew ? '등록' : '저장', cls: 'primary', icon: 'check', onClick: async () => {
      const title = $('[name=title]', body).value.trim();
      if (!title) { toast('곡 제목을 입력해 주세요', 'error'); $('[name=title]', body).focus(); return false; }
      song.title = title;
      song.artist = $('[name=artist]', body).value.trim();
      song.youtube = $('[name=youtube]', body).value.trim();
      song.songForm = sfIn.value.trim(); song.songFormSrc = sfSrc || undefined;
      if (!isNew && sfIn.value === sfInit) {   // 직접 안 고쳤으면, 창을 연 사이 영상에서 가져온 송폼을 덮어쓰지 않게
        const latest = await getSong(song.id);
        if (latest && latest.songForm !== sfInit) { song.songForm = latest.songForm; song.songFormSrc = latest.songFormSrc; song.songFormScore = latest.songFormScore; delete song.vf; }
        else if (latest && latest.vf) song.vf = latest.vf;
      }
      if (sfSrc === 'video' || song.songFormSrc === 'video') delete song.vf;
      if (song.youtube && !parseYouTube(song.youtube)) { toast('유튜브 링크를 확인해 주세요', 'error'); $('[name=youtube]', body).focus(); return false; }
      const nb = Number($('[name=bpm]', body).value) || null; if (nb !== song.bpm) delete song.tempoMark;   // 템포를 바꾸면 악보 자동 표시 다시 켬
      song.bpm = Number($('[name=bpm]', body).value) || null;
      song.lyrics = $('[name=lyrics]', body).value.trim();
      song.themes = [...themes];
      song.folders = [...folders];
      const firstChanged = !song.thumbId || (song.pages[0] && song.pages[0].id !== origPages[0]);
      for (const p of song.pages) {
        if (p._blob) { await addFile(p._blob, p.id); if (firstChanged && p === song.pages[0]) song._thumbSrc = p._blob; delete p._blob; delete p._name; }
      }
      if (firstChanged && song.pages[0]) {
        const src = song._thumbSrc || await getFile(song.pages[0].id);
        const oldThumb = song.thumbId;
        song.thumbId = await addFile(await makeThumb(src));
        if (oldThumb) trashFiles([oldThumb]);
      }
      delete song._thumbSrc;
      const removed = origPages.filter(id => !song.pages.some(p => p.id === id));
      if (removed.length) trashFiles(removed);
      await saveSong(song);
      toast(isNew ? `"${title}" 등록 완료` : '저장했어요', 'ok');
      // ✨ 등록하거나 「자동 채우기」를 했으면: 영상에서 송폼·템포·키 → 악보에 송폼·템포·섹션 표시까지 백그라운드로 완성
      if ((isNew || autoRan) && localStorage.getItem('autoFinish') !== '0') {
        if (lockPages) window.__selaAutoFilled = song.id;   // 편집기에서 연 경우는 편집기가 직접 넣음
        else import('./autocomplete.js').then(m => m.finishSongInBackground(song.id, title));
      }
      res('saved');
    } });
    modal({ title: (isNew ? '새 악보 등록' : '곡 정보 수정') + (step ? ` (${step})` : ''), body, actions, wide: true, onClose: v => { pageUrls.forEach(u => URL.revokeObjectURL(u)); res(v); } });
  });
}

/* ---------- 가사 인식(OCR) ---------- */
let ocrWorker = null;
async function runOcr(song, body, btn) {
  const ta = $('[name=lyrics]', body);
  const old = btn.innerHTML;
  btn.disabled = true;
  const set = t => btn.innerHTML = `<span class="spinner"></span>${t}`;
  try {
    const blobs = [];
    for (const p of song.pages) blobs.push(p._blob || await getFile(p.id));
    // ① AI가 악보를 직접 보고 가사만 읽기(가장 정확)
    set('AI가 가사 읽는 중…');
    const ai = await aiLyricsFromImages(blobs.filter(Boolean), pageJpeg);
    if (ai) {
      ta.value = (ta.value.trim() ? ta.value.trim() + '\n\n' : '') + ai;
      ta.closest('.field')?.classList.add('auto');
      toast('AI가 가사를 정리했어요. 한 번 훑어보고 틀린 곳만 고쳐 주세요', 'ok'); return;
    }
    // ② 기기에서 글자 인식 → 정리
    if ((await aiReady()) === false) toast(AI_HINT);
    set('인식 도구 불러오는 중…');
    await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
    if (!ocrWorker) {
      ocrWorker = await Tesseract.createWorker('kor+eng', 1, {
        logger: m => { if (m.status && m.progress != null && m.status.includes('loading')) set(`언어 데이터 받는 중… ${Math.round(m.progress * 100)}%`); }
      });
    }
    const texts = [];
    for (let i = 0; i < song.pages.length; i++) {
      set(`가사 인식 중… (${i + 1}/${song.pages.length})`);
      const blob = song.pages[i]._blob || await getFile(song.pages[i].id);
      const img = await blobToImage(blob);
      const { data } = await ocrWorker.recognize(img);
      texts.push(data.text);
    }
    set('가사 다듬는 중…');
    const result = (await polishLyrics(texts.join('\n\n'), { title: $('[name=title]', body)?.value || song.title })).lyrics;
    if (!result) { toast('가사를 찾지 못했어요. 직접 입력해 주세요', 'error'); return; }
    ta.value = (ta.value.trim() ? ta.value.trim() + '\n\n' : '') + result;
    toast('가사를 인식했어요. 틀린 글자는 고쳐 주세요', 'ok');
  } catch (e) {
    toast('가사 인식 실패: ' + e.message, 'error');
  } finally { btn.disabled = false; btn.innerHTML = old; icons(); }
}

// 코드(Chord)·숫자·기호만 있는 줄은 빼고, 한글이 있는 줄만 가사로 남김
function cleanLyrics(text) {
  return String(text || '').split('\n')
    .map(l => l.replace(/[|_~=<>{}\[\]]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(l => (l.match(/[가-힣]/g) || []).length >= 2)
    .join('\n');
}
