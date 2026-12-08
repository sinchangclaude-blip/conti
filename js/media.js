// 레퍼런스 영상(유튜브): 콘티 옆 듣기 패널, 듣기 창
import { $, $$, h, esc, icons, modal, keyName, parseYouTube, ytThumb, ytEmbed, ytOpenUrl } from './util.js';

export function itemVideo(it, song) {
  return parseYouTube(it.youtube) || parseYouTube(song && song.youtube);
}

export function createRefPanel(root) {
  root.innerHTML = `
    <div class="ref-head"><h2><i data-lucide="headphones"></i>레퍼런스 듣기</h2></div>
    <div class="ref-player"><div class="ref-empty"><i data-lucide="youtube"></i><p>곡을 누르면 여기서 영상이 재생돼요</p></div></div>
    <div class="ref-btns"></div>
    <ol class="ref-list"></ol>`;
  icons();
  let state = { list: [], playlist: null };
  const player = $('.ref-player', root);
  function play(spec, label) {
    player.innerHTML = `<iframe src="${ytEmbed(spec)}&autoplay=1" title="${esc(label || '레퍼런스 영상')}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    $$('.ref-list li', root).forEach(li => li.classList.toggle('on', spec.id && li.dataset.vid === spec.id && !spec.ids));
  }
  root.addEventListener('click', e => {
    const li = e.target.closest('li[data-vid]');
    if (li && !e.target.closest('a')) { const v = state.list[+li.dataset.i]; play(v.v, v.title); return; }
    const b = e.target.closest('[data-play]'); if (!b) return;
    const ids = state.list.filter(x => x.v && x.v.id).map(x => x.v.id);
    if (b.dataset.play === 'all') play({ ids }, '순서대로 이어 듣기');
    if (b.dataset.play === 'playlist') play(state.playlist, '재생목록');
  });
  function update(conti, songsById) {
    const list = (conti.items || []).map((it, i) => {
      const s = songsById.get(it.songId);
      return { i, title: s ? s.title : (it.title || '삭제된 곡'), key: s ? keyName(it.key || s.key, s.mode) : '', v: itemVideo(it, s) };
    });
    state = { list, playlist: parseYouTube(conti.playlist) };
    const ids = list.filter(x => x.v && x.v.id).map(x => x.v.id);
    $('.ref-btns', root).innerHTML = [
      ids.length ? `<button class="btn primary sm" data-play="all"><i data-lucide="list-video"></i>순서대로 이어 듣기 (${ids.length})</button>` : '',
      state.playlist ? `<button class="btn ghost sm" data-play="playlist"><i data-lucide="list-music"></i>재생목록 듣기</button>` : '',
      ids.length ? `<a class="btn text sm" target="_blank" rel="noopener" href="${ytOpenUrl({ ids })}"><i data-lucide="external-link"></i>유튜브 앱에서 열기</a>` : '',
      state.playlist ? `<a class="btn text sm" target="_blank" rel="noopener" href="${ytOpenUrl(state.playlist)}"><i data-lucide="external-link"></i>재생목록 열기</a>` : ''
    ].join('') || '<p class="muted small">곡마다 유튜브 링크를 넣거나, 콘티에 재생목록 링크를 넣으면 단원들이 함께 들을 수 있어요.</p>';
    $('.ref-list', root).innerHTML = list.map(x => x.v && x.v.id
      ? `<li data-vid="${esc(x.v.id)}" data-i="${x.i}"><span class="rn">${x.i + 1}</span><img src="${ytThumb(x.v.id)}" alt="" loading="lazy"><div><b>${esc(x.title)}</b><small>${esc(x.key)}</small></div><i data-lucide="play-circle"></i></li>`
      : `<li class="nov"><span class="rn">${x.i + 1}</span><div><b>${esc(x.title)}</b><small>영상 링크 없음</small></div></li>`).join('');
    icons();
  }
  return { update, play };
}

export function openListen(conti, songsById) {
  const body = h(`<div class="listen-body"></div>`);
  modal({ title: '🎧 ' + (conti.title || '콘티') + ' 레퍼런스', body, wide: true, className: 'listen-modal' });
  const panel = createRefPanel(body);
  panel.update(conti, songsById);
}

/* ---------- 곡 하나 영상 바로 보기(검색 결과·악보 카드·편집 화면의 ▶ 버튼) ---------- */
const YT_SVG = '<svg viewBox="0 0 28 20" aria-hidden="true"><rect x="0" y="0" width="28" height="20" rx="5"/><path d="M11 5.5v9l8-4.5z" fill="#fff"/></svg>';
export function ytButton(song, { cls = '' } = {}) {
  const has = !!parseYouTube(song && song.youtube);
  return `<button type="button" class="yt-btn ${has ? '' : 'none'} ${cls}" data-yt="${esc((song && song.youtube) || '')}" data-q="${esc((song && song.title) || '')}" title="${has ? '레퍼런스 영상 바로 보기' : '영상 없음 — 유튜브에서 찾기'}" aria-label="${has ? '영상 보기' : '유튜브에서 찾기'}">${YT_SVG}</button>`;
}
export function playVideo(url, title = '') {
  const v = parseYouTube(url);
  if (!v) { window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent((title + ' 찬양').trim()), '_blank', 'noopener'); return; }
  const src = ytEmbed(v) + '&autoplay=1';
  const body = h(`<div class="yt-player">
    <div class="yt-frame"><iframe src="${esc(src)}" title="${esc(title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen"></iframe></div>
    <div class="row-between yt-foot"><span class="muted small">화면이 안 나오면 유튜브에서 열어 주세요</span><a class="btn ghost sm" target="_blank" rel="noopener" href="${esc(ytOpenUrl(v))}"><i data-lucide="external-link"></i>유튜브에서 열기</a></div>
  </div>`);
  modal({ title: '▶ ' + (title || '레퍼런스 영상'), body, wide: true, className: 'yt-modal' });
  icons();
}
// 어디서 눌러도(카드 열기보다 먼저) 영상 창을 띄움
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('.yt-btn');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  playVideo(b.dataset.yt, b.dataset.q);
}, true);
