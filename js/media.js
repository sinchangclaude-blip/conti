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
