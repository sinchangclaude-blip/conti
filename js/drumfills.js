// 드럼 필인 프리셋 — 인트로 · 빌드업 · 엔딩 (4/4박자)
// 각 타: [박 위치(0부터, 4분음표=1), 파트, 길이]  파트: bd 킥, sn 스네어, xs 크로스스틱, t1·t2 탐, ft 플로어탐, hh·ohh 하이햇, ride, crash
// 길이: w 온 · h 2분 · q 4분 · e 8분 · s 16분 (셋잇단은 e를 1/3박 간격으로)
const e8 = (part, from, to) => { const o = []; for (let b = from; b < to - 1e-6; b += 0.5) o.push([b, part, 'e']); return o; };
const s16 = (part, from, to) => { const o = []; for (let b = from; b < to - 1e-6; b += 0.25) o.push([b, part, 's']); return o; };
const tri = (part, from, to) => { const o = []; for (let b = from; b < to - 1e-6; b += 1 / 3) o.push([+b.toFixed(4), part, 'e']); return o; };
const hit = (b, d = 'q') => [[b, 'crash', d], [b, 'bd', d]];

export const FILL_CATS = [['intro', '인트로'], ['build', '빌드업'], ['ending', '엔딩']];

export const FILLS = [
  // ---- 인트로: 곡을 여는 카운트·짧은 필 ----
  { cat: 'intro', name: '하이햇 카운트 (1·2·3·4)', bars: 1, hits: [0, 1, 2, 3].map(b => [b, 'hh', 'q']) },
  { cat: 'intro', name: '스틱 카운트 + 스네어 2타', bars: 1, hits: [[0, 'xs', 'q'], [1, 'xs', 'q'], [2, 'xs', 'q'], [3, 'sn', 'e'], [3.5, 'sn', 'e']] },
  { cat: 'intro', name: '마지막 박 스네어 8분 2타', bars: 1, hits: e8('sn', 3, 4) },
  { cat: 'intro', name: '팻분 데비분 (스네어→탐)', bars: 1, hits: [[2, 'sn', 'e'], [2.5, 'sn', 'e'], [3, 't2', 'e'], [3.5, 'ft', 'e']] },
  { cat: 'intro', name: '킥 + 스네어 한 방', bars: 1, hits: [[2, 'bd', 'q'], [3.5, 'sn', 'e']] },
  { cat: 'intro', name: '4박 스네어 16분', bars: 1, hits: s16('sn', 3, 4) },
  { cat: 'intro', name: '3·4박 탐 내려오기 (8분)', bars: 1, hits: [[2, 't1', 'e'], [2.5, 't1', 'e'], [3, 't2', 'e'], [3.5, 'ft', 'e']] },
  { cat: 'intro', name: '4박 셋잇단 스네어', bars: 1, hits: tri('sn', 3, 4) },
  { cat: 'intro', name: '2박 16분 탐 롤', bars: 1, hits: [...s16('sn', 2, 3), ...s16('t1', 3, 3.5), ...s16('ft', 3.5, 4)] },
  { cat: 'intro', name: '2마디 카운트 + 스네어 8분', bars: 2, hits: [...[0, 1, 2, 3].map(b => [b, 'hh', 'q']), ...e8('sn', 6, 8)] },

  // ---- 빌드업: 다음 섹션으로 끌어올리는 필 ----
  { cat: 'build', name: '스네어 8분 한 마디', bars: 1, hits: e8('sn', 0, 4) },
  { cat: 'build', name: '스네어 16분 한 마디', bars: 1, hits: s16('sn', 0, 4) },
  { cat: 'build', name: '8분 → 16분 (점점 빠르게)', bars: 1, hits: [...e8('sn', 0, 2), ...s16('sn', 2, 4)] },
  { cat: 'build', name: '탐 돌기 16분 (스네어→탐→플로어)', bars: 1, hits: [...s16('sn', 0, 1), ...s16('t1', 1, 2), ...s16('t2', 2, 3), ...s16('ft', 3, 4)] },
  { cat: 'build', name: '탐 돌기 8분', bars: 1, hits: [...e8('sn', 0, 1), ...e8('t1', 1, 2), ...e8('t2', 2, 3), ...e8('ft', 3, 4)] },
  { cat: 'build', name: '하프 바 필 (3·4박 8분)', bars: 1, hits: [[0, 'bd', 'q'], [1, 'sn', 'q'], [2, 'sn', 'e'], [2.5, 'sn', 'e'], [3, 'ft', 'e'], [3.5, 'ft', 'e']] },
  { cat: 'build', name: '셋잇단 탐 돌기', bars: 1, hits: [...tri('sn', 0, 1), ...tri('t1', 1, 2), ...tri('t2', 2, 3), ...tri('ft', 3, 4)] },
  { cat: 'build', name: '킥 + 스네어 함께 8분', bars: 1, hits: [...e8('sn', 0, 4), ...e8('bd', 0, 4)] },
  { cat: 'build', name: '4분 → 8분 → 16분 (2마디)', bars: 2, hits: [...[0, 1, 2, 3].map(b => [b, 'sn', 'q']), ...e8('sn', 4, 6), ...s16('sn', 6, 8)] },
  { cat: 'build', name: '스네어 16분 2마디 (크레셴도)', bars: 2, hits: s16('sn', 0, 8) },

  // ---- 엔딩: 곡을 맺는 필 ----
  { cat: 'ending', name: '크래쉬 + 킥 한 방', bars: 1, hits: hit(0, 'w') },
  { cat: 'ending', name: '스네어 8분 → 4박 크래쉬', bars: 1, hits: [...e8('sn', 0, 3), ...hit(3)] },
  { cat: 'ending', name: '탐 내려와 크래쉬', bars: 1, hits: [...s16('sn', 0, 1), ...s16('t1', 1, 2), ...s16('ft', 2, 3), ...hit(3)] },
  { cat: 'ending', name: '셋잇단 → 크래쉬 (2마디)', bars: 2, hits: [...tri('sn', 2, 3), ...tri('ft', 3, 4), ...hit(4, 'w')] },
  { cat: 'ending', name: '점점 느리게 (2마디)', bars: 2, hits: [...e8('sn', 0, 4), [4, 'sn', 'q'], [5, 'sn', 'q'], ...hit(6, 'h')] },
  { cat: 'ending', name: '히트 3번 (킥 + 크래쉬)', bars: 1, hits: [...hit(0), ...hit(1.5), ...hit(3)] },
  { cat: 'ending', name: '스네어 롤 → 크래쉬 (2마디)', bars: 2, hits: [...s16('sn', 0, 4), ...hit(4, 'w')] },
  { cat: 'ending', name: '탐 셋잇단 → 크래쉬', bars: 1, hits: [...tri('t1', 1, 2), ...tri('t2', 2, 3), ...hit(3)] },
  { cat: 'ending', name: '16분 필 → 딱 끊기', bars: 1, hits: [...s16('sn', 0, 2), ...s16('ft', 2, 3), [3, 'crash', 'e'], [3, 'bd', 'e']] },
  { cat: 'ending', name: '부드러운 마무리 (오픈 하이햇)', bars: 1, hits: [[0, 'bd', 'q'], [1, 'xs', 'q'], [2, 'ohh', 'h'], [2, 'bd', 'h']] },
];
