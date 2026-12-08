// 악보 + 주석 합성 렌더링(보기 모드, 인쇄용 내보내기)
import { getFile, getAnno, listAnnos, getAnnoContent, pageAnno } from './store.js';
import { blobToImage } from './util.js';
import { renderAnnoLayer, renderComposite } from './compose.js';
import { findBase, findOwn } from './parts.js';
export { renderAnnoLayer, renderComposite };


// 레이어 겹쳐 보기: 기본(또는 콘티에서 고른 주석) + 고른 파트들 + 내 파트
// opts.layers 가 없으면 예전처럼 한 가지 주석만(공유 페이지 등)
export async function pageObjects(song, annoId, pageIndex, { part = '', layers = null } = {}) {
  const list = await listAnnos(song.id);
  const page = song.pages[pageIndex];
  const base = (annoId && list.find(a => a.id === annoId && !a.owner)) || findBase(list, song);
  const stack = [];
  if (layers) {
    if (layers.base && base) stack.push(base);
    list.filter(a => a.owner && layers.parts.includes(a.owner) && a.owner !== part).forEach(a => stack.push(a));
    const own = part ? findOwn(list, part) : null;
    if (own) stack.push(own);
  } else {
    const own = part ? findOwn(list, part) : null;
    const one = own || (annoId ? list.find(a => a.id === annoId) : null) || base || list[0];
    if (one) stack.push(one);
  }
  const out = [];
  for (const a of stack) out.push(...pageAnno(await getAnnoContent(a), page));
  return out;
}

export async function loadPageImage(page) {
  const blob = await getFile(page.id);
  if (!blob) throw new Error('악보 사진을 불러오지 못했어요(인터넷 연결 확인)');
  return { blob, img: await blobToImage(blob) };
}
