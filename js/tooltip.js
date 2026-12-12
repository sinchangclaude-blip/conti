// 마우스나 펜 끝을 올려놓으면 버튼 설명 보여주기 (title 속성을 예쁜 말풍선으로)
const tip = document.createElement('div');
tip.className = 'tip';
let timer = null, cur = null, life = null;
function hide() { clearTimeout(timer); clearTimeout(life); timer = null; cur = null; tip.classList.remove('show'); }
function show(el, text) {
  if (!el.isConnected) return;
  tip.textContent = text;
  (document.fullscreenElement || document.body).appendChild(tip);
  const r = el.getBoundingClientRect();
  tip.style.left = '0px'; tip.style.top = '0px';
  tip.classList.add('show');
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  let x = r.left + r.width / 2 - tw / 2, y = r.bottom + 8;
  if (y + th > innerHeight - 6) y = r.top - th - 8;                          // 아래가 모자라면 위로
  if (r.right + tw + 12 < innerWidth && r.width < 90 && r.left < 260 && r.height > 30 && y < r.top) { x = r.right + 10; y = r.top + r.height / 2 - th / 2; } // 왼쪽 막대 아이콘은 오른쪽에
  tip.style.left = Math.max(6, Math.min(x, innerWidth - tw - 6)) + 'px';
  tip.style.top = Math.max(6, y) + 'px';
  clearTimeout(life); life = setTimeout(hide, 2500);   // 펜·터치에선 손을 떼도 안 사라질 때가 있어 잠깐 뒤 저절로 닫힘
}
document.addEventListener('pointerover', e => {
  if (e.pointerType === 'touch') return;
  const el = e.target.closest && e.target.closest('[title]:not(iframe), [data-tip]');
  if (!el || el === cur) return;
  if (el.hasAttribute('title')) { el.dataset.tip = el.getAttribute('title'); el.removeAttribute('title'); } // 기본 말풍선과 겹치지 않게
  const text = el.dataset.tip;
  if (!text) return;
  hide(); cur = el;
  timer = setTimeout(() => show(el, text), e.pointerType === 'pen' ? 200 : 450);
}, true);
document.addEventListener('pointerout', e => { if (cur && !(e.relatedTarget && cur.contains(e.relatedTarget))) hide(); }, true);
['pointerdown', 'keydown', 'scroll', 'wheel'].forEach(t => document.addEventListener(t, hide, true));
