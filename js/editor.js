// 주석 편집기: 원본 악보 위 투명 레이어에 필기·형광펜·텍스트·도형 (Fabric.js)
// 좌표는 '원본 사진 픽셀' 기준으로 저장 → 어떤 화면·인쇄 크기에서도 위치가 정확히 맞음
import { withTempo, tempoText, tempoObject, SF_DEFAULT, songFormOf } from './compose.js';
import { setToolSong } from './tools.js';   // 🧰 도구 창
import { ytButton } from './media.js';
import { sfBuilder } from './sfbuilder.js';
import { playMidi, playTab, playDrum, nameToMidi, keyAccidentals, playClick } from './notesound.js';
import { FILLS, FILL_CATS, FILL_METERS, FILL_LENS, meterInfo } from './drumfills.js';
import { ARR_KINDS, ARR_PARTS, ARR_FEELS, DURS, makeArrangement, nameMidi, KEY_ROOTS, keyShift, transposeChords } from './arrange.js';
import { DRUMS, DRUM_RHYTHMS, DRUM_MARKS, NOTE_TYPES, NOTE_GROUPS, buildNote, noteIconSVG, isRest, hasStem, FIGS, FIG_ORDER, figLayout } from './notes.js';
import { $, $$, h, esc, icons, toast, modal, confirmDialog, promptDialog, keyName, isEraseButton, scribbleInfo } from './util.js';
import { listAnnos, saveAnnoMeta, saveAnnoContent, getAnnoContent, deleteAnno, saveSong, getSong, pageAnno, addFile } from './store.js';
import { loadPageImage } from './render.js';
import { api } from './store.js';
import { pageJpeg, aiReady, AI_HINT, videoSongForm } from './autofill.js';
import { blobToBase64, KEYS } from './util.js';
import { shareDialog } from './shareui.js';
import { pretty, diatonic, openChordBuilder } from './chords.js';
import { findBase, findOwn, partIcon, underLayers, layerPicker, getLayers, viewLabel, chooseSaveTarget, partColor, colorDot } from './parts.js';

// 휴대폰에서도 한눈에 알아보게 글씨로 된 아이콘
const TEXT_ICONS = { stamp: 'V1', chord: 'C7', tsig: '4/4' };
// 박자표: 고르면 악보에 숫자 두 줄(분자/분모)로, C·¢는 기호로
const TIME_SIGS = ['2/4', '3/4', '4/4', '5/4', '6/4', '2/2', '3/8', '6/8', '9/8', '12/8', '5/8', '7/8', 'C', '¢'];
const TOOL_TIPS = { tsig: '박자: 2/4·3/4·4/4·6/8 등 박자표를 골라 악보에 넣기', stamp: '송폼 기호: Intro·V1·C·×2·D.S. 등을 골라 바로 찍기', chord: '코드: 곡 키에 맞는 코드나 텐션·재즈 코드를 골라 바로 찍기', text: '텍스트: 눌러서 글자 쓰기', pen: '펜으로 그리기', hl: '형광펜', eraser: '지우개: 문지른 부분만 지우기', objEraser: '선 지우기: 누른 선을 통째로 지우기', hand: '화면 이동', select: '선택·이동: 주석을 골라 옮기기·크기 바꾸기' };
const FONT_SIZES = [16, 22, 30, 40, 54, 72]; // 원본 사진 폭 1000 기준 글자 크기
const STAMP_SETS = [
  ['구간', ['Intro', 'V', 'V1', 'V2', 'V3', 'Pre', 'C', 'C2', 'B', 'Interlude', 'Outro', 'Tag', 'Ending']],
  ['반복·기호', ['×2', '×3', '×4', '(마디추가)', '|:', ':|', 'D.S.', 'D.C.', 'Coda', 'Fine', 'rit.', 'a tempo', 'fermata ⌒', '↗ 전조', '1키 ↑', '반키 ↑', 'Fade out']],
  ['말', ['반복', '한번 더', '다같이', '남', '여', '솔로', '악기만', '브레이크', '조용히', '점점 크게', '점점 작게', '천천히', '끝']]
];
const SECTION_STAMPS = new Set(STAMP_SETS[0][1]);
// 섹션(네모 표시) · 악기 In/Out(둥근 표시) · 톤·음색(기울인 글자)
const SECTION_BOX = ['Intro', 'Verse', 'Verse 1', 'Verse 2', 'Verse 3', 'Pre-Chorus', 'Chorus', 'Chorus 2', 'Bridge', 'Interlude', 'Instrumental', 'Solo', 'Refrain', 'Tag', 'Outro', 'Ending'];
const CUE_INST = [['Drum', '드럼'], ['Bass', '베이스'], ['EG', '일렉'], ['AG', '통기타'], ['Key', '건반'], ['Synth', '신디'], ['PAD', '패드'], ['Str', '스트링'], ['Vocal', '보컬']];
const CUE_ACTS = ['In', 'Out', 'Solo'];
const CUE_ALL = ['All In', 'All Out', 'Band Only', 'Vocal Only', 'Break', 'Stop', 'Build up', 'Drop', 'Hit', 'Fill', 'Groove', 'Half time', 'Double time'];
const TONES = ['Clean', 'Crunch', 'Drive', 'OD', 'Fuzz', 'Lead', 'Delay', 'Reverb', 'Ambient', 'Swell', 'Tremolo', 'Palm mute', 'Mute', 'Open', 'Piano', 'E.Piano', 'Rhodes', 'Organ', 'Pad', 'Strings', 'Brass', 'Bell', 'Arp', 'Sub'];
// 드럼 세부(점선 둥근 표시): 악기·주법·리듬
const DRUM_PARTS = ['Kick', 'Snare', 'Rimshot', 'Cross stick', 'Hi-hat', 'HH Open', 'HH Close', 'HH Foot', 'Ride', 'Ride Bell', 'Crash', 'Splash', 'China', 'Tom', 'Floor Tom', 'Tom fill', 'Snare roll', 'Cymbal swell', 'Choke', 'Flam', 'Ghost', 'Brush', 'Shaker', 'Tambourine', 'Stick 4 count'];
const DRUM_GROOVES = ['Kick only', 'Kick+HH', '4 on the floor', '8 beat', '16 beat', 'Shuffle', '6/8 feel', 'Toms groove', 'Rim groove', 'Snare build', 'Kick build', 'No cymbal', 'Hit 쿵', 'Fill-in', 'Big fill', 'Pickup fill'];
// 셈여림·연주법(악보식 기울인 굵은 글자)
const DYNAMICS = ['pp', 'p', 'mp', 'mf', 'f', 'ff', 'sfz', 'cresc.', 'dim.', 'Accent >', 'Staccato', 'Tenuto', 'Legato', 'Rubato', 'Ad lib.', 'Tacet', 'Unison', 'Harmony', '당겨서', '끊어서', '길게', '숨'];
const STAMP_KIND = new Map([...SECTION_BOX.map(t => [t, 'box']), ...CUE_ALL.map(t => [t, 'cue']), ...CUE_INST.flatMap(([e]) => CUE_ACTS.map(a => [`${e} ${a}`, 'cue'])), ...TONES.map(t => [t, 'tone']), ...DRUM_PARTS.map(t => [t, 'drum']), ...DRUM_GROOVES.map(t => [t, 'drum']), ...DYNAMICS.map(t => [t, 'dyn']), ...TIME_SIGS.map(t => [t, 'tsig'])]);
const SF_PARTS = ['Intro', 'V', 'V1', 'V2', 'V3', 'Pre', 'C', 'C2', 'B', 'Interlude', 'Outro', 'Ending', '×2', '(마디추가)', '전조'];
const PEN_COLORS = ['#111111', '#e03131', '#1c64f2', '#2b8a3e', '#f08c00', '#7048e8'];
const HL_COLORS = ['#ffd43b', '#8ce99a', '#faa2c1', '#74c0fc'];
const TOOLS = [
  ['select', 'mouse-pointer-2', '선택·이동'], ['pen', 'pen-line', '펜'], ['hl', 'highlighter', '형광펜'], ['text', 'type', '텍스트'], ['stamp', 'list-music', '송폼 기호'], ['chord', 'music-2', '코드'],
  ['tsig', 'clock', '박자'], ['line', 'minus', '직선'], ['arrow', 'move-up-right', '화살표'], ['circle', 'circle', '동그라미'], ['rect', 'square', '네모'],
  ['eraser', 'eraser', '지우개'], ['objEraser', 'x-circle', '선 지우기'], ['hand', 'hand', '화면 이동']
];

// 악보 바깥 배경색(악보는 그대로 흰 종이)
const STAFF_MARKS = new Set(['bar', 'dbar', 'fbar', 'rpts', 'rpte', 'gclef', 'fclef', 'pclef']);
const ED_BGS = [
  { id: 'lavender', n: '라벤더', c: '#ece7fb', line: '#c9bdf0' }, { id: 'mint', n: '민트', c: '#e2f5ec', line: '#b5e2cc' },
  { id: 'sky', n: '하늘', c: '#e1eefb', line: '#b6d2ef' }, { id: 'peach', n: '피치', c: '#fde9e0', line: '#f3c6b2' },
  { id: 'lemon', n: '레몬', c: '#fbf4d6', line: '#ecdc9a' }, { id: 'pink', n: '핑크', c: '#fbe5ef', line: '#efbcd3' },
  { id: 'cream', n: '크림', c: '#f6f1e7', line: '#ddd1b9' }, { id: 'gray', n: '회색(진하게)', c: '#dfe3ea', line: '#999' }
];
const edBg = () => ED_BGS.find(b => b.id === localStorage.getItem('edBg')) || ED_BGS[0];

// 이 기기에서 쓴 개인(파트) 주석 이름 — 프레젠테이션에서 내 주석도 함께 보이게
function rememberMyOwner(label) {
  try { const a = JSON.parse(localStorage.getItem('myOwners') || '[]'); if (!a.includes(label)) { a.push(label); localStorage.setItem('myOwners', JSON.stringify(a)); } } catch {}
}
export function openEditor(song, { annoId, nav: contiNav } = {}) {
  setToolSong(song);
  return new Promise(async resolve => {
    const el = h(`<div class="editor">
      <header class="ed-top">
        <button class="btn ghost back" title="편집기 닫기 (고친 내용은 저장하고 닫아요)"><i data-lucide="arrow-left"></i><span>닫기</span></button>
        <button class="ed-title" title="곡 정보 수정: 제목·키·빠르기·유튜브 링크·송폼·가사·폴더"><b>${esc(song.title)}</b><span class="badge key">${esc(keyName(song.key, song.mode))}</span><i data-lucide="info" class="ed-title-pen"></i></button>
        <div class="ed-pages"></div>
        <div class="ed-ver">
          <select class="ver-select" title="주석 버전"></select>
          <button class="icon-btn ver-menu" title="버전 관리"><i data-lucide="more-vertical"></i></button>
        </div>
        <button class="btn ghost sm tools-btn" title="연주 도구: 메트로놈·튜너·건반·코드 따기"><span class="tb-emoji" aria-hidden="true">🧰</span><span>연주</span></button>
        <button class="memo-add" title="개인메모: 악기(피아노·드럼 등)를 고르고 내 메모를 따로 써요. 기본 주석은 바뀌지 않아요">✏️ 개인메모</button>
        <button class="btn ghost sm songform-btn" title="송폼을 악보 위나 아래에 글자로 넣기"><i data-lucide="list-ordered"></i><span>송폼</span></button>
        <button class="btn ghost sm ui-mode" title="도구 막대: 최소 보기 ↔ 전체 보기"></button>
        <button class="btn ghost sm toggle-vis" title="주석 보기/숨기기"><i data-lucide="eye"></i><span>주석 보기</span></button>
        <button class="btn ghost sm share-song" title="이 악보(주석 포함)를 링크로 공유"><i data-lucide="share-2"></i><span>공유</span></button>
        ${ytButton(song, { cls: 'ed-yt' })}
        <span class="save-state"></span>
        <button class="btn primary save" title="지금 주석 저장 (Ctrl+S)"><i data-lucide="save"></i><span>저장</span></button>
      </header>
      <div class="ed-banner" hidden></div>
      <div class="ed-toolbar">
        <div class="tool-group input-mode" title="무엇으로 그릴지 고르세요">
          <span class="im-label">그리기</span>
          <div class="seg"><button data-im="finger">☝ 손가락</button><button data-im="pen">✍ 펜</button></div>
        </div>
        <div class="tool-group tools">${TOOLS.map(([id, ic, label]) => `<button class="tool ${TEXT_ICONS[id] ? 'txt' : ''}" data-tool="${id}" title="${TOOL_TIPS[id] || label}">${TEXT_ICONS[id] ? `<b class="txt-ic">${TEXT_ICONS[id]}</b>` : `<i data-lucide="${ic}"></i>`}<span>${label}</span></button>`).join('')}</div>
        <div class="tool-group colors"></div>
        <div class="tool-group fill-group" title="동그라미·네모 안쪽 색">
          <span class="im-label">채우기</span>
          <div class="seg"><button data-fill="none">없음</button><button data-fill="light">연하게</button><button data-fill="solid">진하게</button></div>
        </div>
        <div class="tool-group text-size">
          <button class="icon-btn fs-down" title="글자 작게"><b>가</b><small>−</small></button>
          <select class="fs-select" title="글자 크기">${FONT_SIZES.map((v, i) => `<option value="${i}">${['아주 작게', '작게', '보통', '크게', '아주 크게', '제목'][i]}</option>`).join('')}</select>
          <button class="icon-btn fs-up" title="글자 크게"><b>가</b><small>+</small></button>
        </div>
        <div class="tool-group chords" title="코드를 골라 악보에 바로 넣기">
          <span class="im-label">코드 <small class="ck"></small></span>
          <div class="chord-row diat"></div>
          <div class="chord-row recent"></div>
          <button class="btn ghost sm seven-toggle" title="3화음 / 7th 코드">7th</button>
          <button class="btn primary-soft sm chord-more" title="근음·종류(텐션·재즈 코드)·분수 코드를 골라 만들기, 직접 입력"><i data-lucide="music-2"></i>코드 만들기</button>
        </div>
        <div class="tool-group stamps" title="자주 쓰는 송폼 기호·글자를 바로 넣기">
          <span class="im-label">송폼 기호</span>
          <div class="stamp-recent"></div>
          <button class="btn ghost sm stamp-more" title="구간·반복 기호·자주 쓰는 말 모두 보기, 내 기호 추가"><i data-lucide="sparkles"></i>기호 더보기</button>
        </div>
        <div class="tool-group widths">
          <button class="wbtn" data-w="1" title="가늘게"><span style="height:2px"></span></button>
          <button class="wbtn" data-w="2" title="보통"><span style="height:4px"></span></button>
          <button class="wbtn" data-w="4" title="굵게"><span style="height:7px"></span></button>
        </div>
        <div class="tool-group staffs" title="5선지 넣기">
          <button class="staff-btn staff5-btn" title="오선지 — 마디 수(4마디·1마디)를 고르고 악보에 끌어다 놓은 뒤 음표를 넣어요"><svg viewBox="0 0 30 20" aria-hidden="true"><g stroke="currentColor" stroke-width="1.3"><path d="M1 3h28M1 6.5h28M1 10h28M1 13.5h28M1 17h28"/><path d="M1 3v14M15 3v14M29 3v14" stroke-width="1.3"/></g></svg><span>오선지</span></button>
          <button class="staff-btn drum-btn" title="드럼 악보 — 드럼 오선지를 넣고 킥·스네어·탐·하이햇·심벌을 자리에 맞춰 찍어요"><svg viewBox="0 0 30 20" aria-hidden="true"><g stroke="currentColor"><path d="M1 3h28M1 6.5h28M1 10h28M1 13.5h28M1 17h28" stroke-width=".9"/><path d="M3 6.5v7M5 6.5v7" stroke-width="1.5"/><path d="M10 1.2l3 3M13 1.2l-3 3" stroke-width="1.3"/></g><ellipse cx="20" cy="15.3" rx="2.4" ry="1.7" transform="rotate(-22 20 15.3)" fill="currentColor"/><ellipse cx="13" cy="8.3" rx="2.4" ry="1.7" transform="rotate(-22 13 8.3)" fill="currentColor"/></svg><span>드럼</span></button>
          <button class="staff-btn tab-btn" data-tab="6" title="일렉·통기타 TAB 악보(6줄) — 줄 위에 프렛 숫자를 끌어다 놓아요"><svg viewBox="0 0 30 20" aria-hidden="true"><g stroke="currentColor" stroke-width=".9"><path d="M1 2.5h28M1 5.5h28M1 8.5h28M1 11.5h28M1 14.5h28M1 17.5h28"/></g><rect x="15" y="3.2" width="7" height="4.6" rx="1" fill="var(--surface)"/><text x="18.5" y="7.4" font-size="5.6" font-weight="900" text-anchor="middle" fill="currentColor">3</text></svg><span>일렉</span></button>
          <button class="staff-btn tab-btn" data-tab="4" title="베이스 TAB 악보(4줄) — 줄 위에 프렛 숫자를 끌어다 놓아요"><svg viewBox="0 0 30 20" aria-hidden="true"><g stroke="currentColor" stroke-width="1.1"><path d="M1 3.5h28M1 8h28M1 12.5h28M1 17h28"/></g><rect x="9" y="9.7" width="7" height="5.6" rx="1" fill="var(--surface)"/><text x="12.5" y="14.4" font-size="6" font-weight="900" text-anchor="middle" fill="currentColor">5</text></svg><span>베이스</span></button>
          <button class="staff-btn note-btn" title="음표 넣기 — 음표·쉼표·임시표를 골라 악보(오선지)를 누르면 들어가요"><svg viewBox="0 0 30 20" aria-hidden="true"><ellipse cx="11" cy="15" rx="4.2" ry="3" transform="rotate(-22 11 15)" fill="currentColor"/><path d="M15 15V2.5c1 3 5 4 4.5 8" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg><span>음표</span></button>
          <button class="staff-btn ai-arr-btn" title="AI 반주 — 곡에 맞는 인트로·인터루드·엔딩을 건반·일렉·베이스·드럼 악보로 만들어 위·아래 여백에 넣어요"><i data-lucide="sparkles"></i><span>AI 반주</span></button>
        </div>
        <div class="tool-group actions">
          <button class="icon-btn undo" title="실행 취소 (Ctrl+Z)"><i data-lucide="undo-2"></i></button>
          <button class="icon-btn redo" title="다시 실행 (Ctrl+Y)"><i data-lucide="redo-2"></i></button>
          <button class="icon-btn dup-sel" title="선택한 주석 복사 (Ctrl+D)"><i data-lucide="copy"></i></button>
          <button class="icon-btn del-sel" title="선택한 주석 삭제"><i data-lucide="trash-2"></i></button>
          <div class="view-size" role="group" aria-label="보기 크기">
            <button class="vs-btn zoom-width" title="악보를 화면 너비에 꽉 차게 크게 보기 (위아래로 밀어서 보기)"><i data-lucide="move-horizontal"></i><span>크게 보기</span></button>
            <button class="vs-btn zoom-fit" title="악보 한 장 전체를 화면에 보기"><i data-lucide="file"></i><span>한 장 보기</span></button>
            <button class="vs-btn zoom-out" title="조금 작게"><i data-lucide="minus"></i><span>작게</span></button>
            <button class="vs-btn zoom-in" title="조금 크게"><i data-lucide="plus"></i><span>크게</span></button>
          </div>
          <div class="view-size ext-group" role="group" aria-label="악보 여백">
            <button class="vs-btn ext-add" title="악보 아래에 빈 종이를 늘려서 드럼·일렉·베이스 악보나 메모를 더 넣기(인쇄·프레젠테이션에도 함께 나와요)"><i data-lucide="file-plus-2"></i><span>여백 추가</span></button>
            <button class="vs-btn ext-less" title="늘린 여백 줄이기" hidden><i data-lucide="file-minus-2"></i><span>여백 줄이기</span></button>
          </div>
          <button class="icon-btn bg-pick" title="악보 바깥 배경색 고르기"><i data-lucide="paint-bucket"></i></button>
        </div>
      </div>
      <div class="tb-resizer" title="끌어서 도구 막대 너비 조절 (두 번 누르면 자동)"><span></span></div>
      <div class="tb-split" aria-label="위아래로 끌어 도구 창과 악보 크기 나누기"><span></span></div>
      <div class="ed-stage"><canvas></canvas>
        ${contiNav ? `<button class="ed-nav prev" ${contiNav.prev ? '' : 'disabled'} title="${contiNav.prev ? '이전 곡: ' + esc(contiNav.prev) : '처음 곡이에요'}"><i data-lucide="chevron-left"></i><span>이전 곡</span></button>
        ${contiNav.canAdd ? `<button class="ed-nav add" title="이 곡 다음에 곡을 콘티에 추가"><i data-lucide="plus"></i><span>곡 추가</span></button>` : ''}
        <button class="ed-nav next" ${contiNav.next ? '' : 'disabled'} title="${contiNav.next ? '다음 곡: ' + esc(contiNav.next) : '마지막 곡이에요'} (${esc(contiNav.pos || '')})"><span>다음 곡</span><i data-lucide="chevron-right"></i></button>` : ''}
        <div class="mini-bar">
          <button data-mtool="select" title="선택·이동 — 한 손가락으로 화면 밀기, 주석 누르면 선택"><i data-lucide="mouse-pointer-2"></i></button>
          <button data-mtool="pen" title="펜으로 그리기"><i data-lucide="pen-line"></i></button>
          <button data-mtool="hl" title="형광펜"><i data-lucide="highlighter"></i></button>
          <button data-mtool="text" title="텍스트"><i data-lucide="type"></i></button>
          <button data-mtool="stamp" class="m-txt" title="송폼 기호">V1</button>
          <button data-mtool="chord" class="m-txt" title="코드">C7</button>
          <button data-mtool="eraser" title="지우개"><i data-lucide="eraser"></i></button>
          <button class="m-color" title="색 바꾸기"><span></span></button>
          <button class="m-undo" title="실행 취소"><i data-lucide="undo-2"></i></button>
          <button class="m-redo" title="다시 실행"><i data-lucide="redo-2"></i></button>
          <button class="m-ext" title="여백 추가 — 악보 아래에 빈 종이 늘리기"><i data-lucide="file-plus-2"></i></button>
          <button class="m-expand" title="도구 펼치기"><i data-lucide="chevrons-up"></i></button>
        </div><div class="ed-loading"><span class="spinner"></span>악보를 불러오는 중…</div></div>
    </div>`);
    // 위 메뉴: 닫기·제목·저장을 뺀 나머지는 한 묶음(폰에서는 옆으로 밀어서 보기, 큰 화면에서는 그대로)
    {
      const top = el.querySelector('.ed-top'), mid = document.createElement('div');
      mid.className = 'ed-top-scroll';
      [...top.children].filter(c => !c.matches('.back, .ed-title, .save, .save-state')).forEach(c => mid.appendChild(c));
      const um = mid.querySelector('.ui-mode'); if (um) mid.prepend(um);
      top.insertBefore(mid, top.querySelector('.save-state'));
    }
    {
      const acts = el.querySelector('.tool-group.actions'), vg = document.createElement('div');
      vg.className = 'tool-group view-group';
      vg.append(el.querySelector('.view-size:not(.ext-group)'), el.querySelector('.ext-group'), el.querySelector('.bg-pick'));
      acts.after(vg);
    }
    // ---- 폰용 빠른 막대: 자주 쓰는 것만 보이고, 색·도구·굵기·보기는 누르면 펼쳐짐 ----
    {
      const tbar = el.querySelector('.ed-toolbar');
      const q = document.createElement('div');
      q.className = 'tool-group qbar';
      q.innerHTML = `<button class="qb q-undo" title="실행 취소"><i data-lucide="undo-2"></i></button>
        <button class="qb q-redo" title="다시 실행"><i data-lucide="redo-2"></i></button>
        <span class="q-sep"></span>
        <button class="qb q-tool" data-qt="select" title="선택·이동 (한 손가락으로 화면 밀기)"><i data-lucide="mouse-pointer-2"></i></button>
        <button class="qb q-tool" data-qt="pen" title="펜"><i data-lucide="pen-line"></i></button>
        <button class="qb q-tool" data-qt="eraser" title="지우개"><i data-lucide="eraser"></i></button>
        <span class="q-sep"></span>
        <button class="qb q-open" data-pop="tools" title="모든 도구: 형광펜·글자·송폼 기호·코드·도형…"><i data-lucide="shapes"></i><span>도구</span></button>
        <button class="qb q-open" data-pop="colors" title="펜 색"><span class="q-dot"></span><span>색</span></button>
        <button class="qb q-open" data-pop="widths" title="펜 굵기"><span class="q-line"></span><span>굵기</span></button>
        <button class="qb q-open" data-pop="view-group" title="보기 크기·여백 추가·배경색"><i data-lucide="zoom-in"></i><span>보기·여백</span></button>
        <button class="qb q-open q-im" data-pop="input-mode" title="손가락으로 그리기 / 펜으로만 그리기"><span class="q-imt">☝</span></button>`;
      tbar.prepend(q);
      let openName = '';
      const closePop = () => { if (!openName) return; const g = tbar.querySelector('.tool-group.' + openName); if (g) { g.classList.remove('pop-open'); g.style.top = g.style.bottom = ''; } q.querySelectorAll('.q-open').forEach(b => b.classList.remove('open')); openName = ''; };
      const openPop = name => {
        if (openName === name) return closePop();
        closePop();
        const g = tbar.querySelector('.tool-group.' + name); if (!g) return;
        openName = name; g.classList.add('pop-open');
        q.querySelector(`[data-pop="${name}"]`).classList.add('open');
        const r = tbar.getBoundingClientRect();
        if (el.dataset.ui === 'min') g.style.bottom = (innerHeight - r.top + 6) + 'px'; else g.style.top = (r.bottom + 6) + 'px';
      };
      q.addEventListener('click', e => {
        const b = e.target.closest('.qb'); if (!b) return;
        if (b.classList.contains('q-undo')) { el.querySelector('.undo').click(); return; }
        if (b.classList.contains('q-redo')) { el.querySelector('.redo').click(); return; }
        if (b.dataset.qt) { closePop(); el.querySelector(`.tool[data-tool="${b.dataset.qt}"]`).click(); return; }
        if (b.dataset.pop) openPop(b.dataset.pop);
      });
      // 펼친 판에서 고르면 닫기(보기·손가락/펜은 그대로 두고 바깥을 누르면 닫힘)
      tbar.addEventListener('click', e => {
        if (!openName || e.target.closest('.qbar')) return;
        if (['tools', 'colors', 'widths'].includes(openName) && e.composedPath().some(n => n.classList && (n.classList.contains('tool') || n.classList.contains('swatch') || n.classList.contains('wbtn')))) setTimeout(closePop, 120);
        setTimeout(() => el._paintQ && el._paintQ(), 0);
      });
      document.addEventListener('pointerdown', e => { if (openName && !e.target.closest('.ed-toolbar')) closePop(); }, true);
      el._paintQ = () => {
        const t = el.dataset.tool || '';
        q.querySelectorAll('[data-qt]').forEach(b => b.classList.toggle('on', b.dataset.qt === t));
        const quick = ['select', 'pen', 'eraser'].includes(t);
        const tb = q.querySelector('[data-pop="tools"]');
        tb.classList.toggle('on', !quick && !!t && !['note', 'drum', 'tab'].includes(t));
        const real = el.querySelector(`.tool-group.tools .tool[data-tool="${t}"]`);
        if (real && !quick) tb.innerHTML = real.innerHTML.replace(/<span>[^<]*<\/span>/, '') + '<span>도구</span>';
        else tb.innerHTML = '<i data-lucide="shapes"></i><span>도구</span>';
        const sw = el.querySelector('.colors .swatch.on'); q.querySelector('.q-dot').style.background = sw ? sw.style.getPropertyValue('--c') : '#e03131';
        const wb = el.querySelector('.widths .wbtn.on span'); q.querySelector('.q-line').style.height = wb ? wb.style.height : '4px';
        const pen = el.querySelector('.input-mode [data-im="pen"].on'); q.querySelector('.q-imt').textContent = pen ? '✍' : '☝';
        q.querySelector('.q-undo').disabled = el.querySelector('.undo').disabled;
        q.querySelector('.q-redo').disabled = el.querySelector('.redo').disabled;
        icons();
      };
      // 개인메모는 어느 화면에서나 잘 보이게 위 첫 줄에
      const memo = el.querySelector('.memo-add'), title = el.querySelector('.ed-title');
      if (memo && title) title.after(memo);
    }
    document.body.appendChild(el);
    document.body.classList.add('no-scroll');
    icons();
    if (!matchMedia('(any-pointer: coarse)').matches) el.classList.add('no-touch'); // 터치 화면이 없는 PC: 손가락/펜 선택 숨김

    const stage = $('.ed-stage', el);
    const canvas = new fabric.Canvas($('canvas', el), {
      enablePointerEvents: true, preserveObjectStacking: true, selection: true,
      targetFindTolerance: 8, fireRightClick: false, stopContextMenu: true
    });
    canvas.setDimensions({ width: stage.clientWidth, height: stage.clientHeight });

    // ---- 상태 ----
    let annos = await listAnnos(song.id);
    // 기본 주석을 열고, '개인메모 추가'를 누르면 새 개인 메모를 써서 저장할 때 악기를 고름
    const part = '', leader = true;
    const base0 = findBase(annos, song);
    let anno = annos.find(a => a.id === annoId) || base0 || annos[0] || null;
    const viewOnlyFor = () => false;
    let refContents = []; // 밑에 겹쳐 보이는 다른 레이어들(고칠 수 없음)
    const loadRef = async () => {
      refContents = await Promise.all(underLayers(annos, song, anno).map(a => getAnnoContent(a)));
    };
    let loadFailed = false;
    const loadContent = async a => {
      try { const c = await getAnnoContent(a, { strict: true }); loadFailed = false; return c; }
      catch (e) { loadFailed = true; toast('주석을 불러오지 못했어요(인터넷 확인). 지금은 보기만 할 수 있어요', 'error'); return { pages: {} }; }
    };
    let content = anno && anno.id ? await loadContent(anno) : { pages: {} };
    if (!anno) anno = { songId: song.id, name: '기본' };
    await loadRef();
    let page = 0, imgW = 1000, imgH = 1400;
    let armed = ''; // 빠른 입력: 누를 준비가 된 기호
    let tool = 'pen', color = PEN_COLORS[1], hlColor = HL_COLORS[0], wLevel = 2;
    // 그리기 방법: 직접 고른 값이 있으면 그대로, 없으면 펜이 있는 기기는 펜 모드(펜 우선), 펜이 없는 기기는 손가락
    const chosenInput = localStorage.getItem('drawInput2');
    let visible = true, penOnly = chosenInput ? chosenInput === 'pen' : localStorage.getItem('hasPen') === '1';
    let dirty = false, restoring = false, hist = [], histPos = -1;
    // 화면에 맞출 범위: 악보 + 위·아래 송폼 칸
    const contentY = () => {
      let t = 0, b = imgH;
      canvas.getObjects().forEach(o => { if (o.pageExt) { t = Math.min(t, o.top); b = Math.max(b, o.top + o.height * (o.scaleY || 1)); } });
      canvas.getObjects().forEach(o => { if ((o.sf || o.mixHead) && o.visible !== false) { const hh = o.height * (o.scaleY || 1); t = Math.min(t, o.top); b = Math.max(b, o.top + hh); } });
      return [t, b];
    };
    // 좌우 범위: 악보 + 왼쪽·오른쪽으로 늘린 여백
    const contentX = () => { let l = 0, r = imgW; canvas.getObjects().forEach(o => { if (o.pageExt) { l = Math.min(l, o.left); r = Math.max(r, o.left + o.width * (o.scaleX || 1)); } }); return [l, r]; };
    const fitVpt = () => {
      const W = canvas.getWidth(), H = canvas.getHeight(), [t, b] = contentY(), ch = b - t, [l, r] = contentX(), cw = r - l;
      const z = Math.min(W / cw, H / ch) * 0.97;
      return [z, 0, 0, z, (W - cw * z) / 2 - l * z, (H - ch * z) / 2 - t * z];
    };
    // 너비 맞춤: 악보를 화면 너비에 꽉 차게(가장 크게), 위쪽부터
    const widthVpt = () => {
      const W = canvas.getWidth(), H = canvas.getHeight(), [l, r] = contentX();
      const z = (W / (r - l)) * 0.98;
      const [t, b] = contentY();
      if ((b - t) * z <= H) return fitVpt();
      return [z, 0, 0, z, (W - (r - l) * z) / 2 - l * z, 8 - t * z];
    };
    let viewMode = 'width';                              // width(크게 보기) · page(한 장 보기) · free(직접 확대)
    const modeVpt = () => viewMode === 'page' ? fitVpt() : widthVpt();
    const paintView = () => { $$('.view-size .zoom-width, .view-size .zoom-fit', el).forEach(b => b.classList.toggle('on', (b.classList.contains('zoom-width') ? 'width' : 'page') === viewMode)); };

    // ---- 저장 ----
    const setState = t => $('.save-state', el).textContent = t;
    const markDirty = () => { dirty = true; setState('저장 안 됨'); };
    // 글자 주석의 글자별 꾸밈(styles)이 글자와 어긋나 있으면(예전 버전·다른 기기에서 저장) 저장하다 멈추지 않게 꾸밈만 비우고 다시
    const SNAP_PROPS = ['hl', 'tempo', 'sf', 'sfPos', 'sfColorSet', 'sfMark', 'fillMode', 'staff', 'staffLines', 'staffDrum', 'staffTab', 'sGap', 'sW', 'sSw', 'sColor', 'note', 'nG', 'nDown', 'nHead', 'nColor', 'nYs', 'nLx', 'nLy', 'tabNum', 'drumPart', 'keySig', 'drumVel', 'drumFlam', 'dBeat', 'sBarWs', 'pageExt', 'sMeter', 'sInst', 'sSys', 'sClef', 'sKey', 'arrSec', 'arrName'];
    const objJson = o => {
      try { return o.toObject(SNAP_PROPS); }
      catch (e) {
        const fix = x => { if (x && 'styles' in x) x.styles = {}; (x && x._objects || []).forEach(fix); };
        fix(o); console.warn('글자 꾸밈을 초기화했어요', o.type, o.text);
        return o.toObject(SNAP_PROPS);
      }
    };
    const snapshot = () => canvas.getObjects().filter(o => !o._temp && !o._ref).map(objJson);
    async function save(silent) {
      if (viewOnlyFor(anno)) { dirty = false; return; }
      if (loadFailed) { if (!silent) toast('주석을 불러오지 못한 상태라 저장하지 않았어요. 인터넷 연결 후 다시 열어 주세요', 'error'); dirty = false; return; }
      if (pageLoaded) content.pages[song.pages[page].id] = snapshot();
      Object.keys(content.pages).forEach(k => { if (!content.pages[k] || !content.pages[k].length) delete content.pages[k]; });
      if (anno._pending) {
        if (!Object.keys(content.pages).length) { dirty = false; return true; }
        const label = await chooseSaveTarget([...new Set(annos.filter(a => a.owner).map(a => a.owner))], { preselect: anno.plannedOwner || '' });
        if (!label) return false;
        const ex = findOwn(annos, label);
        if (ex) {
          let ec;
          try { ec = await getAnnoContent(ex, { strict: true }); } catch (e) { toast('기존 ' + label + ' 주석을 불러오지 못했어요(인터넷 확인)', 'error'); return false; }
          for (const k of Object.keys(content.pages)) ec.pages[k] = [...(ec.pages[k] || []), ...content.pages[k]];
          content = ec; anno = ex;
        } else anno = { songId: song.id, name: label, owner: label };
        setState('저장 중…');
        await saveAnnoContent(anno, content);
        rememberMyOwner(label);
        if (!ex) annos.push(anno);
        dirty = false;
        await loadRef(); await loadPage(page, false); drawVersions();
        setState('저장됨 ' + new Date().toTimeString().slice(0, 5));
        toast(`${partIcon(label)} ${label} 주석${ex ? '에 더해' : '으로'} 저장했어요`, 'ok');
        return true;
      }
      setState('저장 중…');
      const isNew = !anno.id;
      await saveAnnoContent(anno, content);
      if (anno.owner) rememberMyOwner(anno.owner);
      if (isNew) { annos.push(anno); drawVersions(); }
      const fresh = await getSong(song.id);
      if (!anno.owner && leader && fresh && fresh.activeAnnoId !== anno.id) { fresh.activeAnnoId = anno.id; await saveSong(fresh); song.activeAnnoId = anno.id; }
      // 악보에서 송폼 글자·템포 숫자를 직접 고쳤으면 곡 정보에도 똑같이(곡 정보가 기준)
      if (!anno.owner && fresh && page === 0) {
        const sfo = canvas.getObjects().find(o => o.sf), tmp = canvas.getObjects().find(o => o.tempo);
        const nf = sfo ? String(sfo.text || '').trim() : null, nb = tmp ? +(String(tmp.text).match(/(\d{2,3})/) || [])[1] : null;
        let ch = false;
        if (nf && nf !== (fresh.songForm || '')) { fresh.songForm = nf; ch = true; }
        if (nb && nb >= 30 && nb <= 300 && nb !== +fresh.bpm) { fresh.bpm = nb; ch = true; }
        if (ch) { await saveSong(fresh); song.songForm = fresh.songForm; song.bpm = fresh.bpm; }
      }
      dirty = false;
      setState('저장됨 ' + new Date().toTimeString().slice(0, 5));
      if (!silent) toast('주석을 저장했어요', 'ok');
      return true;
    }
    const autosave = setInterval(() => { if (dirty && !anno._pending) save(true).catch(e => setState('저장 실패')); }, 30000);

    // ---- 기록(실행 취소) ----
    function pushHist() {
      if (restoring) return;
      hist = hist.slice(0, histPos + 1);
      hist.push(JSON.stringify(snapshot()));
      if (hist.length > 60) hist.shift();
      histPos = hist.length - 1;
      markDirty();
      updateBtns();
    }
    async function restore(json) {
      restoring = true;
      canvas.discardActiveObject();
      canvas.getObjects().filter(o => !o._ref).forEach(o => canvas.remove(o));
      const objs = await new Promise(r => fabric.util.enlivenObjects(JSON.parse(json), r));
      objs.forEach(o => { prepObj(o); canvas.add(o); });
      placeMixHead();
      canvas.requestRenderAll();
      restoring = false;
      markDirty(); updateBtns();
    }
    function updateBtns() {
      $('.undo', el).disabled = histPos <= 0;
      $('.redo', el).disabled = histPos >= hist.length - 1;
      $('.del-sel', el).disabled = !canvas.getActiveObject();
      $('.dup-sel', el).disabled = !canvas.getActiveObject();
      el.classList.toggle('shape-selected', canvas.getActiveObjects().some(isShape));
      el._paintQ && el._paintQ();
    }
    function prepObj(o) {
      o.perPixelTargetFind = o.type !== 'i-text' && o.type !== 'textbox' && !o.staff && !o.note;
      o.visible = visible;
      o.set({ borderColor: '#4263eb', cornerColor: '#4263eb', cornerStyle: 'circle', transparentCorners: false, cornerSize: 14 });
      applyToolToObj(o);
    }
    function applyToolToObj(o) {
      if (o._ref || o.pageExt) { o.selectable = false; o.evented = false; o.erasable = false; return; }
      const sel = tool === 'select' || (tool === 'text' && (o.type === 'i-text' || o.type === 'textbox'));
      o.selectable = sel && visible;
      o.evented = (sel || tool === 'objEraser') && visible;
      o.erasable = !isText(o) && !(o._old && lockBase()); // 지우개(부분)는 펜·형광펜·도형만, 잠긴 기본 주석은 못 지움
    }
    // 기본(대표) 주석에 원래 있던 것은 관리자만 지움. 방금 쓴 것은 누구나 지울 수 있음
    function lockBase() { return !!(anno && !anno.owner && !localStorage.getItem('adminPin')); }
    let lockAsked = 0, lockAsking = false;
    // 지우개가 지나가는 자리에 잠긴 기본 주석이 있는지
    function lockedHitAt(e) {
      if (!lockBase()) return false;
      const p = canvas.getPointer(e, true), pt = new fabric.Point(p.x, p.y);   // 화면 좌표(oCoords 기준)
      return canvas.getObjects().some(o => o._old && o.visible !== false && o.containsPoint(pt));
    }
    async function blockedErase() {
      if (lockAsking || Date.now() - lockAsked < 1500) return false;
      toast('🔒 저장된 기본 주석은 관리자 비밀번호를 넣어야 지울 수 있어요');
      lockAsked = Date.now(); lockAsking = true;
      try { return await blockedErase0(); } finally { lockAsking = false; lockAsked = Date.now(); }
    }
    async function blockedErase0() {
      const { requireAdmin } = await import('./admin.js');
      const ok = await requireAdmin('기본 주석 지우기');
      if (ok) { canvas.getObjects().forEach(applyToolToObj); canvas.requestRenderAll(); }
      return ok;
    }

    // ---- 페이지 불러오기 ----
    let pageLoaded = false;
    async function loadPage(i, keep = true) {
      $('.ed-loading', el).style.display = 'flex';
      if (keep && pageLoaded) content.pages[song.pages[page].id] = snapshot();
      pageLoaded = false;
      page = i;
      drawPages();
      try {
        const p = song.pages[i];
        const { img } = await loadPageImage(p);
        imgW = p.w || img.naturalWidth; imgH = p.h || img.naturalHeight;
        restoring = true;
        canvas.discardActiveObject();
        canvas.getObjects().slice().forEach(o => canvas.remove(o));
        const bg = new fabric.Image(img, { scaleX: imgW / img.naturalWidth, scaleY: imgH / img.naturalHeight, objectCaching: false, erasable: false });
        canvas.setBackgroundImage(bg, () => {});
        canvas.backgroundColor = '#ffffff';
        for (const rc of refContents) {
          const refs = await new Promise(r => fabric.util.enlivenObjects(pageAnno(rc, p), r));
          refs.forEach(o => { o._ref = true; o.opacity = (o.opacity ?? 1) * 0.55; o.visible = visible; applyToolToObj(o); canvas.add(o); });
        }
        const baseLayer = anno && !anno.owner;
        // 곡 템포가 있으면 첫 페이지 기본 주석에 「♩ = 67」 자동 추가(옮기기·고치기·지우기 가능)
        const raw0 = pageAnno(content, p), raw = baseLayer && song.pages.indexOf(p) === 0 ? withTempo(raw0, song, 0, imgW) : raw0;
        const objs = await new Promise(r => fabric.util.enlivenObjects(raw, r));
        objs.forEach(o => { if (baseLayer && !(o.tempo && !raw0.some(x => x.tempo))) o._old = true; prepObj(o); canvas.add(o); });   // 저장돼 있던 기본 주석 표시
        canvas.getObjects().filter(o => o.sf).forEach(o => canvas.sendToBack(o));   // 송폼은 맨 아래
        // 예전 송폼(악보 그림 위에 겹쳐 있던 것)은 위·아래 여백 칸으로 옮기고, 색을 고른 적 없으면 파란 굵은 글씨로
        canvas.getObjects().forEach(o => { if (!o.sf) return; if (!o.sfColorSet || String(o.fill).toLowerCase() === '#1c64f2') { o.sfColorSet = false; o.set({ fill: SF_DEFAULT, fontWeight: '900' }); } placeSongForm(o, o.sfPos || (o.top > imgH / 2 ? 'bottom' : 'top')); });
        restoring = false;
        if (viewMode === 'free') viewMode = 'width';
        canvas.setViewportTransform(modeVpt()); paintView();
        canvas.requestRenderAll();
        pageLoaded = true;
        if (i === 0 && applySongMeta(false)) { canvas.setViewportTransform(modeVpt()); canvas.requestRenderAll(); }
        if (i === 0 && placeMixHead()) { canvas.setViewportTransform(modeVpt()); canvas.requestRenderAll(); }   // 송폼·템포를 넣었으면 위쪽 송폼까지 보이게 다시 맞춤
        hist = [JSON.stringify(snapshot())]; histPos = 0; updateBtns();
      } catch (e) {
        restoring = false;
        console.error('페이지 불러오기 오류', e); toast(e.message, 'error');
      }
      $('.ed-loading', el).style.display = 'none';
    }
    function drawPages() {
      const n = song.pages.length;
      $('.ed-pages', el).innerHTML = n > 1 ? song.pages.map((_, i) => `<button class="pg ${i === page ? 'on' : ''}" data-pg="${i}" title="악보 ${i + 1}쪽 보기">${i + 1}쪽</button>`).join('') : '';
    }
    $('.ed-pages', el).onclick = e => { const b = e.target.closest('[data-pg]'); if (b && +b.dataset.pg !== page) loadPage(+b.dataset.pg); };

    // ---- 버전 ----
    function drawVersions() {
      const sel = $('.ver-select', el);
      const list = anno.id ? annos : [...annos, anno];
      const base = findBase(annos, song);
      const label = a => (!a.id && !a.owner && !a._pending) ? `${a.name || '기본'} · 인도자` : a._pending ? '✏️ 새 개인 메모 (저장 전)' : a.owner ? `${partIcon(a.owner)} ${a.name || a.owner}` : (a === base ? `${a.name || '기본'} · 인도자` : `${a.name || '이름 없음'}`);
      if (anno._pending && !list.includes(anno)) list.push(anno);
      sel.innerHTML = list.map(a => `<option value="${a.id || (a._pending ? '__pending' : '')}" ${a === anno ? 'selected' : ''}>${esc(label(a))}</option>`).join('');
      applyViewOnly();
    }
    function applyViewOnly() {
      el.classList.remove('view-only');
      const bn = $('.ed-banner', el);
      const nParts = annos.filter(a => a.owner).length;
      const viewBtn = `<button class="btn ghost sm layers-btn" title="보기 설정: 기본 주석만 / 모든 주석 / 선택한 주석"><i data-lucide="layers"></i>보기: ${viewLabel()}</button>`;
      if (anno._pending) {
        bn.hidden = false;
        bn.innerHTML = `<span>${colorDot(anno.plannedOwner)}✏️ <b>${esc(anno.plannedOwner || '')} 개인 메모</b>를 쓰는 중 · 저장할 때 확인해요${refContents.length ? ` · 다른 주석 ${refContents.length}개는 흐리게` : ''}</span>${viewBtn}<button class="btn text sm to-base">그만 쓰기</button>`;
      } else if (anno.owner) {
        bn.hidden = false;
        bn.innerHTML = `<span>${colorDot(anno.owner)}${partIcon(anno.owner)} <b>${esc(anno.name || anno.owner)}</b> 주석을 보고 고치는 중${refContents.length ? ` · 다른 주석 ${refContents.length}개는 흐리게` : ''}</span>${viewBtn}<button class="btn text sm to-base">기본 주석으로</button>`;
      } else {
        bn.hidden = !nParts && getLayers().mode === 'base';
        bn.innerHTML = `<span>🎤 <b>기본 주석</b> · 악기별 주석 ${nParts}개${refContents.length ? ` · ${refContents.length}개를 흐리게 겹쳐 보는 중` : ''}</span>${viewBtn}`;
      }
      icons();
    }
    async function switchTo(next) {
      if (dirty) { const ok = await save(true); if (ok === false) return; }
      anno = next; content = anno.id ? await loadContent(anno) : { pages: {} };
      if (anno.owner) applyColor(partColor(anno.owner));
      await loadRef();
      await loadPage(page < song.pages.length ? page : 0, false);
      drawVersions();
    }
    $('.ver-select', el).onchange = async e => {
      const v = e.target.value;
      const next = annos.find(a => a.id === v);
      if (!next || next === anno) return;
      await switchTo(next);
      if (leader && !anno.owner) { const fresh = await getSong(song.id); if (fresh.activeAnnoId !== anno.id) { fresh.activeAnnoId = anno.id; await saveSong(fresh); song.activeAnnoId = anno.id; } }
      toast(`"${anno.name || anno.owner}" 주석을 보고 있어요`);
    };
    $('.ed-banner', el).addEventListener('click', async e => {
      if (e.target.closest('.to-base')) {
        if (anno._pending && dirty && !(await confirmDialog('쓰던 개인 메모를 저장하지 않고 그만할까요?', { ok: '그만 쓰기', danger: true }))) return;
        if (anno._pending) dirty = false;
        await switchTo(findBase(annos, song) || { songId: song.id, name: '기본' });
      } else if (e.target.closest('.layers-btn')) {
        const owners = [...new Set(annos.filter(a => a.owner).map(a => a.owner))];
        layerPicker(e.target.closest('.layers-btn'), { owners, onChange: async () => { await loadRef(); await loadPage(page, true); applyViewOnly(); } });
      }
    });
    $('.memo-add', el).onclick = async () => {
      if (anno._pending) return toast('지금 개인 메모를 쓰는 중이에요');
      if (dirty) { const ok = await save(true); if (ok === false) return; }
      const planned = await chooseSaveTarget([...new Set(annos.filter(a => a.owner).map(a => a.owner))], {
        title: '개인메모 — 어느 악기인가요?', ok: '메모 시작',
        intro: '악기를 고르면 그 악기 색으로 메모해요.<br><small>저장할 때 다시 확인하고 바꿀 수 있어요.</small>'
      });
      if (!planned) return;
      anno = { songId: song.id, name: '개인 메모', _pending: true, plannedOwner: planned };
      applyColor(partColor(planned));
      content = { pages: {} };
      await loadRef(); await loadPage(page, false); drawVersions();
      if (tool === 'hand' || tool === 'select') setTool('pen');
      toast('개인 메모를 써 보세요. 저장할 때 어느 악기 주석인지 골라요');
    };
    $('.ver-menu', el).onclick = () => {
      const m = h(`<div class="menu-pop">
        <button data-a="new"><i data-lucide="file-plus"></i>새 버전 만들기 (빈 악보)</button>
        <button data-a="copy"><i data-lucide="copy"></i>지금 버전 복사해서 새로 만들기</button>
        <button data-a="rename"><i data-lucide="pencil"></i>이 버전 이름 바꾸기</button>
        <hr>
        <button data-a="clearPage" class="danger"><i data-lucide="eraser"></i>이 페이지 주석 모두 지우기</button>
        <button data-a="clearAll" class="danger"><i data-lucide="trash"></i>모든 페이지 주석 지우기</button>
        <button data-a="delete" class="danger"><i data-lucide="trash-2"></i>이 버전 삭제</button>
      </div>`);
      const r = $('.ver-menu', el).getBoundingClientRect();
      m.style.top = r.bottom + 6 + 'px'; m.style.right = Math.max(8, innerWidth - r.right) + 'px';
      el.appendChild(m); icons();
      const off = ev => { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off, true); } };
      setTimeout(() => document.addEventListener('pointerdown', off, true));
      m.onclick = async ev => {
        const a = ev.target.closest('[data-a]')?.dataset.a; if (!a) return;
        m.remove(); document.removeEventListener('pointerdown', off, true);
        await verAction(a);
      };
    };
    async function verAction(a) {
      if (a === 'new' || a === 'copy') {
        const name = await promptDialog('새 주석 버전 이름', a === 'new' ? '예) 청년부용' : (anno.name || '') + ' 복사본', { title: '새 버전' });
        if (!name) return;
        if (dirty) await save(true);
        if (loadFailed) { toast('주석을 불러오지 못한 상태에서는 새 버전을 만들 수 없어요', 'error'); return; }
        if (pageLoaded) content.pages[song.pages[page].id] = snapshot();
        const nextContent = a === 'copy' ? JSON.parse(JSON.stringify(content)) : { pages: {} };
        const na = { songId: song.id, name, ...(leader ? {} : { owner: part, withBase: true }) };
        await saveAnnoContent(na, nextContent);
        annos.push(na); anno = na; content = nextContent;
        if (leader && !na.owner) { const fresh = await getSong(song.id); fresh.activeAnnoId = na.id; await saveSong(fresh); song.activeAnnoId = na.id; }
        await loadRef(); drawVersions(); await loadPage(page, false);
        dirty = false; setState('저장됨');
        toast(`"${name}" 버전을 만들었어요`, 'ok');
      } else if (a === 'rename') {
        const name = await promptDialog('버전 이름', anno.name || '', { title: '이름 바꾸기' });
        if (!name) return;
        anno.name = name;
        if (anno.id) await saveAnnoMeta(anno);
        drawVersions();
      } else if (a === 'clearPage') {
        if (lockBase() && canvas.getObjects().some(o => o._old) && !(await blockedErase())) return;
        if (!(await confirmDialog('이 페이지의 주석을 모두 지울까요?\n(저장 전에는 실행 취소로 되돌릴 수 있어요)', { ok: '지우기', danger: true }))) return;
        canvas.getObjects().filter(o => !o._ref).forEach(o => canvas.remove(o)); canvas.requestRenderAll(); pushHist();
      } else if (a === 'clearAll') {
        if (lockBase() && !(await blockedErase())) return;
        if (!(await confirmDialog('이 버전의 모든 페이지 주석을 지울까요?\n저장하면 되돌릴 수 없어요.', { ok: '모두 지우기', danger: true }))) return;
        content = { pages: {} };
        canvas.getObjects().filter(o => !o._ref).forEach(o => canvas.remove(o)); canvas.requestRenderAll(); pushHist();
        await save(true); toast('주석을 모두 지웠어요. 새로 메모해 보세요');
      } else if (a === 'delete') {
        if (anno.id && !anno.owner) { const { requireAdmin } = await import('./admin.js'); if (!(await requireAdmin('기본 주석 버전 삭제'))) return; }
        if (!anno.id) { canvas.getObjects().filter(o => !o._ref).forEach(o => canvas.remove(o)); content = { pages: {} }; dirty = false; return; }
        if (!(await confirmDialog(`"${anno.name}" 주석 버전을 삭제할까요?\n되돌릴 수 없어요.`, { ok: '삭제', danger: true }))) return;
        await deleteAnno(anno);
        annos = annos.filter(x => x !== anno);
        anno = leader ? (findBase(annos, song) || annos[0] || { songId: song.id, name: '기본' }) : (findOwn(annos, part) || { songId: song.id, name: part, owner: part, withBase: true });
        await loadRef();
        content = anno.id ? await loadContent(anno) : { pages: {} };
        if (leader) { const fresh = await getSong(song.id); fresh.activeAnnoId = (findBase(annos, song) || {}).id || ''; await saveSong(fresh); song.activeAnnoId = fresh.activeAnnoId; }
        dirty = false; drawVersions(); await loadPage(0, false);
        toast('삭제했어요');
      }
    }

    // ---- 도구 ----
    const unit = () => imgW / 1000;
    const penWidth = () => unit() * 2 * wLevel;
    const hlWidth = () => unit() * 9 * wLevel;
    let fsLevel = Number(localStorage.getItem('fsLevel') || 2);
    const fontSize = () => unit() * FONT_SIZES[fsLevel];
    const eraserWidth = () => unit() * 10 * wLevel;
    const curColor = () => tool === 'hl' ? hlColor : color;
    let customColor = localStorage.getItem('customColor') || '';
    // 펜·형광펜: 자유 그리기 / 직선 그리기
    const straight = { pen: localStorage.getItem('penStraight') === '1', hl: localStorage.getItem('hlStraight2') !== '0' };   // 기본: 펜=자유, 형광펜=직선
    // 투명도(%): 펜 기본 100(불투명), 형광펜 기본 50(반투명) — 둘 다 100%까지 조절
    const alpha = { pen: +(localStorage.getItem('penAlpha') || 100), hl: +(localStorage.getItem('hlAlpha2') || 50) };
    const strokeColor = t => t === 'hl' ? hexA(hlColor, alpha.hl / 100) : (alpha.pen >= 100 ? color : hexA(color, alpha.pen / 100));
    // 주석 투명도: 펜·형광펜 선은 선 색의 알파, 나머지(글자·도장·도형)는 개체 투명도
    const isStroke = o => o && !isText(o) && (o.type === 'path' || o.type === 'line') && typeof o.stroke === 'string';
    const getObjAlpha = o => isStroke(o) ? (() => { try { return new fabric.Color(o.stroke).getAlpha() * (o.opacity ?? 1); } catch (_) { return o.opacity ?? 1; } })() : (o.opacity ?? 1);
    function setObjAlpha(o, v) {
      if (isStroke(o)) {
        try { o.set('stroke', new fabric.Color(o.stroke).setAlpha(v).toRgba()); o.set('opacity', 1); } catch (_) { o.set('opacity', v); }
        if (o.hl) o.globalCompositeOperation = v >= 0.999 ? 'source-over' : 'multiply';   // 형광펜 100% = 완전 불투명
      } else o.set('opacity', v);
      o.dirty = true;
    }
    function drawColors() {
      const list = (tool === 'hl' ? HL_COLORS : PEN_COLORS).slice();
      if (customColor && !list.includes(customColor)) list.push(customColor);
      const CN = { '#111111': '검정', '#e03131': '빨강', '#1c64f2': '파랑', '#2b8a3e': '초록', '#f08c00': '주황', '#7048e8': '보라', '#ffd43b': '노랑 형광', '#8ce99a': '초록 형광', '#faa2c1': '분홍 형광', '#74c0fc': '하늘 형광' };
      $('.colors', el).innerHTML = list.map(c => `<button class="swatch ${c === curColor() ? 'on' : ''}" data-c="${c}" style="--c:${c}" title="${CN[c] || '내가 고른 색'}"></button>`).join('') +
        `<button class="icon-btn picker-btn" title="스포이드: 악보에서 색 가져오기"><i data-lucide="pipette"></i></button>` +
        `<label class="custom-pick" title="색 직접 고르기"><input type="color" value="${curColor().length === 7 ? curColor() : '#e03131'}"><i data-lucide="palette"></i></label>` +
        ((tool === 'pen' || tool === 'hl') ? `<div class="stroke-mode" role="group" aria-label="그리기 방식"><button data-sm2="free" class="${straight[tool] ? '' : 'on'}" title="자유롭게 그리기"><i data-lucide="spline"></i>자유</button><button data-sm2="line" class="${straight[tool] ? 'on' : ''}" title="곧은 선으로 그리기(가로·세로는 자동으로 반듯하게)"><i data-lucide="minus"></i>직선</button></div>
          <label class="alpha-row" title="투명도"><i data-lucide="droplet"></i><input type="range" class="alpha-rng" min="${tool === 'hl' ? 10 : 20}" max="100" step="5" value="${alpha[tool]}"><b class="alpha-v">${alpha[tool]}%</b></label>` : '');
      icons();
      const ar = $('.alpha-rng', el);
      if (ar) ar.oninput = () => {
        alpha[tool] = +ar.value; localStorage.setItem(tool === 'hl' ? 'hlAlpha2' : 'penAlpha', ar.value); $('.alpha-v', el).textContent = ar.value + '%';
        if (canvas.isDrawingMode && canvas.freeDrawingBrush && !(canvas.freeDrawingBrush instanceof (fabric.EraserBrush || function () {}))) canvas.freeDrawingBrush.color = strokeColor(tool);
        // 선택된 선이 있으면 그 선도 바로
        canvas.getActiveObjects().forEach(o => { if (isStroke(o)) setObjAlpha(o, alpha[o.hl ? 'hl' : 'pen'] / 100); }); canvas.requestRenderAll();
      };
      $$('[data-sm2]', el).forEach(b => b.onclick = () => { straight[tool] = b.dataset.sm2 === 'line'; localStorage.setItem(tool === 'hl' ? 'hlStraight2' : 'penStraight', straight[tool] ? '1' : '0'); setTool(tool); toast(straight[tool] ? (tool === 'hl' ? '형광펜 직선: 끌면 곧게 칠해져요' : '펜 직선: 끌면 곧은 선이 그려져요') : '자유롭게 그리기'); });
      $('.custom-pick input', el).onchange = ev => applyColor(ev.target.value);
      el._paintQ && el._paintQ();
    }
    // 채우기(동그라미·네모)
    let fillMode = localStorage.getItem('fillMode') || 'none';
    const fillFor = (c, m) => m === 'solid' ? c : m === 'light' ? hexA(c, 0.25) : 'transparent';
    const isShape = o => o && (o.type === 'rect' || o.type === 'ellipse');
    function paintFill() { $$('[data-fill]', el).forEach(b => b.classList.toggle('on', b.dataset.fill === fillMode)); }
    function applyColor(c) {
      if (tool === 'hl') hlColor = c; else color = c;
      if (![...PEN_COLORS, ...HL_COLORS].includes(c)) { customColor = c; localStorage.setItem('customColor', c); }
      const sel = canvas.getActiveObjects();
      if (tool === 'select' && sel.length) {
        sel.forEach(o => {
          if (isText(o)) o.set('fill', c);
          else if (o.hl) o.set('stroke', hexA(c, getObjAlpha(o)));
          else { o.set('stroke', c); if (isShape(o) && o.fillMode && o.fillMode !== 'none') o.set('fill', fillFor(c, o.fillMode)); }
        });
        canvas.requestRenderAll(); pushHist();
      }
      setTool(tool);
    }
    function setTool(t) {
      try { endGhost(false); } catch {}
      try { tabEnd(false); } catch {}
      if ((t === 'eraser' || t === 'objEraser') && lockBase() && canvas.getObjects().some(o => o._old) && !sessionStorage.getItem('eraseHint')) {
        sessionStorage.setItem('eraseHint', '1');
        toast('기본 주석 중 원래 있던 것은 관리자만 지울 수 있어요. 방금 쓴 것은 자유롭게 지워요');
      }
      if (!visible && t !== 'hand' && t !== 'select') { toast('주석이 숨겨져 있어요. 눈 버튼을 눌러 다시 보이게 하세요'); return; }
      tool = t;
      if (t !== 'stamp' && armed) { armed = ''; el.classList.remove('stamp-armed'); drawStamps(); }
      $$('[data-tool]', el).forEach(b => b.classList.toggle('on', b.dataset.tool === t));
      canvas.isDrawingMode = ((t === 'pen' || t === 'hl') && !straight[t]) || t === 'eraser';
      if (t === 'eraser' && !fabric.EraserBrush) {
        // 옛 라이브러리가 남아 있는 경우: 선 통째 지우기로 대신
        toast('앱을 새로고침하면 부분 지우개를 쓸 수 있어요. 지금은 선 통째 지우기로 동작해요', 'error');
        return setTool('objEraser');
      }
      if (t === 'eraser') {
        const b = new fabric.EraserBrush(canvas);
        b.width = eraserWidth();
        canvas.freeDrawingBrush = b;
      } else if (canvas.isDrawingMode) {
        const b = new fabric.PencilBrush(canvas);
        b.color = strokeColor(t);
        b.width = t === 'hl' ? hlWidth() : penWidth();
        b.decimate = 0.4;
        b.strokeLineCap = t === 'hl' ? 'square' : 'round';
        canvas.freeDrawingBrush = b;
      }
      canvas.selection = t === 'select';
      canvas.skipTargetFind = !(t === 'select' || t === 'objEraser' || t === 'text');
      if (t !== 'note') { const np = $('.note-pop:not(.drum-pop)', el); if (np) np.hidden = true; }
      if (t !== 'drum') { const dp = $('.drum-pop', el); if (dp) dp.hidden = true; }
      if (t !== 'tab') { const tp = $('.tab-pop', el); if (tp) tp.hidden = true; $$('.tab-btn', el).forEach(b => b.classList.remove('on')); }
      canvas.defaultCursor = (t === 'stamp' || t === 'chord' || t === 'note' || t === 'drum' || t === 'tab') ? 'copy' : t === 'hand' ? 'grab' : t === 'objEraser' ? 'cell' : t === 'text' ? 'text' : (t === 'select' ? 'default' : 'crosshair');
      if (t !== 'select') canvas.discardActiveObject();
      canvas.getObjects().forEach(applyToolToObj);
      canvas.requestRenderAll();
      drawColors(); updateBtns();
      el.dataset.tool = t;
      $$('[data-mtool]', el).forEach(b => b.classList.toggle('on', b.dataset.mtool === t));
      const mc = $('.m-color span', el); if (mc) mc.style.background = curColor();
    }
    $('.tools', el).onclick = e => { const b = e.target.closest('[data-tool]'); if (!b) return; if (el._cancelStaffArm) el._cancelStaffArm(); if (b.dataset.tool === 'tsig') return pickTimeSig(); setTool(b.dataset.tool); if (b.dataset.tool === 'stamp') pickStamp(); else if (b.dataset.tool === 'chord') pickChord(); };
    // ---- 박자표: 여러 박자 중 고르면 → 악보를 눌러 넣기(또는 선택한 자리 옆에 바로) ----
    // 지운 템포 표시(♩=BPM)를 다시 넣기 — 다시 자동으로 넣도록 표시도 되돌림
    async function reAddTempo() {
      delete song.tempoMark;
      try { const s2 = await getSong(song.id); if (s2 && s2.tempoMark === false) { delete s2.tempoMark; await saveSong(s2); } } catch {}
      canvas.getObjects().filter(o => o.tempo).forEach(o => { restoring = true; canvas.remove(o); restoring = false; });
      fabric.util.enlivenObjects([tempoObject(song, imgW)], ([o]) => {
        prepObj(o); canvas.add(o); setTool('select'); canvas.setActiveObject(o); canvas.requestRenderAll(); markDirty();
        toast(`♩=${song.bpm} 템포 표시를 다시 넣었어요. 끌어서 자리를 옮길 수 있어요`);
      });
    }
    function pickTimeSig() {
      const tsHtml = t => t === 'C' || t === '¢' ? `<b class="ts-sym">${t}</b><small>${t === 'C' ? '4/4 (C)' : '2/2 (¢)'}</small>` : `<span class="ts-frac"><b>${t.split('/')[0]}</b><b>${t.split('/')[1]}</b></span>`;
      const tempoBtn = +song.bpm > 0 ? `<button type="button" class="btn ghost ts-tempo" style="width:100%;margin-bottom:10px">♩ 템포 표시 넣기 <b>(♩=${song.bpm})</b></button>` : `<button type="button" class="btn ghost ts-tempo-tap" style="width:100%;margin-bottom:10px">♩ 템포가 없어요 — 메트로놈 탭 템포로 정하기</button>`;
      const body = h(`<div>${tempoBtn}<div class="ts-grid">${TIME_SIGS.map(t => `<button type="button" class="ts-btn" data-ts="${t}" title="${t}">${tsHtml(t)}</button>`).join('')}</div><p class="muted small" style="margin:10px 0 0">고른 뒤 악보에서 넣을 자리를 누르세요. 여러 번 누르면 여러 군데 넣어요.</p></div>`);
      const m = modal({ title: '박자 넣기', body, className: 'ts-modal', actions: [{ label: '닫기', cls: 'ghost' }] });
      body.addEventListener('click', async e => {
        if (e.target.closest('.ts-tempo')) { m.close(); await reAddTempo(); return; }
        if (e.target.closest('.ts-tempo-tap')) { m.close(); const { openTools, setToolSong } = await import('./tools.js'); setToolSong(song); openTools('metro'); return; }
        const b = e.target.closest('[data-ts]'); if (!b) return; m.close(); STAMP_KIND.set(b.dataset.ts, 'tsig'); if (armed === b.dataset.ts) armed = ''; useStamp(b.dataset.ts); toast(`${b.dataset.ts} — 악보에서 넣을 자리를 누르세요`); });
    }
    $('.colors', el).onclick = e => {
      if (e.target.closest('.picker-btn')) { startPicking(); return; }
      const b = e.target.closest('[data-c]'); if (!b) return;
      applyColor(b.dataset.c);
    };
    $('.fill-group', el).onclick = e => {
      const b = e.target.closest('[data-fill]'); if (!b) return;
      fillMode = b.dataset.fill; localStorage.setItem('fillMode', fillMode); paintFill();
      const sel = canvas.getActiveObjects().filter(isShape);
      if (sel.length) { sel.forEach(o => { o.fillMode = fillMode; o.set('fill', fillFor(o.stroke, fillMode)); }); canvas.requestRenderAll(); pushHist(); }
    };
    paintFill();
    // 스포이드: 다음에 누르는 곳의 색을 가져옴
    let picking = false;
    function startPicking() {
      picking = true; el.classList.add('picking');
      toast('가져올 색이 있는 곳(악보·주석)을 누르세요');
    }
    stage.addEventListener('pointerdown', e => {
      if (!picking) return;
      e.stopImmediatePropagation(); e.preventDefault();
      picking = false; el.classList.remove('picking');
      const r = canvas.lowerCanvasEl.getBoundingClientRect(), rs = canvas.getRetinaScaling();
      const x = Math.round((e.clientX - r.left) * rs), y = Math.round((e.clientY - r.top) * rs);
      let d;
      try { d = canvas.getContext().getImageData(x, y, 1, 1).data; } catch { return toast('색을 읽지 못했어요', 'error'); }
      const hex = d[3] < 10 ? '#ffffff' : '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('');
      applyColor(hex);
      toast('색을 가져왔어요');
    }, true);
    $('.widths', el).onclick = e => {
      const b = e.target.closest('[data-w]'); if (!b) return;
      wLevel = +b.dataset.w;
      $$('[data-w]', el).forEach(x => x.classList.toggle('on', x === b));
      const sel = canvas.getActiveObject();
      setTool(tool);
    };
    // 글자 크기
    const isText = o => o && (o.type === 'i-text' || o.type === 'textbox' || o.type === 'text');
    function setFs(level) {
      fsLevel = Math.max(0, Math.min(FONT_SIZES.length - 1, level));
      localStorage.setItem('fsLevel', fsLevel);
      $('.fs-select', el).value = fsLevel;
      const sel = canvas.getActiveObjects().filter(isText);
      if (sel.length) {
        sel.forEach(o => { o.set({ fontSize: fontSize(), scaleX: 1, scaleY: 1 }); if (o.sf) placeSongForm(o, o.sfPos); o.setCoords(); });
        canvas.requestRenderAll(); pushHist();
      }
    }
    $('.fs-select', el).value = fsLevel;
    $('.fs-select', el).onchange = e => setFs(+e.target.value);
    $('.fs-down', el).onclick = () => setFs(fsLevel - 1);
    $('.fs-up', el).onclick = () => setFs(fsLevel + 1);
    const syncFs = () => {
      const o = canvas.getActiveObject();
      el.classList.toggle('text-selected', isText(o));
      if (isText(o)) {
        const real = o.fontSize * (o.scaleY || 1) / unit();
        let best = 0; FONT_SIZES.forEach((v, i) => { if (Math.abs(v - real) < Math.abs(FONT_SIZES[best] - real)) best = i; });
        fsLevel = best; $('.fs-select', el).value = best;
      }
    };
    canvas.on('selection:created', syncFs); canvas.on('selection:updated', syncFs); canvas.on('selection:cleared', syncFs);
    canvas.on('erasing:end', () => pushHist());

    // ---- 빠른 입력(송폼 기호·자주 쓰는 글자) ----
    const customStamps = () => JSON.parse(localStorage.getItem('customStamps') || '[]');
    const recentStamps = () => {
      const r = JSON.parse(localStorage.getItem('recentStamps') || 'null');
      return (r && r.length ? r : ['V1', 'C', 'B', '×2', '반복', '다같이']).slice(0, 8);
    };
    const pushRecent = t => { const r = [t, ...recentStamps().filter(x => x !== t)].slice(0, 8); localStorage.setItem('recentStamps', JSON.stringify(r)); };
    function drawStamps() {
      $('.stamp-recent', el).innerHTML = recentStamps().map(t => `<button class="stamp ${armed === t ? 'on' : ''}" data-stamp="${esc(t)}">${esc(t)}</button>`).join('');
    }
    function useStamp(t) {
      const a = canvas.getActiveObject();
      if (a && a.isEditing && isText(a)) { // 글 쓰는 중이면 커서 자리에 넣기
        const st = a.selectionStart, en = a.selectionEnd, txt = a.text.slice(0, st) + t + a.text.slice(en);
        a.set('text', txt);
        a.selectionStart = a.selectionEnd = st + t.length;
        if (a.hiddenTextarea) { a.hiddenTextarea.value = txt; a.hiddenTextarea.selectionStart = a.hiddenTextarea.selectionEnd = st + t.length; a.hiddenTextarea.focus(); }
        a.initDimensions(); a.setCoords(); canvas.requestRenderAll(); pushRecent(t); drawStamps(); return;
      }
      if (tool !== 'stamp') setTool('stamp');
      armed = armed === t ? '' : t;
      el.classList.toggle('stamp-armed', !!armed);
      drawStamps();
      if (armed) { bigScore(); toast(`"${t}" — 악보에서 넣을 곳을 누르세요`); }
    }
    // 고른 뒤 바로 찍을 수 있게 악보를 크게(크게 보기) + 폰은 도구 막대 접기
    function bigScore() { const z = $('.zoom-width', el); if (z && !z.classList.contains('on')) z.click(); setTimeout(() => el._tbToScore && el._tbToScore(), 80); }
    function makeBoxStamp(text, kind, p, col, origin = 'center', size = 0) {
      const ff = 'Pretendard Variable, Pretendard, sans-serif';
      const fs = size || fontSize() * (kind === 'box' ? 1.05 : 0.88);
      const txt = new fabric.Text(text, { fontSize: fs, fill: col, fontFamily: ff, fontWeight: kind === 'box' ? '850' : '750', originX: 'center', originY: 'center', left: 0, top: 0 });
      const padX = fs * 0.42, padY = fs * 0.2, r = kind === 'box' ? fs * 0.1 : fs * 0.62;
      const rect = new fabric.Rect({ width: txt.width + padX * 2, height: txt.height + padY * 2, originX: 'center', originY: 'center', left: 0, top: 0, rx: r, ry: r,
        fill: 'rgba(255,255,255,0.92)', stroke: col, strokeWidth: fs * (kind === 'box' ? 0.11 : 0.08), strokeDashArray: kind === 'drum' ? [fs * 0.22, fs * 0.14] : null });
      return new fabric.Group([rect, txt], { left: p.x, top: p.y, originX: origin === 'center' ? 'center' : 'left', originY: origin === 'center' ? 'center' : 'bottom' });
    }
    // AI가 악보를 보고 각 섹션 시작 자리에 섹션 네모(Intro·Verse 1·Chorus…)를 주석으로 넣기(지금 보는 쪽)
    async function aiSectionMarks(songForm, col = localStorage.getItem('sfColor') || '#e03131') {
      if ((await aiReady()) === false) { toast(AI_HINT, 'error'); return false; }
      const t = h('<div class="toast show sticky"><span class="spinner"></span> AI가 악보에서 섹션 자리를 찾는 중… (10~30초)</div>');
      $('#toastRoot').appendChild(t);
      try {
        const { blob } = await loadPageImage(song.pages[page]);
        const r = await api('sfmarks', { data: await blobToBase64(await pageJpeg(blob)), mime: 'image/jpeg', songForm, page, pages: song.pages.length }, { timeout: 120000 });
        t && t.remove && t.remove();
        if (!r.marks || !r.marks.length) { toast('이 쪽에서 섹션 자리를 찾지 못했어요. 섹션 표시는 기호 → 섹션에서 직접 넣을 수 있어요'); return false; }
        canvas.getObjects().filter(o => o.sfMark && !o._old).forEach(o => canvas.remove(o));   // 전에 AI로 넣은 표시는 바꿈
        // 크기: 악보의 가사 글자보다 조금 크게(오선 한 단 높이의 절반쯤) — 모르면 악보 폭에 맞춰
        const lyricPx = r.lyric ? r.lyric / 1000 * imgH : 0, staffPx = r.staff ? r.staff / 1000 * imgH : 0;
        let fs = lyricPx ? lyricPx * 1.15 : staffPx ? staffPx * 0.55 : imgW * 0.022;
        fs = Math.min(imgW * 0.032, Math.max(imgW * 0.014, fs));
        for (const m of r.marks) {
          const g = makeBoxStamp(m.label, 'box', { x: Math.max(0, m.x / 1000 * imgW), y: Math.max(fs * 1.5, m.y / 1000 * imgH - fs * 0.15) }, col, 'left', fs);
          g.sfMark = true; prepObj(g); canvas.add(g);
        }
        canvas.requestRenderAll(); pushHist && pushHist();
        toast(`섹션 표시 ${r.marks.length}개를 넣었어요. 자리가 어긋나면 선택·이동으로 옮기고, 저장을 눌러 주세요` + (song.pages.length > 1 && page < song.pages.length - 1 ? ' · 다음 쪽에서도 한 번 더 눌러 주세요' : ''), 'ok', 6000);
        return true;
      } catch (e) {
        t && t.remove && t.remove();
        toast(/알 수 없는 요청|unknown/i.test(e.message) ? '서버(Apps Script)가 예전 코드예요. GitHub의 Code.gs를 붙여 넣고 「배포 관리 → 수정 → 새 버전」으로 배포해 주세요' : '섹션 표시 실패: ' + e.message, 'error');
        return false;
      }
    }
    // 송폼 기호를 한 번 넣으면 선택·이동으로 바뀌고 방금 넣은 기호가 선택됨(더 필요하면 「복사」로)
    function selectNew(before) {   // 방금 넣은 주석을 선택하고 선택·이동 도구로(더 필요하면 「복사」)
      const added = canvas.getObjects().filter(o => !before.has(o)).pop();
      setTool('select');
      if (added) { canvas.setActiveObject(added); canvas.requestRenderAll(); }
    }
    function placeStamp(p) { const before = new Set(canvas.getObjects()); placeStampRaw(p); selectNew(before); }
    function placeStampRaw(p) {
      const kind = STAMP_KIND.get(armed);
      const ff = 'Pretendard Variable, Pretendard, sans-serif';
      if (kind === 'tsig') {                              // 박자표: 분자/분모를 위아래로(악보 박자표처럼 굵은 세리프)
        const fs = fontSize() * 1.1, ff = 'Georgia, "Times New Roman", serif';
        let g;
        if (armed === 'C' || armed === '¢') {
          const t = new fabric.Text(armed === 'C' ? 'C' : '¢', { fontSize: fs * 1.7, fontFamily: ff, fontWeight: '900', fill: color, originX: 'center', originY: 'center' });
          g = new fabric.Group([t], { left: p.x, top: p.y, originX: 'center', originY: 'center' });
        } else {
          const [a, b] = armed.split('/');
          const ta = new fabric.Text(a, { fontSize: fs, fontFamily: ff, fontWeight: '900', fill: color, originX: 'center', originY: 'bottom', left: 0, top: fs * 0.04 });
          const tb = new fabric.Text(b, { fontSize: fs, fontFamily: ff, fontWeight: '900', fill: color, originX: 'center', originY: 'top', left: 0, top: -fs * 0.04 });
          // 가운데 구분 막대(분수처럼)
          const bw = Math.max(ta.width, tb.width) * 1.25, bh = Math.max(2, fs * 0.09);
          ta.set('top', -bh * 0.9); tb.set('top', bh * 0.9);
          const bar = new fabric.Rect({ width: bw, height: bh, fill: color, originX: 'center', originY: 'center', left: 0, top: 0, rx: bh / 2, ry: bh / 2 });
          g = new fabric.Group([ta, bar, tb], { left: p.x, top: p.y, originX: 'center', originY: 'center' });
        }
        prepObj(g); canvas.add(g); canvas.requestRenderAll();
        pushRecent(armed); drawStamps(); return;
      }
      if (kind === 'drum') {                              // 드럼: 점선 둥근 표시(조금 작게)
        const g = makeBoxStamp(armed, 'drum', p, color, 'center', fontSize() * 0.78);
        prepObj(g); canvas.add(g); canvas.requestRenderAll();
        pushRecent(armed); drawStamps(); return;
      }
      if (kind === 'dyn') {                               // 셈여림: 악보처럼 기울인 굵은 세리프
        const t = new fabric.IText(armed, { fontSize: fontSize() * 1.05, fill: color, fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: '800', fontStyle: 'italic', originX: 'center', originY: 'center', left: p.x, top: p.y });
        prepObj(t); canvas.add(t); canvas.requestRenderAll();
        pushRecent(armed); drawStamps(); return;
      }
      if (kind === 'box' || kind === 'cue') {              // 네모(섹션) · 둥근(악기 In/Out) 표시
        const g = makeBoxStamp(armed, kind, p, color);
        prepObj(g); canvas.add(g); canvas.requestRenderAll();
        pushRecent(armed); drawStamps(); return;
      }
      if (kind === 'tone') {                              // 톤·음색: 기울인 글자
        const t = new fabric.IText(armed, { fontSize: fontSize() * 0.95, fill: color, fontFamily: ff, fontWeight: '700', fontStyle: 'italic', textBackgroundColor: 'rgba(255,255,255,0.85)', originX: 'center', originY: 'center', left: p.x, top: p.y });
        prepObj(t); canvas.add(t); canvas.requestRenderAll();
        pushRecent(armed); drawStamps(); return;
      }
      const section = SECTION_STAMPS.has(armed);
      const t = new fabric.IText(armed, {
        fontSize: fontSize(), fill: color, fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fontWeight: '800',
        textBackgroundColor: section ? 'rgba(255,255,255,0.88)' : '', originX: 'center', originY: 'center', left: p.x, top: p.y
      });
      prepObj(t); canvas.add(t); canvas.requestRenderAll();
      pushRecent(armed); drawStamps();
    }
    $('.stamps', el).addEventListener('pointerdown', e => { if (e.target.closest('[data-stamp]')) e.preventDefault(); }); // 글 쓰는 중 키보드가 닫히지 않게
    $('.stamps', el).addEventListener('click', e => {
      const b = e.target.closest('[data-stamp]');
      if (b) return useStamp(b.dataset.stamp);
      if (e.target.closest('.stamp-more')) openStampPanel(e.target.closest('.stamp-more'));
    });
    function stampPanelHtml(cls = '') {
      const sets = [['섹션 (네모 표시)', SECTION_BOX], STAMP_SETS[0], ['악기 In · Out', 'CUE'], ['🥁 드럼 (악기·주법)', DRUM_PARTS], ['🥁 드럼 (리듬·필인)', DRUM_GROOVES], ['셈여림 · 연주법', DYNAMICS], ['톤 · 음색', TONES], STAMP_SETS[1], STAMP_SETS[2], ['내 기호', customStamps()]];
      const cueHtml = `<div class="cue-grid"><span></span>${CUE_ACTS.map(a => `<span class="cue-h">${a}</span>`).join('')}${CUE_INST.map(([e, k]) => `<span class="cue-name">${k}<small>${e}</small></span>${CUE_ACTS.map(a => `<button class="stamp cue" data-stamp="${e} ${a}">${a}</button>`).join('')}`).join('')}</div><div class="sp-list" style="margin-top:6px">${CUE_ALL.map(t => `<button class="stamp cue" data-stamp="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
      return `<div class="stamp-panel ${cls}">${sets.map(([name, list]) => `<div class="sp-group"><div class="sp-title">${name}</div>${list === 'CUE' ? cueHtml : `<div class="sp-list">${list.map(t => `<button class="stamp ${STAMP_KIND.get(t) || ''}" data-stamp="${esc(t)}">${esc(t)}</button>`).join('')}`}${name === '내 기호' ? '<button class="stamp add" data-add="1">+ 직접 추가</button>' + (list.length ? '<button class="stamp del" data-del="1">지우기</button>' : '') : ''}${list === 'CUE' ? '' : '</div>'}</div>`).join('')}</div>`;
    }
    async function stampPanelExtra(b) {   // 「직접 추가」·「지우기」
      if (b.dataset.add) {
        const t = (await promptDialog('자주 쓰는 글자나 기호 (예: 2절은 여자만, 간주 4마디)', '', { title: '내 기호 추가' }) || '').trim();
        if (t) { localStorage.setItem('customStamps', JSON.stringify([...new Set([...customStamps(), t])])); armed = ''; useStamp(t); }
        return true;
      }
      if (b.dataset.del) { if (await confirmDialog('내가 추가한 기호를 모두 지울까요?', { ok: '지우기', danger: true })) localStorage.removeItem('customStamps'); return true; }
      return false;
    }
    // 송폼 기호 고르기: 박자 넣기처럼 떠 있는 창 → 고르면 닫히고, 악보에서 넣을 자리를 누름
    function pickStamp() {
      const rec = recentStamps();
      const body = h(`<div>${rec.length ? `<div class="sp-group"><div class="sp-title">최근</div><div class="sp-list">${rec.map(t => `<button class="stamp ${STAMP_KIND.get(t) || ''}" data-stamp="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>` : ''}${stampPanelHtml('inmodal')}<p class="muted small" style="margin:10px 0 0">고르면 창이 닫혀요. 악보에서 넣을 자리를 누르세요.</p></div>`);
      const m = modal({ title: '송폼 기호 넣기', body, className: 'ts-modal pick-modal', actions: [{ label: '닫기', cls: 'ghost' }] });
      body.addEventListener('click', async ev => {
        const b = ev.target.closest('button'); if (!b) return;
        m.close();
        if (await stampPanelExtra(b)) return;
        if (!b.dataset.stamp) return;
        armed = ''; useStamp(b.dataset.stamp);
      });
    }
    function openStampPanel(anchor) {
      const m = h(stampPanelHtml());
      el.appendChild(m);
      const r = anchor.getBoundingClientRect();
      const left = Math.min(r.left, innerWidth - 400), top = Math.min(r.bottom + 6, innerHeight - m.offsetHeight - 10);
      m.style.left = Math.max(8, left) + 'px'; m.style.top = Math.max(8, top) + 'px';
      const off = ev => { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off, true); } };
      setTimeout(() => document.addEventListener('pointerdown', off, true));
      m.addEventListener('click', async ev => {
        const b = ev.target.closest('button'); if (!b) return;
        m.remove(); document.removeEventListener('pointerdown', off, true);
        if (await stampPanelExtra(b)) return;
        useStamp(b.dataset.stamp);
      });
    }
    drawStamps();

    // ---- 코드 넣기 ----
    let armedChord = '', sevenths = localStorage.getItem('chord7') === '1';
    const recentChords = () => JSON.parse(localStorage.getItem('recentChords') || '[]').slice(0, 8);
    function drawChords() {
      const dia = diatonic(song.key, song.mode, sevenths);
      $('.chords .ck', el).textContent = song.key ? `키 ${pretty(song.key)}${song.mode === 'minor' ? 'm' : ''}` : '';
      $('.chord-row.diat', el).innerHTML = dia.length ? dia.map(c => `<button class="chordb ${armedChord === c ? 'on' : ''}" data-chord="${esc(c)}">${esc(pretty(c))}</button>`).join('')
        : '<span class="muted small">곡 정보에서 키를 정하면 키에 맞는 코드가 나와요</span>';
      const rc = recentChords().filter(c => !dia.includes(c));
      $('.chord-row.recent', el).innerHTML = rc.map(c => `<button class="chordb recent ${armedChord === c ? 'on' : ''}" data-chord="${esc(c)}">${esc(pretty(c))}</button>`).join('');
      $('.seven-toggle', el).classList.toggle('on', sevenths);
    }
    function armChord(c) {
      armedChord = armedChord === c && tool === 'chord' ? '' : c;
      if (tool !== 'chord') setTool('chord');
      el.classList.toggle('stamp-armed', !!armedChord);
      drawChords();
      if (armedChord) { bigScore(); toast(`${pretty(c)} — 악보에서 넣을 곳을 누르세요`); }
    }
    function placeChord(p) {
      const fs = fontSize() * 1.05;
      const t = new fabric.IText(pretty(armedChord), {
        fontSize: fs, fill: color, fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fontWeight: '800',
        stroke: '#ffffff', strokeWidth: fs * 0.14, paintFirst: 'stroke', originX: 'center', originY: 'center', left: p.x, top: p.y
      });
      prepObj(t); canvas.add(t); canvas.requestRenderAll();
      localStorage.setItem('recentChords', JSON.stringify([armedChord, ...recentChords().filter(x => x !== armedChord)].slice(0, 8)));
      drawChords();
    }
    $('.chords', el).addEventListener('click', e => {
      const b = e.target.closest('[data-chord]');
      if (b) return armChord(b.dataset.chord);
      if (e.target.closest('.seven-toggle')) { sevenths = !sevenths; localStorage.setItem('chord7', sevenths ? '1' : '0'); drawChords(); return; }
      if (e.target.closest('.chord-more')) openChordBuilder(e.target.closest('.chord-more'), { key: song.key, onPick: c => { armedChord = ''; armChord(c); } });
    });
    drawChords();
    // 코드 고르기: 떠 있는 창 → 고르면 닫히고, 악보에서 넣을 자리를 누름
    function pickChord() {
      const paint = body => {
        const dia = diatonic(song.key, song.mode, sevenths), rc = recentChords().filter(c => !dia.includes(c));
        body.innerHTML = `<div class="sp-group"><div class="sp-title">${song.key ? `키 ${esc(pretty(song.key))}${song.mode === 'minor' ? 'm' : ''} 코드` : '코드'} <button type="button" class="seven-toggle chip ${sevenths ? 'on' : ''}">7th</button></div>
          <div class="sp-list chord-pick">${dia.length ? dia.map(c => `<button class="chordb" data-chord="${esc(c)}">${esc(pretty(c))}</button>`).join('') : '<span class="muted small">곡 정보에서 키를 정하면 키에 맞는 코드가 나와요</span>'}</div></div>
          ${rc.length ? `<div class="sp-group"><div class="sp-title">최근</div><div class="sp-list chord-pick">${rc.map(c => `<button class="chordb recent" data-chord="${esc(c)}">${esc(pretty(c))}</button>`).join('')}</div></div>` : ''}
          <button type="button" class="btn ghost chord-more-pick" style="width:100%;margin-top:8px"><i data-lucide="plus"></i>다른 코드 (텐션·재즈·분수 코드)</button>
          <p class="muted small" style="margin:10px 0 0">고르면 창이 닫혀요. 악보에서 넣을 자리를 누르세요.</p>`;
        icons();
      };
      const body = h('<div></div>'); paint(body);
      const m = modal({ title: '코드 넣기', body, className: 'ts-modal pick-modal', actions: [{ label: '닫기', cls: 'ghost' }] });
      body.addEventListener('click', ev => {
        if (ev.target.closest('.seven-toggle')) { sevenths = !sevenths; localStorage.setItem('chord7', sevenths ? '1' : '0'); paint(body); drawChords(); return; }
        if (ev.target.closest('.chord-more-pick')) { m.close(); openChordBuilder($('.tool[data-tool="chord"]', el) || stage, { key: song.key, onPick: c => { armedChord = ''; armChord(c); } }); return; }
        const b = ev.target.closest('[data-chord]'); if (!b) return;
        m.close(); armedChord = ''; armChord(b.dataset.chord);
      });
    }

    // ---- 송폼 ----
    // 송폼은 악보 그림 위(또는 아래)에 따로 둔 여백 칸에 — 악보 제목을 가리지 않게
    function placeSongForm(o, pos) {
      o.set({ width: imgW * 0.92, left: imgW * 0.04 });
      o.initDimensions && o.initDimensions();
      const margin = imgH * 0.01;
      o.set('top', pos === 'bottom' ? imgH + margin : -(o.height * (o.scaleY || 1) + margin));
      o.sfPos = pos;
      o.setCoords();
      if (song.mixOf && page === 0 && !o._temp) setTimeout(placeMixHead, 0);   // 믹스 곡: 송폼 아래·악보 위에 곡 제목 줄
    }
    el.querySelectorAll('.sf-ai-run').forEach(b => b.onclick = async () => {
      if (b.disabled) return;
      b.disabled = true;
      try { const s2 = await getSong(song.id); await aiSectionMarks(songFormOf(s2) || songFormOf(song)); } finally { b.disabled = false; }
    });
    $('.songform-btn', el).onclick = async () => {
      const existing = canvas.getObjects().find(o => o.sf);
      const fresh = await getSong(song.id);
      const cur = existing ? existing.text : songFormOf(fresh);
      let pos = existing ? (existing.sfPos || (existing.top > imgH / 2 ? 'bottom' : 'top')) : (localStorage.getItem('sfPos') || 'top');
      let sfColor = existing ? (existing.sfColorSet ? existing.fill : SF_DEFAULT) : (localStorage.getItem('sfColor4') || SF_DEFAULT);
      const body = h(`<div class="sf-dialog">
        <p class="muted small" style="margin:0 0 8px">곡의 진행 순서를 적으면 악보 위나 아래에 글자로 들어가요. 넣은 뒤에도 <b>선택·이동</b> 도구로 옮기거나 크기를 바꿀 수 있어요.</p>
        <textarea class="input sf-text" rows="2" placeholder="예) Intro - V1 - C - V2 - C - B - C ×2 - Outro">${esc(cur)}</textarea>
        <div class="row-between" style="margin-top:6px"><small class="muted sf-vmsg">${fresh && fresh.youtube ? '' : '곡 정보에 레퍼런스 영상 링크가 있으면 영상에서 가져올 수 있어요'}</small>
          <button type="button" class="btn ghost sm sf-video" ${fresh && fresh.youtube ? '' : 'disabled'}><i data-lucide="clapperboard"></i>영상에서 송폼 가져오기</button></div>
        <div class="sf-builder-slot" style="margin:8px 0 12px"></div>
        <div class="field"><span>위치</span><div class="seg sf-pos"><button type="button" data-v="top">악보 위(상단)</button><button type="button" data-v="bottom">악보 아래(하단)</button></div></div>
        <div class="field" style="margin-top:10px"><span>글자 색</span><div class="chips sf-color">${['#3b3790', '#1c64f2', '#e03131', '#2b8a3e', '#1d1b4f'].map(c => `<button type="button" class="swatch" data-c="${c}" style="--c:${c}"></button>`).join('')}</div></div>
        <div class="field" style="margin-top:10px"><span>글자 크기</span><select class="input sf-size">${FONT_SIZES.map((v, i) => `<option value="${i}">${['아주 작게', '작게', '보통', '크게', '아주 크게', '제목'][i]}</option>`).join('')}</select></div>
        <input type="checkbox" class="sf-save" checked hidden>
        <div class="sf-ai-box">
          <label class="mini"><input type="checkbox" class="sf-ai" ${localStorage.getItem('sfAi') === '0' ? '' : 'checked'}> <b>✨ 악보에도 섹션 표시 넣기 (AI)</b></label>
          <p class="muted small">AI가 악보를 보고 Intro · Verse 1 · Chorus · Bridge 가 시작하는 자리에 <b>섹션 네모</b>를 주석으로 넣어요(지금 보는 쪽). 넣은 뒤 옮기거나 지울 수 있어요.</p>
        </div>
      </div>`);
      const ta = $('.sf-text', body);
      $('.sf-builder-slot', body).append(sfBuilder(ta));
      $('.sf-size', body).value = existing ? (() => { const real = existing.fontSize * (existing.scaleY || 1) / unit(); let b = 0; FONT_SIZES.forEach((v, i) => { if (Math.abs(v - real) < Math.abs(FONT_SIZES[b] - real)) b = i; }); return b; })() : 3;
      const paint = () => { $$('.sf-pos button', body).forEach(b => b.classList.toggle('on', b.dataset.v === pos)); $$('.sf-color .swatch', body).forEach(b => b.classList.toggle('on', b.dataset.c === sfColor)); };
      body.addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.classList.contains('sf-video')) {
          const msg = $('.sf-vmsg', body);
          if ((await aiReady()) === false) { msg.textContent = '영상에서 가져오려면 AI 키가 필요해요(설정 → AI 인식)'; return; }
          b.disabled = true; msg.innerHTML = '<span class="spinner"></span> 레퍼런스 영상을 듣는 중… (1분쯤)';
          try {
            const f = await videoSongForm(fresh.youtube, { title: song.title, lyrics: fresh.lyrics || '', hint: ta.value });
            if (f) { ta.value = f; msg.textContent = '🎬 영상에서 가져왔어요 — 확인하고 「넣기」를 눌러 주세요'; }
            else msg.textContent = '영상에서 송폼을 확실히 알아내지 못했어요';
          } catch (err) { msg.textContent = String(err.message || err).slice(0, 120); }
          b.disabled = false; return;
        }
        if (b.dataset.part) {
          if (b.dataset.part === 'back') ta.value = ta.value.replace(/\s*-?\s*[^\s-]+\s*$/, '');
          else if (b.dataset.part === '×2') ta.value = ta.value.replace(/\s*$/, '') + ' ×2';
          else ta.value = (ta.value.trim() ? ta.value.trim() + ' - ' : '') + b.dataset.part;
          ta.focus();
        } else if (b.closest('.sf-pos')) pos = b.dataset.v;
        else if (b.dataset.c) sfColor = b.dataset.c;
        paint();
      });
      paint();
      const actions = [];
      // 송폼 빼기: 악보에서 지우고 곡 정보의 송폼도 비워야, 쪽을 옮기거나 다시 열어도 되살아나지 않아요
      const removeSf = async () => {
        canvas.getObjects().filter(o => o.sf).forEach(o => canvas.remove(o)); canvas.requestRenderAll(); pushHist(); markDirty();
        const s2 = await getSong(song.id);
        if (s2 && s2.songForm) { s2.songForm = ''; await saveSong(s2); }
        song.songForm = ''; placeMixHead();
        toast('송폼을 뺐어요(곡 정보의 송폼도 비웠어요). 저장을 눌러 주세요', 'ok');
      };
      if (existing || songFormOf(fresh)) actions.push({ label: '송폼 빼기', cls: 'danger ghost left', onClick: removeSf });
      actions.push({ label: '취소', cls: 'ghost' });
      actions.push({ label: existing ? '바꾸기' : '넣기', cls: 'primary', icon: 'check', onClick: async () => {
        const text = ta.value.trim();
        if (!text) { if (existing || (fresh && fresh.songForm)) { await removeSf(); return; } toast('송폼을 입력해 주세요', 'error'); return false; }   // 글자를 다 지우고 누르면 = 송폼 빼기
        localStorage.setItem('sfPos', pos);
        const fs = unit() * FONT_SIZES[+$('.sf-size', body).value];
        let o = existing;
        if (!o) {
          o = new fabric.Textbox(text, { fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fontWeight: '900', textAlign: 'center', backgroundColor: 'rgba(255,255,255,0.9)', erasable: false });
          o.sf = true;
        }
        o.set({ text, fontSize: fs, fill: sfColor, fontWeight: '900', scaleX: 1, scaleY: 1 }); o.sfColorSet = sfColor !== SF_DEFAULT;
        placeSongForm(o, pos); setTimeout(placeMixHead, 0);
        if (!existing) { prepObj(o); canvas.add(o); } else { canvas.requestRenderAll(); pushHist(); }
        canvas.sendToBack(o);   // 송폼은 맨 아래 레이어(위에 적은 주석이 가려지지 않게)
        canvas.requestRenderAll();
        if ($('.sf-save', body).checked) {
          const s2 = await getSong(song.id);
          if (s2 && (s2.songForm !== text || s2.songFormPos !== pos)) { s2.songForm = text; s2.songFormPos = pos; await saveSong(s2); song.songForm = text; song.songFormPos = pos; }
        }
        localStorage.setItem('sfAi', $('.sf-ai', body).checked ? '1' : '0'); localStorage.setItem('sfColor4', sfColor);
        if ($('.sf-ai', body).checked) aiSectionMarks(text, sfColor);
        else toast('송폼을 넣었어요. 저장을 눌러 주세요', 'ok');
      } });
      const dlg = modal({ title: '송폼 넣기', body, actions });
      icons();
      setTimeout(() => ta.focus(), 50);
    };
    $(`[data-w="${wLevel}"]`, el).classList.add('on');

    // ---- 5선지 넣기(1마디 / 4마디) ----
    // 오선지 도형 만들기(위치 없이). 마디 늘이기·줄이기에서도 다시 씀
    function makeStaffParts(bars, lines, drum, { gap, W, sw, color }, tab = 0, barWs = null) {
      const bx = b => { if (!barWs || barWs.length !== bars) return (W / bars) * b; let f = 0; for (let i = 0; i < b; i++) f += barWs[i]; return W * f; };   // 마디선 자리(마디마다 폭이 다를 수 있음)
      const st = { stroke: color, strokeWidth: sw, strokeLineCap: 'butt', selectable: false };
      const parts = [];
      if (tab) {                                          // 기타(6줄)·베이스(4줄) TAB
        const n = tab, hgt = (n - 1) * gap;
        for (let i = 0; i < n; i++) parts.push(new fabric.Line([0, i * gap, W, i * gap], st));
        for (let b = 0; b <= bars; b++) { const x = bx(b); parts.push(new fabric.Line([x, 0, x, hgt], { ...st, strokeWidth: sw * (b === bars ? 1.8 : 1.2) })); }
        const fs = Math.min(gap * 1.25, hgt / 3.1);
        ['T', 'A', 'B'].forEach((ch, i) => parts.push(new fabric.Text(ch, { left: gap * 0.9, top: hgt / 2 + (i - 1) * fs * 0.98, originX: 'center', originY: 'center', fontSize: fs, fontWeight: '900', fontFamily: 'Georgia, "Times New Roman", serif', fill: color, selectable: false })));
        return parts;
      }
      if (lines === 1) {                                  // 드럼·리듬 1줄 악보
        parts.push(new fabric.Line([0, 0, W, 0], st));
        const cl = { width: gap * 0.28, height: gap * 1.6, fill: color, top: -gap * 0.8, selectable: false };
        parts.push(new fabric.Rect({ ...cl, left: gap * 0.45 }), new fabric.Rect({ ...cl, left: gap * 0.95 }));
        for (let b = 0; b <= bars; b++) { const x = bx(b); parts.push(new fabric.Line([x, -gap, x, gap], { ...st, strokeWidth: sw * (b === bars ? 1.8 : 1.2) })); }
      } else {
        for (let i = 0; i < 5; i++) parts.push(new fabric.Line([0, i * gap, W, i * gap], st));
        for (let b = 0; b <= bars; b++) { const x = bx(b); parts.push(new fabric.Line([x, 0, x, gap * 4], { ...st, strokeWidth: sw * (b === bars ? 1.8 : 1.2) })); }
        if (drum) {                                       // 드럼 음자리표(굵은 세로 막대 두 개)
          const cl = { width: gap * 0.3, height: gap * 2, fill: color, top: gap, selectable: false };
          parts.push(new fabric.Rect({ ...cl, left: gap * 0.5 }), new fabric.Rect({ ...cl, left: gap * 1.05 }));
        }
      }
      return parts;
    }
    function insertStaff(bars, lines = 5, drum = false, tab = 0, at = null, wUnits = 0, barWs = null) {
      if (!visible) { toast('주석이 숨겨져 있어요. 눈 버튼을 눌러 다시 보이게 하세요'); return; }
      const gap = unit() * (tab ? 12 : 15);            // 줄 간격(악보 오선 크기와 비슷하게)
      const W = wUnits ? unit() * wUnits : bars === 1 ? unit() * 260 : unit() * 820;
      const sw = Math.max(1, unit() * 1.1 * wLevel);
      if (tab) lines = tab;
      const parts = makeStaffParts(bars, lines, drum, { gap, W, sw, color }, tab, barWs);
      const inv = fabric.util.invertTransform(canvas.viewportTransform);
      const c = at ? { x: Math.max(W / 2, Math.min(imgW - W / 2, at.x)), y: at.y } : fabric.util.transformPoint(new fabric.Point(canvas.getWidth() / 2, canvas.getHeight() * (drum ? 0.3 : 0.5)), inv);
      const g = new fabric.Group(parts, { left: c.x, top: c.y, originX: 'center', originY: 'center', staff: bars, staffLines: lines, staffDrum: drum || undefined, staffTab: tab || undefined, sGap: gap, sW: W, sSw: sw, sColor: color, sBarWs: barWs || undefined, objectCaching: false });
      prepObj(g); canvas.add(g); el._lastStaff = () => { const r = g.getBoundingRect(); const cr = canvas.upperCanvasEl.getBoundingClientRect(); return { x: cr.x + r.left, y: cr.y + r.top, w: r.width, h: r.height }; };
      setTool('select'); canvas.setActiveObject(g); canvas.requestRenderAll();
      toast(tab ? `${tab === 6 ? '일렉(기타)' : '베이스'} TAB ${bars}마디를 넣었어요(마디 −/+로 조절). 숫자를 고르고 줄 위로 끌어다 놓으세요` : drum ? `드럼 악보 ${bars}마디를 넣었어요. 파트와 리듬을 고른 뒤 악보를 누르세요` : `5선지 ${bars}마디를 넣었어요. 끌어서 옮기고 모서리로 크기를 바꾼 뒤, 펜으로 음표를 그려 보세요`);
      return g;
    }
    // 마디·드럼·일렉·베이스 악보: 버튼을 고른 뒤 넣을 자리를 누르면 그 자리에 만들어짐
    let staffArm = null;
    function armStaff(spec) {
      if (!visible) { toast('주석이 숨겨져 있어요. 눈 버튼을 눌러 다시 보이게 하세요'); return; }
      staffArm = spec; el.classList.add('staff-arming');
      setTimeout(() => el._tbToScore && el._tbToScore(), 60);   // 폰: 도구 막대를 접어 악보를 크게
      if (tool !== 'select') setTool('select');
      canvas.discardActiveObject(); canvas.requestRenderAll();
      const name = spec.tab ? (spec.tab === 6 ? '일렉 TAB' : '베이스 TAB') : spec.drum ? '드럼 악보' : '5선지';
      toast(`${name} — 악보에서 넣을 자리를 누르거나 끌어다 놓으세요`);
    }
    let staffDrop = null;   // 넣은 악보를 손을 뗄 때까지 끌고 다님
    canvas.on('mouse:move', opt => {
      if (!staffDrop) return;
      const p = canvas.getPointer(opt.e), g = staffDrop.g, w = g.getScaledWidth();
      g.setPositionByOrigin(new fabric.Point(Math.max(w / 2, Math.min(imgW - w / 2, p.x)), p.y), 'center', 'center');
      g.setCoords(); canvas.requestRenderAll();
    });
    canvas.on('mouse:up', () => {
      if (!staffDrop) return;
      const { g, after } = staffDrop; staffDrop = null; canvas.selection = tool === 'select';
      addKeySig(g);
      canvas.setActiveObject(g); canvas.requestRenderAll(); pushHist();
      if (after) after(g);
    });
    el._cancelStaffArm = () => { staffArm = null; el.classList.remove('staff-arming'); };
    function placeArmedStaff(p) {
      const a = staffArm; staffArm = null; el.classList.remove('staff-arming');
      const g = insertStaff(a.bars, a.tab || a.lines || 5, !!a.drum, a.tab || 0, p, a.w || 0, a.barWs || null);
      if (g && a.after) a.after(g);
      return g;
    }
    // 악보 전체가 보이게(한 장 보기) — 넣을 자리를 고르기 쉽게
    // 악보를 크게(크게 보기 = 폭 맞춤) + 폰은 도구 막대를 접어 바로 입력할 수 있게
    const fitWhole = () => { const z = $('.zoom-width', el); if (z) z.click(); setTimeout(() => el._tbToScore && el._tbToScore(), 80); };
    $('.staff5-btn', el).onclick = () => {   // 오선지: 마디 수 고르기 + 음표 창
      fitWhole(); drumPop.hidden = true; tabPop.hidden = true; notePop.hidden = false; icons();
      if (!armedNote) armedNote = 'q';
      paintNotes && paintNotes();
      toast('「＋ 마디 넣기」를 누르고 악보에 끌어다 놓으세요. 마디 수는 넣은 뒤 마디 −/+로 바꿔요');
    };
    // ---- 오선지 마디 늘이기·줄이기 (선택한 오선지 위에 작은 막대) ----
    const barBar = h(`<div class="bar-bar" hidden><button class="bb-minus" title="마지막 마디 빼기">마디 −</button><b class="bb-n"></b><button class="bb-plus" title="오른쪽에 마디 하나 더하기">마디 +</button></div>`);
    stage.append(barBar);
    const staffSel = () => { const o = canvas.getActiveObject(); return o && o.staff && o.type === 'group' && !o.angle && tool === 'select' && visible ? o : null; };
    function staffInfo(o) {                             // 예전에 넣은 오선지는 모양에서 크기 알아내기
      const ln = o._objects[0], sw = o.sSw || ln.strokeWidth || 1;
      const lines = o.staffLines || 5, W = o.sW || (ln.x2 - ln.x1) || (o.width - sw);
      const gap = o.sGap || (lines === 1 ? (o.height - sw) / 2 : (o.height - sw) / (lines - 1));
      return { gap, W, sw, color: o.sColor || ln.stroke || color, lines };
    }
    function resizeStaff(o, delta) {
      const n = (o.staff || 1) + delta; if (n < 1 || n > 16) return o;
      const inf = staffInfo(o), barW = inf.W / o.staff, W = barW * n;
      const r = o.getBoundingRect(true, true);
      const bw = delta === 0 ? o.sBarWs : null;   // 마디 수가 바뀌면 다시 같은 폭으로
      const g = new fabric.Group(makeStaffParts(n, inf.lines, !!o.staffDrum, { ...inf, W }, o.staffTab || 0, bw), { objectCaching: false });
      g.set({ originX: 'left', originY: 'top', left: r.left, top: r.top, scaleX: o.scaleX, scaleY: o.scaleY,
        staff: n, staffLines: inf.lines, staffDrum: o.staffDrum, staffTab: o.staffTab, sGap: inf.gap, sW: W, sSw: inf.sw, sColor: inf.color, sBarWs: bw || undefined, sMeter: o.sMeter, sInst: o.sInst, sSys: o.sSys, sClef: o.sClef, sKey: o.sKey });
      g.setCoords(); prepObj(g);
      const idx = canvas.getObjects().indexOf(o);
      restoring = true; canvas.remove(o); canvas.insertAt(g, idx); restoring = false;
      canvas.setActiveObject(g); canvas.requestRenderAll(); pushHist();
      return g;
    }
    // 조표: 곡 키에 맞는 ♯·♭을 오선지 앞쪽에 그림(악보와 함께 움직이는 별도 주석)
    const SHARP_K = [0, 3, -1, 2, 5, 1, 4], FLAT_K = [4, 1, 5, 2, 6, 3, 7];   // 높은음자리표 기준 자리(맨 윗줄 0, 반 칸 1)
    function addKeySig(o) {
      if (!o || !o.staff || o.staffDrum || o.staffTab || o.staffLines === 1) return;
      staffMembers(o).filter(m => m.keySig).forEach(m => canvas.remove(m));
      const acc = keyAccidentals(o.sKey || song.key, song.mode), n = Object.keys(acc).length;
      if (!n) { canvas.requestRenderAll(); return; }
      const sharp = Object.values(acc)[0] > 0, ks = (sharp ? SHARP_K : FLAT_K).slice(0, n).map(k => o.sClef === 'bass' ? k + 2 : k);
      const r = o.getBoundingRect(true, true), st = staffAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      if (!st) return;
      const g = st.gap, col = o.sColor || color, x0 = r.left + g * (o.sClef ? 3.3 : 2.6);
      const objs = [];
      ks.forEach((k, i) => buildNote(sharp ? 'sharp' : 'flat', g, { color: col }).forEach(ob => { ob.set({ left: ob.left + x0 + i * g * 1.05, top: ob.top + st.top + k * g / 2 }); objs.push(ob); }));
      const grp = new fabric.Group(objs, { objectCaching: false, keySig: true });
      prepObj(grp); canvas.add(grp); canvas.requestRenderAll();
    }
    $('.bb-plus', barBar).onclick = () => { const o = staffSel(); if (o) resizeStaff(o, 1); };
    $('.bb-minus', barBar).onclick = () => { const o = staffSel(); if (o) resizeStaff(o, -1); };
    canvas.on('after:render', () => {
      const o = staffSel();
      if (!o) { barBar.hidden = true; return; }
      const r = o.getBoundingRect(), cr = canvas.upperCanvasEl.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      barBar.hidden = false; $('.bb-n', barBar).textContent = `${o.staff}마디`;
      barBar.style.left = Math.max(4, r.left + cr.x - sr.x) + 'px';
      // 선택 메뉴(삭제·복사…)는 위에 뜨므로 마디 −/+는 악보 아래에(자리가 없으면 위로)
      const below = r.top + r.height + cr.y - sr.y + 10;
      barBar.style.top = (below + 40 < stage.clientHeight ? below : Math.max(4, r.top + cr.y - sr.y - 44)) + 'px';
    });

    // ---- 음표 넣기 ----
    let armedNote = '';
    const notePop = h(`<div class="note-pop" hidden role="dialog" aria-label="음표 넣기">
      <div class="np-head"><b>♪ 5선 · 음표</b><span class="np-key"></span><button class="dp-staff np-staff" data-bars="1" title="오선지 넣기 — 넣은 뒤 마디 −/+로 마디 수 조절">＋ 마디 넣기</button><span class="muted small np-hint">고른 뒤 악보를 누르세요 · 오선지 안에서는 줄·칸에 맞춰져요</span><button class="icon-btn sm np-close" title="음표 판 닫기"><i data-lucide="x"></i></button></div>
      <div class="np-body">${NOTE_GROUPS.map(([gname, list]) => `<div class="np-row"><span class="np-label">${gname}</span><div class="np-btns">${list.map(t => `<button class="np-b ${FIGS[t] ? 'has-figs' : ''}" data-note="${t}" ${FIGS[t] ? 'data-fig="1"' : ''} title="${FIGS[t] ? FIGS[t][0] + ' — 한 번 더 누르면 다른 리듬 조합 고르기' : (NOTE_TYPES.find(x => x[0] === t) || [, t])[1]}">${noteIconSVG(t)}</button>`).join('')}</div></div>`).join('')}</div>
    </div>`);
    const figPop = h(`<div class="fig-pop" hidden><div class="fig-head"><b>리듬 조합 고르기</b><span class="muted small">한 박 안의 8분·16분 묶음</span></div><div class="fig-grid">${FIG_ORDER.map(f => `<button class="fig-b" data-f="${f}" title="${FIGS[f][0]}">${noteIconSVG(f)}<span>${FIGS[f][0]}</span></button>`).join('')}</div></div>`);
    notePop.append(figPop);
    let figBtn = null;
    figPop.addEventListener('click', e => {
      const b = e.target.closest('.fig-b'); if (!b) return;
      e.stopPropagation();
      const f = b.dataset.f;
      if (figBtn) { figBtn.dataset.note = f; figBtn.innerHTML = noteIconSVG(f); figBtn.title = FIGS[f][0] + ' — 한 번 더 누르면 다른 리듬 조합 고르기'; }
      armedNote = f; figPop.hidden = true; figBtn = null;
      if (tool !== 'note') setTool('note');
      paintNotes(); toast(`${FIGS[f][0]} — 악보를 누르면 들어가요`);
    });
    el.append(notePop);
    // 조성: 곡에 키가 없으면 고르는 칸, 있으면 「조 G」 표시(누르면 바꾸기) — 소리·연주 듣기의 ♯·♭에 쓰임
    let keyEditing = false;
    function paintKey() {
      const box = $('.np-key', notePop); if (!box) return;
      if (!song.key || keyEditing) {
        const opts = KEYS.flatMap(k => [[k, ''], [k, 'minor']]);
        box.innerHTML = `<label class="np-keysel">조성 <select class="input sm"><option value="">${song.key ? '' : '고르기'}</option>${opts.map(([k, m]) => `<option value="${k}|${m}" ${song.key === k && (song.mode || '') === m ? 'selected' : ''}>${esc(keyName(k, m))}</option>`).join('')}</select></label>`;
        $('select', box).onchange = async e => {
          const [k, m] = e.target.value.split('|'); if (!k) return;
          keyEditing = false;
          const fresh = (await getSong(song.id)) || song; fresh.key = k; fresh.mode = m || ''; await saveSong(fresh);
          song.key = k; song.mode = m || '';
          const badge = $('.ed-title .badge.key', el); if (badge) badge.textContent = keyName(k, m);
          window.dispatchEvent(new CustomEvent('sela-song-updated', { detail: { id: song.id } }));
          toast(`조성을 ${keyName(k, m)}(으)로 정했어요 — 음표 소리에 조표(♯·♭)가 붙어요`);
          canvas.getObjects().filter(o => o.staff && !o.staffDrum && !o.staffTab && o.staffLines !== 1).forEach(addKeySig);   // 넣어 둔 오선지 조표도 바꿈
          paintKey(); drawChords && drawChords();
        };
      } else {
        box.innerHTML = `<button type="button" class="np-keychip" title="조성 바꾸기">조 ${esc(keyName(song.key, song.mode))}</button>`;
        $('button', box).onclick = () => { keyEditing = true; paintKey(); };
      }
    }
    paintKey();
    const paintNotes = () => $$('.np-b', notePop).forEach(b => b.classList.toggle('on', b.dataset.note === armedNote && tool === 'note'));
    $('.note-btn', el).onclick = () => {
      if (!notePop.hidden) { notePop.hidden = true; if (tool === 'note') setTool('select'); return; }
      fitWhole(); notePop.hidden = false; drumPop.hidden = true; tabPop.hidden = true; icons();
      if (!armedNote) armedNote = 'q';
      setTool('note'); paintNotes();
    };
    $('.np-close', notePop).onclick = () => { notePop.hidden = true; if (tool === 'note') setTool('select'); };
    notePop.addEventListener('click', e => {
      const st = e.target.closest('.np-staff');
      if (st) { armStaff({ bars: +st.dataset.bars, lines: 5, after: () => { canvas.discardActiveObject(); notePop.hidden = false; } }); return; }
      const b = e.target.closest('.np-b'); if (!b) return;
      if (b.dataset.fig && armedNote === b.dataset.note && tool === 'note') {   // 묶음 음표를 한 번 더 누르면 리듬 조합 판
        figBtn = b; figPop.hidden = !figPop.hidden;
        $$('.fig-b', figPop).forEach(x => x.classList.toggle('on', x.dataset.f === armedNote));
        return;
      }
      figPop.hidden = true;
      armedNote = b.dataset.note; if (tool !== 'note') setTool('note'); notePop.hidden = false; paintNotes();
    });
    // 음표 묶음 만들기: 다시 그릴 수 있게 만든 방법을 함께 기억 (머리 자리 = 그린 좌표 (0,0))
    function noteGroup(objs, t, { g, down, head }, x, y) {
      const grp = new fabric.Group(objs, { objectCaching: false, note: t });
      const cx = grp.left + grp.width / 2, cy = grp.top + grp.height / 2;
      grp.set({ left: grp.left + x, top: grp.top + y, nG: g, nDown: !!down, nHead: head || 'n', nColor: color, nLx: -cx, nLy: -cy });
      grp.setCoords();
      return grp;
    }
    // ---- 묶음 음표 안 음 높이를 끌어서 바꾸기 ----
    const figH = h('<div class="fig-handles" hidden></div>');
    stage.append(figH);
    const figOf = o => o && o.note && FIGS[o.note] && o.nG && !o.angle && o.type === 'group' ? o : null;
    function updFigHandles() {
      const o = figOf(canvas.getActiveObject());
      if (!o || tool !== 'select' || !visible) { if (!figH.hidden) { figH.hidden = true; figH.innerHTML = ''; } return; }
      const lay = figLayout(o.note).filter(n => !n.rest), ys = o.nYs || [];
      if (figH.children.length !== lay.length || figH.dataset.for !== String(o.__uid || (o.__uid = Math.random()))) {
        figH.innerHTML = lay.map(n => `<span class="fh" data-i="${n.i}" title="위아래로 끌어 이 음의 높이를 바꿔요"></span>`).join('');
        figH.dataset.for = String(o.__uid);
      }
      figH.hidden = false;
      const m = o.calcTransformMatrix(), v = canvas.viewportTransform;
      const cr = canvas.upperCanvasEl.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      lay.forEach((n, k) => {
        const a = fabric.util.transformPoint(new fabric.Point(o.nLx + n.x * o.nG, o.nLy + ((+ys[n.i]) || 0) * o.nG), m);
        const sp = fabric.util.transformPoint(a, v);
        const el2 = figH.children[k];
        el2.style.left = (sp.x + cr.x - sr.x) + 'px'; el2.style.top = (sp.y + cr.y - sr.y) + 'px';
      });
    }
    function rebuildFig(o, ys) {
      const objs = buildNote(o.note, o.nG, { color: o.nColor || color, down: o.nDown, head: o.nHead || 'n', ys });
      const abs = fabric.util.transformPoint(new fabric.Point(o.nLx, o.nLy), o.calcTransformMatrix());
      const ng = new fabric.Group(objs, { objectCaching: false });
      const cx = ng.left + ng.width / 2, cy = ng.top + ng.height / 2;
      ng.set({ originX: 'center', originY: 'center', left: abs.x + cx * (o.scaleX || 1), top: abs.y + cy * (o.scaleY || 1), scaleX: o.scaleX, scaleY: o.scaleY,
        note: o.note, nG: o.nG, nDown: o.nDown, nHead: o.nHead, nColor: o.nColor, nYs: ys.slice(), nLx: -cx, nLy: -cy });
      ng.__uid = o.__uid;
      ng.setCoords(); prepObj(ng);
      const idx = canvas.getObjects().indexOf(o);
      restoring = true; canvas.remove(o); canvas.insertAt(ng, idx); restoring = false;
      canvas.setActiveObject(ng); canvas.requestRenderAll();
      return ng;
    }
    figH.addEventListener('pointerdown', e => {
      const hd = e.target.closest('.fh'); if (!hd) return;
      e.preventDefault(); e.stopPropagation();
      let o = figOf(canvas.getActiveObject()); if (!o) return;
      const i = +hd.dataset.i, n = FIGS[o.note][1].length;
      const base = Array.from({ length: n }, (_, k) => (o.nYs && +o.nYs[k]) || 0);
      const y0 = e.clientY, start = base[i];
      const per = canvas.viewportTransform[0] * (o.scaleY || 1) * o.nG;   // 화면에서 한 줄 간격 크기
      hd.setPointerCapture(e.pointerId); hd.classList.add('drag');
      let last = start, changed = false;
      const mv = ev => {
        const v = Math.round(((ev.clientY - y0) / per + start) * 2) / 2;   // 반 칸(줄·칸) 단위
        if (v === last) return;
        last = v; base[i] = v; o = rebuildFig(o, base); changed = true; updFigHandles();
        try {   // 바꾼 음 소리 들려주기
          const c = o.getCenterPoint(), hy = c.y + (o.nLy || 0) * (o.scaleY || 1) + v * o.nG * (o.scaleY || 1);
          const st = staffAt({ x: c.x, y: hy });
          if (st && !st.drum && !st.tab) playMidi(kMidi(Math.round((hy - st.top) / (st.gap / 2))), { dur: 0.5 });
        } catch {}
      };
      const up = () => {
        hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); hd.removeEventListener('pointercancel', up);
        $$('.fh', figH).forEach(x => x.classList.remove('drag'));
        if (changed) pushHist();
      };
      hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up); hd.addEventListener('pointercancel', up);
    });
    canvas.on('after:render', updFigHandles);

    // ---- 일렉·베이스 TAB: 숫자를 골라 줄 위로 끌어다 놓기 ----
    let tabInst = 6, tabVal = '0', tabGhost = null;
    const STR_NAMES = { 6: ['1번 줄 (높은 E)', '2번 줄 (B)', '3번 줄 (G)', '4번 줄 (D)', '5번 줄 (A)', '6번 줄 (낮은 E)'], 4: ['1번 줄 (G)', '2번 줄 (D)', '3번 줄 (A)', '4번 줄 (E)'] };
    const TAB_SYMS = [['X', '뮤트(소리 죽이기)'], ['h', '해머링 온'], ['p', '풀링 오프'], ['/', '슬라이드 업'], ['\\', '슬라이드 다운'], ['~', '비브라토'], ['b', '벤딩'], ['PM', '팜 뮤트'], ['( )', '고스트 노트 괄호']];
    const tabPop = h(`<div class="note-pop tab-pop" hidden role="dialog" aria-label="TAB 악보">
      <div class="np-head"><b class="tp-title">🎸 일렉 TAB</b><button class="dp-staff" data-bars="1" title="TAB 악보 넣기 — 넣은 뒤 마디 −/+로 마디 수 조절">＋ 마디 넣기</button><span class="muted small np-hint">숫자를 고르고 줄 위로 끌어다 놓으세요</span><button class="icon-btn sm np-close" title="닫기"><i data-lucide="x"></i></button></div>
      <div class="np-body tp-body">
        <div class="tp-nums">${Array.from({ length: 25 }, (_, i) => `<button class="np-b tp-n" data-v="${i}">${i}</button>`).join('')}</div>
        <div class="tp-syms">${TAB_SYMS.map(([v, t]) => `<button class="np-b tp-n sym" data-v="${esc(v)}" title="${t}">${esc(v)}</button>`).join('')}</div>
      </div>
    </div>`);
    el.append(tabPop);
    const paintTab = () => {
      $('.tp-title', tabPop).textContent = tabInst === 6 ? '🎸 일렉 TAB (6줄)' : '🎸 베이스 TAB (4줄)';
      $$('.tp-n', tabPop).forEach(b => b.classList.toggle('on', b.dataset.v === tabVal));
      $$('.tab-btn', el).forEach(b => b.classList.toggle('on', tool === 'tab' && +b.dataset.tab === tabInst));
    };
    $$('.tab-btn', el).forEach(b => b.onclick = () => {
      const n = +b.dataset.tab;
      if (!tabPop.hidden && tabInst === n) { tabPop.hidden = true; if (tool === 'tab') setTool('select'); return; }
      tabInst = n; notePop.hidden = true; drumPop.hidden = true;
      fitWhole(); tabPop.hidden = false; icons(); setTool('tab'); paintTab();
      if (!canvas.getObjects().some(o => o.staffTab === n)) toast(`「＋ 마디 넣기」를 누르고 악보에 끌어다 놓으세요. 마디 수는 넣은 뒤 마디 −/+로 바꿔요`);
    });
    $('.np-close', tabPop).onclick = () => { tabPop.hidden = true; if (tool === 'tab') setTool('select'); };
    tabPop.addEventListener('click', e => {
      const st = e.target.closest('.dp-staff');
      if (st) { const n = tabInst; armStaff({ bars: +st.dataset.bars, tab: n, after: () => { tabInst = n; canvas.discardActiveObject(); setTool('tab'); tabPop.hidden = false; paintTab(); } }); return; }
      const nb = e.target.closest('.tp-n');
      if (nb) { tabVal = nb.dataset.v; if (tool !== 'tab') setTool('tab'); tabPop.hidden = false; paintTab(); }
    });
    function tabSpot(p) {
      const s = staffAt(p);
      if (s && s.tab) { const k = Math.max(0, Math.min(s.tab - 1, Math.round((p.y - s.top) / s.gap))); return { x: p.x, y: s.top + k * s.gap, g: s.gap, k, n: s.tab }; }
      return { x: p.x, y: p.y, g: unit() * 12, k: null };
    }
    function buildTabNum(sp, ghost) {
      const fs = sp.g * 1.05;
      const t = new fabric.Text(String(tabVal), { fontSize: fs, fontWeight: '800', fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fill: color, originX: 'center', originY: 'center', left: 0, top: 0 });
      const r = new fabric.Rect({ width: t.width + sp.g * 0.3, height: sp.g * 0.92, fill: '#ffffff', originX: 'center', originY: 'center', left: 0, top: 0, rx: sp.g * 0.12, ry: sp.g * 0.12 });
      const grp = new fabric.Group([r, t], { left: sp.x, top: sp.y, originX: 'center', originY: 'center', tabNum: tabVal, objectCaching: false });
      if (ghost) grp.set({ opacity: 0.55, selectable: false, evented: false, excludeFromExport: true });
      return grp;
    }
    function tabMove(p) {
      const sp = tabSpot(p);
      if (tabGhost && tabGhost.sp.k !== null && sp.k !== null && tabGhost.sp.k !== sp.k) { try { navigator.vibrate && navigator.vibrate(9); } catch {} pitchTip.classList.remove('pulse'); void pitchTip.offsetWidth; pitchTip.classList.add('pulse'); }
      if (tabGhost) { restoring = true; canvas.remove(tabGhost.grp); restoring = false; }
      const grp = buildTabNum(sp, true);
      restoring = true; canvas.add(grp); restoring = false;
      tabGhost = { grp, sp }; tabPop.classList.add('ghosting');
      canvas.requestRenderAll();
      if (sp.k !== null) {
        const v = canvas.viewportTransform, cr = canvas.upperCanvasEl.getBoundingClientRect(), sr = stage.getBoundingClientRect();
        pitchTip.innerHTML = `<b>${esc(String(tabVal))}</b><span>${STR_NAMES[sp.n] ? STR_NAMES[sp.n][sp.k] : (sp.k + 1) + '번 줄'}</span>`;
        pitchTip.hidden = false;
        pitchTip.style.left = (sp.x * v[0] + v[4] + cr.x - sr.x) + 'px';
        pitchTip.style.top = (sp.y * v[3] + v[5] + cr.y - sr.y) + 'px';
      } else pitchTip.hidden = true;
    }
    function tabEnd(commit) {
      if (!tabGhost) return;
      const sp = tabGhost.sp;
      restoring = true; canvas.remove(tabGhost.grp); restoring = false;
      tabGhost = null; pitchTip.hidden = true; tabPop.classList.remove('ghosting');
      if (commit && sp.k !== null) { const grp = buildTabNum(sp, false); prepObj(grp); canvas.add(grp); playTab(sp.n, sp.k, tabVal); }   // TAB 줄 밖에 놓으면 넣지 않음
      canvas.requestRenderAll();
    }

    // ---- 드럼 악보 ----
    let drumPart = 'hh', drumRh = 'ee', drumVel = 0.8, drumFlam = 0, drumBeat = null;
    const drumIcon = ([, , pos, hd]) => {
      const y0 = 4, gp = 4, yy = y0 + pos * gp / 2;
      const lines = [0, 1, 2, 3, 4].map(i => `<path d="M2 ${y0 + i * gp}h30" stroke-width=".7" opacity=".55"/>`).join('');
      const led = pos <= -2 ? `<path d="M11 ${y0 - gp}h12" stroke-width=".9"/>` : '';
      const headSvg = hd === 'n' ? `<ellipse cx="17" cy="${yy}" rx="2.7" ry="1.9" transform="rotate(-22 17 ${yy})" fill="currentColor" stroke="none"/>`
        : `<path d="M14.8 ${yy - 2.2}l4.4 4.4M19.2 ${yy - 2.2}l-4.4 4.4" stroke-width="1.5"/>${hd === 'xo' ? `<circle cx="17" cy="${yy}" r="3.4" fill="none" stroke-width="1"/>` : ''}`;
      return `<svg viewBox="0 -2 34 26" aria-hidden="true"><g stroke="currentColor" fill="none">${lines}${led}${headSvg}</g></svg>`;
    };
    const drumPop = h(`<div class="note-pop drum-pop" hidden role="dialog" aria-label="드럼 악보">
      <div class="np-head"><b>🥁 드럼 악보</b><button class="dp-staff" data-bars="1" title="드럼 악보 넣기 — 넣은 뒤 마디 −/+로 마디 수 조절">＋ 마디 넣기</button><button class="dp-fills" title="인트로·빌드업·엔딩 필인을 골라 악보째 넣기">🎶 필인 프리셋</button><span class="muted small np-hint">파트·리듬을 고르고 드럼 악보를 누르세요</span><button class="icon-btn sm np-close" title="드럼 판 닫기"><i data-lucide="x"></i></button></div>
      <div class="np-body">
        <div class="np-row"><span class="np-label">파트</span><div class="np-btns dp-parts">${DRUMS.map(d => `<button class="np-b dp-part" data-part="${d[0]}" title="${d[1]}">${drumIcon(d)}<small>${d[5]}</small></button>`).join('')}</div></div>
        <div class="np-row"><span class="np-label">리듬</span><div class="np-btns">${DRUM_RHYTHMS.map(t => `<button class="np-b dp-rh" data-rh="${t}" title="${FIGS[t] ? FIGS[t][0] : (NOTE_TYPES.find(x => x[0] === t) || [, t])[1]}">${noteIconSVG(t)}</button>`).join('')}</div></div>
        <div class="np-row"><span class="np-label">기호</span><div class="np-btns">${DRUM_MARKS.map(t => `<button class="np-b dp-rh" data-rh="${t}" title="${t === 'accent' ? '악센트 > (강하게)' : (NOTE_TYPES.find(x => x[0] === t) || [, t])[1]}">${noteIconSVG(t)}</button>`).join('')}</div></div>
      </div>
    </div>`);
    el.append(drumPop);
    const paintDrum = () => {
      $$('.dp-part', drumPop).forEach(b => b.classList.toggle('on', b.dataset.part === drumPart));
      $$('.dp-rh', drumPop).forEach(b => b.classList.toggle('on', b.dataset.rh === drumRh && tool === 'drum'));
    };
    $('.drum-btn', el).onclick = () => {
      if (!drumPop.hidden) { drumPop.hidden = true; if (tool === 'drum') setTool('select'); return; }
      if (!notePop.hidden) notePop.hidden = true;
      tabPop.hidden = true;
      fitWhole(); drumPop.hidden = false; icons(); setTool('drum'); paintDrum();
      if (!canvas.getObjects().some(o => o.staffDrum) && !((song.pages[page] || {}).staves || []).some(x => x.drum)) toast('「＋ 마디 넣기」를 누르고 악보에 끌어다 놓으세요. 마디 수는 넣은 뒤 마디 −/+로 바꿔요');
    };
    $('.np-close', drumPop).onclick = () => { drumPop.hidden = true; if (tool === 'drum') setTool('select'); };
    drumPop.addEventListener('click', e => {
      if (e.target.closest('.dp-fills')) { pickFill(); return; }
      const st = e.target.closest('.dp-staff');
      if (st) { armStaff({ bars: +st.dataset.bars, drum: true, after: () => { canvas.discardActiveObject(); setTool('drum'); drumPop.hidden = false; paintDrum(); } }); return; }
      const pb = e.target.closest('.dp-part');
      if (pb) { drumPart = pb.dataset.part; if (DRUM_MARKS.includes(drumRh)) drumRh = 'q'; }
      const rb = e.target.closest('.dp-rh');
      if (rb) drumRh = rb.dataset.rh;
      if (pb || rb) { if (tool !== 'drum') setTool('drum'); drumPop.hidden = false; paintDrum(); }
    });
    // ---- 드럼 필인 프리셋: 고르면 그 마디 수만큼 드럼 악보 + 음표를 한 번에 ----
    let fillTimers = [];
    const stopFill = () => { fillTimers.forEach(clearTimeout); fillTimers = []; };
    const fillQSec = f => { const mi = meterInfo(f.ts); return 60 / (+song.bpm || (mi.compound ? 60 : f.ts === '3/4' ? 96 : 90)) / (mi.compound ? 1.5 : 1); };
    function previewFill(f) {
      stopFill();
      const sec = fillQSec(f);
      f.hits.forEach(([b, part, , v, fl]) => fillTimers.push(setTimeout(() => playDrum(part, v ?? 0.8, !!fl), b * sec * 1000)));
    }
    // 필인 악보 배치: 마디 안 타(동시에 치는 것은 하나로)마다 간격을 주되, 긴 음 뒤는 조금 더 넓게 — 악보처럼 고르게
    function fillLayout(f) {
      const B = meterInfo(f.ts).bpb;
      return Array.from({ length: f.bars }, (_, i) => {
        const on = [...new Set(f.hits.filter(h => h[0] >= i * B - 1e-6 && h[0] < i * B + B - 1e-6).map(h => +h[0].toFixed(4)))].sort((a, b) => a - b);
        const w = on.map((b, k) => { const nx = k + 1 < on.length ? on[k + 1] : i * B + B; return 1 + Math.log2(Math.max(1, (nx - b) / 0.25)) * 0.45; });
        return { on, w, sum: w.reduce((a, b) => a + b, 0) || 1 };
      });
    }
    // 마디 폭(1/1000 화면 단위): 타 수만큼, 첫 줄 첫 마디는 음자리표·박자표 자리, 다음 줄 첫 마디는 음자리표 자리
    const barUnit = (L, first, row0) => Math.max(L.on.length <= 1 ? 80 : 120, L.sum * 30 + 20) + (first ? (row0 ? 70 : 40) : 0);
    // 한 줄에 다 안 들어가면(4마디 필 등) 여러 줄로 나눠 넣기
    function fillRows(f) {
      const lay = fillLayout(f), rows = []; let cur = [];
      const tot = r => r.reduce((a, [i, j]) => a + barUnit(lay[i], j === 0, rows.length === 0), 0);
      lay.forEach((L, i) => { const tryR = [...cur, [i, cur.length]]; if (cur.length && tot(tryR) > 940) { rows.push(cur); cur = [[i, 0]]; } else cur = tryR; });
      if (cur.length) rows.push(cur);
      return rows.map((r, k) => { const units = r.map(([i, j]) => barUnit(lay[i], j === 0, k === 0)); const t = units.reduce((a, b) => a + b, 0); return { from: r[0][0], n: r.length, w: Math.min(940, t), barWs: units.map(u => u / t) }; });
    }
    function addMeterMark(g, ts) {     // 드럼 악보 앞 박자표(4 over 4)
      const r = g.getBoundingRect(true, true), st = staffAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); if (!st) return;
      const gp = st.gap, [nu, de] = ts.split('/'), col = g.sColor || color;
      const mk = (t, y) => new fabric.Text(t, { left: r.left + gp * 2.75, top: y, originX: 'center', originY: 'center', fontSize: gp * 2.3, fontWeight: '900', fontFamily: 'Georgia, "Times New Roman", serif', fill: col, selectable: false });
      const grp = new fabric.Group([mk(nu, st.top + gp), mk(de, st.top + gp * 3)], { objectCaching: false, keySig: true });
      prepObj(grp); canvas.add(grp);
    }
    function renderFill(g, f, from = 0, n = f.bars, last = true) {
      const B = meterInfo(f.ts).bpb, r = g.getBoundingRect(true, true), off = from * B;
      const y = r.top + r.height / 2, keep = [drumPart, drumRh, drumVel, drumFlam, drumBeat];
      const ws = g.sBarWs || Array(n).fill(1 / n), gp = (g.sGap || unit() * 15) * (g.scaleY || 1);
      const lay = fillLayout(f).slice(from, from + n);
      g.sMeter = f.ts;
      if (from === 0) addMeterMark(g, f.ts);
      const xAt = b => {
        const i = Math.min(n - 1, Math.floor((b - off) / B + 1e-6)), L = lay[i];
        let c = 0; for (let k = 0; k < i; k++) c += ws[k];
        const x0 = r.left + c * r.width, x1 = x0 + ws[i] * r.width;
        const a = x0 + gp * (i === 0 ? (from === 0 ? 4.4 : 2.6) : 0.9), z = x1 - gp * 0.5;
        const k = L.on.findIndex(o => Math.abs(o - b) < 1e-3); let acc = 0; for (let j = 0; j < Math.max(0, k); j++) acc += L.w[j];
        return a + (acc / L.sum) * Math.max(gp, z - a);
      };
      const hs = f.hits.filter(h => h[0] >= off - 1e-6 && h[0] < off + n * B - 1e-6);
      const stf = staffAt({ x: r.left + r.width / 2, y });
      if (stf) placeDrumHits(stf, hs, xAt, f.ts, off, true);
      [drumPart, drumRh, drumVel, drumFlam, drumBeat] = keep;
      if (!last) return;
      setTool('select'); canvas.setActiveObject(g); canvas.requestRenderAll(); pushHist();
      toast(`「${f.name}」 필인을 넣었어요. 악보를 고르고 「연주 듣기」로 들어 보세요`);
    }
    function insertFill(f) {
      const rows = fillRows(f), r0 = rows[0];
      armStaff({ bars: r0.n, drum: true, w: r0.w, barWs: r0.barWs, after: g => {
        let prev = g;
        renderFill(g, f, 0, r0.n, rows.length === 1);
        rows.slice(1).forEach((rw, k) => {
          const pr = prev.getBoundingRect(true, true), W = unit() * rw.w, gp = prev.sGap || unit() * 15;
          const g2 = insertStaff(rw.n, 5, true, 0, { x: pr.left + W / 2, y: pr.top + pr.height / 2 + gp * 9 }, rw.w, rw.barWs);
          if (!g2) return;
          g2.sMeter = f.ts; renderFill(g2, f, rw.from, rw.n, k === rows.length - 2); prev = g2;
        });
        if (rows.length > 1) toast(`「${f.name}」 필인을 ${rows.length}줄로 넣었어요. 줄마다 「연주 듣기」로 들어 보세요`);
      } });
    }
    // 즐겨찾기 ★ · 내 필인(링크로 받은 것)
    const fillId = f => f.id || `${f.ts}|${f.cat}|${f.name}`;
    const favSet = () => { try { return new Set(JSON.parse(localStorage.getItem('fillFav') || '[]')); } catch { return new Set(); } };
    const myFills = () => { try { return JSON.parse(localStorage.getItem('myFills') || '[]'); } catch { return []; } };
    const saveMyFills = l => localStorage.setItem('myFills', JSON.stringify(l.slice(0, 200)));
    function normFill(o, src) {   // AI가 받아 적은 필인 → 프리셋 모양으로
      const PARTS = ['crash', 'ride', 'hh', 'ohh', 'hp', 't1', 't2', 'sn', 'xs', 'ft', 'bd'], DS = ['w', 'h', 'q', 'e', 's', 'qd', 'hd', 'ed'];
      const ts = ['4/4', '3/4', '6/8', '12/8'].includes(o.ts) ? o.ts : '4/4', B = meterInfo(ts).bpb;
      const hits = (o.hits || []).filter(x => Array.isArray(x) && isFinite(+x[0]) && +x[0] >= 0 && +x[0] <= B * 5 && PARTS.includes(x[1]))
        .map(x => [+(+x[0]).toFixed(4), x[1], DS.includes(x[2]) ? x[2] : 's', Math.max(0.2, Math.min(1, +x[3] || 0.8)), x[4] ? 1 : 0]).sort((p1, p2) => p1[0] - p2[0]);
      if (hits.length < 2) return null;
      const f = { ts, cat: ['intro', 'build', 'ending'].includes(o.cat) ? o.cat : 'build', len: [0.5, 1, 2, 4].includes(+o.len) ? +o.len : 1,
        name: String(o.name || '받은 필인').slice(0, 40), desc: String(o.desc || '').slice(0, 60), hits, src: src || '', mine: true, id: 'my_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) };
      f.bars = Math.floor(Math.max(...hits.map(h => h[0])) / B + 1e-6) + 1;
      return f;
    }
    function fillFromLink(done) {
      const body = h(`<div class="fill-link">
        <p class="muted small" style="margin:0 0 8px">드럼 필인 레슨·연주 유튜브 링크를 넣으면 AI가 영상을 보고 들으며 필인을 받아 적어요(1~3분). 받은 필인은 「내 필인」으로 저장돼요.</p>
        <input class="input fl-url" placeholder="https://youtu.be/..." inputmode="url">
        <input class="input fl-which" placeholder="원하는 필인(선택) — 예: 2번째, 엔딩 필인" style="margin-top:6px">
        <button type="button" class="btn primary fl-go" style="width:100%;margin-top:8px"><i data-lucide="sparkles"></i><span>AI로 필인 받아 적기</span></button>
        <div class="fl-out"></div></div>`);
      icons();
      let got = [];
      const m = modal({ title: '🔗 링크로 필인 추가', body, className: 'ts-modal pick-modal', actions: [{ label: '닫기', cls: 'ghost' }], onClose: () => { stopFill(); done && done(); } });
      const out = $('.fl-out', body);
      body.addEventListener('click', async e => {
        if (e.target.closest('.fl-go')) {
          const url = $('.fl-url', body).value.trim(); if (!/youtu/.test(url)) { toast('유튜브 링크를 넣어 주세요'); return; }
          const btn = e.target.closest('.fl-go'); btn.disabled = true; $('span', btn).textContent = 'AI가 영상을 보는 중… (1~3분)';
          try {
            const r = await api('ytfills', { video: url, which: $('.fl-which', body).value.trim() }, { timeout: 290000 });
            got = (r.fills || []).map(x => normFill(x, url)).filter(Boolean);
            out.innerHTML = got.length ? `<p class="small" style="margin:10px 0 6px"><b>${esc(r.title || '영상')}</b>에서 ${got.length}개 찾았어요. ▶로 들어 보고 저장할 것을 고르세요.</p>
              <div class="fill-list">${got.map((f, i) => `<label class="fill-row"><button type="button" class="icon-btn fl-play" data-i="${i}"><i data-lucide="play"></i></button><span class="fr-name"><b>${esc(f.name)}</b><small>${f.len < 1 ? '짧은 필' : f.len + '마디'} · ${f.ts} · ${esc(f.desc)}</small></span><input type="checkbox" class="fl-chk" data-i="${i}" checked></label>`).join('')}</div>
              <button type="button" class="btn primary fl-save" style="width:100%;margin-top:8px"><i data-lucide="download"></i>고른 필인 저장</button>
              <p class="muted small" style="margin:6px 0 0">AI 받아 적기라 틀릴 수 있어요. 넣은 뒤 악보에서 고칠 수 있어요.</p>` : '<p class="muted small">필인을 찾지 못했어요. 다른 영상으로 해 보세요.</p>';
            icons();
          } catch (err) {
            const msg = String(err.message || err);
            toast(/알 수 없는 요청/.test(msg) ? '서버(Code.gs)를 새로 배포해야 쓸 수 있어요' : err.code === 'NO_AI' ? 'AI 키가 없어요 — 관리자가 설정에서 Gemini 키를 넣어 주세요' : msg, 'error');
          } finally { btn.disabled = false; $('span', btn).textContent = 'AI로 필인 받아 적기'; }
          return;
        }
        const pl = e.target.closest('.fl-play'); if (pl) { e.preventDefault(); previewFill(got[+pl.dataset.i]); return; }
        if (e.target.closest('.fl-save')) {
          const pick = got.filter((f, i) => { const c = $(`.fl-chk[data-i="${i}"]`, body); return c && c.checked; });
          if (!pick.length) { toast('저장할 필인을 골라 주세요'); return; }
          saveMyFills([...pick, ...myFills()]);
          const fav = favSet(); pick.forEach(f => fav.add(fillId(f))); localStorage.setItem('fillFav', JSON.stringify([...fav]));
          toast(`필인 ${pick.length}개를 「내 필인」에 저장했어요(★ 즐겨찾기에도)`, 'ok'); m.close();
        }
      });
    }
    function pickFill() {
      let ts = localStorage.getItem('fillTs') || '4/4', cat = localStorage.getItem('fillCat') || 'intro', len = +(localStorage.getItem('fillLen') || 0);
      let ALL = [];
      const body = h('<div class="fill-pick"></div>');
      const seg = (key, list, curV) => `<div class="seg fill-tabs">${list.map(([k, n]) => `<button type="button" data-${key}="${k}" class="${String(k) === String(curV) ? 'on' : ''}">${n}</button>`).join('')}</div>`;
      const paint = () => {
        ALL = [...myFills(), ...FILLS];
        const fav = favSet();
        let list = ALL.map((f, i) => [f, i]);
        if (len === -1) list = list.filter(([f]) => fav.has(fillId(f)));
        else if (len === -2) list = list.filter(([f]) => f.mine);
        else list = list.filter(([f]) => f.ts === ts && f.cat === cat && (!len || f.len === len));
        list.sort((x, y) => (fav.has(fillId(y[0])) ? 1 : 0) - (fav.has(fillId(x[0])) ? 1 : 0));
        const special = len < 0;
        body.innerHTML = `<div class="${special ? 'dim' : ''}">${seg('ts', FILL_METERS, ts)}${seg('cat', FILL_CATS, cat)}</div>${seg('len', [...FILL_LENS, [-1, '★'], [-2, '내 필인']], len)}
          <div class="fill-list">${list.length ? list.map(([f, i]) => { const on = fav.has(fillId(f)); return `<div class="fill-row ${on ? 'fav' : ''}"><button type="button" class="icon-btn fill-play" data-i="${i}" title="미리 듣기"><i data-lucide="play"></i></button><span class="fr-name"><b>${f.mine ? '<em class="my-tag">내 필인</em>' : ''}${esc(f.name)}</b><small>${f.len < 1 ? '짧은 필(1~2박)' : f.len + '마디'} · ${f.ts}${special ? ' · ' + (FILL_CATS.find(c => c[0] === f.cat) || [, ''])[1] : ''}${f.desc ? ' · ' + esc(f.desc) : ''}</small></span><button type="button" class="icon-btn fill-star ${on ? 'on' : ''}" data-i="${i}" title="즐겨찾기">${on ? '★' : '☆'}</button>${f.mine ? `<button type="button" class="icon-btn fill-del" data-i="${i}" title="내 필인에서 지우기"><i data-lucide="trash-2"></i></button>` : ''}<button type="button" class="btn sm primary fill-add" data-i="${i}">넣기</button></div>`; }).join('')
            : `<p class="muted small" style="margin:10px 0">${len === -1 ? '☆를 눌러 자주 쓰는 필인을 즐겨찾기 하세요. 즐겨찾기한 필인은 목록 맨 위에도 나와요.' : len === -2 ? '아직 받은 필인이 없어요. 아래 「링크로 필인 추가」를 눌러 보세요.' : '이 조합에는 프리셋이 없어요. 길이를 「전체」로 바꿔 보세요.'}</p>`}</div>
          <button type="button" class="btn ghost fill-link-btn" style="width:100%;margin-top:8px"><i data-lucide="link"></i>링크로 필인 추가 (유튜브 레슨 영상)</button>
          <p class="muted small" style="margin:8px 0 0">▶로 미리 들어 보고 「넣기」를 누른 뒤, 악보에서 넣을 자리를 누르거나 끌어다 놓으세요. 빠르기는 곡 BPM(6/8·12/8은 점4분음표 기준).</p>`;
        icons();
      };
      paint();
      const m = modal({ title: '🎶 드럼 필인 프리셋', body, className: 'ts-modal pick-modal', actions: [{ label: '닫기', cls: 'ghost' }], onClose: stopFill });
      body.addEventListener('click', async e => {
        const t = e.target.closest('[data-ts],[data-cat],[data-len]');
        if (t) { if (t.dataset.ts) ts = t.dataset.ts; if (t.dataset.cat) cat = t.dataset.cat; if (t.dataset.len != null) len = +t.dataset.len; else if (len < 0) len = 0; localStorage.setItem('fillTs', ts); localStorage.setItem('fillCat', cat); localStorage.setItem('fillLen', len); stopFill(); paint(); return; }
        const sb = e.target.closest('.fill-star');
        if (sb) { const fav = favSet(), id = fillId(ALL[+sb.dataset.i]); fav.has(id) ? fav.delete(id) : fav.add(id); localStorage.setItem('fillFav', JSON.stringify([...fav])); paint(); return; }
        const db = e.target.closest('.fill-del');
        if (db) { const f = ALL[+db.dataset.i]; if (await confirmDialog(`「${f.name}」를 내 필인에서 지울까요?`)) { saveMyFills(myFills().filter(x => x.id !== f.id)); paint(); } return; }
        if (e.target.closest('.fill-link-btn')) { stopFill(); fillFromLink(() => { if (body.isConnected) { len = -2; paint(); } }); return; }
        const pl = e.target.closest('.fill-play'); if (pl) { previewFill(ALL[+pl.dataset.i]); return; }
        const ad = e.target.closest('.fill-add'); if (!ad) return;
        const f = ALL[+ad.dataset.i]; stopFill(); m.close();
        fitWhole(); drumPop.hidden = false;
        insertFill(f);
      });
    }
    // ---- 떠 있는 입력 창(음표·드럼·일렉·베이스)을 손잡이로 끌어 옮기기(자리 기억, 두 번 누르면 원래 자리) ----
    function popDraggable(pop) {
      const head = $('.np-head', pop); if (!head || $('.np-grip', head)) return;
      const grip = h('<button type="button" class="np-grip" title="끌어서 창 옮기기 (두 번 누르면 원래 자리)"><i data-lucide="grip-vertical"></i></button>');
      head.prepend(grip);
      const apply = pos => {
        if (!pos) { pop.style.left = pop.style.top = pop.style.right = pop.style.bottom = pop.style.transform = pop.style.width = ''; pop.classList.remove('moved'); return; }
        const sr = (pop.offsetParent || stage).getBoundingClientRect(), w = pop.offsetWidth || 320, hh = pop.offsetHeight || 160;
        const x = Math.max(0, Math.min(sr.width - Math.min(w, sr.width), pos.x * sr.width)), y = Math.max(0, Math.min(sr.height - Math.min(hh, sr.height), pos.y * sr.height));
        pop.style.width = Math.min(w, sr.width) + 'px'; pop.style.left = x + 'px'; pop.style.top = y + 'px'; pop.style.right = 'auto'; pop.style.bottom = 'auto'; pop.style.transform = 'none'; pop.classList.add('moved');
      };
      const saved = () => { try { return JSON.parse(localStorage.getItem('popPos') || 'null'); } catch { return null; } };
      new MutationObserver(() => { if (!pop.hidden) requestAnimationFrame(() => apply(saved())); }).observe(pop, { attributes: true, attributeFilter: ['hidden'] });
      let drag = null, lastTap = 0;
      grip.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        const now = Date.now(); if (now - lastTap < 320) { localStorage.removeItem('popPos'); apply(null); lastTap = 0; return; } lastTap = now;
        const r = pop.getBoundingClientRect(); drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId };
        grip.setPointerCapture(e.pointerId); pop.classList.add('dragging');
      });
      grip.addEventListener('pointermove', e => {
        if (!drag) return;
        const sr = (pop.offsetParent || stage).getBoundingClientRect();
        apply({ x: (e.clientX - drag.dx - sr.left) / sr.width, y: (e.clientY - drag.dy - sr.top) / sr.height });
      });
      const end = () => {
        if (!drag) return; drag = null; pop.classList.remove('dragging');
        const sr = (pop.offsetParent || stage).getBoundingClientRect(), r = pop.getBoundingClientRect();
        if (pop.classList.contains('moved')) localStorage.setItem('popPos', JSON.stringify({ x: (r.left - sr.left) / sr.width, y: (r.top - sr.top) / sr.height }));
      };
      grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
      window.addEventListener('resize', () => { if (!pop.hidden && pop.classList.contains('moved')) apply(saved()); });
    }
    [notePop, tabPop, drumPop].forEach(popDraggable);
    // 드럼 타들을 넣고, 한 박 안의 8분·16분은 꼬리 대신 빔으로 이어 한눈에(위: 손 · 아래: 킥·하이햇 페달)
    function placeDrumHits(st, hits, xAt, ts, off = 0, accents = false) {
      const mi = meterInfo(ts), unitB = mi.compound ? 1.5 : 1, g = st.gap;
      const keep = [drumPart, drumRh, drumVel, drumFlam, drumBeat];
      const isDown = p => p === 'bd' || p === 'hp', short = d => d === 'e' || d === 's' || d === 'ed';
      const groups = new Map();
      hits.forEach(h2 => { if (!short(h2[2])) return; const k = `${isDown(h2[1]) ? 'd' : 'u'}${Math.floor((h2[0] - off) / unitB + 1e-6)}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(h2); });
      const beamed = new Set();
      groups.forEach(list => { if (new Set(list.map(h2 => h2[0])).size >= 2) list.forEach(h2 => beamed.add(h2)); });
      hits.forEach(h2 => { const [b, part, d, v, f] = h2; drumPart = part; drumRh = beamed.has(h2) ? 'q' : d; drumVel = v ?? 0.8; drumFlam = f ? 1 : 0; drumBeat = +(b - off).toFixed(4); placeDrum({ x: xAt(b), y: st.top + 2 * g }, true); });
      if (accents) hits.filter(([, part, , v]) => (v ?? 0) >= 1 && ['sn', 't1', 't2', 'ft'].includes(part)).forEach(([b]) => { drumRh = 'accent'; drumVel = 0.8; drumFlam = 0; drumBeat = null; placeDrum({ x: xAt(b), y: st.top + 2 * g }, true); });
      [drumPart, drumRh, drumVel, drumFlam, drumBeat] = keep;
      // 빔 그리기
      const objs = [], lw = Math.max(1, g * 0.12);
      groups.forEach((list, k) => {
        const ons = [...new Set(list.map(h2 => h2[0]))].sort((x, y) => x - y); if (ons.length < 2) return;
        const down = k[0] === 'd', sy = down ? 1 : -1;
        const info = ons.map(b => {
          const hs = list.filter(h2 => h2[0] === b);
          const ys = hs.map(h2 => { const d = DRUMS.find(x => x[0] === h2[1]) || DRUMS[2]; return { y: st.top + d[2] * g / 2, sx: d[3] === 'n' ? 0.57 : 0.46, s16: h2[2] === 's' }; });
          const far = down ? Math.max(...ys.map(o => o.y)) : Math.min(...ys.map(o => o.y)), near = down ? Math.min(...ys.map(o => o.y)) : Math.max(...ys.map(o => o.y));
          return { b, x: xAt(b) + (down ? -1 : 1) * ys[0].sx * g, far, near, s16: ys.some(o => o.s16) };
        });
        const by = down ? Math.max(...info.map(o => o.far)) + 3.4 * g : Math.min(...info.map(o => o.far)) - 3.4 * g;
        info.forEach(o => objs.push(new fabric.Line([o.x, o.near, o.x, by], { stroke: color, strokeWidth: lw, selectable: false })));   // 빔까지 기둥 이어 주기
        const bh = 0.42 * g * -sy;
        const poly = (x1, x2, yy) => objs.push(new fabric.Polygon([{ x: x1, y: yy }, { x: x2, y: yy }, { x: x2, y: yy + bh }, { x: x1, y: yy + bh }], { fill: color, stroke: color, strokeWidth: 0.02 * g, selectable: false }));
        poly(info[0].x, info[info.length - 1].x, by);
        for (let i = 0; i < info.length; i++) {   // 16분: 두 번째 빔
          if (!info[i].s16) continue;
          const nx = info[i + 1], pv = info[i - 1], y2 = by - sy * 0.75 * g;
          if (nx && nx.s16) poly(info[i].x, nx.x, y2);
          else if (!(pv && pv.s16)) poly(info[i].x, info[i].x + (nx ? 1 : -1) * g * 0.9, y2);
        }
      });
      if (objs.length) { const bg = new fabric.Group(objs, { objectCaching: false, drumBeam: true }); prepObj(bg); canvas.add(bg); }
    }
    // ================= ✨ AI 반주: 인트로·인터루드·엔딩을 파트별 악보로 =================
    const chordAscii = t => String(t || '').replace(/♯/g, '#').replace(/♭/g, 'b').replace(/Δ/g, 'M7').trim();
    const CHORD_OK = /^[A-G][#b]?[a-zA-Z0-9#b+()°ø]*(\/[A-G][#b]?)?$/;
    function arrSourceChords(kind) {
      // ① 코드 따기(유튜브 AI) 결과가 있으면 그 섹션에서
      try {
        const m = String(song.youtube || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/);
        const c = m && JSON.parse(localStorage.getItem('ytchords:' + m[1]) || 'null');
        if (c && c.sections && c.sections.length) {
          const by = re => c.sections.find(x => re.test(x.name || ''));
          const sec = kind === 'intro' ? (by(/intro/i) || by(/^c|chorus/i)) : kind === 'ending' ? (by(/outro|ending/i) || [...c.sections].reverse().find(x => /^c|chorus/i.test(x.name || ''))) : (by(/inter/i) || by(/intro/i) || by(/^c|chorus/i));
          if (sec && sec.bars && sec.bars.length >= 2) return sec.bars;
        }
      } catch {}
      // ② 악보에 찍어 둔 코드(위→아래, 왼→오른쪽)
      const cs = canvas.getObjects().filter(o => (o.type === 'i-text' || o.type === 'textbox') && !o.sf && !o.tempo && CHORD_OK.test(chordAscii(o.text)))
        .sort((a, b) => Math.abs(a.top - b.top) > unit() * 25 ? a.top - b.top : a.left - b.left).map(o => chordAscii(o.text));
      return cs.length >= 2 ? cs : null;
    }
    function previewArr(a, onEnd) {
      stopFill();
      const mi = meterInfo(a.ts), sec = 60 / (+song.bpm || (mi.compound ? 60 : 84)) / (mi.compound ? 1.5 : 1);
      const at = (b, fn) => fillTimers.push(setTimeout(fn, b * sec * 1000));
      a.keys.forEach(([b, d, n]) => at(b, () => playMidi(nameMidi(n), { kind: 'piano', dur: Math.min(2.5, (DURS[d] || 1) * sec + 0.2) })));
      (a.keysL || []).forEach(([b, d, n]) => at(b, () => playMidi(nameMidi(n), { kind: 'piano', dur: Math.min(2.5, (DURS[d] || 1) * sec + 0.2) })));
      a.pad.forEach(([b, d, n]) => at(b, () => playMidi(nameMidi(n), { kind: 'pad', dur: Math.min(4, (DURS[d] || 1) * sec) })));
      a.guitar.forEach(([b, d, n]) => at(b, () => playMidi(nameMidi(n), { kind: 'guitar', dur: Math.min(2.5, (DURS[d] || 1) * sec + 0.1) })));
      a.bass.forEach(([b, d, n]) => at(b, () => playMidi(nameMidi(n), { kind: 'bass', dur: Math.min(2.5, (DURS[d] || 1) * sec) })));
      a.drums.forEach(([b, p, , v, f]) => at(b, () => playDrum(p, v, !!f)));
      at(a.bars * mi.bpb + 0.5, () => onEnd && onEnd());
    }
    // 마디마다 여러 파트의 타를 모아 같은 가로 자리(세로로 맞춰 읽기 쉽게)
    function arrSystemLayout(a, from, n) {
      const B = meterInfo(a.ts).bpb, all = [...a.keys, ...(a.keysL || []), ...(a.pad || []), ...a.guitar, ...a.bass, ...a.drums];
      return Array.from({ length: n }, (_, j) => {
        const i = from + j, on = [...new Set(all.filter(h => h[0] >= i * B - 1e-6 && h[0] < i * B + B - 1e-6).map(h => +(+h[0]).toFixed(4)))].sort((x, y) => x - y);
        if (!on.length || on[0] > i * B + 1e-3) on.unshift(i * B);
        const w = on.map((b, k) => { const nx = k + 1 < on.length ? on[k + 1] : i * B + B; return 1 + Math.log2(Math.max(1, (nx - b) / 0.25)) * 0.45; });
        return { on, w, sum: w.reduce((x, y) => x + y, 0) || 1 };
      });
    }
    function tabFor(strings, midi) {   // 음 → (줄, 프렛): 일렉은 5~12프렛 근처, 베이스는 낮은 프렛 우선
      const open = strings === 6 ? [64, 59, 55, 50, 45, 40] : [43, 38, 33, 28];
      let best = null;
      open.forEach((o, k) => { const f = midi - o; if (f < 0 || f > 20) return; const cost = strings === 6 ? Math.abs(f - 8) : f + (f === 0 ? 0.5 : 0); if (!best || cost < best.cost) best = { k, f, cost }; });
      return best;
    }
    function arrTabNum(st, x, k, val, beat) {
      const g = st.gap, fs = g * 1.05;
      const t = new fabric.Text(String(val), { fontSize: fs, fontWeight: '800', fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fill: color, originX: 'center', originY: 'center', left: 0, top: 0 });
      const r = new fabric.Rect({ width: t.width + g * 0.3, height: g * 0.92, fill: '#ffffff', originX: 'center', originY: 'center', left: 0, top: 0, rx: g * 0.12, ry: g * 0.12 });
      const grp = new fabric.Group([r, t], { left: x, top: st.top + k * g, originX: 'center', originY: 'center', tabNum: String(val), objectCaching: false });
      grp.dBeat = beat; prepObj(grp); canvas.add(grp);
    }
    const pitchK = (name, clef) => { const m = String(name).match(/^([A-G])([#b]?)(-?\d)$/); if (!m) return null; for (let kk = -12; kk <= 24; kk++) if (kLetterC(kk, clef) === m[1] && kOct(kk, clef) === +m[3]) return kk; return null; };
    function arrPitch(st, x, name, dur, beat, clef, forceDown, headOnly) {   // 5선에 음 하나(높은음·낮은음자리표)
      const m = String(name).match(/^([A-G])([#b]?)(-?\d)$/); if (!m) return;
      const L = m[1], acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0, g = st.gap;
      const k = pitchK(name, clef);
      if (k == null) return;
      const y = st.top + k * g / 2, mid = st.top + 2 * g, down = forceDown != null ? forceDown : y <= mid + 0.01;
      const keyAcc = keyAccidentals(arrKeyCur || song.key, song.mode)[L] || 0;
      if (acc !== keyAcc) {
        const ao = buildNote(acc > 0 ? 'sharp' : acc < 0 ? 'flat' : 'nat', g, { color });
        const ag = noteGroup(ao, acc > 0 ? 'sharp' : acc < 0 ? 'flat' : 'nat', { g, down: false, head: 'n' }, x - g * 1.35, y);
        prepObj(ag); canvas.add(ag);
      }
      const t = DURS[dur] ? dur : 'q';
      let objs = buildNote(t, g, { color, down: hasStem(t) && down });
      if (headOnly) objs = objs.filter(o => o.type === 'ellipse' || o.type === 'circle');   // 화음 안쪽 음: 머리만(기둥은 하나로)
      const F = fabric, lw = Math.max(1, g * 0.1);
      for (let ly = st.top - g; ly >= y - 0.01; ly -= g) objs.push(new F.Line([-g, ly - y, g, ly - y], { stroke: color, strokeWidth: lw, selectable: false }));
      for (let ly = st.top + 5 * g; ly <= y + 0.01; ly += g) objs.push(new F.Line([-g, ly - y, g, ly - y], { stroke: color, strokeWidth: lw, selectable: false }));
      const grp = noteGroup(objs, t, { g, down: hasStem(t) && down, head: 'n' }, x, y);
      if (headOnly) grp.nLx = 0;
      grp.dBeat = beat; prepObj(grp); canvas.add(grp);
    }
    const arrText = (txt, x, y, fs, opt = {}) => { const t = new fabric.IText(txt, { fontSize: fs, fill: color, fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fontWeight: '800', stroke: '#ffffff', strokeWidth: fs * 0.12, paintFirst: 'stroke', originX: 'left', originY: 'center', left: x, top: y, ...opt }); prepObj(t); canvas.add(t); return t; };
    const ARR_SC = 0.72;   // 반주 악보는 조금 작게
    const arrRowH = { keys: 9.5, keysL: 9, pad: 9.5, guitar: 8.5, bass: 7, drums: 10.5 };
    const arrRows = parts => parts.flatMap(p => p === 'keys' ? ['keys', 'keysL'] : [p]);   // 줄 간격(5선 간격 배수)
    function arrSize(a, parts) {
      const per = a.ts === '12/8' ? 2 : 4, sys = Math.ceil(a.bars / per), g = unit() * 15 * ARR_SC;
      const sysH = arrRows(parts).reduce((t, p) => t + arrRowH[p], 0) * g + g * 3;
      return { per, sys, g, h: sys * sysH + g * 5, sysH };
    }
    let arrKeyCur = '';
    async function insertArrangement(a, parts, pos, title) {
      arrKeyCur = a.key || song.key || '';
      const { per, sys, g, h: needH, sysH } = arrSize(a, parts);
      const B = meterInfo(a.ts).bpb;
      // 넣을 자리: 위(악보 위 여백의 맨 위) · 아래(아래 여백에 이미 있는 것 밑)
      const objs = canvas.getObjects().filter(o => !o.pageExt && o.visible !== false);
      const z = extSizes();
      let y0;
      if (pos === 'top') {
        const used = Math.min(0, ...objs.filter(o => o.top + o.getScaledHeight() <= 2).map(o => o.getBoundingRect(true, true).top));
        y0 = used - needH;
        z.t = Math.max(z.t, -y0 + g);
      } else if (pos === 'body') {   // 본문(이 페이지 안): 이미 넣은 것 밑부터, 넘치면 아래 여백으로 이어서
        const inPage = objs.filter(o => !o.sf && !o.tempo && o.top >= -1);   // 페이지 안 + 이미 아래 여백으로 넘친 것까지
        const used = Math.max(imgH * 0.03, ...inPage.map(o => { const r = o.getBoundingRect(true, true); return r.top + r.height; }));
        y0 = used + g;
        if (y0 + g * 4.5 + sysH > imgH - g && used > imgH * 0.05) {   // 이 페이지에 첫 단도 안 들어가면 빈 페이지를 새로 만들어 거기서
          if (!(await addBlankPage(true))) return false;
          y0 = imgH * 0.03 + g;
        }
      } else {
        const used = Math.max(imgH, ...objs.filter(o => o.top >= imgH - 2).map(o => { const r = o.getBoundingRect(true, true); return r.top + r.height; }));
        y0 = used + g;
        z.b = Math.max(z.b, y0 + needH - imgH + g);
      }
      if (z.t > imgH * 3 || z.b > imgH * 3) { toast('여백이 너무 길어져요. 마디 수나 파트를 줄여 주세요', 'error'); return false; }
      const z0 = extSizes(); if (z.t !== z0.t || z.b !== z0.b) setExtSizes(z);
      const left = imgW * 0.06, Wu = 880;   // 폭: 화면 단위(1/1000)
      const sysBase = 'arr' + Date.now().toString(36), secName = title.split(' · ')[0];
      const titleObj = t2 => { const o = arrText(t2, left, y0 + g * 1.6, g * 2.1, { fill: '#3b3790', fontWeight: '900' }); o.arrSec = sysBase; o.arrName = secName; };
      titleObj(title);
      let y = y0 + g * 4.5;
      const label = { keys: '메인 건반 (오른손 · 왼손)', keysL: '', pad: '세컨 건반 (스트링·브라스)', guitar: '일렉', bass: '베이스', drums: '드럼' };
      for (let s = 0; s < sys; s++) {
        if (pos === 'body' && s > 0 && y + sysH > imgH - g) {   // 본문이 페이지를 넘으면: 다음 빈 페이지를 만들어 이어서
          pushHist();
          if (!(await addBlankPage(true))) return false;
          y0 = imgH * 0.03 + g; titleObj(`${title} (이어서)`); y = y0 + g * 4.5;
        }
        const from = s * per, n = Math.min(per, a.bars - from);
        const lay = arrSystemLayout(a, from, n);
        const units = lay.map((L, j) => Math.max(L.on.length <= 1 ? 90 : 120, L.sum * 26 + 20) + (j === 0 ? 75 : 0));
        const tot = units.reduce((x, y2) => x + y2, 0), barWs = units.map(u => u / tot);
        const wScaled = Wu * (n / per >= 0.75 ? 1 : 0.5 + 0.5 * n / per);
        let rhStaff = null;
        for (const p of arrRows(parts)) {
          const lines = p === 'guitar' ? 6 : p === 'bass' ? 4 : 5, tab = p === 'guitar' ? 6 : p === 'bass' ? 4 : 0;
          const gg = insertStaff(n, lines, p === 'drums', tab, { x: imgW / 2, y: imgH / 2 }, wScaled / ARR_SC, barWs);
          if (!gg) return false;
          gg.set({ scaleX: ARR_SC, scaleY: ARR_SC }); gg.sMeter = a.ts; gg.sInst = p === 'keysL' ? 'keys' : p; if (a.key && keyShift(a.key, song.key || 'C')) gg.sKey = a.key; gg.sSys = `${sysBase}_${s}`;
          const hh = gg.getScaledHeight(), rowTop = y + (p === 'drums' ? g * 3 : p === 'keys' ? g * 3.6 : p === 'keysL' ? g * 1.4 : p === 'pad' ? g * 2.6 : g * 1.6);
          const clef = p === 'keysL' ? 'bass' : (p === 'keys' || p === 'pad') ? 'treble' : null; if (clef) gg.sClef = clef;
          gg.setPositionByOrigin(new fabric.Point(left + gg.getScaledWidth() / 2, rowTop + hh / 2), 'center', 'center'); gg.setCoords();
          const r = gg.getBoundingRect(true, true), st = staffAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
          if (!st) { y += arrRowH[p] * g; continue; }
          if (label[p]) arrText(label[p], r.left, r.top - (p === 'keys' ? g * 2.9 : p === 'drums' ? g * 2.6 : p === 'pad' ? g * 2.2 : g * 1.1), g * 1.05, { fontWeight: '700', fill: '#6b6597', strokeWidth: 0 });
          if (clef) {   // 음자리표 + 조표
            const cg = noteGroup(buildNote(clef === 'bass' ? 'fclef' : 'gclef', st.gap, { color }), clef === 'bass' ? 'fclef' : 'gclef', { g: st.gap, down: false, head: 'n' }, r.left + st.gap * 0.35, st.top + 2 * st.gap);
            prepObj(cg); canvas.add(cg); addKeySig(gg);
          }
          if (p === 'keys') rhStaff = r;
          if (p === 'keysL' && rhStaff) {   // 오른손·왼손을 잇는 세로줄(큰보표)
            const bl = new fabric.Line([r.left, rhStaff.top, r.left, r.top + r.height], { stroke: color, strokeWidth: Math.max(1.5, st.gap * 0.18), selectable: false });
            const br = new fabric.Path(`M ${r.left - st.gap * 0.5} ${rhStaff.top} Q ${r.left - st.gap * 1.3} ${(rhStaff.top + r.top + r.height) / 4 + rhStaff.top / 2} ${r.left - st.gap * 0.6} ${(rhStaff.top + r.top + r.height) / 2} Q ${r.left - st.gap * 1.3} ${(rhStaff.top + r.top + r.height) * 0.75 - rhStaff.top / 4} ${r.left - st.gap * 0.5} ${r.top + r.height}`, { stroke: color, strokeWidth: Math.max(1.5, st.gap * 0.22), fill: '', selectable: false });
            const bg = new fabric.Group([bl, br], { objectCaching: false }); prepObj(bg); canvas.add(bg);
          }
          const nAcc = clef ? Object.keys(keyAccidentals(arrKeyCur || song.key, song.mode)).length : 0;
          if (s === 0) { gg.sMeter = a.ts; addMeterMarkAt(gg, a.ts, clef ? 4.4 + nAcc * 1.05 : 2.8); }
          const xAt = b => {
            const j = Math.min(n - 1, Math.floor(b / B + 1e-6) - from), L = lay[j];
            let c = 0; for (let k = 0; k < j; k++) c += barWs[k];
            const x0 = r.left + c * r.width, x1 = x0 + barWs[j] * r.width;
            const a0 = x0 + st.gap * (j === 0 ? ((clef ? 3.3 : 2.6) + nAcc * 1.05 + (s === 0 ? 2.2 : 0) + 0.6) : 1.0), z1 = x1 - st.gap * 0.6;
            const k = L.on.findIndex(o => Math.abs(o - b) < 1e-3); let acc = 0; for (let q = 0; q < Math.max(0, k); q++) acc += L.w[q];
            return a0 + (acc / L.sum) * Math.max(st.gap, z1 - a0);
          };
          const inSys = h2 => h2[0] >= from * B - 1e-6 && h2[0] < (from + n) * B - 1e-6;
          if (p === 'keys' || p === 'pad' || p === 'keysL') {
            const list = (a[p] || []).filter(inSys), byB = new Map();
            list.forEach(n2 => { const k2 = n2[0]; if (!byB.has(k2)) byB.set(k2, []); byB.get(k2).push(n2); });
            byB.forEach(ns => {   // 같은 박의 화음은 기둥 방향을 맞춰서
              const ks = ns.map(n2 => pitchK(n2[2], clef)).filter(v => v != null); const down = ks.length ? ks.reduce((x2, y2) => x2 + y2, 0) / ks.length <= 4 : null;
              if (ns.length < 2 || !hasStem(DURS[ns[0][1]] ? ns[0][1] : 'q')) { ns.forEach(([b, d, nm]) => arrPitch(st, xAt(b), nm, d, +(b - from * B).toFixed(4), clef, down)); return; }
              // 화음: 기둥 끝 쪽 음만 기둥·꼬리, 나머지는 머리만 + 머리들을 잇는 기둥
              const withK = ns.map(n2 => [n2, pitchK(n2[2], clef)]).filter(x2 => x2[1] != null).sort((x2, y2) => x2[1] - y2[1]);
              if (!withK.length) return;
              const holder = down ? withK[withK.length - 1] : withK[0];
              withK.forEach(([[b, d, nm]]) => arrPitch(st, xAt(b), nm, d, +(b - from * B).toFixed(4), clef, down, [b, d, nm] !== holder[0] && !(b === holder[0][0] && nm === holder[0][2])));
              const g2 = st.gap, x2 = xAt(withK[0][0][0]) + (down ? -0.57 : 0.57) * g2, yA = st.top + withK[0][1] * g2 / 2, yB = st.top + withK[withK.length - 1][1] * g2 / 2;
              if (yB - yA > 0.5) { const ln = new fabric.Line([x2, yA, x2, yB], { stroke: color, strokeWidth: 0.12 * g2, selectable: false }); prepObj(ln); canvas.add(ln); }
            });
            if (p === 'keys' || (p === 'pad' && !parts.includes('keys'))) for (let j = 0; j < n; j++) {   // 코드 이름: 마디 위
              const cs = (a.chords[from + j] || '').split(/\s+/).filter(Boolean);
              cs.forEach((c, q) => arrText(pretty(c), xAt((from + j) * B + q * B / cs.length), st.top - st.gap * 1.9, st.gap * 1.45, { originX: 'left' }));
            }
          } else if (p === 'guitar' || p === 'bass') {
            const list = a[p], S = p === 'guitar' ? 6 : 4;
            list.filter(inSys).forEach(([b, , nm]) => { const tf = tabFor(S, nameMidi(nm)); if (tf) arrTabNum(st, xAt(b), tf.k, tf.f, +(b - from * B).toFixed(4)); });
          } else if (p === 'drums') {
            placeDrumHits(st, a.drums.filter(inSys), xAt, a.ts, from * B);
          }
          y += arrRowH[p] * g;
        }
        y += g * 3;
      }
      setTool('select'); canvas.discardActiveObject(); canvas.requestRenderAll(); pushHist();
      $('.zoom-fit', el).click();
      return true;
    }
    function addMeterMarkAt(g, ts, atGap) {
      const r = g.getBoundingRect(true, true), st = staffAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); if (!st || st.tab) return;
      const gp = st.gap, [nu, de] = ts.split('/'), col = g.sColor || color;
      const mk = (t, y) => new fabric.Text(t, { left: r.left + gp * atGap, top: y, originX: 'center', originY: 'center', fontSize: gp * 2.3, fontWeight: '900', fontFamily: 'Georgia, "Times New Roman", serif', fill: col, selectable: false });
      const grp = new fabric.Group([mk(nu, st.top + gp), mk(de, st.top + gp * 3)], { objectCaching: false, keySig: true });
      prepObj(grp); canvas.add(grp);
    }
    function openArrange() {
      const blankPg = !!(song.pages[page] || {}).blank;
      const S = { kinds: (localStorage.getItem('arrKinds') || 'intro').split(',').filter(k => ARR_KINDS.some(x => x[0] === k)), bars: +(localStorage.getItem('arrBars') || 4), ts: localStorage.getItem('arrTs') || '4/4', feel: localStorage.getItem('arrFeel') || 'mid',
        parts: (localStorage.getItem('arrParts2') || 'keys,pad,guitar,bass,drums').split(',').filter(Boolean), pos: blankPg ? 'body' : '', key: song.key || 'C', split: false, per: {} };
      const cfg = k => S.split ? { bars: S.bars, ts: S.ts, feel: S.feel, key: S.key, ...(S.per[k] || {}) } : { bars: S.bars, ts: S.ts, feel: S.feel, key: S.key };
      const minor = song.mode === 'minor', kLabel = k => pretty(k) + (minor ? 'm' : '');
      const keySel = (cur, kk) => `<select class="input arr-key" ${kk ? `data-kk="${kk}"` : ''}>${KEY_ROOTS.map(r => { const sh = keyShift(song.key || 'C', r); return `<option value="${r}" ${keyShift(r, cur) === 0 ? 'selected' : ''}>${kLabel(r)} ${sh ? (sh <= 6 ? '(+' + sh + ' 전조)' : '(−' + (12 - sh) + ' 전조)') : '(곡 키 그대로)'}</option>`; }).join('')}</select>`;
      const rowsFor = (c, kk) => { const dk = kk ? ` data-kk="${kk}"` : ''; const sg = (key, list, cur) => `<div class="seg arr-seg">${list.map(([v, n]) => `<button type="button" data-${key}="${v}"${dk} class="${String(v) === String(cur) ? 'on' : ''}">${n}</button>`).join('')}</div>`;
        return `<div class="arr-row"><b>마디</b>${sg('bars', [[4, '4마디'], [8, '8마디'], [16, '16마디']], c.bars)}</div>
          <div class="arr-row"><b>박자</b>${sg('ts', [['4/4', '4/4'], ['3/4', '3/4'], ['6/8', '6/8'], ['12/8', '12/8']], c.ts)}</div>
          <div class="arr-row"><b>느낌</b>${sg('feel', ARR_FEELS, c.feel)}</div>
          <div class="arr-row"><b>키</b>${keySel(c.key, kk)}</div>`; };
      if (!S.kinds.length) S.kinds = ['intro'];
      let results = null, busy = '', playing = '';
      const kindOrder = ks => ARR_KINDS.map(x => x[0]).filter(k => ks.includes(k));
      const posOf = () => S.pos || (S.kinds.length === 1 && S.kinds[0] === 'intro' ? 'top' : 'bottom');
      const kname = k => ARR_KINDS.find(x => x[0] === k)[1].replace('AI ', '');
      const body = h('<div class="arr-dlg"></div>');
      const seg = (key, list, cur) => `<div class="seg arr-seg">${list.map(([k, n]) => `<button type="button" data-${key}="${k}" class="${String(k) === String(cur) ? 'on' : ''}">${n}</button>`).join('')}</div>`;
      const paint = () => {
        body.innerHTML = `
          <div class="arr-kinds">${ARR_KINDS.map(([k, n]) => `<button type="button" class="arr-kind ${S.kinds.includes(k) ? 'on' : ''}" data-kind="${k}"><i data-lucide="${S.kinds.includes(k) ? 'check-circle-2' : k === 'intro' ? 'sunrise' : k === 'inter' ? 'repeat' : 'flag'}"></i>${n}</button>`).join('')}</div>
          <p class="muted small" style="margin:-4px 0 8px">여러 개를 골라 한꺼번에 만들 수 있어요(빈 페이지처럼 공간이 넓을 때 좋아요).</p>
          ${S.kinds.length > 1 ? `<label class="arr-split"><input type="checkbox" class="arr-split-chk" ${S.split ? 'checked' : ''}> 인트로·인터루드·엔딩마다 마디·박자·느낌·키(전조) 따로 정하기</label>` : ''}
          ${S.split && S.kinds.length > 1 ? kindOrder(S.kinds).map(k => `<div class="arr-per"><div class="arr-per-t">${esc(kname(k))}</div>${rowsFor(cfg(k), k)}</div>`).join('') : rowsFor(cfg('all'))}
          <div class="arr-row"><b>파트</b><div class="arr-parts">${ARR_PARTS.map(([k, n]) => `<button type="button" class="chip ${S.parts.includes(k) ? 'on' : ''}" data-part="${k}">${n}</button>`).join('')}</div></div>
          <div class="arr-row"><b>넣을 곳</b>${seg('pos', [['top', '⬆ 위 여백'], ['body', '📄 본문'], ['bottom', '⬇ 아래 여백']], posOf())}</div>
          <p class="muted small" style="margin:6px 0 10px">곡 키 <b>${esc(song.key ? pretty(song.key) + (song.mode === 'minor' ? 'm' : '') : '없음(C로)')}</b> · ♩=${+song.bpm || '?'} — 악보 그림과 코드 따기·악보에 찍은 코드를 참고해요.${posOf() === 'body' ? ' 본문은 이 페이지 안 빈 곳부터 차례로 넣고, 넘치면 아래 여백으로 이어져요.' : ''}</p>
          <button type="button" class="btn primary arr-go" ${busy ? 'disabled' : ''} style="width:100%"><i data-lucide="sparkles"></i>${busy ? `AI가 ${esc(busy)} 만드는 중… (30초~1분)` : results ? '다시 만들기' : `${S.kinds.length > 1 ? S.kinds.length + '개 한꺼번에 ' : ''}만들기`}</button>
          ${results ? results.map(({ kind, a }) => `<div class="arr-result">
            <div class="arr-src ${a.via === 'ai' ? 'ai' : ''}"><span><b class="arr-kname">${esc(kname(kind))}</b><small class="arr-cfg">${a.bars}마디 · ${a.ts} · ${esc(kLabel(a.key || song.key || 'C'))}${keyShift(song.key || 'C', a.key || song.key || 'C') ? ' (전조)' : ''}</small>  ${a.via === 'ai' ? '✨ AI가 악보를 보고 만들었어요' : '🎼 앱 안 규칙으로 만들었어요'}</span>${a.why ? `<small>${esc(a.why)}</small>` : ''}${a.comment ? `<small>${esc(a.comment)}</small>` : ''}</div>
            <div class="arr-chords">${a.chords.map((c, i) => `<span><em>${i + 1}</em>${esc(c.split(/\s+/).map(pretty).join(' '))}</span>`).join('')}</div>
            <button type="button" class="btn ghost sm arr-play" data-k="${kind}"><i data-lucide="${playing === kind ? 'square' : 'play'}"></i>${playing === kind ? '멈추기' : esc(kname(kind)) + ' 전체 듣기'}</button></div>`).join('') + `
            <div class="arr-acts">${results.length > 1 ? `<button type="button" class="btn ghost arr-play-all"><i data-lucide="${playing === '*' ? 'square' : 'play'}"></i>${playing === '*' ? '멈추기' : '이어서 미리 듣기'}</button>` : '<span></span>'}
            <button type="button" class="btn primary arr-put"><i data-lucide="file-plus-2"></i>${results.length > 1 ? results.length + '개 모두 ' : ''}악보에 넣기</button></div>` : ''}`;
        icons();
      };
      paint();
      const m = modal({ title: '✨ AI 반주 만들기', body, className: 'ts-modal arr-modal', actions: [{ label: '닫기', cls: 'ghost' }], onClose: () => { stopFill(); playing = ''; } });
      const saveArr = () => { localStorage.setItem('arrKinds', S.kinds.join(',')); ['bars', 'ts', 'feel'].forEach(k => localStorage.setItem('arr' + k[0].toUpperCase() + k.slice(1), S[k])); localStorage.setItem('arrParts2', S.parts.join(',')); };
      const playChain = (list, i = 0) => { if (i >= list.length) { playing = ''; if (body.isConnected) paint(); return; } previewArr(list[i].a, () => setTimeout(() => playChain(list, i + 1), 400)); };
      body.addEventListener('change', e => {
        const ks = e.target.closest('.arr-key');
        if (ks) { if (ks.dataset.kk) { (S.per[ks.dataset.kk] = S.per[ks.dataset.kk] || {}).key = ks.value; } else S.key = ks.value; results = null; stopFill(); playing = ''; paint(); return; }
        if (e.target.closest('.arr-split-chk')) { S.split = e.target.checked; if (S.split) kindOrder(S.kinds).forEach(k => { S.per[k] = { ...cfg('all'), ...(S.per[k] || {}) }; }); results = null; paint(); }
      });
      body.addEventListener('click', async e => {
        const t = e.target.closest('[data-kind],[data-bars],[data-ts],[data-feel],[data-pos],[data-part]');
        if (t && t.dataset.kk && !t.dataset.kind) {   // 종류마다 따로
          const k = t.dataset.kk, o = S.per[k] = S.per[k] || {};
          if (t.dataset.bars) o.bars = +t.dataset.bars; if (t.dataset.ts) o.ts = t.dataset.ts; if (t.dataset.feel) o.feel = t.dataset.feel;
          results = null; stopFill(); playing = ''; paint(); return;
        }
        if (t) {
          if (t.dataset.kind) { const k = t.dataset.kind; S.kinds = S.kinds.includes(k) ? (S.kinds.length > 1 ? S.kinds.filter(x => x !== k) : S.kinds) : kindOrder([...S.kinds, k]); }
          if (t.dataset.bars) S.bars = +t.dataset.bars; if (t.dataset.ts) S.ts = t.dataset.ts; if (t.dataset.feel) S.feel = t.dataset.feel; if (t.dataset.pos) S.pos = t.dataset.pos;
          if (t.dataset.part) { const p = t.dataset.part; S.parts = S.parts.includes(p) ? S.parts.filter(x => x !== p) : ARR_PARTS.map(x => x[0]).filter(x => x === p || S.parts.includes(x)); }
          saveArr();
          if (!t.dataset.pos && !t.dataset.part) results = null;
          stopFill(); playing = ''; paint(); return;
        }
        if (e.target.closest('.arr-go')) {
          if (!S.parts.length) { toast('파트를 하나 이상 골라 주세요'); return; }
          let images = [];
          try { const { blob } = await loadPageImage(song.pages[0]); images = [{ data: await blobToBase64(await pageJpeg(blob)), mime: 'image/jpeg' }]; } catch {}
          const out = [];
          for (const kind of kindOrder(S.kinds)) {
            busy = kname(kind); paint();
            const c = cfg(kind), mode = song.mode || 'major';
            const spec = { kind, bars: c.bars, ts: c.ts, feel: c.feel, parts: S.parts, key: c.key, mode, bpm: +song.bpm || 0, title: song.title || '', songForm: song.songForm || '',
              chords: transposeChords(arrSourceChords(kind), song.key || 'C', c.key, mode), songKey: song.key || '' };
            try { out.push({ kind, c, a: await makeArrangement(spec, { images, useAI: navigator.onLine }) }); } catch (err) { toast(String(err.message || err), 'error'); }
          }
          busy = ''; results = out.length ? out : null; paint(); return;
        }
        const pb = e.target.closest('.arr-play');
        if (pb && results) {
          const k = pb.dataset.k; stopFill();
          if (playing === k) { playing = ''; paint(); return; }
          playing = k; paint(); previewArr(results.find(r => r.kind === k).a, () => { if (playing === k) { playing = ''; if (body.isConnected) paint(); } }); return;
        }
        if (e.target.closest('.arr-play-all') && results) {
          stopFill(); if (playing === '*') { playing = ''; paint(); return; }
          playing = '*'; paint(); playChain(results); return;
        }
        if (e.target.closest('.arr-put') && results) {
          stopFill(); playing = '';
          const putBtn = e.target.closest('.arr-put'); if (putBtn.disabled) return; putBtn.disabled = true; putBtn.innerHTML = '<i data-lucide="loader"></i>악보에 넣는 중…'; icons();
          const pos = posOf(), order = pos === 'top' ? [...results].reverse() : results;   // 위 여백은 거꾸로 넣어야 인트로가 맨 위
          let ok = 0;
          for (const { kind, a } of order) {
            const k2 = a.key || song.key || '', shifted = k2 && keyShift(song.key || 'C', k2);
            const title = `${kname(kind)} · ${a.bars}마디 · ${k2 ? kLabel(k2) + (shifted ? '(전조)' : '') + ' · ' : ''}${a.ts}`;
            if (await insertArrangement(a, S.parts.filter(p => (a[p] || []).length), pos, title)) ok++; else break;
          }
          putBtn.disabled = false;
          if (ok) {
            m.close(); markDirty();
            toast(`${results.map(r => kname(r.kind)).join('·')}을(를) ${pos === 'top' ? '위 여백' : pos === 'body' ? '본문' : '아래 여백'}에 넣었어요. 악보 위 제목(예: 「${kname(results[0].kind)} · …」)을 누르면 「${kname(results[0].kind)} 전체 듣기」로 그 부분 전체를 들을 수 있어요`, 'ok');
          }
        }
      });
    }
    $('.ai-arr-btn', el).onclick = () => { if (el._cancelStaffArm) el._cancelStaffArm(); openArrange(); };
    function placeDrum(p, silent) {
      const s = staffAt(p), t = drumRh;
      const g = s ? s.gap : unit() * 15;
      const d = DRUMS.find(x => x[0] === drumPart) || DRUMS[2];
      let y = p.y, down = false, headS = 'n';
      if (t === 'accent') y = s ? Math.min(p.y, s.top - g * 1.5) : p.y;
      else if (isRest(t)) y = s ? s.top + 2 * g : p.y;
      else { y = s ? s.top + d[2] * g / 2 : p.y; down = d[4]; headS = d[3]; }
      const objs = buildNote(t, g, { color, down: hasStem(t) && down, head: headS });
      if (s && !isRest(t) && t !== 'accent') {
        const F = fabric, lw = Math.max(1, g * 0.1);
        for (let ly = s.top - g; ly >= y - 0.01; ly -= g) objs.push(new F.Line([-g, ly - y, g, ly - y], { stroke: color, strokeWidth: lw, selectable: false }));
        for (let ly = s.top + 5 * g; ly <= y + 0.01; ly += g) objs.push(new F.Line([-g, ly - y, g, ly - y], { stroke: color, strokeWidth: lw, selectable: false }));
        if (d[0] === 'ohh') objs.push(new F.Circle({ left: 0.46 * g, top: -4.1 * g, radius: 0.38 * g, originX: 'center', originY: 'center', fill: '', stroke: color, strokeWidth: 0.13 * g, selectable: false }));
      }
      const grp = noteGroup(objs, t, { g, down: hasStem(t) && down, head: headS }, p.x, y); grp.drumPart = drumPart; if (drumVel !== 0.8) grp.drumVel = drumVel; if (drumFlam) grp.drumFlam = 1; if (drumBeat != null) grp.dBeat = drumBeat;
      prepObj(grp); canvas.add(grp); canvas.requestRenderAll();
      if (!silent && !isRest(t) && t !== 'accent') playDrum(drumPart);   // 넣은 드럼 소리
    }

    // 이 위치를 덮는 5선지(내가 넣은 오선지) 찾기
    function staffAt(p) {
      for (const o of canvas.getObjects().slice().reverse()) {
        if (!o.staff || !o.visible || o.angle) continue;
        const r = o.getBoundingRect(true, true);
        const sw = ((o._objects && o._objects[0] && o._objects[0].strokeWidth) || 0) * (o.scaleY || 1);
        if (o.staffTab) {
          const n = o.staffTab, gap = o.sGap ? o.sGap * (o.scaleY || 1) : (r.height - sw) / (n - 1), top = r.top + sw / 2;
          if (gap > 0 && p.x >= r.left - gap && p.x <= r.left + r.width + gap && p.y >= top - gap * 1.5 && p.y <= top + gap * (n - 1) + gap * 1.5) return { top, gap, lines: n, tab: n };
          continue;
        }
        if (o.staffLines === 1) {
          const gap = (r.height - sw) / 2, line = r.top + r.height / 2;
          if (gap > 0 && p.x >= r.left - gap && p.x <= r.left + r.width + gap && p.y >= line - gap * 3 && p.y <= line + gap * 3) return { top: line, gap, lines: 1 };
          continue;
        }
        const top = r.top + sw / 2, gap = (r.height - sw) / 4;
        if (gap <= 0) continue;
        if (p.x >= r.left - gap && p.x <= r.left + r.width + gap && p.y >= top - gap * 4 && p.y <= top + gap * 8) return { top, gap, drum: !!o.staffDrum };
      }
      // 새 악보 만들기로 그린 악보의 오선(그림 속 오선): 가장 가까운 줄
      let best = null, bd = Infinity;
      ((song.pages[page] || {}).staves || []).forEach(st => {
        const g = st.gap, d = Math.abs(p.y - (st.top + 2 * g));
        if (p.x >= st.x0 - g && p.x <= st.x1 + g && p.y >= st.top - g * 5 && p.y <= st.top + g * 9 && d < bd) { bd = d; best = { top: st.top, gap: g, drum: st.drum }; }
      });
      return best;
    }
    // 오선지 위 자리 이름(줄·칸) + 높은음자리 기준 음이름
    function posLabel(k) {
      const ord = ['첫째', '둘째', '셋째', '넷째', '다섯째'];
      let where;
      if (k >= 0 && k <= 8) where = k % 2 === 0 ? `${ord[4 - k / 2]} 줄` : `${ord[(7 - k) / 2]} 칸`;
      else if (k < 0) where = k % 2 === 0 ? `위 덧줄 ${-k / 2}` : (k === -1 ? '맨 윗줄 위' : `위 덧줄 ${(-k - 1) / 2} 위`);
      else where = k % 2 === 0 ? `아래 덧줄 ${(k - 8) / 2}` : (k === 9 ? '맨 아랫줄 아래' : `아래 덧줄 ${(k - 9) / 2} 아래`);
      const L = ['F', 'E', 'D', 'C', 'B', 'A', 'G'][((k % 7) + 7) % 7], oct = 5 - Math.floor((k + 3) / 7);
      const sol = { C: '도', D: '레', E: '미', F: '파', G: '솔', A: '라', B: '시' }[L];
      return { where, pitch: `${sol} ${L}${oct}` };
    }
    // 음표 자리 계산(오선지에 맞춰 붙이기)
    function noteSpot(p) {
      const t = armedNote, s = staffAt(p);
      const g = s ? s.gap : unit() * 15;
      let x = p.x, y = p.y, down = false, k = null;
      if (s && s.lines === 1) { y = s.top; down = false; }
      else if (s) {
        const mid = s.top + 2 * g;
        if (isRest(t)) y = t === 'rw' ? s.top + g : mid;
        else if (STAFF_MARKS.has(t)) y = mid;
        else { k = Math.round((p.y - s.top) / (g / 2)); y = s.top + k * (g / 2); }
        down = y <= mid + 0.01;
      }
      return { t, s, g, x, y, down, k };
    }
    // ---- 누르고 끌어서 자리 잡기: 줄·칸을 지날 때마다 살짝 진동, 손을 떼면 놓임 ----
    let ghost = null;
    const pitchTip = h('<div class="pitch-tip" hidden></div>');
    stage.append(pitchTip);
    function showGhost(p) {
      const sp = noteSpot(p);
      const key = `${sp.y}|${sp.down}|${sp.s ? 1 : 0}`;
      if (!ghost || ghost.key !== key) {
        if (ghost && ghost.key && ghost.s && sp.s && ghost.y !== sp.y) { try { navigator.vibrate && navigator.vibrate(9); } catch {} pitchTip.classList.remove('pulse'); void pitchTip.offsetWidth; pitchTip.classList.add('pulse'); }
        if (ghost) { restoring = true; canvas.remove(ghost.grp); restoring = false; }
        const grp = buildPlaced(sp);
        grp.set({ opacity: 0.5, selectable: false, evented: false, excludeFromExport: true });
        restoring = true; canvas.add(grp); restoring = false;
        ghost = { grp, key, y: sp.y, s: !!sp.s, x0: sp.x };
      } else {
        ghost.grp.set({ left: ghost.grp.left + (sp.x - ghost.x0) }); ghost.x0 = sp.x; ghost.grp.setCoords();
      }
      ghost.sp = sp;
      canvas.requestRenderAll();
      // 자리 안내(오선지 안에서만)
      if (sp.k != null && !(sp.s && sp.s.drum)) {
        const L = posLabel(sp.k), v = canvas.viewportTransform, cr = canvas.upperCanvasEl.getBoundingClientRect(), sr = stage.getBoundingClientRect();
        pitchTip.innerHTML = `<b>${L.pitch}</b><span>${L.where}</span>`;
        pitchTip.hidden = false;
        pitchTip.style.left = (sp.x * v[0] + v[4] + cr.x - sr.x) + 'px';
        pitchTip.style.top = (sp.y * v[3] + v[5] + cr.y - sr.y) + 'px';
      } else pitchTip.hidden = true;
    }
    function endGhost(commit) {
      if (!ghost) return;
      const sp = ghost.sp;
      restoring = true; canvas.remove(ghost.grp); restoring = false;
      ghost = null; pitchTip.hidden = true;
      if (commit && sp) {
        const grp = buildPlaced(sp); prepObj(grp); canvas.add(grp);
        if (sp.k != null && !(sp.s && sp.s.drum) && isPitched(sp.t)) playMidi(kMidi(sp.k));   // 넣은 음 소리(조표 반영)
      }
      canvas.requestRenderAll();
    }
    function buildPlaced({ t, s, g, x, y, down }) {
      const objs = buildNote(t, g, { color, down: hasStem(t) && down });
      if (s && s.lines !== 1 && (hasStem(t) || t === 'w')) {        // 덧줄
        const F = fabric, lw = Math.max(1, g * 0.1);
        for (let ly = s.top - g; ly >= y - 0.01; ly -= g) objs.push(new F.Line([-g, ly - y, g, ly - y], { stroke: color, strokeWidth: lw, selectable: false }));
        for (let ly = s.top + 5 * g; ly <= y + 0.01; ly += g) objs.push(new F.Line([-g, ly - y, g, ly - y], { stroke: color, strokeWidth: lw, selectable: false }));
      }
      return noteGroup(objs, t, { g, down: hasStem(t) && down, head: 'n' }, x, y);
    }
    function placeNote(p) {
      const t = armedNote, s = staffAt(p);
      const g = s ? s.gap : unit() * 15;
      let x = p.x, y = p.y, down = false;
      if (s && s.lines === 1) { y = s.top; down = false; }     // 리듬 1줄: 모두 줄 위에, 기둥은 위로
      else if (s) {
        const mid = s.top + 2 * g;
        if (isRest(t)) y = t === 'rw' ? s.top + g : mid;
        else if (STAFF_MARKS.has(t)) y = mid;
        else y = s.top + Math.round((p.y - s.top) / (g / 2)) * (g / 2);
        down = y <= mid + 0.01;
      }
      const objs = buildNote(t, g, { color, down: hasStem(t) && down });
      if (s && s.lines !== 1 && (hasStem(t) || t === 'w')) {        // 덧줄
        const F = fabric, lw = Math.max(1, g * 0.1);
        for (let ly = s.top - g; ly >= y - 0.01; ly -= g) objs.push(new F.Line([-g, ly - y, g, ly - y], { stroke: color, strokeWidth: lw, selectable: false }));
        for (let ly = s.top + 5 * g; ly <= y + 0.01; ly += g) objs.push(new F.Line([-g, ly - y, g, ly - y], { stroke: color, strokeWidth: lw, selectable: false }));
      }
      const grp = noteGroup(objs, t, { g, down: hasStem(t) && down, head: 'n' }, x, y);
      prepObj(grp); canvas.add(grp); canvas.requestRenderAll();
    }

    // ---- 믹스 곡: 첫 쪽 맨 위 「원래 곡 제목(믹스)」 줄(보여 주기만, 저장 안 함 — 프레젠테이션·출력·공유도 같은 줄) ----
    function placeMixHead() {
      canvas.getObjects().filter(o => o.mixHead).forEach(o => canvas.remove(o));
      if (!song.mixOf || page !== 0) return false;
      const sfo = canvas.getObjects().find(o => o.sf);
      const col = sfo && sfo.sfColorSet ? sfo.fill : SF_DEFAULT;
      const hb = new fabric.Textbox(String(song.title || ''), { fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fontWeight: '900', textAlign: 'center', fill: col,   // 배경 없이(옆 템포 표시를 가리지 않게)
        fontSize: unit() * 34, width: imgW * 0.92, left: imgW * 0.04, selectable: false, evented: false, erasable: false });
      hb.initDimensions && hb.initDimensions();
      hb.set('top', -hb.height - imgH * 0.006); hb._temp = true; hb.mixHead = true;   // 악보 바로 위
      canvas.add(hb); canvas.moveTo(hb, canvas.getObjects().filter(o => o.pageExt).length);   // 늘린 여백 바로 위(템포·주석은 그 위에)
      if (sfo && (sfo.sfPos || 'top') === 'top') { sfo.set('top', hb.top - sfo.height * (sfo.scaleY || 1) - imgH * 0.006); sfo.setCoords(); }   // 송폼은 그 위(맨 위)
      canvas.requestRenderAll();
      return true;
    }
    // ---- 곡의 송폼·템포를 첫 페이지 주석에 바로 반영 ----
    // 송폼 글자상자 · ♩=템포 표시를 곡 정보와 같게(없으면 새로 넣음). autosave면 바로 저장
    function applySongMeta(autosave) {
      if (page !== 0 || !pageLoaded || (anno && anno.owner)) return false;
      let changed = false;
      // 템포
      const tmp = canvas.getObjects().find(o => o.tempo);
      if (+song.bpm > 0) {
        const txt = tempoText(song.bpm);
        if (tmp) { if (tmp.text !== txt) { tmp.set({ text: txt, styles: {} }); tmp.initDimensions && tmp.initDimensions(); changed = true; } }
        else if (song.tempoMark !== false) {
          fabric.util.enlivenObjects([tempoObject(song, imgW)], ([o]) => { prepObj(o); canvas.add(o); canvas.requestRenderAll(); });
          changed = true;
        }
      }
      // 송폼
      let sfo = canvas.getObjects().find(o => o.sf); const form = songFormOf(song);
      if (sfo && song.mixOf && String(sfo.text || '').trim() === (song.mixPart || '')) { canvas.remove(sfo); sfo = null; changed = true; }   // 믹스 부분 이름(C 등)이 송폼으로 들어가 있던 것 정리
      if (form) {
        if (sfo) { if (sfo.text !== form) { sfo.set({ text: form, styles: {} }); placeSongForm(sfo, sfo.sfPos || 'top'); changed = true; } }
        else {
          const o = new fabric.Textbox(form, { fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fontWeight: '900', textAlign: 'center', backgroundColor: 'rgba(255,255,255,0.9)', erasable: false,
            fill: localStorage.getItem('sfColor4') || SF_DEFAULT, fontSize: unit() * FONT_SIZES[3] });
          o.sfColorSet = (localStorage.getItem('sfColor4') || SF_DEFAULT) !== SF_DEFAULT;
          o.sf = true; prepObj(o); canvas.add(o); placeSongForm(o, localStorage.getItem('sfPos') || 'top'); canvas.sendToBack(o); changed = true;
        }
      }
      if (changed) { canvas.requestRenderAll(); if (autosave) { markDirty(); save(true); } }
      return changed;
    }
    // 메트로놈 「곡 템포로 저장」 · 곡 정보 저장 등 다른 곳에서 곡이 바뀌면
    const onSongUpdated = async ev => {
      const d = ev.detail || {}; if (d.id !== song.id) return;
      const fresh = await getSong(song.id); if (fresh) Object.assign(song, fresh);
      if (applySongMeta(true)) toast(page === 0 ? '곡 정보의 송폼·템포를 악보에 바로 넣었어요' : '', 'ok');
    };
    window.addEventListener('sela-song-updated', onSongUpdated);
    el.addEventListener('editor-closed', () => window.removeEventListener('sela-song-updated', onSongUpdated));

    // ---- 곡 정보 수정(제목·키·유튜브·송폼·가사…) ----
    const openSongInfo = async () => {
      const { editSongInfo } = await import('./library.js');
      const cur = (await getSong(song.id)) || song;
      const r = await editSongInfo(cur, { lockPages: true });
      if (r !== 'saved') return;
      const fresh = await getSong(song.id); if (fresh) Object.assign(song, fresh);
      $('.ed-title b', el).textContent = song.title;
      $('.ed-title .badge', el).textContent = keyName(song.key, song.mode);
      const oldYt = $('.ed-top .yt-btn', el);
      if (oldYt) { const nb = h(ytButton(song, { cls: 'ed-yt' })); oldYt.replaceWith(nb); }
      if (!applySongMeta(true)) toast('곡 정보를 바꿨어요', 'ok'); else toast('곡 정보를 바꾸고 송폼·템포를 악보에 넣었어요', 'ok');
      // 「악보에서 자동 채우기」를 했으면 섹션 표시도 이어서(아직 없을 때)
      if (window.__selaAutoFilled === song.id) {
        window.__selaAutoFilled = null;
        if (song.songForm && !canvas.getObjects().some(o => o.sfMark)) { if (await aiSectionMarks(song.songForm)) { markDirty(); save(true); } }
      }
    };
    $('.ed-title', el).onclick = openSongInfo;

    // ---- 펜으로 문질러 지우기(스크래치): 펜 옆 버튼 신호를 안 주는 기기(갤럭시 일부)도 지울 수 있게 ----
    // 같은 자리를 펜으로 지그재그로 여러 번 문지르면, 그 아래 주석을 지우고 문지른 선도 없앰
    function scribbleTargets(p) {
      const pts = [];
      (p.path || []).forEach(c => { const n = c.length; if (n >= 3) pts.push([c[n - 2], c[n - 1]]); });
      const info = scribbleInfo(pts);
      if (!info.ok) return null;
      const pad = Math.max(4, (p.strokeWidth || 2) / 2);
      const box = { l: info.box.left - pad, t: info.box.top - pad, r: info.box.left + info.box.w + pad, b: info.box.top + info.box.h + pad };
      const inBox = (x, y) => x >= box.l && x <= box.r && y >= box.t && y <= box.b;
      const hit = canvas.getObjects().filter(o => {
        if (o === p || o._temp || o._ref || o.sf || o.visible === false) return false;
        const r = o.getBoundingRect(true, true);
        if (r.left > box.r || r.left + r.width < box.l || r.top > box.b || r.top + r.height < box.t) return false;
        // 선(펜·형광펜): 선이 문지른 자리를 실제로 지나가면 지움 (긴 선의 일부만 문질러도 OK)
        if (o.type === 'path' && o.path) {
          const m = o.calcTransformMatrix(), off = o.pathOffset || { x: 0, y: 0 };
          let px = null, py = null;
          for (const c of o.path) {
            const n = c.length; if (n < 3) continue;
            const q = fabric.util.transformPoint({ x: c[n - 2] - off.x, y: c[n - 1] - off.y }, m);
            if (inBox(q.x, q.y)) return true;
            if (px !== null) { // 점 사이가 멀면 중간점도 확인
              const mx = (px + q.x) / 2, my = (py + q.y) / 2; if (inBox(mx, my)) return true;
            }
            px = q.x; py = q.y;
          }
          return false;
        }
        // 글자·도장·도형: 가운데가 문지른 자리 안이거나 20% 이상 겹치면 지움
        const ix = Math.max(0, Math.min(r.left + r.width, box.r) - Math.max(r.left, box.l));
        const iy = Math.max(0, Math.min(r.top + r.height, box.b) - Math.max(r.top, box.t));
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        return inBox(cx, cy) || (ix * iy) >= r.width * r.height * 0.2;
      });
      return hit.length ? hit : null;
    }
    let lastPenType = '';
    stage.addEventListener('pointerdown', e => { lastPenType = e.pointerType; }, true);
    // 펜·형광펜이 처음 닿은 자리(캔버스 좌표) — 형광펜 위치 보정에 씀
    let drawDown = null;
    canvas.on('mouse:down:before', o => { drawDown = (tool === 'hl' || tool === 'pen') ? canvas.getPointer(o.e) : null; });
    canvas.on('path:created', e => {
      const p = e.path;
      if (discardNext) { discardNext = false; canvas.remove(p); return; }
      if (tool === 'pen' && lastPenType === 'pen' && localStorage.getItem('scribbleErase') !== '0') {
        const hit = scribbleTargets(p);
        if (hit) {
          const locked = hit.filter(o => o._old && lockBase());
          const ok = hit.filter(o => !(o._old && lockBase()));
          restoring = true; canvas.remove(p); ok.forEach(o => canvas.remove(o)); restoring = false;
          canvas.requestRenderAll(); pushHist();
          if (locked.length) blockedErase();
          if (ok.length) toast(`문질러서 ${ok.length}개 지웠어요 (↶ 되돌리기 가능)`, 'ok');
          return;
        }
      }
      if (tool === 'hl') {
        p.hl = true; p.globalCompositeOperation = alpha.hl >= 100 ? 'source-over' : 'multiply';
        // 위치 보정: 선 시작점이 펜이 처음 닿은 자리와 어긋났으면(기기에 따라 오른쪽 아래로 밀림) 그만큼 되돌림
        try {
          const c0 = (p.path || [])[0];
          if (drawDown && c0 && c0.length >= 3) {
            const off = p.pathOffset || { x: 0, y: 0 };
            const a0 = fabric.util.transformPoint({ x: c0[1] - off.x, y: c0[2] - off.y }, p.calcTransformMatrix());
            const dx = drawDown.x - a0.x, dy = drawDown.y - a0.y, lim = hlWidth() * 2;
            if ((dx || dy) && Math.abs(dx) < lim && Math.abs(dy) < lim) { p.set({ left: p.left + dx, top: p.top + dy }); p.setCoords(); }
          }
        } catch {}
      }
      prepObj(p);
    });
    canvas.on('object:added', e => { if (!restoring && !e.target._temp) pushHist(); });
    // 템포 자동 주석을 지우면 이 곡은 다음부터 자동으로 넣지 않음(템포를 새로 저장하면 다시 넣음)
    canvas.on('object:removed', e => { if (!restoring && e.target && e.target.tempo && song.tempoMark !== false) { song.tempoMark = false; getSong(song.id).then(s => { if (s) { s.tempoMark = false; return saveSong(s); } }).catch(() => {}); } });
    // 🧰 도구(코드 따기 등)에서 보낸 글자를 지금 보이는 자리 가운데에 주석으로
    const onToolText = ev => {
      const text = ev.detail && ev.detail.text; if (!text) return;
      const inv = fabric.util.invertTransform(canvas.viewportTransform);
      const c = fabric.util.transformPoint({ x: canvas.getWidth() / 2, y: canvas.getHeight() * 0.35 }, inv);
      const w = Math.min(canvas.getWidth() * 0.9 / canvas.getZoom(), unit() * 900);
      const o = new fabric.Textbox(text, { left: c.x, top: c.y, originX: 'center', originY: 'top', width: w, fontSize: fontSize() * 0.95, lineHeight: 1.35,
        fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fontWeight: '800', fill: '#3b3790', backgroundColor: 'rgba(255,255,255,0.88)' });
      prepObj(o); canvas.add(o); canvas.setActiveObject(o); canvas.requestRenderAll();
      toast('코드 진행을 주석으로 넣었어요 — 끌어서 옮기고, 한 번 더 누르면 고칠 수 있어요', 'ok');
    };
    window.addEventListener('sela-insert-text', onToolText);
    el.addEventListener('editor-closed', () => window.removeEventListener('sela-insert-text', onToolText));
    canvas.on('object:modified', () => pushHist());
    // 악보(그림) 밖은 밝은 파스텔 색(또는 회색)으로 칠해 구분
    const applyStageBg = () => { const b = edBg(); stage.style.background = b.id === 'gray' ? '' : b.c; };
    applyStageBg();
    $('.bg-pick', el).onclick = ev => {
      const old = $('.bg-pop', el); if (old) { old.remove(); return; }
      const cur = edBg().id;
      const pop = h(`<div class="bg-pop"><b>악보 바깥 배경</b><div class="bg-sw">${ED_BGS.map(b => `<button class="${b.id === cur ? 'on' : ''}" data-bg="${b.id}" style="--c:${b.c}" title="${b.n}"><i></i><span>${b.n}</span></button>`).join('')}</div></div>`);
      el.append(pop);
      const r = ev.currentTarget.getBoundingClientRect();
      pop.style.left = Math.min(r.left, innerWidth - 250) + 'px'; pop.style.top = Math.min(r.bottom + 6, innerHeight - 190) + 'px';
      const off = e2 => { if (!pop.contains(e2.target) && !e2.target.closest('.bg-pick')) { pop.remove(); document.removeEventListener('pointerdown', off, true); } };
      setTimeout(() => document.addEventListener('pointerdown', off, true));
      pop.onclick = e2 => { const b = e2.target.closest('[data-bg]'); if (!b) return; localStorage.setItem('edBg', b.dataset.bg); $$('[data-bg]', pop).forEach(x => x.classList.toggle('on', x === b)); applyStageBg(); canvas.requestRenderAll(); };
    };
    canvas.on('after:render', () => {
      if (!imgW || !imgH) return;
      const ctx = canvas.getContext(), v = canvas.viewportTransform;
      const [t0, b0] = contentY(), [l0, r0] = contentX();   // 종이 = 악보 + 위·아래·왼쪽·오른쪽 여백
      const x = v[4] + l0 * v[0], y = v[5] + t0 * v[3], w = (r0 - l0) * v[0], hh = (b0 - t0) * v[3];
      const W = canvas.getWidth(), H = canvas.getHeight();
      const dark = document.documentElement.dataset.theme === 'dark';
      const bg = edBg();
      if (bg.id !== 'gray') {                    // 파스텔: 바깥을 밝은 색으로 덮고 종이 그림자
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(x, y, w, hh);
        ctx.fillStyle = bg.c; ctx.fill('evenodd');
        ctx.shadowColor = 'rgba(60,40,120,.22)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 3;
        ctx.lineWidth = 1; ctx.strokeStyle = bg.line; ctx.strokeRect(x - .5, y - .5, w + 1, hh + 1);
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(x, y, w, hh);
      ctx.fillStyle = dark ? 'rgba(0,0,0,.62)' : 'rgba(46,40,78,.42)';
      ctx.fill('evenodd');
      ctx.lineWidth = 1.5; ctx.strokeStyle = dark ? 'rgba(255,255,255,.35)' : 'rgba(46,40,78,.55)';
      ctx.strokeRect(x - .75, y - .75, w + 1.5, hh + 1.5);
      ctx.restore();
    });
    canvas.on('object:removed', e => { if (!restoring && !e.target._temp) pushHist(); });
    canvas.on('selection:created', updateBtns);
    canvas.on('selection:updated', updateBtns);
    canvas.on('selection:cleared', updateBtns);
    canvas.on('text:editing:exited', e => {
      const t = e.target;
      if (!t.text.trim()) { canvas.remove(t); return; }
      pushHist();
    });

    // 텍스트·도형·지우개
    let drag = null, erasing = false;
    canvas.on('mouse:down', opt => {
      if (navActive) return;
      const p = canvas.getPointer(opt.e);
      if (staffArm) { const after = staffArm.after; staffArm.after = null; const g = placeArmedStaff(p); if (g) { staffDrop = { g, after }; canvas.selection = false; } return; }
      if (tool === 'stamp') { if (armed) placeStamp(p); else toast('위에서 넣을 송폼 기호를 먼저 고르세요'); return; }
      if (tool === 'chord') { if (armedChord) { const before = new Set(canvas.getObjects()); placeChord(p); selectNew(before); } else toast('위에서 넣을 코드를 먼저 고르세요'); return; }
      if (tool === 'drum') { if (staffAt(p)) placeDrum(p); else toast('드럼 악보 줄 위를 눌러 주세요. 악보가 없으면 「＋ 마디 넣기」로 먼저 넣으세요'); return; }
      if (tool === 'tab') { const s0 = staffAt(p); if (s0 && s0.tab) tabMove(p); else toast('TAB 줄 위를 눌러 주세요. 악보가 없으면 「＋ 마디 넣기」로 먼저 넣으세요'); return; }
      if (tool === 'note') { if (armedNote) showGhost(p); else toast('음표 판에서 넣을 음표를 먼저 고르세요'); return; }
      if (tool === 'text') {
        if (opt.target && (opt.target.type === 'i-text' || opt.target.type === 'textbox')) return;
        const t = new fabric.IText('', { left: p.x, top: p.y - fontSize() / 2, fontSize: fontSize(), fill: color, fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fontWeight: '600' });
        prepObj(t); t.selectable = true; t.evented = true;
        restoring = true; canvas.add(t); restoring = false;
        canvas.setActiveObject(t); t.enterEditing(); t.hiddenTextarea && t.hiddenTextarea.focus();
      } else if (tool === 'objEraser') {
        erasing = true; eraseAt(opt);
      } else if ((tool === 'pen' || tool === 'hl') && straight[tool]) {   // 직선 모드
        const isHl = tool === 'hl';
        const o = new fabric.Line([p.x, p.y, p.x, p.y], { stroke: strokeColor(tool), strokeWidth: isHl ? hlWidth() : penWidth(), strokeLineCap: isHl ? 'butt' : 'round', fill: 'transparent', strokeUniform: true, selectable: false, evented: false, originX: 'center', originY: 'center' });   // 가운데 기준: 선 두께가 펜 끝 위아래로 똑같이
        o._temp = true; if (isHl) { o.hl = true; o.globalCompositeOperation = alpha.hl >= 100 ? 'source-over' : 'multiply'; }
        drag = { o, x: p.x, y: p.y, snap: true };
        canvas.add(o);
      } else if (['line', 'arrow', 'circle', 'rect'].includes(tool)) {
        const common = { stroke: color, strokeWidth: penWidth(), fill: (tool === 'circle' || tool === 'rect') ? fillFor(color, fillMode) : 'transparent', strokeLineCap: 'round', strokeUniform: true, _temp: true, selectable: false, evented: false };
        let o;
        if (tool === 'line' || tool === 'arrow') o = new fabric.Line([p.x, p.y, p.x, p.y], { ...common, originX: 'center', originY: 'center' });
        else if (tool === 'circle') o = new fabric.Ellipse({ ...common, left: p.x, top: p.y, rx: 1, ry: 1, originX: 'left', originY: 'top' });
        else o = new fabric.Rect({ ...common, left: p.x, top: p.y, width: 1, height: 1 });
        o._temp = true;
        if (tool === 'circle' || tool === 'rect') o.fillMode = fillMode;
        drag = { o, x: p.x, y: p.y };
        canvas.add(o);
      }
    });
    canvas.on('mouse:move', opt => {
      if (navActive) return;
      if (ghost && tool === 'note') { showGhost(canvas.getPointer(opt.e)); return; }
      if (tabGhost && tool === 'tab') { tabMove(canvas.getPointer(opt.e)); return; }
      if (tool === 'objEraser' && erasing) return eraseAt(opt);
      if (!drag) return;
      const p = canvas.getPointer(opt.e), o = drag.o;
      if (o.type === 'line') {
        let x2 = p.x, y2 = p.y;
        if (drag.snap) {   // 거의 가로·세로면 반듯하게
          const dx = x2 - drag.x, dy = y2 - drag.y, ang = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI);
          if (ang < 7 || ang > 173) y2 = drag.y; else if (Math.abs(ang - 90) < 7) x2 = drag.x;
        }
        o.set({ x2, y2 });
      }
      else if (o.type === 'ellipse') o.set({ left: Math.min(p.x, drag.x), top: Math.min(p.y, drag.y), rx: Math.abs(p.x - drag.x) / 2, ry: Math.abs(p.y - drag.y) / 2 });
      else o.set({ left: Math.min(p.x, drag.x), top: Math.min(p.y, drag.y), width: Math.abs(p.x - drag.x), height: Math.abs(p.y - drag.y) });
      o.setCoords(); canvas.requestRenderAll();
    });
    canvas.on('mouse:up', () => {
      if (ghost) { endGhost(true); return; }
      if (tabGhost) { tabEnd(true); return; }
      erasing = false;
      if (!drag) return;
      const o = drag.o; drag = null;
      restoring = true; canvas.remove(o); restoring = false;
      const tiny = (o.type === 'line' ? Math.hypot(o.x2 - o.x1, o.y2 - o.y1) : Math.max(o.width || o.rx * 2, o.height || o.ry * 2)) < unit() * 6;
      if (tiny) { canvas.requestRenderAll(); return; }
      let fin;
      if (tool === 'arrow') fin = arrowPath(o.x1, o.y1, o.x2, o.y2, color, penWidth());
      else { o._temp = false; delete o._temp; fin = o; }
      prepObj(fin);
      canvas.add(fin);
      canvas.requestRenderAll();
      if (tool === 'circle' || tool === 'rect') { setTool('select'); canvas.setActiveObject(fin); canvas.requestRenderAll(); }   // 동그라미·네모: 그린 뒤 선택·이동으로
    });
    function eraseAt(opt) {
      const t = canvas.findTarget(opt.e, true);
      if (t && t._old && lockBase()) { erasing = false; blockedErase(); return; }
      if (t && !t._temp) { canvas.remove(t); canvas.requestRenderAll(); }
    }

    // ---- 화면 이동·확대 (휠, 두 손가락, 손 도구, 펜 전용 모드) ----
    let navActive = false, discardNext = false;
    const ptrs = new Map();
    let nav = null;
    const upper = canvas.upperCanvasEl;
    const vpt = () => canvas.viewportTransform.slice();
    function startNav() {
      const pts = [...ptrs.values()];
      const c = pts.length === 2 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : pts[0];
      nav = { v: vpt(), c, d: pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0, n: pts.length };
    }
    function cancelDrawing(ev) {
      if (canvas._isCurrentlyDrawing) {
        discardNext = true;
        try { canvas._isCurrentlyDrawing = canvas.freeDrawingBrush.onMouseUp({ e: ev, pointer: canvas.getPointer(ev) }); } catch {}
        canvas._isCurrentlyDrawing = false;
        canvas.clearContext(canvas.contextTop);
      }
      if (drag) { restoring = true; canvas.remove(drag.o); restoring = false; drag = null; }
      erasing = false;
    }
    // ---- S펜 버튼(또는 펜 지우개 끝, PC는 마우스 오른쪽 버튼)을 누른 채 문지르면 지우기 ----
    // 갤럭시는 펜이 화면에 닿은 '뒤에' 버튼 신호가 오는 경우가 많아서, 그리는 도중에 버튼이 눌려도 지우기로 바꿈
    let penErase = null;
    function startPenErase(e) {
      if (!fabric.EraserBrush) return false;
      if (!visible) { toast('주석이 숨겨져 있어요. 「주석 보기」를 켜면 지울 수 있어요'); return false; }
      cancelDrawing(e);
      penErase = { prev: tool, id: e.pointerId };
      el.classList.add('pen-erasing');   // 화면 위에 「펜 버튼 지우개」 표시
      setTool('eraser');
      try { stage.setPointerCapture(e.pointerId); } catch {}
      canvas._resetTransformEventData && canvas._resetTransformEventData(); // 이전 획에서 남은 위치 정보 지우기
      canvas._onMouseDownInDrawingMode(e);
      return true;
    }
    function stopPenErase(e, isUp) {
      el.classList.remove('pen-erasing');
      try { canvas._resetTransformEventData && canvas._resetTransformEventData(); canvas._onMouseUpInDrawingMode(e); } catch {}
      canvas._resetTransformEventData && canvas._resetTransformEventData();
      const prev = penErase.prev; penErase = null;
      setTool(prev);
      if (!isUp) ignorePointer = e.pointerId; // 버튼만 뗐을 때: 펜을 뗄 때까지 나머지 움직임은 무시
    }
    let ignorePointer = null, penDown = null;          // 펜이 화면에 닿아 있는지(기기마다 버튼 신호가 달라서 직접 기억)
    const penUp = e => { if (penDown === e.pointerId) penDown = null; };
    stage.addEventListener('pointerup', penUp, true); stage.addEventListener('pointercancel', penUp, true);
    // ---- 펜 옆 버튼 = 지우개 켜고 끄기(토글) ----
    // 펜을 화면에서 살짝 띄운 채 버튼을 '딸깍' 누르면 지우개 ↔ 원래 도구.
    // 갤럭시처럼 버튼 신호를 '압력 0인 누름'으로 보내는 기기도 잡음
    let btnToggle = null, hoverBtn = false, lastToggle = 0;
    const toggleOn = () => localStorage.getItem('penBtnToggle') !== '0';
    function togglePenEraser() {
      if (Date.now() - lastToggle < 450) return; lastToggle = Date.now();
      if (btnToggle || (tool === 'eraser' && !penErase)) {
        const prev = btnToggle ? btnToggle.prev : 'pen'; btnToggle = null;
        el.classList.remove('pen-erasing', 'pen-toggle'); setTool(prev);
        toast('✍ 펜으로 돌아왔어요');
      } else {
        if (!fabric.EraserBrush) return;
        if (!visible) { toast('주석이 숨겨져 있어요. 「주석 보기」를 켜면 지울 수 있어요'); return; }
        btnToggle = { prev: tool === 'eraser' ? 'pen' : tool };
        setTool('eraser'); el.classList.add('pen-erasing', 'pen-toggle');
        toast('🧽 지우개로 바꿨어요 — 펜 버튼을 한 번 더 누르면 펜으로 돌아가요');
      }
      try { navigator.vibrate && navigator.vibrate(25); } catch {}
    }
    // 다른 도구를 직접 고르면 토글 상태 해제
    el.addEventListener('click', e => { if (btnToggle && e.target.closest('button[data-tool], .tool[data-tool]')) { btnToggle = null; el.classList.remove('pen-erasing', 'pen-toggle'); } }, true);
    const hoverBtnSignal = e => e.pointerType === 'pen' && penDown !== e.pointerId &&
      (isEraseButton(e) || (e.buttons !== 0 && !(e.pressure > 0)));
    const onHover = e => {
      if (e.pointerType !== 'pen') return;
      if (e.buttons === 0 && penDown === e.pointerId) penDown = null;   // 뗀 신호를 놓쳤어도 공중이면 '안 닿음'
      if (penDown === e.pointerId) return;
      const now = hoverBtnSignal(e);
      if (now && !hoverBtn && toggleOn()) togglePenEraser();
      hoverBtn = now;
    };
    stage.addEventListener('pointermove', onHover, true);
    stage.addEventListener('pointerover', onHover, true);
    stage.addEventListener('pointerleave', e => { if (e.pointerType === 'pen') hoverBtn = false; }, true);
    stage.addEventListener('pointerdown', e => {
      ignorePointer = null;
      // 화면에 닿지 않았는데(압력 0) 누름 신호 = 공중에서 펜 버튼을 누른 것
      if (e.pointerType === 'pen' && !(e.pressure > 0) && toggleOn()) {
        e.stopPropagation(); e.preventDefault(); ignorePointer = e.pointerId;
        if (!hoverBtn) togglePenEraser(); hoverBtn = true; return;
      }
      if (e.pointerType === 'pen') penDown = e.pointerId;
      if (!isEraseButton(e)) return;
      if (btnToggle) return;   // 이미 지우개 모드
      e.stopPropagation(); e.preventDefault();
      startPenErase(e);        // 닿은 채 버튼을 누르는 기기: 누르는 동안만 지우개
    }, true);
    stage.addEventListener('pointerup', e => { if (e.pointerType === 'pen' && ignorePointer === e.pointerId) hoverBtn = false; }, true);
    stage.addEventListener('pointermove', e => {
      if (ignorePointer === e.pointerId) { e.stopPropagation(); return; }
      if (!penErase && !btnToggle && e.pointerType === 'pen' && isEraseButton(e) && penDown === e.pointerId) { // 화면에 닿은 상태에서 버튼이 눌림
        e.stopPropagation(); e.preventDefault();
        startPenErase(e);
        return;
      }
      if (!penErase || e.pointerId !== penErase.id) return;
      e.stopPropagation(); e.preventDefault();
      if (e.pointerType === 'pen' && e.buttons && !isEraseButton(e) && !penErase.sticky) return stopPenErase(e, false);
      if (lockedHitAt(e)) { stopPenErase(e, false); blockedErase(); return; }   // 원래 있던 기본 주석: 관리자 비밀번호 묻기
      canvas._resetTransformEventData && canvas._resetTransformEventData();
      canvas._onMouseMoveInDrawingMode(e);
    }, true);
    const endPenErase = e => {
      if (ignorePointer === e.pointerId) { ignorePointer = null; e.stopPropagation(); return; }
      if (!penErase || e.pointerId !== penErase.id) return;
      e.stopPropagation(); e.preventDefault();
      stopPenErase(e, true);
    };
    stage.addEventListener('pointerup', endPenErase, true);
    stage.addEventListener('pointercancel', endPenErase, true);
    let hoverPenAt = 0; stage.addEventListener('pointermove', e => { if (e.pointerType === 'pen') hoverPenAt = Date.now(); }, true);
    // 일부 기기는 공중에서 펜 버튼을 누르면 '오른쪽 클릭(메뉴)' 신호만 보냄
    stage.addEventListener('contextmenu', e => { e.preventDefault(); if (penDown == null && Date.now() - hoverPenAt < 600 && toggleOn()) togglePenEraser(); });
    // 지우개 도구로 문지를 때도 잠긴 기본 주석 위면 관리자 비밀번호 묻기(말없이 안 지워지는 일 없게)
    canvas.on('mouse:move', opt => { if (tool === 'eraser' && opt.e.buttons && !penErase && lockedHitAt(opt.e)) blockedErase(); });

    // 폰: 악보를 만지면 메뉴를 접어 악보를 크게, 메뉴를 만지면 다시 펼침
    const phonePortrait = () => matchMedia('(max-width: 600px) and (orientation: portrait)').matches;
    const setWorking = on => { if (!phonePortrait()) on = false; if (el.classList.contains('working') === on) return; el.classList.toggle('working', on); };
    // (화면이 들썩이지 않도록 자동 접기는 쓰지 않음)
    stage.addEventListener('pointerdown', e => {
      const r = upper.getBoundingClientRect();
      ptrs.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top, type: e.pointerType });
      const touches = [...ptrs.values()].filter(p => p.type === 'touch').length;
      const wantNav = tool === 'hand' || (e.pointerType === 'touch' && (penOnly || touches >= 2 || (tool === 'select' && !canvas.findTarget(e, false)))) || e.button === 1;
      if (wantNav) {
        if (!navActive) cancelDrawing(e);
        navActive = true; startNav();
        e.stopPropagation(); e.preventDefault();
        if (tool === 'hand') canvas.setCursor('grabbing');
      }
    }, true);
    stage.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return;
      const r = upper.getBoundingClientRect();
      ptrs.set(e.pointerId, { ...ptrs.get(e.pointerId), x: e.clientX - r.left, y: e.clientY - r.top });
      if (!navActive) return;
      e.stopPropagation(); e.preventDefault();
      const pts = [...ptrs.values()];
      if (pts.length !== nav.n) startNav();
      const v = nav.v.slice();
      if (pts.length >= 2) {
        const c = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        let z = clampZoom(nav.v[0] * d / (nav.d || d));
        const k = z / nav.v[0];
        v[0] = v[3] = z;
        if (Math.abs(k - 1) > 0.002 && viewMode !== 'free') { viewMode = 'free'; paintView(); }
        v[4] = c.x - (nav.c.x - nav.v[4]) * k;
        v[5] = c.y - (nav.c.y - nav.v[5]) * k;
      } else {
        v[4] = nav.v[4] + pts[0].x - nav.c.x;
        v[5] = nav.v[5] + pts[0].y - nav.c.y;
      }
      canvas.setViewportTransform(v);
    }, true);
    const endPtr = e => {
      ptrs.delete(e.pointerId);
      if (!navActive) return;
      e.stopPropagation();
      if (ptrs.size === 0) { navActive = false; nav = null; if (tool === 'hand') canvas.setCursor('grab'); }
      else startNav();
    };
    stage.addEventListener('pointerup', endPtr, true);
    stage.addEventListener('pointercancel', endPtr, true);
    const clampZoom = z => { const f = fitVpt()[0]; return Math.min(f * 8, Math.max(f * 0.5, z)); };
    // 마우스 휠: 위아래로 넘겨 보기 · Ctrl(⌘)+휠 또는 터치패드 두 손가락 벌리기: 확대·축소
    // 아래쪽에 숫자·음표 고르기 창이 떠 있으면 그 높이만큼 악보를 더 올려 볼 수 있게(창에 가려지지 않게)
    const popPad = () => { const pp = [...el.querySelectorAll('.note-pop')].find(x => !x.hidden && x.offsetHeight && !x.classList.contains('moved')); return pp ? pp.offsetHeight + 16 : 40; };
    const panLimit = v => {
      const [ct, cb] = contentY(), z = v[0];
      const [cl, cr] = contentX();
      const H = canvas.getHeight(), W = canvas.getWidth(), ch = (cb - ct) * z, cw = (cr - cl) * z, pb = popPad();
      v[5] = ch + pb > H ? Math.min(40 - ct * z, Math.max(H - cb * z - pb, v[5])) : (H - ch) / 2 - ct * z;
      v[4] = cw > W ? Math.min(40 - cl * z, Math.max(W - cr * z - 40, v[4])) : (W - cw) / 2 - cl * z;
      return v;
    };
    canvas.on('mouse:wheel', opt => {
      const e = opt.e;
      e.preventDefault(); e.stopPropagation();
      if (e.ctrlKey || e.metaKey) {
        const z = clampZoom(canvas.getZoom() * Math.pow(0.995, e.deltaY));
        canvas.zoomToPoint({ x: e.offsetX, y: e.offsetY }, z);
        viewMode = 'free'; paintView();
      } else {
        const v = canvas.viewportTransform.slice();
        v[5] -= e.deltaY; v[4] -= e.shiftKey ? e.deltaY : e.deltaX;
        canvas.setViewportTransform(panLimit(v));
        if (!localStorage.getItem('wheelTip')) { localStorage.setItem('wheelTip', '1'); toast('마우스 휠은 위아래로 넘겨 보기예요. 확대·축소는 Ctrl+휠 또는 「크게·작게」 버튼'); }
      }
    });
    const zoomBy = k => { canvas.zoomToPoint({ x: canvas.getWidth() / 2, y: canvas.getHeight() / 2 }, clampZoom(canvas.getZoom() * k)); viewMode = 'free'; paintView(); };
    $('.zoom-in', el).onclick = () => zoomBy(1.25);
    // ---- 여백 추가: 악보 위·아래·왼쪽·오른쪽으로 빈 종이를 늘림 ----
    const exts = () => canvas.getObjects().filter(o => o.pageExt);
    const sideOf = o => (o.pageExt === true ? 'b' : o.pageExt);
    function extSizes() {
      const z = { t: 0, b: 0, l: 0, r: 0 };
      exts().forEach(o => { const sd = sideOf(o); z[sd] = (sd === 't' || sd === 'b') ? o.height * (o.scaleY || 1) : o.width * (o.scaleX || 1); });
      return z;
    }
    const paintExt = () => {};
    function setExtSizes(z) {
      exts().forEach(o => canvas.remove(o));
      const mk = (sd, left, top, width, height) => {
        if (width <= 1 || height <= 1) return;
        const e = new fabric.Rect({ left, top, width, height, fill: '#ffffff', stroke: '#b9b2ee', strokeWidth: Math.max(1, unit() * 1.4), strokeDashArray: [unit() * 10, unit() * 7], objectCaching: false });
        e.pageExt = sd; prepObj(e); canvas.add(e); canvas.sendToBack(e);
      };
      // 위·아래 여백은 좌우 여백까지 이어서(모서리도 종이로)
      if (z.t > 1) mk('t', -z.l, -z.t, imgW + z.l + z.r, z.t);
      if (z.b > 1) mk('b', -z.l, imgH, imgW + z.l + z.r, z.b);
      if (z.l > 1) mk('l', -z.l, 0, z.l, imgH);
      if (z.r > 1) mk('r', imgW, 0, z.r, imgH);
      canvas.requestRenderAll(); markDirty(); pushHist();
      $('.zoom-fit', el).click();
    }
    // ---- 빈 페이지: 지금 악보와 같은 크기의 흰 종이를 다음 쪽으로 ----
    async function addBlankPage(silent) {
      try {
        const c = document.createElement('canvas'); c.width = imgW; c.height = imgH;
        const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, imgW, imgH);
        const blob = await new Promise(r => c.toBlob(r, 'image/png'));
        const id = await addFile(blob);
        if (dirty) await save(true);
        const fresh = (await getSong(song.id)) || song;
        const pages = [...(fresh.pages || song.pages)];
        const at = Math.min(pages.length, page + 1);
        pages.splice(at, 0, { id, w: imgW, h: imgH, mime: 'image/png', blank: true });
        fresh.pages = pages; await saveSong(fresh); song.pages = pages;
        await loadPage(at);
        if (!silent) toast(`빈 페이지를 ${at + 1}쪽으로 넣었어요. 악보·메모를 넣어 보세요`, 'ok');
        return true;
      } catch (e) { toast('빈 페이지를 넣지 못했어요: ' + (e.message || e), 'error'); return false; }
    }
    async function deleteBlankPage() {
      const p = song.pages[page]; if (!p || !p.blank || song.pages.length < 2) return;
      if (!(await confirmDialog(`${page + 1}쪽 빈 페이지를 지울까요? 이 쪽에 넣은 악보·메모도 함께 사라져요.`, { ok: '지우기', danger: true }))) return;
      const idx = page, target = idx > 0 ? idx - 1 : 1;
      await loadPage(target);                       // 먼저 다른 쪽으로 옮긴 뒤
      const fresh = (await getSong(song.id)) || song;
      const pages = (fresh.pages || song.pages).filter(x => x.id !== p.id);
      fresh.pages = pages; await saveSong(fresh); song.pages = pages;
      if (target > idx) page -= 1;
      delete content.pages[p.id]; drawPages(); markDirty(); await save(true);
      toast('빈 페이지를 지웠어요');
    }
    function extDialog() {
      const z = extSizes(), base = { t: imgH, b: imgH, l: imgW, r: imgW };
      const pct = sd => Math.round(z[sd] / base[sd] * 100);
      const body = h(`<div class="ext-dlg">
        <p class="muted small" style="margin:0 0 10px">늘린 빈 종이에 드럼·일렉·베이스 악보나 메모를 넣으면 프레젠테이션·인쇄에도 함께 나와요.</p>
        ${[['t', '⬆ 위'], ['b', '⬇ 아래'], ['l', '⬅ 왼쪽'], ['r', '➡ 오른쪽']].map(([sd, n]) => `<div class="ext-row" data-sd="${sd}"><b>${n}</b><button type="button" class="btn ghost sm ext-m">−</button><span class="ext-v">${pct(sd)}%</span><button type="button" class="btn primary sm ext-p">＋</button></div>`).join('')}
        <div class="ext-page">
          <button type="button" class="btn ghost ext-blank" style="width:100%"><i data-lucide="file-plus-2"></i>빈 페이지 추가 (이 악보와 같은 크기, ${page + 2}쪽으로)</button>
          ${(song.pages[page] || {}).blank ? '<button type="button" class="btn ghost danger ext-blank-del" style="width:100%;margin-top:6px"><i data-lucide="trash-2"></i>이 빈 페이지 지우기</button>' : ''}
          <p class="muted small" style="margin:6px 0 0">빈 페이지에 오선지·드럼·일렉·베이스 악보를 넣어 채보하거나 메모를 적을 수 있어요. 콘티·프레젠테이션·인쇄에도 그 쪽으로 나와요.</p>
        </div>
      </div>`);
      icons();
      const dlg = modal({ title: '📄 여백 추가', body, className: 'ext-modal', actions: [{ label: '모두 없애기', cls: 'ghost left', onClick: () => { setExtSizes({ t: 0, b: 0, l: 0, r: 0 }); return false; } }, { label: '닫기', cls: 'primary' }] });
      body.addEventListener('click', async ev => {
        if (ev.target.closest('.ext-blank')) { dlg.close(); await addBlankPage(); return; }
        if (ev.target.closest('.ext-blank-del')) { dlg.close(); await deleteBlankPage(); return; }
        const row = ev.target.closest('.ext-row'); if (!row) return;
        const sd = row.dataset.sd, step = base[sd] * 0.25, cur = extSizes();
        if (ev.target.closest('.ext-p')) cur[sd] = Math.min(base[sd] * 2, cur[sd] + step);
        else if (ev.target.closest('.ext-m')) cur[sd] = Math.max(0, cur[sd] - step);
        else return;
        setExtSizes(cur);
        body.querySelectorAll('.ext-row').forEach(r => { r.querySelector('.ext-v').textContent = Math.round(extSizes()[r.dataset.sd] / base[r.dataset.sd] * 100) + '%'; });
      });
    }
    $('.ext-add', el).onclick = extDialog;
    $('.ext-less', el).remove();
    canvas.on('after:render', paintExt);
    $('.zoom-out', el).onclick = () => zoomBy(0.8);
    $('.zoom-fit', el).onclick = () => { viewMode = 'page'; canvas.setViewportTransform(fitVpt()); paintView(); };
    $('.zoom-width', el).onclick = () => { viewMode = 'width'; canvas.setViewportTransform(widthVpt()); paintView(); };
    paintView();
    // 그리기 방법: 손가락(한 손가락 그리기, 두 손가락 이동·확대) / 펜(펜으로만 그리기, 손가락은 이동·확대)
    const paintIm = () => $$('[data-im]', el).forEach(b => b.classList.toggle('on', (b.dataset.im === 'pen') === penOnly));
    $('.input-mode', el).onclick = e => {
      const b = e.target.closest('[data-im]'); if (!b) return;
      penOnly = b.dataset.im === 'pen';
      localStorage.setItem('drawInput2', penOnly ? 'pen' : 'finger');
      paintIm();
      toast(penOnly ? '펜으로 그려요. 손가락으로는 화면을 움직이고 두 손가락으로 확대해요' : '손가락으로 그려요. 두 손가락으로 화면을 움직이고 확대해요');
    };
    paintIm();
    // 펜이 처음 감지되면 이 기기를 '펜 있는 기기'로 기억하고 펜 모드로 자동 전환(직접 고른 적이 없을 때)
    stage.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'pen') return;
      if (localStorage.getItem('hasPen') !== '1') localStorage.setItem('hasPen', '1');
      if (!penOnly && !localStorage.getItem('drawInput2')) {
        penOnly = true; paintIm();
        toast('펜이 감지돼서 ✍ 펜 모드로 바꿨어요. 손가락으로는 화면을 움직여요');
      }
    }, true);

    // ---- 폰: 도구 창과 악보 사이 구분선을 끌어 크기 나누기 ----
    {
      const sp = $('.tb-split', el), tbr = $('.ed-toolbar', el);
      const key = () => 'tbH_' + (el.dataset.ui || 'compact');
      const apply = () => {
        const v = Number(localStorage.getItem(key()) || 0);
        if (v) { el.style.setProperty('--tbh', v + 'px'); el.classList.add('tb-sized'); }
        else { el.style.removeProperty('--tbh'); el.classList.remove('tb-sized'); }
      };
      el._applyTbH = apply;
      let drag = null, lastTap = 0;
      sp.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        const now = Date.now();
        if (now - lastTap < 350) { localStorage.removeItem(key()); apply(); toast('도구 창 크기를 처음대로 돌렸어요'); lastTap = 0; return; }
        lastTap = now;
        sp.setPointerCapture(e.pointerId); sp.classList.add('drag');
        drag = { y: e.clientY, h: tbr.getBoundingClientRect().height, bottom: el.dataset.ui === 'min' };
      });
      sp.addEventListener('pointermove', e => {
        if (!drag) return;
        const dy = e.clientY - drag.y;
        const nh = Math.round(Math.max(44, Math.min(innerHeight * 0.6, drag.h + (drag.bottom ? -dy : dy))));
        el.style.setProperty('--tbh', nh + 'px'); el.classList.add('tb-sized');
        if (Math.abs(dy) > 6) { try { navigator.vibrate && navigator.vibrate(0); } catch {} }
      });
      const end = () => {
        if (!drag) return;
        drag = null; sp.classList.remove('drag');
        const v = parseInt(getComputedStyle(el).getPropertyValue('--tbh')) || 0;
        if (v) localStorage.setItem(key(), v);
        if (!localStorage.getItem('tbSplitTip')) { localStorage.setItem('tbSplitTip', '1'); toast('도구 창이 작아지면 위아래·옆으로 밀어서 찾아요. 구분선을 두 번 누르면 처음대로'); }
      };
      sp.addEventListener('pointerup', end); sp.addEventListener('pointercancel', end);
      // 자동 크기: 도구 창을 만지면 도구가 다 보이게 늘리고, 악보를 만지면 도구를 줄여 악보를 크게
      // (손을 뗀 뒤에 바꿔서 누르던 버튼·그리던 선이 밀리지 않게)
      const phone = () => matchMedia('(max-width: 600px) and (orientation: portrait)').matches;
      const setH = v => { el.style.setProperty('--tbh', Math.round(v) + 'px'); el.classList.add('tb-sized'); };
      let focus = '';
      const toTools = () => { if (focus === 'tools') return; focus = 'tools'; setH(Math.min(innerHeight * 0.62, tbr.scrollHeight + 2)); };
      el._tbToScore = () => { if (phone()) { focus = ''; toScore(); } };
      el._tbFull = () => { if (phone()) { focus = ''; toTools(); } };   // 전체 보기: 도구를 다 보이게
      const toScore = () => {
        if (focus === 'score') return;
        if (el.dataset.ui === 'full') setTimeout(() => { const z = $('.zoom-width', el); if (z && !z.classList.contains('on')) z.click(); }, 260);   // 전체 보기에서도 악보를 만지면 악보를 최대로
        focus = 'score'; setH(Math.min(tbr.scrollHeight, el.dataset.ui === 'min' ? 64 : 104)); };
      el.addEventListener('pointerup', e => {
        if (!phone() || drag || sp.contains(e.target)) return;
        if (tbr.contains(e.target)) setTimeout(toTools, 30);
        else if (stage.contains(e.target)) setTimeout(toScore, 30);
      }, true);
    }

    // ---- 도구 막대 보기: 전체보기 / 부분보기 / 최소보기 ----
    // 최소 → 부분 → 전체 순서로 점점 많이. 폰은 처음에 최소 보기(악보를 크게)
    const UI_MODES = [['compact', '최소'], ['full', '전체']];   // 최소: 도구는 위·악보는 아래(예전 「부분」 배치) / 전체: 도구 모두
    let uiMode = localStorage.getItem('edUi2') || 'compact';   // 처음엔 최소 보기
    if (uiMode === 'min') uiMode = 'compact';   // 예전 「최소」는 이제 없어짐
    // ---- 가로 화면 왼쪽 도구 막대 너비: 모니터에 맞춰 자동 + 끌어서 조절 ----
    const tb = $('.ed-toolbar', el), rz = $('.tb-resizer', el);
    const sideMode = () => matchMedia('(orientation: landscape) and (min-width: 640px)').matches;
    const wKey = () => 'tbW_' + uiMode;
    function fitSidebar() {
      if (!sideMode() || uiMode === 'min') return;
      const saved = Number(localStorage.getItem(wKey()) || 0);
      if (saved) { el.style.setProperty('--tb-w', saved + 'px'); return; }
      // 저장한 너비가 없으면: 모든 도구가 스크롤 없이 보이는 가장 좁은 너비를 찾음
      const fine = matchMedia('(pointer: fine)').matches;
      let w = uiMode === 'compact' ? 64 : (fine ? 176 : 136);
      const step = uiMode === 'compact' ? 50 : 54, max = Math.min(420, innerWidth * 0.35);
      el.style.setProperty('--tb-w', w + 'px');
      while (tb.scrollHeight > tb.clientHeight + 2 && w + step <= max) { w += step; el.style.setProperty('--tb-w', w + 'px'); }
    }
    rz.addEventListener('pointerdown', e => {
      e.preventDefault(); rz.setPointerCapture(e.pointerId); el.classList.add('resizing');
      const left = tb.getBoundingClientRect().left;
      const move = ev => {
        const w = Math.round(Math.max(56, Math.min(innerWidth * 0.45, ev.clientX - left)));
        el.style.setProperty('--tb-w', w + 'px');
      };
      const up = ev => {
        rz.removeEventListener('pointermove', move); rz.removeEventListener('pointerup', up); rz.removeEventListener('pointercancel', up);
        el.classList.remove('resizing');
        localStorage.setItem(wKey(), parseInt(getComputedStyle(el).getPropertyValue('--tb-w')) || tb.offsetWidth);
      };
      rz.addEventListener('pointermove', move); rz.addEventListener('pointerup', up); rz.addEventListener('pointercancel', up);
    });
    rz.addEventListener('dblclick', () => { localStorage.removeItem(wKey()); fitSidebar(); toast('도구 막대 너비를 화면에 맞췄어요'); });
    const onWinResize = () => fitSidebar();
    window.addEventListener('resize', onWinResize);

    function setUi(m) {
      uiMode = m; localStorage.setItem('edUi2', m);
      el.dataset.ui = m;
      el._applyTbH && el._applyTbH();
      requestAnimationFrame(fitSidebar);
      if (m === 'full') setTimeout(() => { el._tbFull && el._tbFull(); setTimeout(() => { const z = $('.zoom-fit', el); if (z) z.click(); }, 260); }, 30);   // 전체 보기: 도구 다 보이게 + 악보 한 장 전체
      const n = UI_MODES.findIndex(x => x[0] === m), label = UI_MODES[n][1];
      $('.ui-mode', el).innerHTML = `<span class="ui-badge"><b>${label}</b><small>보기</small></span><span class="ui-dots">${UI_MODES.map((x, k) => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}</span>`;
    }
    $('.ui-mode', el).onclick = () => { const i = UI_MODES.findIndex(x => x[0] === uiMode); setUi(UI_MODES[(i + 1) % UI_MODES.length][0]); toast(`도구 막대: ${UI_MODES[(i + 1) % UI_MODES.length][1]} 보기`); };
    $('.mini-bar', el).addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.mtool) setTool(b.dataset.mtool);
      else if (b.classList.contains('m-undo')) $('.undo', el).click();
      else if (b.classList.contains('m-redo')) $('.redo', el).click();
      else if (b.classList.contains('m-expand')) setUi('compact');
      else if (b.classList.contains('m-ext')) $('.ext-add', el).click();
      else if (b.classList.contains('m-color')) {
        const list = tool === 'hl' ? HL_COLORS : PEN_COLORS;
        const cur = tool === 'hl' ? hlColor : color;
        const next = list[(list.indexOf(cur) + 1) % list.length];
        if (tool === 'hl') hlColor = next; else color = next;
        setTool(tool);
      }
    });
    setUi(uiMode);

    // ---- 기타 버튼 ----
    $('.undo', el).onclick = () => { if (histPos > 0) { histPos--; restore(hist[histPos]); } };
    $('.redo', el).onclick = () => { if (histPos < hist.length - 1) { histPos++; restore(hist[histPos]); } };
    // 복사: 선택한 주석을 살짝 옆에 복제 (Ctrl+C / Ctrl+V / Ctrl+D)
    let clip = null;
    function cloneInto(src, offset) {
      src.clone(cloned => {
        canvas.discardActiveObject();
        cloned.set({ left: cloned.left + offset, top: cloned.top + offset, evented: true });
        const fix = o => { delete o.sf; delete o.sfPos; prepObj(o); o.selectable = true; o.evented = true; };
        if (cloned.type === 'activeSelection') {
          cloned.canvas = canvas;
          cloned.forEachObject(o => { fix(o); canvas.add(o); });
          cloned.setCoords();
        } else { fix(cloned); canvas.add(cloned); }
        canvas.setActiveObject(cloned);
        canvas.requestRenderAll();
      }, ['hl', 'fillMode', 'note', 'staff', 'staffLines', 'staffDrum', 'staffTab', 'sGap', 'sW', 'sSw', 'sColor', 'tabNum', '_old', 'nG', 'nDown', 'nHead', 'nColor', 'nYs', 'nLx', 'nLy', 'drumPart', 'keySig', 'drumVel', 'drumFlam', 'dBeat', 'sBarWs', 'sMeter', 'sInst', 'sSys', 'sClef', 'sKey']);
    }
    const duplicate = () => {
      const a = canvas.getActiveObject();
      if (!a) return toast('복사할 주석을 먼저 선택하세요 (선택·이동 도구)');
      if (tool !== 'select') setTool('select');
      cloneInto(a, unit() * 20);
      toast('복사했어요. 끌어서 원하는 곳에 놓으세요');
    };
    $('.dup-sel', el).onclick = duplicate;
    $('.del-sel', el).onclick = async () => {
      const s = canvas.getActiveObjects(); if (!s.length) return;
      if (s.some(o => o._old) && lockBase() && !(await blockedErase())) return;
      const all = new Set(s);
      s.filter(o => o.staff).forEach(t => staffMembers(t).forEach(o => all.add(o)));   // 악보를 지우면 그 위 음표·숫자·기호도 함께
      canvas.discardActiveObject(); all.forEach(o => canvas.remove(o)); canvas.requestRenderAll();
    };
    $('.toggle-vis', el).onclick = () => {
      visible = !visible;
      canvas.discardActiveObject();
      canvas.getObjects().forEach(o => { o.visible = visible; applyToolToObj(o); });
      canvas.requestRenderAll();
      $('.toggle-vis', el).innerHTML = `<i data-lucide="${visible ? 'eye' : 'eye-off'}"></i><span>${visible ? '주석 보기' : '주석 숨김'}</span>`; icons();
      $('.toggle-vis', el).classList.toggle('on', !visible);
      if (!visible) { setTool('hand'); toast('주석을 숨겼어요(지워지지 않아요)'); } else setTool('pen');
    };
    $('.save', el).onclick = () => save().catch(e => toast('저장 실패: ' + e.message, 'error'));

    // ---- 선택한 주석을 화살표로 조금씩 옮기기 ----
    const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    let nudgeT = 0;
    function nudge(dx, dy, big) {
      const o = canvas.getActiveObject(); if (!o || o.isEditing) return false;
      let step = unit() * 1.5;                                   // 아주 조금(악보 폭의 약 0.15%)
      const objs = o.type === 'activeSelection' ? o.getObjects() : [o];
      if (dy && objs.every(x => x.note)) {                       // 음표를 위·아래로: 오선지 한 칸(반음 자리) 단위
        const c = o.getCenterPoint(), st = staffAt(c);
        if (st && st.lines !== 1) step = st.gap / 2;
      }
      if (big) step *= 8;
      o.set({ left: o.left + dx * step, top: o.top + dy * step }); o.setCoords();
      canvas.requestRenderAll();
      clearTimeout(nudgeT); nudgeT = setTimeout(() => pushHist(), 350);
      return true;
    }
    const nudgePad = h(`<div class="nudge-pad" hidden aria-label="선택한 주석 옮기기">
      <button data-nd="0,-1" title="위로 (키보드 ↑, Shift+↑ 크게)"><i data-lucide="chevron-up"></i></button>
      <button data-nd="-1,0" title="왼쪽으로 (키보드 ←)"><i data-lucide="chevron-left"></i></button>
      <button data-nd="big" class="nd-big" title="크게 옮기기 켜기/끄기 (키보드에서는 Shift)">×8</button>
      <button data-nd="1,0" title="오른쪽으로 (키보드 →)"><i data-lucide="chevron-right"></i></button>
      <button data-nd="0,1" title="아래로 (키보드 ↓)"><i data-lucide="chevron-down"></i></button>
    </div>`);
    $('.ed-stage', el).append(nudgePad);   // 악보 칸 안에(아래 도구 막대를 가리지 않게)
    let ndBig = false, ndRepeat = 0;
    const ndStop = () => { clearInterval(ndRepeat); ndRepeat = 0; };
    nudgePad.addEventListener('pointerdown', e => {
      const b = e.target.closest('[data-nd]'); if (!b) return;
      e.preventDefault();
      if (b.dataset.nd === 'big') { ndBig = !ndBig; b.classList.toggle('on', ndBig); return; }
      const [dx, dy] = b.dataset.nd.split(',').map(Number);
      nudge(dx, dy, ndBig); ndStop();
      const t0 = setTimeout(() => { ndRepeat = setInterval(() => nudge(dx, dy, ndBig), 70); }, 380);   // 누르고 있으면 계속
      const up = () => { clearTimeout(t0); ndStop(); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
      window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
    // ---- 선택한 주석 바로 옆에 뜨는 메뉴(삭제·복사·미세 이동) ----
    const selMenu = h(`<div class="sel-menu" hidden role="toolbar" aria-label="선택한 주석">
      <button data-sm="del" class="sm-del" title="삭제 (Delete)"><i data-lucide="trash-2"></i><span>삭제</span></button>
      <button data-sm="edit" class="sm-edit" title="글자 고치기"><i data-lucide="type"></i><span>글자 고치기</span></button>
      <button data-sm="dup" title="복사 (Ctrl+D)"><i data-lucide="copy"></i><span>복사</span></button>
      <button data-sm="nudge" class="sm-nudge" title="화살표로 조금씩 옮기기"><i data-lucide="move"></i><span>미세 이동</span></button>
      <button data-sm="play" class="sm-play" title="이 악보를 소리로 들어 보기"><i data-lucide="play"></i><span>연주 듣기</span></button>
      <button data-sm="click" class="sm-click" title="연주 듣기·전체 연주에 메트로놈 소리 함께 켜기·끄기"><i data-lucide="timer"></i><span>메트로놈</span></button>
      <button data-sm="alpha" class="sm-alpha" title="투명도"><i data-lucide="droplet"></i><span>투명도</span></button>
      <button data-sm="done" title="선택 해제"><i data-lucide="check"></i></button>
      <div class="sm-alpha-row" hidden><input type="range" min="10" max="100" step="5" value="100" aria-label="투명도"><b>100%</b></div>
    </div>`);
    // 선택한 주석(여러 개도) 투명도: 글자·도장·선·도형 모두. 저장하면 그대로 남음
    const alphaRow = $('.sm-alpha-row', selMenu), alphaRng = $('input', alphaRow);
    const syncAlpha = () => { const os = canvas.getActiveObjects(); const v = os.length ? Math.round(getObjAlpha(os[0]) * 100) : 100; alphaRng.value = v; $('b', alphaRow).textContent = v + '%'; };
    alphaRng.addEventListener('input', () => {
      const v = +alphaRng.value / 100; $('b', alphaRow).textContent = alphaRng.value + '%';
      canvas.getActiveObjects().forEach(o => setObjAlpha(o, v)); canvas.requestRenderAll();
    });
    alphaRng.addEventListener('change', () => { markDirty(); pushHist(); });
    $('.ed-stage', el).append(selMenu);
    let padOn = localStorage.getItem('nudgeOn') === '1';
    const placeMenu = () => {
      const o = canvas.getActiveObject();
      selMenu.hidden = !o || !!o.isEditing || tool !== 'select';
      nudgePad.hidden = selMenu.hidden || !padOn;
      $('.sm-nudge', selMenu).classList.toggle('on', padOn);
      $('.sm-edit', selMenu).hidden = !canEditText(o);
      const selStaffs = canvas.getActiveObjects().filter(x => x.staff), secO = canvas.getActiveObjects().length === 1 && o && o.arrSec ? o : null;
      $('.sm-play', selMenu).hidden = !selStaffs.length && !secO; $('.sm-click', selMenu).hidden = !selStaffs.length && !secO; $('.sm-click', selMenu).classList.toggle('on', localStorage.getItem('playClick') !== '0');
      { const sp = $('.sm-play span', selMenu); if (sp && !$('.sm-play', selMenu).classList.contains('on')) sp.textContent = secO ? `${secO.arrName || '반주'} 전체 듣기` : selStaffs.length > 1 ? '전체 연주' : '연주 듣기'; }
      if (selMenu.hidden) { alphaRow.hidden = true; $('.sm-alpha', selMenu).classList.remove('on'); return; }
      if (!alphaRow.hidden) syncAlpha();
      const r = o.getBoundingRect();                         // 화면(캔버스) 좌표
      const st = $('.ed-stage', el), cv = canvas.upperCanvasEl;
      const offX = cv.getBoundingClientRect().left - st.getBoundingClientRect().left + st.scrollLeft;
      const offY = cv.getBoundingClientRect().top - st.getBoundingClientRect().top + st.scrollTop;
      const mw = selMenu.offsetWidth || 220, mh = selMenu.offsetHeight || 44, gap = 10;
      let x = offX + r.left + r.width / 2 - mw / 2;
      let y = offY + r.top - mh - gap;                         // 기본: 주석 위
      if (y < st.scrollTop + 4) y = offY + r.top + r.height + gap;   // 위가 모자라면 아래
      x = Math.max(st.scrollLeft + 4, Math.min(x, st.scrollLeft + st.clientWidth - mw - 4));
      y = Math.max(st.scrollTop + 4, Math.min(y, st.scrollTop + st.clientHeight - mh - 4));
      selMenu.style.left = x + 'px'; selMenu.style.top = y + 'px';
      // 미세 이동 판이 주석·메뉴를 가리면 반대쪽으로
      if (!nudgePad.hidden) {
        const cx = offX + r.left + r.width / 2 - st.scrollLeft;
        nudgePad.classList.toggle('left', cx > st.clientWidth * 0.55);
      }
    };
    selMenu.addEventListener('pointerdown', e => e.stopPropagation());
    selMenu.addEventListener('click', e => {
      const b = e.target.closest('[data-sm]'); if (!b) return;
      const a = b.dataset.sm;
      if (a === 'del') $('.del-sel', el).click();
      else if (a === 'edit') startTextEdit(canvas.getActiveObject());
      else if (a === 'dup') duplicate();
      else if (a === 'click') { const on = localStorage.getItem('playClick') === '0'; localStorage.setItem('playClick', on ? '1' : '0'); b.classList.toggle('on', on); paintClick(); toast(on ? '메트로놈 켜짐 — 연주할 때 한 마디 세고 박자마다 딸깍' : '메트로놈 꺼짐'); }
      else if (a === 'play') {
        const so = canvas.getActiveObject();
        if (so && so.arrSec && !so.staff) { const st2 = canvas.getObjects().filter(x => x.staff && String(x.sSys || '').startsWith(so.arrSec + '_')); if (!st2.length) { toast('이 페이지에 그 반주 악보가 없어요'); return; } canvas.discardActiveObject(); canvas.requestRenderAll(); setTimeout(() => playStaffs(st2, playAllBtn), 30); return; }
        const sel = canvas.getActiveObjects().filter(x => x.staff);
        if (sel.length === 1) playStaff(sel[0], b);
        else if (sel.length > 1) { canvas.discardActiveObject(); canvas.requestRenderAll(); setTimeout(() => { playStaffs(sel, playAllBtn); }, 30); }
      }
      else if (a === 'alpha') { alphaRow.hidden = !alphaRow.hidden; b.classList.toggle('on', !alphaRow.hidden); syncAlpha(); }
      else if (a === 'nudge') { padOn = !padOn; localStorage.setItem('nudgeOn', padOn ? '1' : '0'); if (padOn) icons(); }
      else if (a === 'done') { canvas.discardActiveObject(); canvas.requestRenderAll(); }
      placeMenu();
    });
    // ---- 글자 고치기: 선택된 글자를 한 번 더 누르면(또는 「글자 고치기」) 바로 수정 ----
    function canEditText(o) { return !!o && (o.type === 'i-text' || o.type === 'textbox') && !o.sf && !o._ref && o.editable !== false; }
    function startTextEdit(o, ev) {
      if (!canEditText(o) || o.isEditing) return;
      if (o._old && lockBase()) { blockedErase(); return; }
      canvas.setActiveObject(o);
      o.enterEditing(ev);
      try { if (ev) o.setCursorByClick(ev); else { o.selectionStart = 0; o.selectionEnd = o.text.length; } } catch {}
      if (o.hiddenTextarea) { o.hiddenTextarea.focus(); o.hiddenTextarea.selectionStart = o.selectionStart; o.hiddenTextarea.selectionEnd = o.selectionEnd; }
      canvas.requestRenderAll();
    }
    let tapEdit = null, activeBefore = null;
    canvas.on('mouse:down:before', () => { activeBefore = canvas.getActiveObject(); });   // 누르기 전에 이미 선택돼 있던 것
    canvas.on('mouse:down', opt => {
      tapEdit = null;
      if (tool !== 'select' || navActive) return;
      const o = opt.target;
      if (canEditText(o) && activeBefore === o && !o.isEditing) tapEdit = { o, x: opt.e.clientX, y: opt.e.clientY, t: Date.now() };
    });
    canvas.on('mouse:up', opt => {
      const te = tapEdit; tapEdit = null;
      if (!te || te.o.isEditing || navActive) return;
      const e = opt.e, moved = Math.hypot((e.clientX ?? te.x) - te.x, (e.clientY ?? te.y) - te.y);
      if (moved > 8 || Date.now() - te.t > 800) return;   // 끌어서 옮긴 경우는 수정 안 함
      startTextEdit(te.o, e);
    });
    const syncPad = () => { placeMenu(); if (!selMenu.hidden) icons(); };
    canvas.on('selection:created', syncPad); canvas.on('selection:updated', syncPad); canvas.on('selection:cleared', syncPad);
    canvas.on('text:editing:entered', syncPad); canvas.on('text:editing:exited', syncPad);
    // 옮기는 동안엔 숨기고, 놓으면 다시 옆에
    ['object:moving', 'object:scaling', 'object:rotating'].forEach(ev => canvas.on(ev, () => { selMenu.hidden = true; }));
    // 오선·TAB·드럼 악보를 옮기면 그 위에 넣은 음표·TAB 숫자·기호도 함께 움직임
    // 악보(오선·드럼·TAB) 위에 넣은 것들: 함께 옮기기·크기 바꾸기·지우기
    function staffMembers(t) {
      const r = t.getBoundingRect(true, true), padY = (t.sGap || unit() * 8) * 3.2 * (t.scaleY || 1), padX = (t.sGap || unit() * 8) * 0.6;
      return canvas.getObjects().filter(o => o !== t && !o.staff && !o.sf && !o.isBg && !o.pageExt && o.visible !== false && (() => {
        const c = o.getCenterPoint();
        return c.x >= r.left - padX && c.x <= r.left + r.width + padX && c.y >= r.top - padY && c.y <= r.top + r.height + padY;
      })());
    }
    // ---- 연주 듣기: 악보 위 음표·TAB 숫자·드럼을 왼쪽부터 박자 위치대로 소리 내기 ----
    let playTimers = [], playBtn = null;
    const playAllBtn = h('<button class="play-all-btn" hidden><i data-lucide="play"></i><span>전체 연주</span></button>');
    const clickBtn = h('<button class="play-click-btn" hidden title="전체 연주에 메트로놈 소리 켜기·끄기"></button>');
    const paintClick = () => { const on = localStorage.getItem('playClick') !== '0'; clickBtn.classList.toggle('on', on); clickBtn.textContent = on ? '🎵 메트로놈 켜짐' : '🔇 메트로놈 꺼짐'; };
    stage.append(playAllBtn, clickBtn); paintClick();
    playAllBtn.onclick = () => stopPlay();
    clickBtn.onclick = () => { localStorage.setItem('playClick', localStorage.getItem('playClick') === '0' ? '1' : '0'); paintClick(); toast('다음 전체 연주부터 적용돼요'); };
    function stopPlay() { playTimers.forEach(clearTimeout); playTimers = []; playAllBtn.hidden = true; clickBtn.hidden = true; if (playBtn) { playBtn.classList.remove('on'); playBtn.innerHTML = '<i data-lucide="play"></i><span>연주 듣기</span>'; icons(); playBtn = null; } }
    const isPitched = t => !!(FIGS[t] || ({ w: 1, h: 1, q: 1, e: 1, s: 1, hd: 1, qd: 1, ed: 1 })[t]);
    // 오선 자리(k: 맨 윗줄 0, 반 칸씩 +1) → MIDI. 곡의 조표 + 그 마디 앞에 붙인 ♯·♭·♮ 반영
    const kLetter = k => ['F', 'E', 'D', 'C', 'B', 'A', 'G'][((k % 7) + 7) % 7];
    // 낮은음자리표(맨 윗줄 A3) 오선이면 자리 → 음이름이 달라짐
    const kLetterC = (k, clef) => clef === 'bass' ? ['A', 'G', 'F', 'E', 'D', 'C', 'B'][((k % 7) + 7) % 7] : kLetter(k);
    const kOct = (k, clef) => clef === 'bass' ? 3 - Math.floor((k + 1) / 7) : 5 - Math.floor((k + 3) / 7);
    const kMidi = (k, acc, clef, skey) => { const L = kLetterC(k, clef), oct = kOct(k, clef); const a = acc != null ? acc : (keyAccidentals(skey || song.key, song.mode)[L] || 0); return nameToMidi(L, oct, a); };
    const BEATS = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, hd: 3, qd: 1.5, ed: 0.75, rw: 4, rh: 2, rq: 1, re: 0.5, rs: 0.25 };
    function playStaff(t, btn) { playStaffs([t], btn); }
    // 여러 악보 함께 듣기: 같은 단(AI 반주의 한 단, 또는 왼쪽 끝·폭이 같고 붙어 있는 악보)은 동시에, 단은 위에서 아래로 차례로
    function playStaffs(list, btn) {
      if (playBtn) { const same = playBtn === btn; stopPlay(); if (same) return; }
      const items = list.map(t => ({ t, r: t.getBoundingRect(true, true) })).sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
      const systems = [];
      items.forEach(it => {
        const last = systems[systems.length - 1], prev = last && last[last.length - 1];
        const same = prev && (it.t.sSys ? it.t.sSys === prev.t.sSys : !prev.t.sSys && Math.abs(it.r.left - prev.r.left) < prev.r.width * 0.03 && Math.abs(it.r.width - prev.r.width) < prev.r.width * 0.03 && it.r.top - (prev.r.top + prev.r.height) < prev.r.height * 2.2 && (it.t.staff || 1) === (prev.t.staff || 1));
        if (same) last.push(it); else systems.push([it]);
      });
      const all = [], click = localStorage.getItem('playClick') !== '0';
      const mi0 = meterInfo(items[0].t.sMeter), q0 = 60 / (+song.bpm || (mi0.compound ? 60 : 80)) / (mi0.compound ? 1.5 : 1);
      const step0 = mi0.compound ? 1.5 : 1, perBar0 = Math.round(mi0.bpb / step0);
      let at = click ? perBar0 * step0 * q0 : 0;   // 메트로놈: 한 마디 먼저 세고 시작
      if (click) for (let k = 0; k < perBar0; k++) all.push([k * step0 * q0, () => playClick(k === 0)]);
      let notes = 0;
      systems.forEach(sys => {
        let len = 0;
        sys.forEach(({ t }) => { const { ev, total } = staffEvents(t); len = Math.max(len, total); notes += ev.length; ev.forEach(([w, f]) => all.push([at + w, f])); });
        if (click) {
          const mi = meterInfo(sys[0].t.sMeter), q = 60 / (+song.bpm || (mi.compound ? 60 : 80)) / (mi.compound ? 1.5 : 1), step = (mi.compound ? 1.5 : 1) * q, per = Math.round(mi.bpb / (mi.compound ? 1.5 : 1));
          for (let k = 0; k * step < len - 1e-3; k++) all.push([at + k * step, () => playClick(k % per === 0)]);
        }
        at += len;
      });
      if (!notes) { toast(list.length > 1 ? '고른 악보에 넣은 음표가 없어요' : list[0].staffTab ? '이 TAB 악보에 넣은 숫자가 없어요' : '이 악보에 넣은 음표가 없어요'); return; }
      all.sort((a, b) => a[0] - b[0]);
      const t0 = 0;
      const floating = btn === playAllBtn;
      playBtn = btn; if (floating) { btn.hidden = false; clickBtn.hidden = false; } btn.classList.add('on'); btn.innerHTML = `<i data-lucide="square"></i><span>${floating ? '전체 연주 멈춤' : '멈춤'}</span>`; icons();
      all.forEach(([w, f]) => playTimers.push(setTimeout(f, (w - t0) * 1000)));
      playTimers.push(setTimeout(stopPlay, (all[all.length - 1][0] - t0) * 1000 + 1500));
      if (list.length > 1) toast(`악보 ${list.length}개를 ${systems.length}단으로 함께 연주해요${click ? ' (메트로놈 한 마디 세고 시작)' : ''}`);
      else if (click) toast('메트로놈이 한 마디 세고 시작해요');
    }
    function staffEvents(t) {
      const r = t.getBoundingRect(true, true), bars = t.staff || 1;
      const sy = t.scaleY || 1, lines = t.staffTab || t.staffLines || 5, sw = (t.sSw || 1) * sy;
      const gap = t.sGap ? t.sGap * sy : (r.height - sw) / Math.max(1, lines - 1), top = r.top + sw / 2;
      const mi = meterInfo(t.sMeter), bpm = +song.bpm || (mi.compound ? 60 : 80), beatSec = 60 / bpm / (mi.compound ? 1.5 : 1), totalBeats = mi.bpb * bars;
      const tAt = x => Math.max(0, (x - r.left) / r.width) * totalBeats * beatSec;
      const ev = [];
      const barW = r.width / bars, barOf = x => Math.floor((x - r.left) / barW);
      const mem = staffMembers(t).sort((a, b) => a.getCenterPoint().x - b.getCenterPoint().x);
      const accs = [];   // 임시표: [마디, k, x, 값]
      if (!t.staffTab && !t.staffDrum) for (const m of mem) if (['sharp', 'flat', 'nat'].includes(m.note)) {
        const c = m.getCenterPoint(), hy = c.y + (m.nLy || 0) * (m.scaleY || 1);
        accs.push([barOf(c.x), Math.round((hy - top) / (gap / 2)), c.x, m.note === 'sharp' ? 1 : m.note === 'flat' ? -1 : 0]);
      }
      const accFor = (k, x) => { let v = null; for (const [b, kk, ax, val] of accs) if (kk === k && b === barOf(x) && ax < x) v = val; return v; };
      for (const m of mem) {
        const c = m.getCenterPoint();
        if (m.tabNum != null && t.staffTab) {                     // TAB 숫자: 줄 + 프렛
          const k = Math.round((c.y - top) / gap);
          if (k >= 0 && k < t.staffTab) ev.push([m.dBeat != null ? m.dBeat * beatSec : tAt(c.x), () => playTab(t.staffTab, k, m.tabNum)]);
          continue;
        }
        if (!m.note || !isPitched(m.note)) continue;
        const hx = c.x + (m.nLx || 0) * (m.scaleX || 1), hy = c.y + (m.nLy || 0) * (m.scaleY || 1);
        const ng = (m.nG || gap) * (m.scaleX || 1);
        const ys = m.nYs || [], sy = m.scaleY || 1;   // 묶음 음표: 음마다 끌어서 바꾼 높이(줄 간격 단위)
        const seq = FIGS[m.note] ? figLayout(m.note).map(n => ({ x: hx + n.x * ng, d: n.d, rest: n.rest, y: hy + ((+ys[n.i]) || 0) * (m.nG || gap) * sy })) : [{ x: hx, d: m.note, y: hy }];
        let off = 0;
        for (const n of seq) {
          const when = (m.dBeat != null ? m.dBeat * beatSec : tAt(seq.length > 1 ? hx : n.x)) + off * beatSec;
          off += BEATS[n.d] || 0.5;
          if (n.rest) continue;
          if (t.staffDrum) {
            let part = m.drumPart;
            if (!part) { const pos = Math.round((hy - top) / (gap / 2)); part = (DRUMS.slice().sort((a, b) => Math.abs(a[2] - pos) - Math.abs(b[2] - pos))[0] || [])[0]; }
            const dv = m.drumVel ?? 0.8, df = !!m.drumFlam;
            ev.push([when, () => playDrum(part, dv, df)]);
          } else {
            const k = Math.round(((n.y ?? hy) - top) / (gap / 2));
            const dur = Math.min(2.5, Math.max(0.25, (BEATS[n.d] || 1) * beatSec));
            const midi = kMidi(k, accFor(k, n.x), t.sClef, t.sKey);
            const kind = t.sInst === 'pad' ? 'pad' : 'piano';   // 메인 건반(오른손·왼손)은 피아노
            ev.push([when, () => playMidi(midi, { dur: kind === 'pad' ? Math.min(4, (BEATS[n.d] || 1) * beatSec) : dur, kind })]);
          }
        }
      }
      return { ev, total: totalBeats * beatSec };
    }
    let staffMove = null;
    canvas.on('mouse:down', opt => {
      staffMove = null;
      const t = opt.target;
      if (!t || !t.staff || canvas.getActiveObjects().length > 1) return;
      const c0 = t.getCenterPoint(), members = staffMembers(t);
      staffMove = { t, sx: t.scaleX || 1, sy: t.scaleY || 1, m: members.map(o => { const c = o.getCenterPoint(); return [o, c.x - c0.x, c.y - c0.y, o.scaleX || 1, o.scaleY || 1]; }) };
    });
    // 옮기기·크기 바꾸기 모두: 악보 가운데를 기준으로 위치를 다시 계산하고, 크기는 악보 높이 비율만큼(음표 모양은 그대로)
    const followStaff = opt => {
      if (!staffMove || opt.target !== staffMove.t) return;
      const t = staffMove.t, c = t.getCenterPoint(), rx = (t.scaleX || 1) / staffMove.sx, ry = (t.scaleY || 1) / staffMove.sy;
      staffMove.m.forEach(([o, dx, dy, osx, osy]) => {
        o.set({ scaleX: osx * ry, scaleY: osy * ry });
        o.setPositionByOrigin(new fabric.Point(c.x + dx * rx, c.y + dy * ry), 'center', 'center');
        o.setCoords();
      });
    };
    canvas.on('object:moving', followStaff);
    // 넣어 둔 음표·TAB 숫자·드럼을 옮길 때도 줄·칸에 툭툭 걸리게(진동 + 음 이름), 놓으면 그 소리
    let snapLast = null;
    canvas.on('object:moving', opt => {
      const m = opt.target;
      if (!m || m.staff || canvas.getActiveObjects().length > 1) return;
      const isTab = m.tabNum != null, isNote = !!(m.note && m.nG);
      if (!isTab && !isNote) return;
      const c = m.getCenterPoint(), hx = c.x + (isNote ? (m.nLx || 0) * (m.scaleX || 1) : 0), hy = c.y + (isNote ? (m.nLy || 0) * (m.scaleY || 1) : 0);
      const st = staffAt({ x: hx, y: hy });
      if (!st) { snapLast = null; pitchTip.hidden = true; return; }
      let k, ny;
      if (isTab) { if (!st.tab) return; k = Math.max(0, Math.min(st.tab - 1, Math.round((hy - st.top) / st.gap))); ny = st.top + k * st.gap; }
      else { k = Math.max(-6, Math.min(14, Math.round((hy - st.top) / (st.gap / 2)))); ny = st.top + k * st.gap / 2; }
      m.set('top', m.top + (ny - hy)); m.setCoords();
      const key = (isTab ? 't' : 'n') + k;
      if (snapLast && snapLast.key !== key) { try { navigator.vibrate && navigator.vibrate(9); } catch {} }
      snapLast = { key, m, k, st, isTab };
      if (isNote && st.drum) { const d = DRUMS.slice().sort((a, b) => Math.abs(a[2] - k) - Math.abs(b[2] - k))[0]; if (d) m.drumPart = d[0]; }
      const v = canvas.viewportTransform, cr = canvas.upperCanvasEl.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      pitchTip.innerHTML = isTab ? `<b>${esc(String(m.tabNum))}</b><span>${STR_NAMES[st.tab] ? STR_NAMES[st.tab][k] : (k + 1) + '번 줄'}</span>`
        : st.drum ? `<b>${esc((DRUMS.find(d => d[0] === m.drumPart) || [, ''])[1])}</b><span>드럼</span>` : (() => { const L = posLabel(k); return `<b>${L.pitch}</b><span>${L.where}</span>`; })();
      pitchTip.hidden = false;
      pitchTip.style.left = (hx * v[0] + v[4] + cr.x - sr.x) + 'px';
      pitchTip.style.top = (ny * v[3] + v[5] + cr.y - sr.y) + 'px';
    });
    canvas.on('mouse:up', () => {
      if (!snapLast) return;
      const { m, k, st, isTab } = snapLast; snapLast = null; pitchTip.hidden = true;
      if (isTab) playTab(st.tab, k, m.tabNum);
      else if (st.drum) playDrum(m.drumPart);
      else if (isPitched(m.note)) playMidi(kMidi(k));
    });
    canvas.on('object:scaling', followStaff);
    canvas.on('mouse:up', () => { staffMove = null; });
    // 넣은 오선·드럼·TAB 악보를 누르면 그 악보에 맞는 입력 창(음표·드럼·일렉/베이스 숫자)을 아래에 띄움
    const openStaffPop = () => {
      const a = canvas.getActiveObjects(); if (a.length !== 1 || !a[0].staff) return;
      const o = a[0];
      notePop.hidden = drumPop.hidden = tabPop.hidden = true;
      if (o.staffTab) { tabInst = o.staffTab; tabPop.hidden = false; paintTab(); }
      else if (o.staffDrum) { drumPop.hidden = false; paintDrum(); }
      else { if (!armedNote) armedNote = 'q'; notePop.hidden = false; paintNotes(); }
      icons();
    };
    canvas.on('selection:created', openStaffPop); canvas.on('selection:updated', openStaffPop);
    ['object:modified', 'after:render'].forEach(ev => canvas.on(ev, () => { if (canvas.getActiveObject() && !canvas._currentTransform) placeMenu(); }));
    $('.ed-stage', el).addEventListener('scroll', () => { if (!selMenu.hidden) placeMenu(); }, { passive: true });

    const onKey = e => {
      const editing = canvas.getActiveObject()?.isEditing;
      if (editing) return;
      const tg = e.target;
      if (tg && (tg.closest && (tg.closest('input, textarea, select, [contenteditable="true"]') || tg.closest('.modal-back')))) return;   // 다른 입력 칸에 글을 쓰는 중
      if (ARROWS[e.key] && !e.ctrlKey && !e.metaKey && canvas.getActiveObject()) {
        e.preventDefault(); nudge(ARROWS[e.key][0], ARROWS[e.key][1], e.shiftKey); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? $('.redo', el).click() : $('.undo', el).click(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); $('.redo', el).click(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); $('.save', el).click(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicate(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && canvas.getActiveObject()) { canvas.getActiveObject().clone(c => { clip = c; }, ['hl', 'fillMode', 'note', 'staff', 'staffLines', 'staffDrum', 'staffTab', 'sGap', 'sW', 'sSw', 'sColor', 'tabNum', '_old', 'nG', 'nDown', 'nHead', 'nColor', 'nYs', 'nLx', 'nLy', 'drumPart', 'keySig', 'drumVel', 'drumFlam', 'dBeat', 'sBarWs', 'sMeter', 'sInst', 'sSys', 'sClef', 'sKey']); toast('복사했어요. Ctrl+V로 붙여넣기'); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && clip) { e.preventDefault(); if (tool !== 'select') setTool('select'); cloneInto(clip, unit() * 20); clip.set({ left: clip.left + unit() * 20, top: clip.top + unit() * 20 }); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && canvas.getActiveObject()) { e.preventDefault(); $('.del-sel', el).click(); }
      else if (e.key === 'Escape') setTool('select');
    };
    document.addEventListener('keydown', onKey);

    const ro = new ResizeObserver(() => {
      const W0 = canvas.getWidth(), H0 = canvas.getHeight();
      if (W0 === stage.clientWidth && H0 === stage.clientHeight) return;
      const v = canvas.viewportTransform.slice();
      const wasFit = viewMode !== 'free';
      // 화면 가운데에 있던 악보 위치를 기억해 두었다가 그대로 유지(키보드가 떠도 확대가 풀리지 않게)
      const cx = (W0 / 2 - v[4]) / v[0], cy = (H0 / 2 - v[5]) / v[3];
      canvas.setDimensions({ width: stage.clientWidth, height: stage.clientHeight });
      if (wasFit && W0 !== stage.clientWidth) canvas.setViewportTransform(modeVpt());
      else if (wasFit) { const nv = modeVpt(); if (viewMode === 'page') canvas.setViewportTransform(nv); else { v[5] = Math.min(v[5], 40); canvas.setViewportTransform(v); } }
      else { v[4] = stage.clientWidth / 2 - cx * v[0]; v[5] = stage.clientHeight / 2 - cy * v[3]; canvas.setViewportTransform(v); }
    });
    ro.observe(stage);

    async function close() {
      if (dirty) {
        let ok;
        try { ok = await save(true); } catch (e) { if (!(await confirmDialog('저장에 실패했어요. 그래도 닫을까요?\n' + e.message, { ok: '닫기', danger: true }))) return; }
        if (ok === false && !(await confirmDialog('개인 메모를 저장하지 않고 닫을까요?', { ok: '저장 안 하고 닫기', danger: true }))) return;
      }
      clearInterval(autosave); ro.disconnect();
      window.removeEventListener('resize', onWinResize);
      document.removeEventListener('keydown', onKey);
      setToolSong(null); el.dispatchEvent(new Event('editor-closed'));
      canvas.dispose(); el.remove();
      document.body.classList.remove('no-scroll');
      resolve(goDir === 'add' ? { add: true } : goDir ? { go: goDir } : undefined);
    }
    let goDir = 0;
    $('.back', el).onclick = () => { goDir = 0; close(); };
    // 콘티에서 열었을 때: 이전·다음 곡으로 바로 넘어가 편집(저장하고 넘어감)
    el.querySelectorAll('.ed-nav').forEach(b => b.onclick = () => { if (b.disabled) return; goDir = b.classList.contains('add') ? 'add' : b.classList.contains('next') ? 1 : -1; close(); });
    $('.share-song', el).onclick = async () => {
      if (dirty || (!anno.id && canvas.getObjects().length)) { try { await save(true); } catch (e) { return toast('저장 실패: ' + e.message, 'error'); } }
      shareDialog(song, { kind: 'song', annoId: anno.id || '' });
    };

    drawVersions();
    setTool('select');            // 처음엔 선택·이동: 한 손가락으로 화면을 밀고 당겨도 줄이 그어지지 않게
    await loadPage(0);
  });
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}

function arrowPath(x1, y1, x2, y2, color, w) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const head = Math.max(w * 4, 14);
  const a1 = ang + Math.PI * 0.85, a2 = ang - Math.PI * 0.85;
  const d = `M ${x1} ${y1} L ${x2} ${y2} M ${x2 + head * Math.cos(a1)} ${y2 + head * Math.sin(a1)} L ${x2} ${y2} L ${x2 + head * Math.cos(a2)} ${y2 + head * Math.sin(a2)}`;
  return new fabric.Path(d, { stroke: color, strokeWidth: w, fill: '', strokeLineCap: 'round', strokeLineJoin: 'round' });
}
