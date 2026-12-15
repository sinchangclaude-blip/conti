// 레퍼런스 영상(유튜브): 콘티 옆 듣기 패널, 듣기 창
import { $, $$, h, esc, icons, modal, keyName, parseYouTube, ytThumb, ytEmbed, ytOpenUrl, ytAppUrl, ytPrefApp, toast } from './util.js';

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
      ids.length ? `<a class="btn text sm" target="_blank" rel="noopener" href="${ytAppUrl({ ids })}"><i data-lucide="external-link"></i>유튜브 앱에서 열기(프리미엄 광고 없음)</a>` : '',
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
// 떠 있는 작은 플레이어: 악보를 가리지 않게 크게 · 작게 · 소리만 바꿔 가며 들음. 끌어서 옮길 수 있음
let fp = null;
const FP_MODES = [['big', '크게'], ['mini', '작게'], ['audio', '소리만']];
export function closeVideo() { if (fp) { fp.remove(); fp = null; } }
export function playVideo(url, title = '') {
  const v = url && typeof url === 'object' ? url : parseYouTube(url);
  if (!v) { window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent((title + ' 찬양').trim()), '_blank', 'noopener'); return; }
  const src = ytEmbed(v) + '&autoplay=1&enablejsapi=1&origin=' + encodeURIComponent(location.origin);
  if (fp) fp.remove();
  let mode = localStorage.getItem('ytMode') || 'mini', playing = true;
  fp = h(`<div class="yt-float" role="dialog" aria-label="레퍼런스 영상">
    <button class="yf-bubble" title="소리만 듣는 중 · 누르면 조절 창"><i data-lucide="music-2"></i><span class="yf-eq"><i></i><i></i><i></i></span></button>
    <div class="yf-bar">
      <span class="yf-grip" title="끌어서 옮기기"><i data-lucide="grip-vertical"></i></span>
      <button class="yf-play" title="재생 / 일시정지"><i data-lucide="pause"></i></button>
      <b class="yf-title">${esc(title || '레퍼런스 영상')}</b>
      <div class="yf-modes">${FP_MODES.map(([m, l]) => `<button data-m="${m}" title="${l}">${l}</button>`).join('')}</div>
      
      <button class="yf-x" title="닫기"><i data-lucide="x"></i></button>
    </div>
    <div class="yf-tools">
      <div class="yf-speed" title="재생 속도 (유튜브는 0.25~2배까지)">
        <button data-step="-1" title="조금 느리게(0.05)">−</button><b class="yf-rv">1.00×</b><button data-step="1" title="조금 빠르게(0.05)">+</button>
      </div>
      <div class="yf-rate">${[0.25, 0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2].map(r => `<button data-rate="${r}" class="${r === 1 ? 'on' : ''}">${r}</button>`).join('')}</div>
      <div class="yf-ab" title="구간 반복">
        <button data-ab="a">A</button><button data-ab="b">B</button>
        <button data-ab="loop" class="yf-loop">🔁 반복</button><button data-ab="clear" title="구간 지우기">✕</button>
        <span class="yf-abt"></span>
      </div>
      <button class="yf-prem" title="유튜브 앱(프리미엄 계정)으로 열기 — 광고 없이 들어요. 앱 안 창은 닫혀요"><i data-lucide="youtube"></i><span>프리미엄으로 보기 (광고X)</span></button>
    </div>
    <div class="yf-frame"><iframe src="${esc(src)}" title="${esc(title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
  </div>`);
  (document.fullscreenElement || $('#modalRoot') || document.body).appendChild(fp);   // 전체 화면 프리젠테이션 위에도 보이게
  const el = fp, ifr = $('iframe', el);
  ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'click'].forEach(t => el.addEventListener(t, e => e.stopPropagation()));   // 프리젠테이션 화면이 넘어가지 않게
  const cmd = (func, args = []) => { try { ifr.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*'); } catch {} };
  // ---- 속도 · 구간 반복(A/B): 유튜브 플레이어가 보내는 현재 시간으로 처리 ----
  let cur = 0, A = null, B = null, loop = false, rate = 1;
  const fmt = t => t == null ? '--:--' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const paintAB = () => {
    $('.yf-abt', el).textContent = (A != null || B != null) ? `${fmt(A)} ~ ${fmt(B)}` : '';
    $('[data-ab="a"]', el).classList.toggle('on', A != null); $('[data-ab="b"]', el).classList.toggle('on', B != null);
    $('.yf-loop', el).classList.toggle('on', loop);
  };
  const listen = () => { try { ifr.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'yf', channel: 'widget' }), '*'); } catch {} };
  ifr.addEventListener('load', () => { listen(); setTimeout(listen, 800); setTimeout(() => rate !== 1 && cmd('setPlaybackRate', [rate]), 1200); });
  // 속도: 유튜브 플레이어가 받는 범위 0.25~2배, 0.05씩
  function setRate(r) {
    r = Math.round(Math.max(0.25, Math.min(2, r)) * 20) / 20;
    rate = r; cmd('setPlaybackRate', [r]);
    $('.yf-rv', el).textContent = r.toFixed(2) + '×';
    $$('.yf-rate button', el).forEach(x => x.classList.toggle('on', Math.abs(+x.dataset.rate - r) < 0.001));
  }
  const onMsg = ev => {
    if (ev.source !== ifr.contentWindow) return;
    let d; try { d = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data; } catch { return; }
    const info = d && d.info; if (!info) return;
    if (typeof info.playbackRate === 'number' && Math.abs(info.playbackRate - rate) > 0.001 && document.contains(el)) {   // 유튜브가 실제로 맞춘 속도 표시
      $('.yf-rv', el).textContent = info.playbackRate.toFixed(2) + '×';
    }
    if (typeof info.currentTime === 'number') {
      cur = info.currentTime;
      if (loop && A != null && B != null && B > A && (cur >= B - 0.05 || cur < A - 1)) cmd('seekTo', [A, true]);
    }
    if (typeof info.playerState === 'number') {
      playing = info.playerState === 1 || info.playerState === 3; el.classList.toggle('is-playing', playing);
      const pb = $('.yf-play', el); if (pb) { pb.innerHTML = `<i data-lucide="${playing ? 'pause' : 'play'}"></i>`; icons(); }
    }
  };
  window.addEventListener('message', onMsg);
  const tick = setInterval(() => { if (!document.contains(el)) { clearInterval(tick); window.removeEventListener('message', onMsg); return; } listen(); }, 4000);
  const setMode = m => {
    mode = m; localStorage.setItem('ytMode', m);
    el.dataset.mode = m; el.classList.remove('peek');
    if (m === 'audio') { el.style.left = el.style.top = ''; el.style.right = ''; el.style.bottom = ''; }
    $$('.yf-modes button', el).forEach(b => b.classList.toggle('on', b.dataset.m === m));
    keepIn();
  };
  const keepIn = () => {   // 화면 밖으로 나가지 않게
    const r = el.getBoundingClientRect();
    if (!el.style.left) return;
    const x = Math.max(4, Math.min(r.left, innerWidth - r.width - 4)), y = Math.max(4, Math.min(r.top, innerHeight - r.height - 4));
    el.style.left = x + 'px'; el.style.top = y + 'px';
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('yf-bubble')) { if (!bubbleDragged) el.classList.toggle('peek'); bubbleDragged = false; return; }
    if (b.classList.contains('yf-prem')) {   // 유튜브 앱(프리미엄)으로 — 앱 안 창은 닫기
      cmd('pauseVideo');
      const t = Math.floor(cur || 0), url = ytAppUrl(t > 3 ? { ...v, t } : v);
      const w = Math.min(720, screen.availWidth * 0.8), hh = Math.round(w * 0.62);
      window.open(url, 'selaYT', `popup=yes,width=${Math.round(w)},height=${hh},left=${Math.round((screen.availWidth - w) / 2)},top=${Math.round((screen.availHeight - hh) / 3)}`);
      el.remove(); fp = null; return;
    }
    if (b.dataset.step) { setRate(rate + 0.05 * +b.dataset.step); return; }
    if (b.dataset.rate) {
      setRate(+b.dataset.rate);
      return;
    }
    if (b.dataset.ab) {
      const k = b.dataset.ab;
      if (k === 'a') { A = cur; if (B != null && B <= A) B = null; }
      else if (k === 'b') { if (A == null) A = 0; if (cur > A + 0.5) { B = cur; loop = true; cmd('seekTo', [A, true]); } else toast('A 지점보다 뒤에서 B를 눌러 주세요'); }
      else if (k === 'loop') { if (A == null || B == null) toast('먼저 A(시작)·B(끝)를 눌러 구간을 정해 주세요'); else { loop = !loop; if (loop) cmd('seekTo', [A, true]); } }
      else { A = B = null; loop = false; }
      paintAB(); return;
    }
    if (b.dataset.m) setMode(b.dataset.m);
    else if (b.classList.contains('yf-x')) { el.remove(); fp = null; }
    else if (b.classList.contains('yf-play')) {
      playing = !playing; cmd(playing ? 'playVideo' : 'pauseVideo');
      b.innerHTML = `<i data-lucide="${playing ? 'pause' : 'play'}"></i>`; icons();
    }
  });
  // 끌어서 옮기기(막대 아무 곳이나)
  const bar = $('.yf-bar', el);
  bar.addEventListener('pointerdown', e => {
    if (e.target.closest('button, a')) return;
    const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.left = r.left + 'px'; el.style.top = r.top + 'px';
    bar.setPointerCapture(e.pointerId); el.classList.add('dragging');
    const mv = ev => { el.style.left = Math.max(4, Math.min(ev.clientX - dx, innerWidth - r.width - 4)) + 'px'; el.style.top = Math.max(4, Math.min(ev.clientY - dy, innerHeight - el.offsetHeight - 4)) + 'px'; };
    const up = () => { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); el.classList.remove('dragging'); };
    bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  });
  let bubbleDragged = false;
  const bub = $('.yf-bubble', el);
  bub.addEventListener('pointerdown', e => {
    const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, sx = e.clientX, sy = e.clientY;
    bubbleDragged = false; bub.setPointerCapture(e.pointerId);
    const mv = ev => {
      if (!bubbleDragged && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
      bubbleDragged = true; el.style.right = 'auto'; el.style.bottom = 'auto';
      el.style.left = Math.max(4, Math.min(ev.clientX - dx, innerWidth - r.width - 4)) + 'px'; el.style.top = Math.max(4, Math.min(ev.clientY - dy, innerHeight - r.height - 4)) + 'px';
    };
    const up = () => { bub.removeEventListener('pointermove', mv); bub.removeEventListener('pointerup', up); bub.removeEventListener('pointercancel', up); };
    bub.addEventListener('pointermove', mv); bub.addEventListener('pointerup', up); bub.addEventListener('pointercancel', up);
  });
  window.addEventListener('resize', keepIn);
  setMode(mode);
  icons();
}
// 어디서 눌러도(카드 열기보다 먼저) 영상 창을 띄움
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('.yt-btn');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  playVideo(b.dataset.yt, b.dataset.q);
}, true);
