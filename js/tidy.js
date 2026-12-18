// 악보 정리: 잘못 올렸거나 중복으로 올린 악보를 골라서 한꺼번에 삭제 (관리자 비밀번호 확인)
import { listSongs, listContis, deleteSong } from './store.js';
import { $, $$, esc, modal, toast, confirmDialog, icons } from './util.js';

const norm = t => String(t || '').toLowerCase().replace(/\s+/g, '').replace(/[()\[\]{}.,·~!?'"`\-_/\\:;]/g, '');
const day = ms => { if (!ms) return ''; const d = new Date(ms); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };

// 여러 곡 삭제(공통): 관리자 확인 → 콘티 사용 경고 → 삭제
export async function deleteSongsFlow(songs) {
  if (!songs.length) return false;
  const { requireAdmin } = await import('./admin.js');
  if (!(await requireAdmin('악보 삭제'))) return false;
  const contis = await listContis();
  const usedIn = s => contis.filter(c => (c.items || []).some(it => it.songId === s.id || (it.mix || []).some(m => m.songId === s.id)));
  const used = songs.map(s => [s, usedIn(s)]).filter(([, u]) => u.length);
  const names = songs.slice(0, 5).map(s => `· ${s.title}${s.artist ? ' (' + s.artist + ')' : ''}`).join('\n') + (songs.length > 5 ? `\n· … 외 ${songs.length - 5}곡` : '');
  const warn = used.length ? `\n\n⚠ 콘티에 들어 있는 곡이 ${used.length}곡 있어요:\n${used.slice(0, 4).map(([s, u]) => `· ${s.title} → ${u.slice(0, 2).map(c => c.title || c.date || '콘티').join(', ')}${u.length > 2 ? ' …' : ''}`).join('\n')}\n지우면 그 콘티의 프레젠테이션·인쇄에서 빠져요.` : '';
  if (!(await confirmDialog(`${songs.length}곡을 삭제할까요?\n${names}\n\n주석도 함께 지워지고 되돌릴 수 없어요.${warn}`, { ok: `${songs.length}곡 삭제`, danger: true }))) return false;
  let n = 0;
  for (const s of songs) { try { await deleteSong(s); n++; } catch (e) { toast(`「${s.title}」 삭제 실패: ${e.message}`, 'error'); } }
  toast(`${n}곡을 삭제했어요`);
  window.dispatchEvent(new CustomEvent('sela-songs-changed'));
  return n > 0;
}

export async function tidyDialog({ onDone } = {}) {
  const songs = (await listSongs()).filter(s => !s.deleted);
  const contis = await listContis();
  const useCount = id => contis.filter(c => (c.items || []).some(it => it.songId === id || (it.mix || []).some(m => m.songId === id))).length;
  // 중복 의심: 제목이 같은(띄어쓰기·기호 무시) 곡 묶음
  const groups = new Map();
  for (const s of songs) { const k = norm(s.title); if (!k) continue; (groups.get(k) || groups.set(k, []).get(k)).push(s); }
  const dups = [...groups.values()].filter(g => g.length > 1).sort((a, b) => a[0].title.localeCompare(b[0].title, 'ko'));
  const picked = new Set();
  let tab = dups.length ? 'dup' : 'all', q = '';

  const body = document.createElement('div');
  body.className = 'tidy';
  body.innerHTML = `
    <div class="seg tidy-tabs"><button type="button" data-t="dup">중복 의심 <b>${dups.length}</b></button><button type="button" data-t="all">전체에서 고르기</button></div>
    <input class="input tidy-q" type="search" placeholder="제목·아티스트 검색" hidden>
    <div class="tidy-list"></div>
    <div class="tidy-foot"><span class="tidy-n muted">선택 0곡</span><button type="button" class="btn danger tidy-del" disabled><i data-lucide="trash-2"></i>선택한 악보 삭제</button></div>`;
  const listEl = $('.tidy-list', body);
  const row = s => {
    const u = useCount(s.id), annos = s._annos;
    return `<label class="tidy-row${picked.has(s.id) ? ' on' : ''}" data-id="${s.id}">
      <input type="checkbox" ${picked.has(s.id) ? 'checked' : ''}>
      <span class="tr-main"><b>${esc(s.title || '(제목 없음)')}</b><small>${[s.artist, s.key ? s.key + (s.mode === 'minor' ? 'm' : '') : '', (s.pages || []).length + '쪽', day(s.createdAt || s.updatedAt) + ' 올림', u ? `콘티 ${u}개에 사용` : ''].filter(Boolean).map(esc).join(' · ')}</small></span>
      <button type="button" class="icon-btn tr-view" title="미리 보기"><i data-lucide="eye"></i></button>
    </label>`;
  };
  const paint = () => {
    $$('.tidy-tabs [data-t]', body).forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    $('.tidy-q', body).hidden = tab !== 'all';
    if (tab === 'dup') {
      listEl.innerHTML = dups.length ? `<p class="muted small">제목이 같은 악보끼리 묶었어요(띄어쓰기·기호 무시). 남길 것은 두고 지울 것만 체크하세요. 👁로 악보를 확인할 수 있어요.</p>` +
        dups.map(g => `<div class="tidy-group"><h4>${esc(g[0].title)} <span class="muted">${g.length}개</span></h4>${g.map(row).join('')}</div>`).join('')
        : '<p class="empty-small">제목이 겹치는 악보가 없어요 👍</p>';
    } else {
      const k = norm(q);
      const list = songs.filter(s => !k || norm(s.title).includes(k) || norm(s.artist).includes(k)).sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ko'));
      listEl.innerHTML = list.slice(0, 300).map(row).join('') + (list.length > 300 ? `<p class="muted small">… ${list.length - 300}곡 더 있어요. 검색으로 좁혀 주세요.</p>` : '') || '<p class="empty-small">찾는 악보가 없어요</p>';
    }
    $('.tidy-n', body).textContent = `선택 ${picked.size}곡`;
    $('.tidy-del', body).disabled = !picked.size;
    icons();
  };
  body.addEventListener('click', async e => {
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; paint(); return; }
    const v = e.target.closest('.tr-view');
    if (v) { e.preventDefault(); const s = songs.find(x => x.id === v.closest('[data-id]').dataset.id); const { previewSongModal } = await import('./library.js'); previewSongModal(s, { actions: [{ label: '닫기', cls: 'ghost' }] }); }
  });
  body.addEventListener('change', e => {
    const r = e.target.closest('.tidy-row'); if (!r) return;
    e.target.checked ? picked.add(r.dataset.id) : picked.delete(r.dataset.id);
    r.classList.toggle('on', e.target.checked);
    $('.tidy-n', body).textContent = `선택 ${picked.size}곡`; $('.tidy-del', body).disabled = !picked.size;
  });
  $('.tidy-q', body).addEventListener('input', e => { q = e.target.value; paint(); });
  const m = modal({ title: '🧹 악보 정리 (삭제)', body, className: 'tidy-modal', actions: [{ label: '닫기', cls: 'ghost' }] });
  $('.tidy-del', body).onclick = async () => {
    const sel = songs.filter(s => picked.has(s.id));
    if (await deleteSongsFlow(sel)) {
      for (const s of sel) { const i = songs.indexOf(s); if (i >= 0) songs.splice(i, 1); for (const g of dups) { const j = g.indexOf(s); if (j >= 0) g.splice(j, 1); } }
      for (let i = dups.length - 1; i >= 0; i--) if (dups[i].length < 2) dups.splice(i, 1);
      picked.clear(); $('.tidy-tabs [data-t="dup"] b', body).textContent = dups.length; paint();
      onDone && onDone();
    }
  };
  paint();
  return m;
}
