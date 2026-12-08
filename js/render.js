// 악보 + 주석 합성 렌더링(보기 모드, 인쇄용 내보내기)
import { getFile, getAnno, listAnnos, getAnnoContent, pageAnno } from './store.js';
import { blobToImage } from './util.js';
import { renderAnnoLayer, renderComposite } from './compose.js';
export { renderAnnoLayer, renderComposite };


export async function pageObjects(song, annoId, pageIndex) {
  let anno = annoId ? await getAnno(annoId) : null;
  if (!anno || anno.deleted) {
    const list = await listAnnos(song.id);
    anno = list.find(a => a.id === song.activeAnnoId) || list[0] || null;
  }
  if (!anno) return [];
  const content = await getAnnoContent(anno);
  return pageAnno(content, song.pages[pageIndex]);
}

export async function loadPageImage(page) {
  const blob = await getFile(page.id);
  if (!blob) throw new Error('악보 사진을 불러오지 못했어요(인터넷 연결 확인)');
  return { blob, img: await blobToImage(blob) };
}
