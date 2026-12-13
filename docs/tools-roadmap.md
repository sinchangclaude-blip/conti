# 도구 탭 개발 단계 (이어서 작업할 때 이 파일부터 읽기)

진행 상태: [x] 완료 · [ ] 남음

## 디자인 규칙 (사용자 요청)
- 각 도구(도구 창·메트로놈·튜너·건반·코드 따기)는 **Canva에서 먼저 디자인 시안**을 만든 뒤 그 시안에 맞춰 코드로 구현.
- 순서: ① Canva 커넥터로 도구 화면 시안(폰 세로 1080×1920, 하단 패널 형태) 생성 → 사용자에게 링크 보여 주고 확인 → ② 시안의 색·글꼴·배치·아이콘을 CSS로 옮김(아이콘·배경 그림만 Canva에서 PNG/SVG로 내보내 js/../img/tools/에 넣기) → ③ 실제 기능 연결.
- 공통 톤: 앱 기본 보라(#3b3790 계열)·어두운 패널(#15132b)·둥근 모서리, 큰 글씨(예배 중 한눈에), 버튼 최소 44px.

- [x] 1단계 — 유튜브 창 속도(0.5~1.25×)·구간 반복(A/B) — v3.66.0, js/media.js (postMessage listening/infoDelivery, setPlaybackRate, seekTo)
- [x] 2단계 — 도구 탭 틀 (v3.67.0, js/tools.js: registerTool(id, body=>cleanup)로 각 도구 연결. Canva 시안 이미지 MAHdmgjqlCA): 🧰 버튼(기본 화면·편집기·프레젠테이션·실시간) → 도구 목록 → 고른 도구가 하단 패널(유튜브 창처럼 떠 있고 닫으면 사라짐, 악보 안 가림, 끌어서 옮기기). js/tools.js 새로 만들고 media.js의 떠 있는 창 코드 재사용
- [x] 3단계 — 메트로놈 (v3.68.0, js/metronome.js, 시안 MAHdm569ueQ, setToolSong으로 현재 곡) + 탭 템포 (Web Audio 스케줄러, BPM 40~240, 박자 2/3/4/6, 첫 박 강세, 탭 4번 평균 → BPM, 곡 템포에 저장 버튼)
- [x] 4단계 — 튜너 (v3.69.0, js/tuner.js + js/vendor/pitchy.js esbuild 번들, 시안 MAHdm4xjsKI): pitchy(MIT, McLeod 피치 방식) npm 파일을 js/vendor에 넣어 사용, 마이크 권한, 기타·베이스·크로매틱, ±센트 바늘
- [x] 5단계 — 건반 (v3.70.0, js/piano.js, 시안 MAHdmzD4ZdA): 터치 2옥타브(옥타브 이동), Web Audio 합성음(외부 샘플 없이 오프라인 동작), 코드 누르면 구성음 표시
- [x] 6단계 — 코드 따기 (v3.71.0, js/chordtrack.js, Code.gs ytchords_ SERVER_VER 2026-12-13f, 에디터 'sela-insert-text' 이벤트): 유튜브 소리는 브라우저에서 직접 분석 불가(저작권·보안 차단). 방법 A: Gemini에 유튜브 링크 전달(이미 ytform에서 쓰는 방식)로 코드 진행 추정 → 서버 Code.gs에 action 'ytchords' 추가. 방법 B: 마이크로 들으며 실시간 크로마 분석(정확도 낮음). A를 기본, B를 보조
