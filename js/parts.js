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
// 악기별 기본 색(개인 메모를 구별하기 쉽게)
export const PART_COLORS = { '인도자': '#e03131', '싱어': '#d6336c', '피아노': '#1c64f2', '신디': '#7048e8', '드럼': '#e8590c', '베이스': '#2b8a3e', '일렉': '#e0a100', '어쿠스틱': '#8c5a2b', '바이올린': '#ae3ec9', '관악': '#0c8599', '방송·음향': '#495057' };
export const partColor = label => PART_COLORS[(label || '').split(' · ')[0]] || '#5f3dc4';
export const colorDot = label => `<i class="pdot" style="--pc:${partColor(label)}"></i>`;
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

// ---- 보기 설정: 기본 주석만 / 모든 주석 / 선택한 주석 (이 기기에 기억) ----
const LKEY = 'annoView';
export const getLayers = () => { try { return { mode: 'base', base: true, parts: [], ...(JSON.parse(localStorage.getItem(LKEY) || '{}')) }; } catch { return { mode: 'base', base: true, parts: [] }; } };
export const setLayers = v => localStorage.setItem(LKEY, JSON.stringify(v));
export const viewLabel = (L = getLayers()) => L.mode === 'all' ? '모든 주석' : L.mode === 'pick' ? '선택한 주석' : '기본 주석';
// 보기 설정에 따라 보여줄 주석 목록(아래 → 위 순서)
export function visibleAnnos(annos, song, L = getLayers(), baseOverride = null) {
  const base = baseOverride || findBase(annos, song);
  const parts = annos.filter(a => a.owner);
  if (L.mode === 'all') return [base, ...parts].filter(Boolean);
  if (L.mode === 'pick') return [L.base ? base : null, ...parts.filter(a => L.parts.includes(a.owner))].filter(Boolean);
  return [base].filter(Boolean);
}
// 편집 중인 주석 밑에 흐리게 깔 주석들
export const underLayers = (annos, song, current) => visibleAnnos(annos, song).filter(a => !current || a.id !== current.id);

// 보기 설정 창
export function layerPicker(anchor, { owners, onChange, dark = false }) {
  const L = getLayers();
  const m = h(`<div class="layer-pop ${dark ? 'dark' : ''}">
    <div class="lp-title">보기 설정 — 어떤 주석을 볼까요?</div>
    <label class="lp-row"><input type="radio" name="lvm" value="base" ${L.mode === 'base' ? 'checked' : ''}><span>🎤 기본 주석만</span></label>
    <label class="lp-row"><input type="radio" name="lvm" value="all" ${L.mode === 'all' ? 'checked' : ''}><span>🎼 모든 주석</span><small>기본 + 모든 악기</small></label>
    <label class="lp-row"><input type="radio" name="lvm" value="pick" ${L.mode === 'pick' ? 'checked' : ''}><span>☑ 선택한 주석</span></label>
    <div class="lp-pick" ${L.mode === 'pick' ? '' : 'hidden'}>
      <label class="lp-row sub"><input type="checkbox" data-l="__base" ${L.base ? 'checked' : ''}><span>🎤 기본 주석</span></label>
      ${owners.map(o => `<label class="lp-row sub"><input type="checkbox" data-l="${esc(o)}" ${L.parts.includes(o) ? 'checked' : ''}><span>${colorDot(o)}${partIcon(o)} ${esc(o)}</span></label>`).join('') || '<p class="muted small" style="margin:6px 10px">아직 악기별 주석이 없어요</p>'}
    </div>
  </div>`);
  (document.fullscreenElement || document.body).appendChild(m); // 전체 화면일 때는 그 안에 띄워야 보임
  const r = anchor.getBoundingClientRect();
  m.style.top = Math.max(8, Math.min(r.bottom + 6, innerHeight - m.offsetHeight - 8)) + 'px';
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
  const apply = () => {
    const mode = m.querySelector('[name=lvm]:checked').value;
    m.querySelector('.lp-pick').hidden = mode !== 'pick';
    const picked = [...m.querySelectorAll('[data-l]:checked')].map(x => x.dataset.l);
    const v = { mode, base: picked.includes('__base'), parts: [...new Set([...getLayers().parts.filter(p => !owners.includes(p)), ...picked.filter(x => x !== '__base')])] };
    setLayers(v); onChange && onChange(v);
  };
  m.addEventListener('change', apply);
  const off = ev => { if (!m.contains(ev.target) && !anchor.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off, true); } };
  setTimeout(() => document.addEventListener('pointerdown', off, true));
  return m;
}

// 저장할 때: 어느 악기(사람) 주석으로 저장할지 고르기
export function chooseSaveTarget(existingOwners = [], { preselect = '', title = '개인 메모 저장', intro = '', ok = '저장' } = {}) {
  return new Promise(res => {
    const pre = preselect ? { role: preselect.split(' · ')[0], name: preselect.split(' · ')[1] || '' } : null;
    const last = pre || getPart() || {};
    const body = h(`<div class="part-dlg">
      <p class="confirm-msg">${intro || '이 개인 메모를 <b>어느 악기 주석</b>으로 저장할까요?<br><small>이미 있는 악기를 고르면 그 주석에 더해져요.</small>'}</p>
      <div class="part-grid">${PARTS.filter(([r]) => r !== '인도자').map(([r, ic]) => `<button type="button" class="part-btn ${last.role === r ? 'on' : ''}" data-r="${r}" style="--pc:${PART_COLORS[r] || '#5f3dc4'}"><span>${ic}</span>${r}${existingOwners.some(o => o.split(' · ')[0] === r) ? '<i class="has">있음</i>' : ''}</button>`).join('')}
        <button type="button" class="part-btn ${last.role === '' ? 'on' : ''}" data-r=""><span>👤</span>이름만</button></div>
      <label class="field full" style="margin-top:12px"><span>이름 (선택)</span><input class="input pname" value="${esc(last.name || '')}" placeholder="예) 김민수"></label>
      <p class="muted small preview"></p>
    </div>`);
    let role = last.role ?? '피아노';
    if (!PARTS.some(([r]) => r === role) && role !== '') role = '피아노';
    const prev = () => { const l = partLabel({ role, name: $('.pname', body).value.trim() }); $('.preview', body).innerHTML = l ? `${colorDot(l)} 주석: <b>${partIcon(l)} ${esc(l)}</b>${existingOwners.includes(l) ? ' (기존 주석에 더하기)' : ' (새로 만들기)'}` : '악기나 이름을 골라 주세요'; };
    body.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; role = b.dataset.r; $$('.part-btn', body).forEach(x => x.classList.toggle('on', x === b)); prev(); });
    $('.pname', body).addEventListener('input', prev);
    $$('.part-btn', body).forEach(x => x.classList.toggle('on', x.dataset.r === role));
    prev();
    let result = null;
    modal({ title, body, actions: [
      { label: '취소', cls: 'ghost' },
      { label: ok, cls: 'primary', icon: 'check', onClick: () => {
        const name = $('.pname', body).value.trim();
        const l = partLabel({ role, name });
        if (!l) { $('.preview', body).innerHTML = '<b style="color:var(--danger)">악기나 이름을 골라 주세요</b>'; return false; }
        setPart({ role, name }); result = l;
      } }
    ], onClose: () => res(result) });
  });
}
