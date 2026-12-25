// 옆으로 미는 막대: 더 있는 쪽에 흐림 + ‹ › 표시 (오른쪽·왼쪽에 메뉴가 더 있다는 뜻)
const SEL = '.ed-top-scroll, .qbar, .ed-toolbar .tool-group.staffs, .note-pop .np-body, .tab-pop .tp-body, .seg.view-toggle, .tool-group.pop-open, .song-tabs, .fill-tabs';
function upd(el) {
  if (!el || !el.classList) return;
  const max = el.scrollWidth - el.clientWidth;
  const can = max > 4 && getComputedStyle(el).overflowX !== 'visible';
  el.classList.toggle('hs-l', can && el.scrollLeft > 4);
  el.classList.toggle('hs-r', can && el.scrollLeft < max - 4);
}
let raf = 0;
const all = () => { raf = 0; document.querySelectorAll(SEL).forEach(upd); };
const soon = () => { if (!raf) raf = requestAnimationFrame(all); };
document.addEventListener('scroll', e => { const t = e.target; if (t && t.matches && t.matches(SEL)) upd(t); }, true);
addEventListener('resize', soon);
new MutationObserver(soon).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'data-ui'] });
soon();
document.addEventListener('click', () => setTimeout(soon, 50), true);
