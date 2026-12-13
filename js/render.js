// 악보 + 주석 합성 렌더링(보기 모드, 인쇄용 내보내기)
import { withTempo } from './compose.js';
import { getFile, getAnno, listAnnos, getAnnoContent, pageAnno } from './store.js';
import { blobToImage } from './util.js';
import { renderAnnoLayer, renderComposite } from './compose.js';
import { findBase, visibleAnnos } from './parts.js';
export { renderAnnoLayer, renderComposite };


// 보기 설정(기본만 / 모든 주석 / 선택한 주석)에 따라 주석을 포개어 돌려줌
// opts.layers 가 없으면 콘티에서 고른(또는 기본) 주석 하나만
export async function pageObjects(song, annoId, pageIndex, { layers = null } = {}) {
  const list = await listAnnos(song.id);
  const page = song.pages[pageIndex];
  const chosen = annoId ? list.find(a => a.id === annoId) : null;
  const stack = layers ? visibleAnnos(list, song, layers, chosen && !chosen.owner ? chosen : null) : [chosen || findBase(list, song) || list[0]].filter(Boolean);
  const out = [];
  for (const a of stack) out.push(...pageAnno(await getAnnoContent(a), page));
  return withTempo(out, song, pageIndex, page && page.w);
}

export async function loadPageImage(page) {
  const blob = await getFile(page.id);
  if (!blob) throw new Error('악보 사진을 불러오지 못했어요(인터넷 연결 확인)');
  return { blob, img: await blobToImage(blob) };
}
