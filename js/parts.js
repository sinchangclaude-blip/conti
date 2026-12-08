// 내 파트(악기·이름): 이 기기에서 쓰는 사람의 주석 이름
import { $, $$, h, esc, modal } from './util.js';

export const PARTS = [
  ['인도자', '🎤'], ['싱어', '🎵'], ['피아노', '🎹'], ['신디', '🎛️'], ['드럼', '🥁'],
  ['베이스', '🎸'], ['일렉', '⚡'], ['어쿠스틱', '🪕'], ['바이올린', '🎻'], ['관악', '🎺'], ['방송·음향', '🎚️']
];
const KEY = 'myPart';
export const getPart = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
export const setPart = p => p ? localStorage.setItem(KEY, JSON.stringify(p)) : localStorage.removeItem(KEY);
// 주석 이름: "피아노 · 김민수", 악기만 "피아노", 이름만 "김민수"
export const partLabel = (p = getPart()) => !p ? '' : [p.role, p.name].filter(Boolean).join(' · ');
// 인도자(또는 아직 안 정함)는 '기본' 주석을 직접 고침
export const isLeader = (p = getPart()) => !p || p.role === '인도자' || p.leader === true;
export const partIcon = label => { const r = (label || '').split(' · ')[0]; const f = PARTS.find(x => x[0] === r); return f ? f[1] : '👤'; };

// 대표(기본) 주석: 파트 주인이 없는 주석 중 곡의 대표로 지정된 것 → 없으면 첫 번째
export function findBase(annos, song) {
  const shared = annos.filter(a => !a.owner);
  return shared.find(a => a.id === song.activeAnnoId) || shared[0] || null;
}
export const findOwn = (annos, label) => label ? annos.find(a => a.owner === label) || null : null;

// 파트 고르기 창
export function partDialog({ first = false } = {}) {
  return new Promise(res => {
    const cur = getPart() || {};
    const body = h(`<div class="part-dlg">
      <p class="confirm-msg">${first ? '이 기기에서 <b>누구의 메모</b>로 주석을 저장할까요?<br><small>인도자는 모두가 보는 <b>기본 주석</b>을 고치고, 다른 파트는 <b>자기 이름의 주석</b>에 따로 메모해요. 기본 주석은 아래에 흐리게 함께 보여요.</small>' : '악기(파트)를 고르고, 필요하면 이름도 적어 주세요.'}</p>
      <div class="part-grid">${PARTS.map(([r, ic]) => `<button type="button" class="part-btn ${cur.role === r ? 'on' : ''}" data-r="${r}"><span>${ic}</span>${r}</button>`).join('')}
        <button type="button" class="part-btn ${cur.role === '' && cur.name ? 'on' : ''}" data-r=""><span>👤</span>이름만</button></div>
      <label class="field full" style="margin-top:12px"><span>이름 (선택 — 같은 악기가 여러 명일 때)</span><input class="input pname" value="${esc(cur.name || '')}" placeholder="예) 김민수"></label>
      <p class="muted small preview"></p>
    </div>`);
    let role = cur.role ?? '';
    const prev = () => { const l = partLabel({ role, name: $('.pname', body).value.trim() }); $('.preview', body).innerHTML = l ? `주석 이름: <b>${esc(l)}</b>${role === '인도자' ? ' (기본 주석을 고쳐요)' : ''}` : '파트나 이름을 골라 주세요'; };
    body.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; role = b.dataset.r; $$('.part-btn', body).forEach(x => x.classList.toggle('on', x === b)); prev(); });
    $('.pname', body).addEventListener('input', prev);
    prev();
    let result;
    modal({
      title: first ? '내 파트 정하기' : '내 파트(악기·이름)', body,
      actions: [
        { label: first ? '나중에' : '취소', cls: 'ghost', onClick: () => { if (first) localStorage.setItem('partAsked', '1'); } },
        { label: '저장', cls: 'primary', icon: 'check', onClick: () => {
          const name = $('.pname', body).value.trim();
          if (!role && !name) { $('.preview', body).innerHTML = '<b style="color:var(--danger)">파트나 이름을 골라 주세요</b>'; return false; }
          result = { role, name }; setPart(result); localStorage.setItem('partAsked', '1');
        } }
      ],
      onClose: () => res(result || null)
    });
  });
}
// 편집기를 처음 열 때 한 번만 물어봄
export async function ensurePart() {
  if (!getPart() && !localStorage.getItem('partAsked')) await partDialog({ first: true });
  return getPart();
}

// ---- 레이어 겹쳐 보기: 기본 + 여러 파트 주석을 포개어 보기(이 기기에 기억) ----
const LKEY = 'annoLayers';
export const getLayers = () => { try { return { base: true, parts: [], ...(JSON.parse(localStorage.getItem(LKEY) || '{}')) }; } catch { return { base: true, parts: [] }; } };
export const setLayers = v => localStorage.setItem(LKEY, JSON.stringify(v));
// 지금 편집(또는 주로 보는) 주석 밑에 겹쳐 보여줄 주석들
export function underLayers(annos, song, current) {
  const L = getLayers(), base = findBase(annos, song), out = [];
  if (L.base && base && base !== current && base.id !== (current && current.id)) out.push(base);
  annos.filter(a => a.owner && L.parts.includes(a.owner) && a.id !== (current && current.id)).forEach(a => out.push(a));
  return out;
}
// 레이어 고르기 창(체크박스). owners: 고를 수 있는 파트 이름들, current: 지금 편집 중인 주석 이름(항상 보임)
export function layerPicker(anchor, { owners, hasBase = true, current = '', onChange }) {
  const L = getLayers();
  const m = h(`<div class="layer-pop">
    <div class="lp-title">겹쳐 볼 주석 레이어</div>
    ${current ? `<label class="lp-row cur"><input type="checkbox" checked disabled><span>✏️ ${esc(current)}</span><small>편집 중</small></label>` : ''}
    ${hasBase ? `<label class="lp-row"><input type="checkbox" data-l="__base" ${L.base ? 'checked' : ''}><span>🎤 기본 주석</span><small>인도자</small></label>` : ''}
    ${owners.filter(o => o !== current).map(o => `<label class="lp-row"><input type="checkbox" data-l="${esc(o)}" ${L.parts.includes(o) ? 'checked' : ''}><span>${partIcon(o)} ${esc(o)}</span></label>`).join('') || '<p class="muted small" style="margin:6px 4px">아직 다른 파트 주석이 없어요</p>'}
    <div class="lp-foot"><button class="btn text sm" data-all="1">모두 보기</button><button class="btn text sm" data-none="1">모두 끄기</button></div>
  </div>`);
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  m.style.top = Math.min(r.bottom + 6, innerHeight - m.offsetHeight - 8) + 'px';
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
  const apply = () => {
    const v = { base: !!m.querySelector('[data-l="__base"]')?.checked, parts: [...m.querySelectorAll('[data-l]:checked')].map(x => x.dataset.l).filter(x => x !== '__base') };
    // 화면에 없는 다른 곡의 파트 선택은 유지
    v.parts = [...new Set([...getLayers().parts.filter(p => !owners.includes(p)), ...v.parts])];
    setLayers(v); onChange && onChange(v);
  };
  m.addEventListener('change', apply);
  m.addEventListener('click', e => {
    if (e.target.closest('[data-all]')) { m.querySelectorAll('[data-l]').forEach(x => x.checked = true); apply(); }
    if (e.target.closest('[data-none]')) { m.querySelectorAll('[data-l]').forEach(x => x.checked = false); apply(); }
  });
  const off = ev => { if (!m.contains(ev.target) && ev.target !== anchor) { m.remove(); document.removeEventListener('pointerdown', off, true); } };
  setTimeout(() => document.addEventListener('pointerdown', off, true));
  return m;
}
