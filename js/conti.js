// 콘티 만들기 / 저장된 콘티 / 수정 권한(숫자 4자리) / 레퍼런스 영상
import { $, $$, h, esc, icons, toast, modal, confirmDialog, KEYS, KEY_LABEL, keyName, tempoLabel, today, fmtDate, uid, textMatch, parseYouTube, debounce } from './util.js';
import { listSongs, getSong, saveSong, listAnnos, listContis, getConti, saveConti, deleteConti, pins, canEdit, verifyPin, on, cfg } from './store.js';
import { newFilter, applyFilter, songCard, fillThumbs, allThemesOf, filterBarFor, viewToggle, gridClass, setLibView, listHead, setViewCtx } from './library.js';
import { createRefPanel, openListen, itemVideo } from './media.js';
import { shareDialog } from './shareui.js';
import { DEFAULT_SF } from './sfbuilder.js';
import { pickSong, cropDialog, newMix, itemNo, mixNo, saveMixSong } from './mix.js';
import { downloadDialog, offlineState, isMarked } from './offline.js';

let cur = null;          // 편집 중인 콘티
let dirty = false;
let songsById = new Map();
let deps = {};
let sortable = null, refPanel = null;

const SERVICES = ['주일오전예배', '오후찬양예배'];
const blank = () => ({ title: '', date: today(), service: SERVICES[0], leader: '', memo: '', playlist: '', items: [] });
const readOnly = () => !canEdit(cur);

export function initConti(d) {
  deps = d;
  cur = JSON.parse(localStorage.getItem('contiDraft') || 'null') || blank();
  dirty = !!localStorage.getItem('contiDraft');
  $('#cServiceSel').addEventListener('change', () => {
    const custom = $('#cServiceSel').value === '__custom';
    $('#cService').hidden = !custom;
    if (custom) { $('#cService').value = ''; $('#cService').focus(); }
    readMeta(); touch();
  });
  ['cTitle', 'cDate', 'cService', 'cLeader', 'cMemo', 'cPlaylist'].forEach(id => {
    $('#' + id).addEventListener('input', () => { readMeta(); touch(); if (id === 'cPlaylist') updateRef(); });
  });
  $('#btnAddSong').onclick = openPicker;
  $('#btnContiNew').onclick = async () => {
    if (dirty && cur.items.length && !readOnly() && !(await confirmDialog('저장하지 않은 콘티가 있어요. 새로 시작할까요?', { ok: '새로 시작' }))) return;
    cur = blank(); dirty = false; localStorage.removeItem('contiDraft'); renderConti();
  };
  $('#btnContiSave').onclick = () => save();
  $('#btnContiView').onclick = () => { if (!cur.items.length) return toast('곡을 먼저 추가해 주세요'); readMeta(); deps.view(cur); };
  $('#btnContiLive').onclick = () => { if (!cur.items.length) return toast('곡을 먼저 추가해 주세요'); if (!cur.id) return toast('콘티를 먼저 저장해 주세요'); if (dirty) return toast('바뀐 내용을 먼저 저장해 주세요'); readMeta(); deps.live(cur); };
  $('#btnContiExport').onclick = () => { if (!cur.items.length) return toast('곡을 먼저 추가해 주세요'); readMeta(); deps.exportConti(cur); };
  $('#btnUnlock').onclick = unlock;
  $('#btnContiDl').onclick = () => { if (!cur.id) return toast('콘티를 먼저 저장해 주세요'); if (dirty) return toast('바뀐 내용을 먼저 저장해 주세요'); downloadDialog(cur, { onExport: deps.exportConti }); };
  $('#btnContiShare').onclick = () => { if (!cur.id) return toast('콘티를 먼저 저장해 주세요'); if (dirty) return toast('바뀐 내용을 먼저 저장해 주세요'); shareDialog(cur); };
  $('#btnPinChange').onclick = changePin;
  refPanel = createRefPanel($('#contiRef'));

  const list = $('#contiItems');
  sortable = Sortable.create(list, {
    handle: '.drag', animation: 160, ghostClass: 'ghost-item',
    onEnd: ev => { if (ev.oldIndex === ev.newIndex) return; const [m] = cur.items.splice(ev.oldIndex, 1); cur.items.splice(ev.newIndex, 0, m); touch(); renderItems(); }
  });
  // 콘티 곡을 차례로 편집: 편집기 아래 ‹ › 로 이전·다음 곡
  // 악보 수정: 콘티 곡과 그 곡에 붙인 믹스 곡(1-1, 1-2 …)을 순서대로 이어서 편집
  async function editFromConti(i, k0 = null) {
    const seq = () => cur.items.flatMap((it, ii) => [{ i: ii, k: null }, ...(it.mix || []).map((_, kk) => ({ i: ii, k: kk }))]);
    let p = seq().findIndex(x => x.i === i && x.k === k0); if (p < 0) p = 0;
    while (true) {
      const L = seq(); if (p < 0 || p >= L.length) break;
      const { i: ii, k } = L[p], it = cur.items[ii], m = k == null ? null : (it.mix || [])[k];
      const songId = m ? m.songId : it.songId, s = await getSong(songId);
      if (!s || (s.deleted && !(m && s.mixOf))) { toast(m ? '이 믹스 곡을 찾지 못했어요 — 「자르기」로 다시 골라 주세요' : '이 곡을 찾지 못했어요'); break; }
      const lab = q => { const x = L[q]; if (!x) return ''; const it2 = cur.items[x.i], m2 = x.k == null ? null : (it2.mix || [])[x.k];
        const sid = m2 ? m2.songId : it2.songId, tt = (songsById.get(sid) || {}).title || (m2 ? m2.title : it2.title) || '곡';
        return `${m2 ? mixNo(x.i, x.k) : x.i + 1 + '.'} ${tt}`; };
      const r = await deps.openEditor(s, { annoId: m ? m.annoId : it.annoId, nav: { prev: p > 0 ? lab(p - 1) : '', next: p < L.length - 1 ? lab(p + 1) : '', pos: `${m ? mixNo(ii, k) : ii + 1} · ${p + 1} / ${L.length}`, canAdd: !readOnly() } });
      if (r && r.add) {   // 편집하다 떠오른 곡을 지금 곡(믹스면 그 원래 곡) 다음에 추가하고 바로 그 곡 편집
        const lib = await import('./library.js');
        const songs = await listSongs();
        const sg = await pickSong({ songs, songCard: lib.songCard, fillThumbs: lib.fillThumbs, filterBarFor: lib.filterBarFor, newFilter: lib.newFilter, applyFilter: lib.applyFilter, allThemes: await lib.allThemesOf(songs), gridClass: lib.gridClass, listHead: lib.listHead, setViewCtx: lib.setViewCtx });
        if (sg) {
          cur.items.splice(ii + 1, 0, { id: uid(), songId: sg.id, title: sg.title, key: '', flow: '', memo: '', annoId: '', youtube: '' });
          touch(); await refreshSongs(); renderItems();
          toast(`${ii + 2}번째에 「${sg.title}」을(를) 넣었어요`, 'ok');
          p = seq().findIndex(x => x.i === ii + 1 && x.k == null);
        }
        continue;
      }
      if (!r || !r.go) break;
      p += r.go;
    }
    await refreshSongs(); renderItems();
  }
  $('#btnContiNotify').onclick = async () => { if (!cur || !cur.id) return toast('먼저 콘티를 저장해 주세요'); if (dirty) await save(); const { announce } = await import('./notify.js'); await announce(cur); };
  $('#btnContiScores').onclick = () => { if (!cur || !cur.items.length) return toast('먼저 곡을 넣어 주세요'); editFromConti(0); };   // 1번 곡부터 악보 수정
  list.addEventListener('click', async e => {
    const li = e.target.closest('li[data-i]'); if (!li) return;
    const i = +li.dataset.i, it = cur.items[i];
    if (e.target.closest('.play')) { const v = itemVideo(it, songsById.get(it.songId)); if (v) { refPanel.play(v, it.title); $('#contiRef').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } return; }
    if (e.target.closest('.anno')) { await editFromConti(i); return; }
    { const mr0 = e.target.closest('.mix-anno') && e.target.closest('.mix-row'); if (mr0) { await editFromConti(i, +mr0.dataset.k); return; } }
    if (readOnly()) return;
    // ---- 곡 믹스 ----
    if (e.target.closest('.mix-add')) {
      const lib = await import('./library.js');
      const songs = await listSongs();
      const sg = await pickSong({ songs, songCard: lib.songCard, fillThumbs: lib.fillThumbs, filterBarFor: lib.filterBarFor, newFilter: lib.newFilter, applyFilter: lib.applyFilter, allThemes: await lib.allThemesOf(songs), gridClass: lib.gridClass, listHead: lib.listHead, setViewCtx: lib.setViewCtx });
      if (!sg) return;
      const r = await cropDialog(sg);
      if (!r) return;
      // 고른 부분은 라이브러리에 「제목(믹스)」 곡으로 따로 저장되고, 콘티는 그 곡을 씀
      let ms;
      try { ms = await saveMixSong(sg, r); } catch (er) { return toast('믹스 곡 저장 실패: ' + er.message, 'error'); }
      (it.mix = it.mix || []).push(newMix(ms, { ...r, crop: null })); touch(); await refreshSongs(); renderItems();
      toast(`${mixNo(i, it.mix.length - 1)} ${ms.title} — 라이브러리에도 「${ms.title}」로 저장했어요`, 'ok');
      return;
    }
    const mr = e.target.closest('.mix-row');
    if (mr) {
      const k = +mr.dataset.k, m = (it.mix || [])[k]; if (!m) return;
      if (e.target.closest('.mix-rm')) { it.mix.splice(k, 1); if (!it.mix.length) delete it.mix; touch(); renderItems(); return; }
      if (e.target.closest('.mix-anno')) { await editFromConti(i, k); return; }
      if (e.target.closest('.mix-edit')) {
        let ms = await getSong(m.songId);
        if (ms && ms.deleted && !ms.mixOf) ms = null;
        if (!ms) {   // 곡이 없어졌으면 새로 고르기
          const lib = await import('./library.js'); const songs = await listSongs();
          const sg = await pickSong({ songs, songCard: lib.songCard, fillThumbs: lib.fillThumbs, filterBarFor: lib.filterBarFor, newFilter: lib.newFilter, applyFilter: lib.applyFilter, allThemes: await lib.allThemesOf(songs), gridClass: lib.gridClass, listHead: lib.listHead, setViewCtx: lib.setViewCtx });
          if (!sg) return;
          const r0 = await cropDialog(sg, { part: m.part, key: m.key }); if (!r0) return;
          try { const sv = await saveMixSong(sg, r0); Object.assign(m, { songId: sv.id, title: sv.title, crop: null, part: r0.part, key: r0.key }); } catch (er) { return toast('믹스 곡 저장 실패: ' + er.message, 'error'); }
          touch(); await refreshSongs(); renderItems(); return;
        }
        const src = ms.mixOf ? await getSong(ms.mixOf) : ms;   // 믹스 곡이면 원래 곡에서 다시 자름
        if (!src) return toast('원래 곡이 라이브러리에서 삭제됐어요');
        const r = await cropDialog(src, { crop: ms.mixOf ? ms.mixCrop : m.crop, part: m.part, key: m.key }); if (!r) return;
        try {
          const saved = await saveMixSong(src, r, ms.mixOf ? ms : null);
          Object.assign(m, { songId: saved.id, title: saved.title, crop: null, part: r.part, key: r.key });
        } catch (er) { return toast('믹스 곡 저장 실패: ' + er.message, 'error'); }
        touch(); await refreshSongs(); renderItems();
      }
      return;
    }
    if (e.target.closest('[data-flowdef]')) { const s = songsById.get(it.songId); const inp = $('[name=flow]', li); it.flow = inp.value = (s && s.songForm) || DEFAULT_SF; touch(); inp.focus(); return; }
    if (e.target.closest('.rm')) { cur.items.splice(i, 1); touch(); renderItems(); }
    else if (e.target.closest('.up') && i > 0) { [cur.items[i - 1], cur.items[i]] = [cur.items[i], cur.items[i - 1]]; touch(); renderItems(); }
  });
  const onField = e => {
    const li = e.target.closest('li[data-i]'); if (!li || !e.target.name || readOnly()) return;
    cur.items[+li.dataset.i][e.target.name] = e.target.value; touch();
    if (e.target.name === 'youtube' || e.target.name === 'key') updateRefSoon();
  };
  list.addEventListener('change', onField);
  list.addEventListener('input', e => { if (e.target.tagName !== 'SELECT') onField(e); });
  renderConti();

  $('#savedSearch').addEventListener('input', renderSaved);
  $('#savedList').addEventListener('click', onSavedClick);
  on('changed', async d => {
    if (!d.remote || !cur.id || dirty) return;
    const fresh = await getConti(cur.id);
    if (fresh && fresh.updatedAt !== cur.updatedAt && !fresh.deleted) { cur = JSON.parse(JSON.stringify(fresh)); if ($('#view-conti').classList.contains('active')) renderConti(); }
  });
}

function readMeta() {
  if (readOnly()) return;
  cur.title = $('#cTitle').value.trim();
  cur.date = $('#cDate').value;
  cur.service = $('#cServiceSel').value === '__custom' ? $('#cService').value.trim() : $('#cServiceSel').value;
  cur.leader = $('#cLeader').value.trim();
  cur.memo = $('#cMemo').value;
  cur.playlist = $('#cPlaylist').value.trim();
}
function touch() {
  if (readOnly()) return;
  dirty = true;
  localStorage.setItem('contiDraft', JSON.stringify(cur));
  $('#btnContiSave').classList.add('pulse');
}

async function refreshSongs() { songsById = new Map((await listSongs()).map(s => [s.id, s])); }
const updateRef = () => refPanel && refPanel.update(cur, songsById);
const updateRefSoon = debounce(updateRef, 400);

function applyLock() {
  const ro = readOnly();
  $('#lockBanner').hidden = !ro;
  $$('#view-conti .conti-meta input, #view-conti .conti-meta textarea, #view-conti .conti-meta select').forEach(x => x.disabled = ro);
  $('#btnAddSong').hidden = ro;
  $('#btnContiSave').hidden = ro;
  $('#view-conti').classList.toggle('readonly', ro);
  sortable && sortable.option('disabled', ro);
  const showPin = !ro && cur.id && cur.locked;
  $('#pinRow').hidden = !showPin;
  if (showPin) $('#pinText').textContent = '이 기기에서 수정할 수 있어요 (수정 비밀번호 설정됨)';
}

export async function renderConti() {
  await refreshSongs();
  $('#cTitle').value = cur.title || '';
  $('#cDate').value = cur.date || '';
  const known = !cur.service || SERVICES.includes(cur.service);
  $('#cServiceSel').value = known ? (cur.service || SERVICES[0]) : '__custom';
  $('#cService').hidden = known;
  $('#cService').value = known ? '' : cur.service;
  $('#cLeader').value = cur.leader || '';
  $('#cMemo').value = cur.memo || '';
  $('#cPlaylist').value = cur.playlist || '';
  $('#contiHeading').textContent = !cur.id ? '콘티 만들기' : readOnly() ? '콘티 보기' : '콘티 편집';
  $('#btnContiSave').classList.toggle('pulse', dirty);
  applyLock();
  renderItems();
}

async function renderItems() {
  const list = $('#contiItems');
  const ro = readOnly();
  $('#contiCount').textContent = cur.items.length ? `${cur.items.length}곡` : '';
  updateRef();
  if (!cur.items.length) {
    list.innerHTML = `<li class="empty-li"><div class="empty small"><i data-lucide="list-plus"></i><p><b>곡 추가</b>를 눌러 라이브러리에서 곡을 골라 보세요.<br>키·빠르기·주제·가사로 찾을 수 있어요.</p></div></li>`;
    icons(); return;
  }
  // 지워진 (믹스) 곡은 같은 원곡에서 만든 다른 (믹스) 곡으로 다시 이어 줌
  let relinked = 0;
  for (const it of cur.items) for (const m of it.mix || []) {
    if (songsById.has(m.songId)) continue;
    const dead = await getSong(m.songId);
    const alive = dead && dead.mixOf ? [...songsById.values()].filter(x => x.mixOf === dead.mixOf) : [];
    const sib = alive.find(x => x.mixPart === dead.mixPart) || alive[0];
    if (sib && !ro) { m.songId = sib.id; m.title = sib.title; relinked++; }
  }
  if (relinked) { touch(); toast(`삭제된 믹스 곡 ${relinked}개를 라이브러리의 같은 (믹스) 곡으로 다시 이었어요. 저장을 눌러 주세요`, 'ok'); }
  const annoLists = await Promise.all(cur.items.map(it => listAnnos(it.songId)));
  const dis = ro ? 'disabled' : '';
  list.innerHTML = cur.items.map((it, i) => {
    const s = songsById.get(it.songId);
    if (!s) return `<li data-i="${i}" class="item missing"><span class="drag"><i data-lucide="grip-vertical"></i></span><div class="num">${i + 1}</div><div class="body"><b>${esc(it.title || '삭제된 곡')}</b><small> (라이브러리에서 삭제된 곡)</small></div>${ro ? '' : '<button class="icon-btn rm" title="빼기"><i data-lucide="x"></i></button>'}</li>`;
    const annos = annoLists[i];
    const v = itemVideo(it, s);
    return `<li data-i="${i}" class="item">
      <span class="drag" title="끌어서 순서 바꾸기"><i data-lucide="grip-vertical"></i></span>
      <div class="num ${(it.mix || []).length ? 'has-mix' : ''}">${itemNo(i, it)}</div>
      <img class="mini-thumb" data-thumb="${esc(s.id)}" alt="">
      <div class="body">
        <div class="row1"><b class="t">${esc(s.title)}</b>
          <span class="badge key" title="원래 키">원키 ${esc(keyName(s.key, s.mode))}</span>
          ${s.bpm ? `<span class="badge">${esc(s.bpm)}</span>` : ''}${s.tempo ? `<span class="badge tempo-${s.tempo}">${tempoLabel(s.tempo)}</span>` : ''}
        </div>
        <div class="row2">
          <label class="mini">이번 키 <select name="key" ${dis}><option value="">원키</option>${KEYS.map(k => `<option value="${k}" ${it.key === k ? 'selected' : ''}>${KEY_LABEL[k] || k}${s.mode === 'minor' ? 'm' : ''}</option>`).join('')}</select></label>
          <label class="mini grow">진행 <input name="flow" ${dis} value="${esc(it.flow || '')}" placeholder="${esc(s.songForm ? '기본 송폼: ' + s.songForm : '예) ' + DEFAULT_SF)}"></label>
          ${dis ? '' : `<button type="button" class="btn ghost sm flow-def" data-flowdef title="${esc(s.songForm || DEFAULT_SF)}">기본 송폼</button>`}
          <label class="mini">주석 <select name="annoId" ${dis}><option value="">${annos.length ? '대표 버전' : '주석 없음'}</option>${annos.map(a => `<option value="${esc(a.id)}" ${it.annoId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
        </div>
        <div class="row2">
          <label class="mini grow yt">영상 <input name="youtube" ${dis} inputmode="url" value="${esc(it.youtube || '')}" placeholder="${s.youtube ? '곡에 저장된 영상 사용 (다른 영상이면 링크 붙여넣기)' : '유튜브 링크 붙여넣기'}"></label>
          ${v ? `<button class="btn ghost sm play" title="레퍼런스 재생"><i data-lucide="play"></i>듣기</button>` : ''}
        </div>
        <input class="memo" name="memo" ${dis} value="${esc(it.memo || '')}" placeholder="곡 사이 멘트 / 전환 메모">
        ${(it.mix || []).map((m, k) => { const ms = songsById.get(m.songId); return `<div class="mix-row ${ms ? '' : 'gone'}" data-k="${k}">
          <span class="mix-no">${mixNo(i, k)}</span>
          <div class="mix-body"><b>${esc((ms && ms.title) || m.title || '삭제된 곡')}</b> <span class="badge key">${esc(ms ? keyName(m.key || ms.key, ms.mode) : (m.key || ''))}</span>${m.crop && m.crop.w < 0.999 ? '<small class="muted"> · 일부 잘라 씀</small>' : ''}${ms ? '' : '<small class="warn-t"> ⚠ 라이브러리에서 삭제된 곡이라 보이지 않아요 — 「자르기」로 다시 골라 주세요</small>'}</div>
          ${ms ? `<button type="button" class="icon-btn mix-anno" title="이 믹스 곡에 주석 넣기"><i data-lucide="pen-line"></i></button>` : ''}
          ${ro ? '' : `<button type="button" class="btn ghost sm mix-edit" title="부를 부분·키 다시 고르기"><i data-lucide="crop"></i>자르기</button><button type="button" class="icon-btn mix-rm" title="믹스에서 빼기"><i data-lucide="x"></i></button>`}
        </div>`; }).join('')}
        ${ro ? '' : `<button type="button" class="btn ghost sm mix-add" title="이 곡에 다른 곡의 후렴·벌스 등을 이어 붙이기"><i data-lucide="git-merge"></i>곡 믹스</button>`}
      </div>
      <div class="item-btns">
        <button class="icon-btn anno" title="주석 보기·편집"><i data-lucide="pen-line"></i></button>
        ${!ro && i > 0 ? `<button class="icon-btn up" title="위로"><i data-lucide="chevron-up"></i></button>` : ''}
        ${ro ? '' : `<button class="icon-btn rm" title="콘티에서 빼기"><i data-lucide="x"></i></button>`}
      </div>
    </li>`;
  }).join('');
  icons();
  fillThumbs(list, songsById);
}

async function openPicker() {
  const f = newFilter();
  const songs = await listSongs();
  if (!songs.length) return toast('라이브러리에 악보가 없어요. 먼저 악보를 올려 주세요');
  const themes = await allThemesOf(songs);
  const body = h(`<div class="picker"><div class="pf"></div><div class="plist"></div></div>`);
  modal({ title: '콘티에 곡 추가', body, wide: true, className: 'picker-modal', actions: [{ label: '완료', cls: 'primary', icon: 'check' }] });
  let pickLimit = 150;
  const draw = () => {
    setViewCtx(f);
    const list = applyFilter(songs, f);
    const opts = s => ({ pick: true, inConti: cur.items.some(x => x.songId === s.id) });
    const shown = list.slice(0, pickLimit);
    $('.plist', body).innerHTML = `<div class="result-bar"><div class="result-count">${list.length}곡</div>${viewToggle()}</div>` + (list.length ? `<div class="${gridClass()}">${listHead()}${shown.map(s => songCard(s, f, opts(s))).join('')}${list.length > pickLimit ? `<button class="btn ghost more-cards" type="button">${list.length - pickLimit}곡 더 보기 — 검색어로 좁혀 보세요</button>` : ''}</div>` : '<div class="empty small"><p>조건에 맞는 곡이 없어요</p></div>');
    const mb = $('.plist .more-cards', body); if (mb) mb.onclick = () => { pickLimit += 300; draw(); };
    icons(); fillThumbs(body, new Map(songs.map(s => [s.id, s])));
  };
  $('.pf', body).appendChild(filterBarFor(f, themes, draw, songs));
  draw();
  // 검색하면 자판이 내려가고 결과 목록 맨 위가 보이게
  body.addEventListener('search-submit', () => { const pl = $('.plist', body), pf = $('.pf', body); if (pf) body.style.setProperty('--pf-h', pf.offsetHeight + 'px'); if (pl) pl.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  const addSong = s => {
    cur.items.push({ id: uid(), songId: s.id, title: s.title, key: '', flow: '', memo: '', annoId: '', youtube: '' });
    touch(); renderItems();
    toast(`${cur.items.length}번째 곡: ${s.title}`);
    draw();
  };
  body.addEventListener('click', e => {
    const vt = e.target.closest('[data-view]');
    if (vt) { setLibView(vt.dataset.view); draw(); return; }
    const card = e.target.closest('.song-card'); if (!card) return;
    const s = songs.find(x => x.id === card.dataset.id);
    previewSong(s, addSong);   // 곡을 누르면 먼저 악보 미리 보기 → 「콘티에 추가」
  });
}

// 곡 미리 보기: 기본 주석까지 들어간 악보를 작은 창으로 보고 추가
// 곡 미리 보기 → 「콘티에 추가」 (미리 보기 창은 라이브러리와 같이 씀)
async function previewSong(s, onAdd) {
  const { previewSongModal } = await import('./library.js');
  const already = cur.items.filter(x => x.songId === s.id).length;
  previewSongModal(s, { note: already ? `이미 콘티에 ${already}번 들어 있어요` : '',
    actions: [{ label: '닫기', cls: 'ghost' }, { label: already ? '한 번 더 추가' : '콘티에 추가', cls: 'primary', icon: 'plus', onClick: () => { onAdd(s); } }] });
}

/* ---------- 수정 비밀번호 ---------- */
function pinDialog({ title, message, twice = false, ok = '확인' }) {
  return new Promise(res => {
    const body = h(`<div class="pin-dialog"><p class="confirm-msg">${message}</p>
      <input class="pin-input" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="●●●●">
      ${twice ? '<p class="muted small" style="margin:10px 0 4px">한 번 더 입력</p><input class="pin-input" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="●●●●">' : ''}
      <p class="pin-err"></p></div>`);
    let result = null;
    const ins = $$('.pin-input', body);
    const submit = () => {
      const v = ins[0].value;
      if (!/^[0-9]{4}$/.test(v)) { $('.pin-err', body).textContent = '숫자 4자리를 입력해 주세요'; return false; }
      if (twice && ins[1].value !== v) { $('.pin-err', body).textContent = '두 번 입력한 숫자가 달라요'; return false; }
      result = v; return true;
    };
    const m = modal({ title, body, actions: [{ label: '취소', cls: 'ghost' }, { label: ok, cls: 'primary', onClick: () => submit() ? undefined : false }], onClose: () => res(result) });
    ins.forEach((inp, k) => inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 4); if (inp.value.length === 4 && ins[k + 1]) ins[k + 1].focus(); }));
    ins[ins.length - 1].addEventListener('keydown', e => { if (e.key === 'Enter' && submit()) m.close(); });
    setTimeout(() => ins[0].focus(), 50);
  });
}

async function askUnlock(c) {
  const pin = await pinDialog({ title: '수정 권한 받기', message: `<b>${esc(c.title || '콘티')}</b><br>작성자가 정한 <b>수정 비밀번호 4자리</b>를 입력하세요.` });
  if (!pin) return false;
  try {
    if (await verifyPin(c, pin)) { toast('수정 권한을 받았어요. 함께 고쳐 보세요', 'ok'); return true; }
    toast('비밀번호가 맞지 않아요', 'error'); return false;
  } catch (e) { toast('확인 실패: ' + e.message, 'error'); return false; }
}
async function unlock() { if (await askUnlock(cur)) renderConti(); }

async function changePin() {
  const pin = await pinDialog({ title: '수정 비밀번호 바꾸기', message: '새 수정 비밀번호(숫자 4자리)를 정하세요.<br><small>단원들에게 새 번호를 알려 주세요.</small>', twice: true, ok: '바꾸기' });
  if (!pin) return;
  pins.setPending(cur.id, pin);
  readMeta();
  await saveConti(cur);
  toast('비밀번호를 바꿨어요. 동기화되면 적용돼요', 'ok');
}

async function save() {
  if (readOnly()) return toast('수정 권한이 없어요', 'error');
  readMeta();
  if (!cur.items.length) return toast('곡을 한 곡 이상 넣어 주세요', 'error');
  if (cur.playlist && !parseYouTube(cur.playlist)) return toast('재생목록 링크를 확인해 주세요', 'error');
  let newPin = '';
  if (!cur.id) {
    newPin = await pinDialog({
      title: '수정 비밀번호 정하기',
      message: '이 콘티의 <b>수정 비밀번호(숫자 4자리)</b>를 정해 주세요.<br><small>단원 누구나 볼 수 있고, 이 번호를 아는 사람만 고칠 수 있어요.</small>',
      twice: true, ok: '저장'
    });
    if (!newPin) return;
    cur.locked = true;
  }
  if (!cur.title) { cur.title = `${fmtDate(cur.date)} ${cur.service || ''} 콘티`.trim(); $('#cTitle').value = cur.title; }
  cur.items.forEach(it => { const s = songsById.get(it.songId); if (s) it.title = s.title; });
  if (!cur.id) { cur.id = uid(); cur.createdAt = Date.now(); }
  if (newPin) pins.setPending(cur.id, newPin);
  await saveConti(cur);
  const now = Date.now();
  for (const it of cur.items) {
    const s = await getSong(it.songId);
    if (!s || s.deleted) continue;
    const used = new Set(s.usedIn || []), fresh = !used.has(cur.id);
    if (fresh || !s.lastUsedAt || now - s.lastUsedAt > 60000) {
      if (fresh) { used.add(cur.id); s.usedIn = [...used].slice(-60); }   // 이 곡이 들어간 콘티 수 = 자주 쓴 정도
      s.lastUsedAt = now; await saveSong(s);
    }
  }
  dirty = false; localStorage.removeItem('contiDraft');
  $('#btnContiSave').classList.remove('pulse');
  $('#contiHeading').textContent = '콘티 편집';
  applyLock();
  toast('콘티를 저장했어요', 'ok');
}

export async function loadConti(c, { copy = false } = {}) {
  if (dirty && cur.items.length && !readOnly() && !(await confirmDialog('편집 중인 콘티를 저장하지 않았어요. 다른 콘티를 열까요?', { ok: '열기' }))) return false;
  cur = JSON.parse(JSON.stringify(c));
  if (copy) {
    delete cur.id; delete cur.createdAt; delete cur.locked;
    cur.title = cur.title + ' (복사)'; cur.date = today(); cur.items.forEach(it => it.id = uid());
    dirty = true; localStorage.setItem('contiDraft', JSON.stringify(cur));
  } else { dirty = false; localStorage.removeItem('contiDraft'); }
  await renderConti();
  return true;
}

/* ---------- 저장된 콘티 ---------- */
let saved = [];
export async function renderSaved() {
  saved = (await listContis()).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.updatedAt - a.updatedAt);
  await refreshSongs();
  const q = $('#savedSearch').value.trim();
  const list = saved.filter(c => !q || textMatch([c.title, c.date, fmtDate(c.date), c.service, c.leader, ...(c.items || []).map(i => i.title), ...(c.items || []).flatMap(i => (i.mix || []).map(m => (songsById.get(m.songId) || m).title || ''))].join(' '), q));
  const el = $('#savedList');
  if (!saved.length) { el.innerHTML = `<div class="empty"><i data-lucide="folder-open"></i><h3>저장된 콘티가 없어요</h3><p>콘티 만들기에서 곡을 고르고 <b>저장</b>을 누르면 여기에 모여요.</p></div>`; icons(); return; }
  el.innerHTML = list.length ? list.map(c => {
    const vids = (c.items || []).filter(it => itemVideo(it, songsById.get(it.songId))).length + (parseYouTube(c.playlist) ? 1 : 0);
    const mine = canEdit(c);
    return `<div class="saved-card card" data-id="${esc(c.id)}">
    <div class="sc-head"><div><div class="sc-date">${esc(fmtDate(c.date))}${c.service ? ' · ' + esc(c.service) : ''}</div><h3>${esc(c.title)}</h3>${c.leader ? `<div class="sc-leader">인도 ${esc(c.leader)}</div>` : ''}</div>
      <div class="sc-badges"><span class="badge">${(c.items || []).length}곡</span>${c.locked ? `<span class="badge lock ${mine ? 'mine' : ''}" title="${mine ? '이 기기에서 수정 가능' : '보기 전용'}"><i data-lucide="${mine ? 'unlock' : 'lock'}"></i></span>` : ''}</div></div>
    <ol class="sc-songs">${(c.items || []).map((it, ii) => `<li>${esc(it.title || '')}${it.key ? ` <small>(${esc(it.key)})</small>` : ''}${(it.mix || []).length ? `<ul class="sc-mixes">${it.mix.map((m, k) => { const ms = songsById.get(m.songId); return `<li><b>${mixNo(ii, k)}</b> ${esc((ms && ms.title) || m.title || '믹스 곡')}</li>`; }).join('')}</ul>` : ''}</li>`).join('')}</ol>
    <div class="sc-actions">
      <button class="btn primary sm" data-a="open"><i data-lucide="${mine ? 'pencil' : 'eye'}"></i>${mine ? '열기·수정' : '열기'}</button>
      <button class="btn ghost sm" data-a="view"><i data-lucide="presentation"></i>프리젠테이션</button>
      <button class="btn ghost sm notify-btn ${c.announcedAt ? 'sent' : ''}" data-a="notify" title="이 콘티를 단원들에게 알림으로 알리기${c.announcedAt ? ' (알린 적 있어요 — 다시 알릴 수 있어요)' : ''}"><i data-lucide="${c.announcedAt ? 'bell-ring' : 'bell'}"></i>콘티 알림</button>
      <button class="btn live-btn sm" data-a="live" title="인도자가 넘기는 악보를 모두가 동시에 보기"><span class="lv-dot"></span>실시간 예배</button>
      <button class="btn ghost sm" data-a="share"><i data-lucide="share-2"></i>공유</button>
      ${vids ? `<button class="btn ghost sm" data-a="listen"><i data-lucide="headphones"></i>듣기</button>` : ''}
      <button class="btn ghost sm dl-btn ${isMarked(c.id) ? 'saved' : ''}" data-a="dl" title="인터넷이 안 될 때도 보도록 악보·주석을 이 기기에 저장"><i data-lucide="${isMarked(c.id) ? 'circle-check' : 'download'}"></i><span>${isMarked(c.id) ? '다운받음' : '다운받기'}</span></button>
      <button class="btn ghost sm" data-a="export"><i data-lucide="printer"></i>인쇄</button>
      <button class="btn ghost sm" data-a="copy" title="이 콘티를 바탕으로 새 콘티 만들기"><i data-lucide="copy"></i>복제</button>
      <button class="icon-btn danger" data-a="del" title="삭제"><i data-lucide="trash-2"></i></button>
    </div></div>`;
  }).join('') : '<div class="empty small"><p>검색 결과가 없어요</p></div>';
  icons();
  // 다운받은 콘티: 주석이 바뀌어 다시 받아야 하면 표시
  for (const b of $$('.dl-btn.saved', el)) {
    const c = saved.find(x => x.id === b.closest('.saved-card').dataset.id);
    if (c && (await offlineState(c)) === 'old') { b.classList.add('old'); b.querySelector('span').textContent = navigator.onLine ? '새 주석 받기' : '다운받음(예전 것)'; }
  }
}

async function onSavedClick(e) {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const c = saved.find(x => x.id === b.closest('.saved-card').dataset.id); if (!c) return;
  const a = b.dataset.a;
  if (a === 'open' || a === 'copy') { if (await loadConti(c, { copy: a === 'copy' })) { deps.goTab('conti'); if (a === 'copy') toast('복제했어요. 날짜와 곡을 바꾸고 저장하세요'); } }
  else if (a === 'view') deps.view(c);
  else if (a === 'notify') { const { announce } = await import('./notify.js'); await announce(c); renderSaved(); }
  else if (a === 'live') deps.live(c);
  else if (a === 'listen') openListen(c, songsById);
  else if (a === 'share') shareDialog(c);
  else if (a === 'export') deps.exportConti(c);
  else if (a === 'dl') downloadDialog(c, { onExport: deps.exportConti, onDone: renderSaved });
  else if (a === 'del') {
    if (!canEdit(c) && !(await askUnlock(c))) return;
    if (!(await confirmDialog(`"${c.title}" 콘티를 삭제할까요?\n(악보는 지워지지 않아요)`, { ok: '삭제', danger: true }))) return;
    await deleteConti(c);
    if (cur.id === c.id) { cur = blank(); dirty = false; }
    toast('삭제했어요'); renderSaved();
  }
}

export const contiState = () => ({ cur, dirty });
