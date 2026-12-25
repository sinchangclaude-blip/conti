// 드럼 필인 프리셋 — 인트로 · 빌드업 · 엔딩 (4/4박자)
// 타 하나: [박(0부터, 4분음표=1), 파트, 길이, 세기, 플램]
//  파트: bd 킥 · sn 스네어 · xs 크로스스틱 · t1 하이탐 · t2 미드탐 · ft 플로어탐 · hh/ohh 하이햇 · ride · crash
//  길이: w h q e s   세기: 0.25 고스트 · 0.7 보통 · 1 악센트   플램: 1이면 꾸밈음
// 대부분 다음 마디 첫 박 「착지」(크래쉬 + 킥)까지 들어 있어요 — 실제로 필인이 끝나는 자리.
const N = (b, p, d = 's', v = 0.75, fl = 0) => [b, p, d, v, fl];
const seq = (start, step, d, parts, vels) => parts.map((p, i) => N(+(start + i * step).toFixed(4), p, d, Array.isArray(vels) ? vels[i] : (vels ?? 0.75)));
const cresc = (n, a = 0.4, z = 1) => Array.from({ length: n }, (_, i) => +(a + (z - a) * i / Math.max(1, n - 1)).toFixed(2));
const kicks = (beats, v = 0.85) => beats.map(b => N(b, 'bd', 'q', v));
const land = (b, d = 'q', v = 1) => [N(b, 'crash', d, v), N(b, 'bd', d, v)];
const S16 = (start, parts, vels) => seq(start, 0.25, 's', parts, vels);
const E8 = (start, parts, vels) => seq(start, 0.5, 'e', parts, vels);
const T3 = (start, parts, vels) => seq(start, 1 / 3, 'e', parts, vels);
const S6 = (start, parts, vels) => seq(start, 1 / 6, 's', parts, vels);
const rep = (x, n) => Array(n).fill(x);

export const FILL_CATS = [['intro', '인트로'], ['build', '빌드업'], ['ending', '엔딩']];

export const FILLS = [
  // ===================== 인트로 =====================
  { cat: 'intro', name: '하이햇 카운트 → 스네어 16분 → 착지', bars: 2, desc: '가장 무난한 시작',
    hits: [...seq(0, 1, 'q', ['hh', 'hh', 'hh'], 0.6), ...S16(3, rep('sn', 4), [0.55, 0.65, 0.8, 1]), ...land(4)] },
  { cat: 'intro', name: '크로스스틱 카운트 → 탐 픽업', bars: 2, desc: '잔잔한 곡 시작',
    hits: [N(0, 'xs', 'q', 0.6), N(1, 'xs', 'q', 0.6), ...E8(2, ['t1', 't1', 't2', 'ft'], cresc(4, 0.6, 1)), ...kicks([2, 3], 0.7), ...land(4)] },
  { cat: 'intro', name: '팻분 데비분 (클래식 픽업)', bars: 2, desc: '모두가 아는 그 리듬',
    hits: [N(2, 'sn', 'e', 1), N(2.5, 'sn', 'e', 0.7), N(3, 't1', 's', 0.8), N(3.25, 't1', 's', 0.75), N(3.5, 'ft', 'e', 1), ...land(4)] },
  { cat: 'intro', name: '킥 픽업 + 플램 (&4 착지 전)', bars: 2, desc: '짧고 강한 시작',
    hits: [N(2, 'bd', 'e', 0.9), N(3, 'bd', 'e', 0.9), N(3.5, 'sn', 'e', 1, 1), ...land(4)] },
  { cat: 'intro', name: '3개씩 묶은 16분 탐 하강', bars: 2, desc: '드라마틱한 인트로(In the Air 스타일)',
    hits: [...S16(0, ['sn', 'sn', 'sn', 't1', 't1', 't1', 't2', 't2', 't2', 'ft', 'ft', 'ft', 'bd', 'bd', 'ft', 'ft'], [1, 0.6, 0.6, 1, 0.6, 0.6, 1, 0.6, 0.6, 1, 0.6, 0.6, 0.9, 0.9, 1, 0.8]), ...land(4)] },
  { cat: 'intro', name: '플로어 + 킥 유니즌 8분 스웰', bars: 2, desc: '웅장하게 열기',
    hits: [...E8(2, rep('ft', 4), cresc(4, 0.55, 1)), ...E8(2, rep('bd', 4), cresc(4, 0.55, 1)), ...land(4)] },
  { cat: 'intro', name: '본햄 셋잇단 (스네어-탐-킥)', bars: 2, desc: '록 느낌 셋잇단',
    hits: [...T3(2, ['sn', 'ft', 'bd', 'sn', 'ft', 'bd'], [1, 0.8, 0.85, 1, 0.8, 0.9]), ...land(4)] },
  { cat: 'intro', name: '고스트 노트 스네어 → 악센트', bars: 2, desc: '그루비한 시작',
    hits: [...S16(2, rep('sn', 8), [0.25, 0.25, 0.3, 0.25, 1, 0.3, 0.3, 1]), ...kicks([2, 2.75], 0.75), ...land(4)] },
  { cat: 'intro', name: '리니어 16분 (손발 번갈아)', bars: 2, desc: '깔끔한 리니어 필',
    hits: [...S16(2, ['sn', 'bd', 'sn', 't1', 'bd', 't2', 'ft', 'bd'], [1, 0.8, 0.6, 0.9, 0.8, 0.9, 1, 0.9]), ...land(4)] },
  { cat: 'intro', name: '하이햇 열기 스웰 → 착지', bars: 2, desc: '팝 인트로',
    hits: [...E8(0, rep('hh', 6), cresc(6, 0.4, 0.8)), N(3, 'ohh', 'q', 0.9), N(3, 'bd', 'e', 0.8), N(3.5, 'sn', 'e', 1, 1), ...land(4)] },
  { cat: 'intro', name: '라이드 벨 카운트 → 스네어 롤', bars: 2, desc: '밝은 곡 시작',
    hits: [...seq(0, 1, 'q', ['ride', 'ride', 'ride'], 0.7), ...S16(3, rep('sn', 4), cresc(4, 0.5, 1)), ...land(4)] },
  { cat: 'intro', name: '가스펠 촙 픽업 (탐 2 + 킥 2)', bars: 2, desc: '힘 있는 워십 시작',
    hits: [...S16(2, ['t1', 't1', 'bd', 'bd', 'ft', 'ft', 'bd', 'bd'], [1, 0.8, 0.9, 0.9, 1, 0.85, 0.9, 1]), ...land(4)] },

  // ===================== 빌드업 =====================
  { cat: 'build', name: '플로어탐 8분 크레셴도 → 착지', bars: 2, desc: '워십 프리코러스 정석',
    hits: [...E8(0, rep('ft', 8), cresc(8, 0.35, 1)), ...kicks([0, 1, 2, 3], 0.8), ...land(4)] },
  { cat: 'build', name: '스네어 8분 → 16분 (2마디) → 착지', bars: 3, desc: '점점 빨라지며 끌어올리기',
    hits: [...E8(0, rep('sn', 8), cresc(8, 0.35, 0.6)), ...S16(4, rep('sn', 16), cresc(16, 0.6, 1)), ...kicks([0, 1, 2, 3, 4, 5, 6, 7], 0.75), ...land(8)] },
  { cat: 'build', name: '스네어 + 플로어 유니즌 8분', bars: 2, desc: '꽉 찬 빌드',
    hits: [...E8(0, rep('sn', 8), cresc(8, 0.45, 1)), ...E8(0, rep('ft', 8), cresc(8, 0.45, 1)), ...kicks([0, 1, 2, 3]), ...land(4)] },
  { cat: 'build', name: '16분 탐 돌기 (스네어→하이→미드→플로어)', bars: 2, desc: '가장 많이 쓰는 한 마디 필',
    hits: [...S16(0, [...rep('sn', 4), ...rep('t1', 4), ...rep('t2', 4), ...rep('ft', 4)], [1, 0.6, 0.7, 0.6, 1, 0.6, 0.7, 0.6, 1, 0.6, 0.7, 0.6, 1, 0.7, 0.8, 0.9]), ...kicks([0, 1, 2, 3], 0.8), ...land(4)] },
  { cat: 'build', name: '6스트로크 롤 (악센트 탐)', bars: 2, desc: '스티브 개드 스타일',
    hits: [...S16(2, ['sn', 'sn', 'sn', 'sn', 'sn', 'ft', 'sn', 'sn'], [1, 0.3, 0.3, 0.3, 0.3, 1, 1, 0.3]), N(3.75, 't1', 's', 1), ...kicks([2, 3], 0.75), ...land(4)] },
  { cat: 'build', name: '플램 스네어 16분 (강렬하게)', bars: 2, desc: '록 코러스 진입',
    hits: [...S16(2, rep('sn', 8), rep(0.95, 8)).map(h => (h[4] = 1, h)), ...kicks([2, 3], 0.9), ...land(4)] },
  { cat: 'build', name: '가스펠 촙 (탐 더블 + 킥 더블)', bars: 2, desc: '힘 있는 워십 빌드',
    hits: [...S16(0, ['sn', 'sn', 'bd', 'bd', 't1', 't1', 'bd', 'bd', 't2', 't2', 'bd', 'bd', 'ft', 'ft', 'bd', 'bd'], [1, 0.8, 0.9, 0.9, 1, 0.8, 0.9, 0.9, 1, 0.8, 0.9, 0.9, 1, 0.85, 0.95, 1]), ...land(4)] },
  { cat: 'build', name: '셋잇단 크로스오버 (스네어-탐-킥)', bars: 2, desc: '굴러가는 셋잇단',
    hits: [...T3(0, ['sn', 't1', 'bd', 'sn', 't2', 'bd', 'sn', 'ft', 'bd', 'sn', 'ft', 'bd'], [1, 0.8, 0.8, 1, 0.8, 0.8, 1, 0.85, 0.85, 1, 0.9, 0.95]), ...land(4)] },
  { cat: 'build', name: '하프 바 16분 크레셴도 (3·4박)', bars: 2, desc: '짧게 끌어올리기',
    hits: [N(0, 'bd', 'q', 0.8), N(1, 'sn', 'q', 0.8), ...S16(2, rep('sn', 8), cresc(8, 0.45, 1)), N(2, 'bd', 'e', 0.8), N(3, 'bd', 'e', 0.8), ...land(4)] },
  { cat: 'build', name: '크래쉬 8분 + 스네어 4분 (2마디 벽 쌓기)', bars: 3, desc: '브릿지 → 마지막 코러스',
    hits: [...E8(0, rep('crash', 16), cresc(16, 0.35, 0.75)), ...seq(0, 1, 'q', rep('sn', 8), cresc(8, 0.6, 1)), ...kicks([0, 1, 2, 3, 4, 5, 6, 7], 0.85), ...S16(7, rep('sn', 4), [0.8, 0.85, 0.9, 1]), ...land(8)] },
  { cat: 'build', name: '탐 플램 셋잇단', bars: 2, desc: '토토 스타일 웅장한 필',
    hits: [...T3(2, ['t1', 't1', 't2', 'ft', 'ft', 'ft'], [1, 0.7, 1, 1, 0.7, 1]).map((h, i) => (i % 3 === 0 && (h[4] = 1), h)), ...kicks([2, 3], 0.85), ...land(4)] },
  { cat: 'build', name: '스톱 & 히트 (멈췄다 터지기)', bars: 2, desc: '긴장감 주는 빌드',
    hits: [...land(0, 'q', 0.9), N(1.5, 'crash', 'e', 0.8), N(1.5, 'bd', 'e', 0.8), ...S16(3, rep('sn', 4), [0.7, 0.8, 0.9, 1]), ...land(4)] },

  // ===================== 엔딩 =====================
  { cat: 'ending', name: '16분 탐 하강 → 크래쉬 길게', bars: 2, desc: '가장 기본 엔딩',
    hits: [...S16(0, [...rep('sn', 4), ...rep('t1', 4), ...rep('t2', 4), ...rep('ft', 4)], [1, 0.7, 0.7, 0.7, 1, 0.7, 0.7, 0.7, 1, 0.75, 0.75, 0.75, 1, 0.85, 0.9, 1]), ...kicks([0, 1, 2, 3], 0.8), ...land(4, 'w')] },
  { cat: 'ending', name: '셋잇단 탐 하강 → 크래쉬', bars: 2, desc: '드라마틱한 마무리',
    hits: [...T3(0, ['sn', 'sn', 'sn', 't1', 't1', 't1', 't2', 't2', 't2', 'ft', 'ft', 'ft'], [1, 0.7, 0.7, 1, 0.7, 0.7, 1, 0.75, 0.75, 1, 0.85, 1]), ...kicks([0, 1, 2, 3], 0.8), ...land(4, 'w')] },
  { cat: 'ending', name: '점점 느리게 (16분 → 8분 → 4분)', bars: 2, desc: '리타르단도 엔딩',
    hits: [...S16(0, rep('sn', 4), 0.8), ...E8(1, ['t1', 't1'], 0.85), ...T3(2, ['t2', 't2', 't2'], 0.9), N(3, 'ft', 'q', 1), ...land(4, 'w')] },
  { cat: 'ending', name: '스네어 롤 크레셴도 → 딱 끊기', bars: 2, desc: '짧게 끊는 엔딩',
    hits: [...S16(0, rep('sn', 16), cresc(16, 0.3, 1)), ...kicks([0, 2], 0.7), N(4, 'crash', 'e', 1), N(4, 'bd', 'e', 1)] },
  { cat: 'ending', name: '히트 3번 → 롤 → 마지막 한 방', bars: 2, desc: '칸타타·특송 엔딩',
    hits: [...land(0), ...land(1.5), ...land(3), ...S16(4, rep('sn', 8), cresc(8, 0.4, 1)), ...land(6, 'h')] },
  { cat: 'ending', name: '플로어 + 킥 유니즌 8분 → 크래쉬', bars: 2, desc: '묵직한 마무리',
    hits: [...E8(0, rep('ft', 8), cresc(8, 0.5, 1)), ...E8(0, rep('bd', 8), cresc(8, 0.5, 1)), N(3.5, 'sn', 'e', 1, 1), ...land(4, 'w')] },
  { cat: 'ending', name: '플램 셋잇단 탐 하강', bars: 2, desc: '웅장한 엔딩',
    hits: [...T3(1, ['t1', 't1', 't1', 't2', 't2', 't2', 'ft', 'ft', 'ft'], [1, 0.7, 0.8, 1, 0.75, 0.85, 1, 0.85, 1]).map((h, i) => (i % 3 === 0 && (h[4] = 1), h)), ...kicks([1, 2, 3], 0.85), ...land(4, 'w')] },
  { cat: 'ending', name: '6스트로크 롤 탐 순회 → 크래쉬', bars: 2, desc: '세련된 엔딩',
    hits: [...S6(2, ['sn', 'sn', 'sn', 'sn', 'sn', 't1', 'sn', 'sn', 'sn', 'sn', 't2', 'ft'], [1, 0.3, 0.3, 0.3, 0.3, 1, 1, 0.3, 0.3, 0.3, 1, 1]), ...kicks([2, 3], 0.8), ...land(4, 'w')] },
  { cat: 'ending', name: '브레이크 → 마지막 한 방', bars: 2, desc: '멈췄다가 크게 끝내기',
    hits: [...land(0, 'q', 0.95), N(3, 'sn', 's', 0.8), N(3.25, 'sn', 's', 0.85), N(3.5, 'sn', 'e', 1, 1), ...land(4, 'w')] },
  { cat: 'ending', name: '가스펠 촙 6연음 → 크래쉬', bars: 2, desc: '화려한 워십 엔딩',
    hits: [...S6(2, ['t1', 't1', 'bd', 't2', 't2', 'bd', 'ft', 'ft', 'bd', 'ft', 'ft', 'bd'], [1, 0.8, 0.9, 1, 0.8, 0.9, 1, 0.85, 0.9, 1, 0.9, 1]), ...land(4, 'w')] },
  { cat: 'ending', name: '부드러운 마무리 (라이드 → 심벌 스웰)', bars: 2, desc: '조용한 곡 엔딩',
    hits: [...E8(0, rep('ride', 6), 0.45), N(3, 'xs', 'q', 0.6), N(3, 'bd', 'q', 0.55), N(4, 'crash', 'w', 0.5), N(4, 'bd', 'w', 0.5)] },
  { cat: 'ending', name: '오픈 하이햇 → 크래쉬 초크', bars: 2, desc: '팝 엔딩 컷',
    hits: [...E8(0, ['hh', 'hh', 'ohh', 'hh', 'hh', 'ohh'], [0.6, 0.6, 0.85, 0.6, 0.6, 0.85]), ...kicks([0, 1.5, 2.5], 0.85), N(3, 'sn', 'e', 1), N(3.5, 'sn', 'e', 1, 1), N(4, 'crash', 'e', 1), N(4, 'bd', 'e', 1)] },
];
