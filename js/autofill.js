// 악보 자동 채우기: 악보 사진의 글자를 읽어 제목·아티스트·키·빠르기·가사·송폼·주제를 짐작하고, 유튜브 영상을 찾음
import { loadScript, blobToBase64, blobToImage, canvasToBlob, KEYS, tempoFromBpm } from './util.js';
import { api, cfg } from './store.js';
import { tidyLyrics, polishLyrics } from './lyrics.js';

const hangul = s => (String(s).match(/[가-힣]/g) || []).length;
const CHORD_RE = /^[A-G](?:#|b|♯|♭)?(?:m(?!aj)|maj|M|dim|aug|sus|add|°|ø)?[0-9]*(?:\([^)]*\))?(?:sus[24]?|add[0-9]+|[#b♯♭][0-9]+)*(?:\/[A-G](?:#|b|♯|♭)?)?$/;
const isChordToken = t => CHORD_RE.test(t.replace(/[|:]/g, ''));
const chordLine = line => { const t = line.trim().split(/\s+/).filter(Boolean); return t.length > 0 && t.filter(isChordToken).length / t.length >= 0.6; };
const META_RE = /(작사|작곡|편곡|역사|번역|words|music|lyrics|arr\.?|composed|copyright|©|ⓒ|\(c\)|ccli|all rights|published|admin|by\s)/i;
const ARTIST_HINTS = ['마커스', '어노인팅', '제이어스', '예수전도단', '디사이플스', '소망의 바다', '아이자야', '위러브', 'WELOVE', '캠퍼스워십', '팀룩', '시와 그림', '김복유', '천관웅', '심형진', '장종택', '고형원', '최용덕', '설경욱', 'Hillsong', 'Elevation', 'Bethel', 'Maverick', 'Chris Tomlin', 'Matt Redman', 'Jesus Culture', 'Planetshakers', 'Passion', 'Phil Wickham', 'Lakewood'];
const THEME_WORDS = [
  ['십자가·보혈', ['십자가', '보혈', '피 흘', '갈보리']], ['감사', ['감사']], ['성령', ['성령', '임하소서', '불을']], ['은혜', ['은혜']], ['사랑', ['사랑']],
  ['경배', ['경배', '엎드려', '높으신', '거룩']], ['찬양', ['찬양', '노래하', '찬송']], ['회개', ['회개', '돌아가', '용서']], ['결단·헌신', ['드리', '헌신', '따르', '결단']],
  ['소망·천국', ['소망', '천국', '영원']], ['위로·평안', ['평안', '위로', '쉼']], ['기도', ['기도']], ['말씀', ['말씀']], ['믿음', ['믿음', '믿네']],
  ['성탄', ['성탄', '나셨네', '구유', '베들레헴', '임마누엘']], ['부활', ['부활', '다시 사', '살아나']], ['선교·전도', ['열방', '민족', '선교', '땅끝']]
];

export function parseScoreText(text) {
  const lines = normChordText(text || '').replace(/\r/g, '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out = { title: '', artist: '', key: '', mode: 'major', bpm: null, tempo: '', lyrics: '', songForm: '', themes: [] };
  const all = lines.join('\n');

  // 키: "Key: G", "Key of Bb", "G Key", "(Key=Am)"
  let m = all.match(/\bkey\s*(?:of|[:=])?\s*([A-G])\s*([#b♯♭]?)\s*(m(?:in(?:or)?)?)?\b/i) || all.match(/\b([A-G])([#b♯♭]?)\s*(m)?\s*key\b/i);
  if (m) setKey(out, m[1] + (m[2] || ''), !!m[3]);
  // 빠르기: "♩=72", "J = 72", "BPM 120", "Tempo 72", "72bpm"
  m = all.match(/(?:♩|♪|𝅘𝅥|\bJ|bpm|tempo|템포|빠르기)\s*[=:]?\s*(\d{2,3})/i) || all.match(/(\d{2,3})\s*bpm/i);
  if (m && +m[1] >= 40 && +m[1] <= 220) { out.bpm = +m[1]; out.tempo = tempoFromBpm(out.bpm); }

  // 아티스트·출처: 작사/작곡/© 줄
  const meta = lines.filter(l => META_RE.test(l) && l.length < 80);
  const names = [];
  for (let l of meta) {
    l = l.replace(/(작사|작곡|편곡)(\s*[/&·,]\s*(작사|작곡|편곡))+/g, '$1');
    l.replace(/(작사|작곡|편곡|words|music|lyrics|arr\.?)\s*[:/]?\s*([^,/|·]+)/gi, (_, _k, n) => { names.push(n.replace(/(작사|작곡|편곡).*$/, '').trim()); return ''; });
    const c = l.match(/(?:©|ⓒ|\(c\))\s*\d{0,4}\s*([^.,]+)/i); if (c) names.push(c[1].trim());
  }
  const hint = ARTIST_HINTS.find(a => all.toLowerCase().includes(a.toLowerCase()));
  if (hint) names.unshift(hint);
  const clean = [...new Set(names.map(n => n.replace(/[()[\]]/g, '').replace(/^(?:&|and)?\s*(?:words|music|lyrics)?\s*(?:&\s*(?:words|music))?\s*(?:by)?\s*[:/]?\s*/i, '').trim()))];
  out.artist = clean.filter(n => n.length >= 2 && n.length <= 30).filter((n, _, arr) => !arr.some(o => o !== n && o.includes(n))).slice(0, 3).join(', ');

  // 송폼: Intro / Verse / Chorus / Bridge 표시 순서대로
  const SEC = [[/^(intro|인트로|전주)\b/i, 'Intro'], [/^(verse|v)\s*\.?\s*(\d)/i, 'V'], [/^(\d)\s*절/, 'V'], [/^pre[\s-]?(chorus)?/i, 'Pre'], [/^(chorus|후렴|ch\.?)\s*(\d)?/i, 'C'], [/^(bridge|브릿지|b\.)/i, 'B'], [/^(interlude|간주)/i, 'Interlude'], [/^(outro|ending|tag|후주)/i, 'Outro']];
  const form = [];
  for (const l of lines) {
    for (const [re, name] of SEC) {
      const mm = l.match(re);
      if (mm) { const n = name === 'V' ? 'V' + (mm[2] || mm[1] || 1) : name; if (form[form.length - 1] !== n) form.push(n); break; }
    }
  }
  if (form.length >= 2) out.songForm = form.join(' - ');

  // 가사: 한글이 많은 줄(코드 줄·제작 정보 줄 제외)
  const lyricLines = lines.filter(l => hangul(l) >= 3 && !META_RE.test(l) && !chordLine(l) && !/^(key|tempo|bpm)/i.test(l))
    .map(l => l.replace(/[|_~=<>{}[\]]/g, ' ').replace(/\s+/g, ' ').trim());

  // 제목: 위쪽 몇 줄 중 메타·코드·키 줄이 아닌 첫 줄
  const cand = lines.slice(0, 8).find(l => !META_RE.test(l) && !chordLine(l) && !/\b(key|bpm|tempo)\b/i.test(l) && (hangul(l) >= 2 || /[A-Za-z]{3,}/.test(l)) && l.length <= 40);
  if (cand) out.title = cand.replace(/^[\d.\s-]+/, '').replace(/[()[\]]$/, '').trim();
  out.lyrics = lyricLines.filter(l => l !== out.title).join('\n');

  // 키가 안 적혀 있으면 첫 코드로 짐작
  if (!out.key) {
    for (const l of lines) {
      if (!chordLine(l)) continue;
      const first = l.trim().split(/\s+/).find(isChordToken);
      const mm = first && first.match(/^([A-G])([#b♯♭]?)(m(?!aj))?/);
      if (mm) { setKey(out, mm[1] + (mm[2] || ''), !!mm[3]); out.keyGuessed = true; break; }
    }
  }
  // 주제: 가사 낱말로 짐작
  const lyr = out.lyrics + ' ' + out.title;
  out.themes = THEME_WORDS.filter(([, ws]) => ws.some(w => lyr.includes(w))).map(([t]) => t).slice(0, 3);
  return out;
}

function setKey(out, k, minor) {
  k = k.replace('♯', '#').replace('♭', 'b');
  const map = { 'Db': 'C#', 'D#': 'Eb', 'Gb': 'F#', 'G#': 'Ab', 'A#': 'Bb', 'Cb': 'B', 'E#': 'F', 'Fb': 'E', 'B#': 'C' };
  k = map[k] || k;
  if (KEYS.includes(k)) { out.key = k; out.mode = minor ? 'minor' : 'major'; }
}

// ---------- 코드 → 키 짐작(모든 코드를 보고 가장 잘 맞는 조를 고름) ----------
const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11 };
const KEY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export function normChordText(t) { return String(t).replace(/[♯井＃]/g, '#').replace(/[♭ᵇ]/g, 'b'); }
export function chordTokens(text) {
  const out = [];
  for (const line of normChordText(text).split('\n')) {
    const toks = line.trim().split(/\s+/).filter(Boolean);
    const ch = toks.filter(isChordToken);
    if (!ch.length || ch.length / toks.length < 0.5) continue;
    for (const t of ch) { const m = t.replace(/[|:]/g, '').match(/^([A-G][#b]?)(m(?!aj))?(dim|°)?/); if (m) out.push({ r: NOTE[m[1]], minor: !!m[2], dim: !!m[3] }); }
  }
  return out;
}
export function estimateKey(chords) {
  if (chords.length < 3) return null;
  const MAJ = [[0, 'M'], [2, 'm'], [4, 'm'], [5, 'M'], [7, 'M'], [9, 'm'], [11, 'd']];
  let best = null;
  for (let k = 0; k < 12; k++) {
    let sc = 0;
    for (const c of chords) {
      const iv = (c.r - k + 12) % 12, q = c.dim ? 'd' : c.minor ? 'm' : 'M';
      const hit = MAJ.find(([i]) => i === iv);
      if (hit) sc += hit[1] === q ? 1 : (iv === 4 && q === 'M') || (iv === 2 && q === 'M') ? 0.4 : 0.3;   // 세컨더리 도미넌트(III, II)는 일부 점수
      else if (iv === 10 && q === 'M') sc += 0.3;                                                      // bVII 차용
    }
    const f = chords[0], l = chords[chords.length - 1];
    if (f.r === k && !f.minor) sc += 2; if (l.r === k && !l.minor) sc += 2;
    const rel = (k + 9) % 12;
    const minorTonic = (f.r === rel && f.minor) || (l.r === rel && l.minor);
    if (minorTonic) sc += 1.5;
    if (!best || sc > best.sc) best = { sc, k, minor: minorTonic && !(f.r === k && !f.minor) };
  }
  if (best.sc / chords.length < 0.6) return null;
  return best.minor ? { key: KEY_NAMES[(best.k + 9) % 12], mode: 'minor' } : { key: KEY_NAMES[best.k], mode: 'major' };
}

// 제목 후보: 악보 위쪽 글자에서 제목처럼 보이는 줄
export function titleCandidates(topText) {
  const lines = String(topText || '').replace(/\r/g, '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return [...new Set(lines.filter(l => !META_RE.test(l) && !chordLine(normChordText(l)) && !/\b(key|bpm|tempo)\b|♩|=\s*\d/i.test(l) && (hangul(l) >= 2 || /[A-Za-z]{3,}/.test(l)) && l.length <= 30)
    .map(l => l.replace(/^[\d.\s\-–]+/, '').replace(/[|_~*•·]+/g, ' ').trim()).filter(l => l.length >= 2))].slice(0, 4);
}
// 유튜브 영상 제목에서 곡 제목만 뽑기
export function cleanVideoTitle(t) {
  return String(t || '').replace(/\[[^\]]*\]|\([^)]*\)|【[^】]*】/g, ' ').split(/[|\/]| - |–/)[0]
    .replace(/(official|mv|m\/v|live|lyrics?|가사|라이브|찬양|워십|worship|ver\.?)/gi, ' ').replace(/\s+/g, ' ').trim();
}

// ---------- 이미지 준비 ----------
async function toCanvas(blob, { max = 2200, crop = null, gray = false, scale = 1 } = {}) {
  const img = await blobToImage(blob);
  const sx = 0, sy = 0, sw = img.naturalWidth, sh = crop ? Math.round(img.naturalHeight * crop) : img.naturalHeight;
  const s = Math.min(scale, max / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.round(sw * s); c.height = Math.round(sh * s);
  const ctx = c.getContext('2d', { willReadFrequently: gray });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  if (gray) {   // 흑백 + 대비 강화: 사진으로 찍은 악보의 그림자·누런 종이 정리
    const d = ctx.getImageData(0, 0, c.width, c.height), a = d.data;
    let sum = 0; for (let i = 0; i < a.length; i += 4) sum += a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11;
    const mean = sum / (a.length / 4), th = mean * 0.78;
    for (let i = 0; i < a.length; i += 4) { const g = a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11; const v = g < th ? Math.max(0, g * 0.6 - 20) : 255; a[i] = a[i + 1] = a[i + 2] = v; }
    ctx.putImageData(d, 0, 0);
  }
  return c;
}
const jpeg = c => canvasToBlob(c, 'image/jpeg', 0.9);

let tKor = null, tEng = null;
async function tesseract() { await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'); return window.Tesseract; }

// 악보 분석: { r: 채울 값, via, titleCands, keyFrom, note }
export async function analyzeScore(blob, onStep = () => {}, { serverOnly = false } = {}) {
  let note = '';
  if (serverOnly && !cfg.connected) { const e = new Error('구글 시트에 연결해야 해요'); e.code = 'NO_SERVER'; throw e; }
  if (cfg.connected) {
    try {
      onStep('악보 읽는 중… (구글)');
      const full = await jpeg(await toCanvas(blob, { max: 2200 }));
      const top = await jpeg(await toCanvas(blob, { max: 1800, crop: 0.22, scale: 2.5 }));
      const res = await api('scan', { data: await blobToBase64(full), mime: 'image/jpeg', top: await blobToBase64(top) }, { timeout: 120000 });
      if (res.ai) return fromAi(res.ai);
      if (res.text != null) {
        const r = parseScoreText(res.text);
        onStep('가사 다듬는 중…');
        r.lyrics = (await polishLyrics(res.text, { title: titleCandidates(res.top || res.text)[0] || r.title })).lyrics || r.lyrics;
        const titleCands = titleCandidates(res.top || res.text);
        if (res.top && (!r.key || r.keyGuessed)) { const t = parseScoreText(res.top); if (t.key && !t.keyGuessed) { r.key = t.key; r.mode = t.mode; r.keyGuessed = false; } if (!r.bpm && t.bpm) { r.bpm = t.bpm; r.tempo = t.tempo; } }
        if (titleCands[0]) r.title = titleCands[0];
        const kf = fixKey(r, res.text);
        return { r, via: 'google', titleCands, keyFrom: kf };
      }
    } catch (e) {
      if (serverOnly) { if (/429|RESOURCE_EXHAUSTED|quota|Quota|한도|too many/i.test(e.message)) e.code = 'QUOTA'; else if (/NO_DRIVE_API|unknown|action/i.test(e.message + (e.code || ''))) e.code = 'NO_SERVER'; throw e; }
      note = /NO_DRIVE_API|Drive API/.test(e.message + (e.code || '')) ? '설정에서 구글 인식(Drive API)을 켜면 훨씬 정확해요'
        : /unknown|알 수 없는|action/i.test(e.message) ? 'Apps Script 코드를 새 버전으로 바꾸면 구글 인식을 쓸 수 있어요'
        : '구글 인식 실패(' + e.message.slice(0, 40) + ') — 기기에서 읽어요';
    }
  } else note = '구글 시트에 연결하면 구글 인식을 쓸 수 있어요';

  // 기기에서 읽기(Tesseract): ① 흑백 처리 전체(한글+영문) ② 위쪽 확대(제목) ③ 코드 전용
  const T = await tesseract();
  onStep('기기에서 악보 읽는 중… (처음엔 1분쯤 걸려요)');
  if (!tKor) tKor = await T.createWorker('kor+eng', 1);
  const fullC = await toCanvas(blob, { max: 2600, gray: true, scale: 2 });
  const { data } = await tKor.recognize(fullC);
  onStep('제목 읽는 중…');
  const topC = await toCanvas(blob, { max: 2400, crop: 0.22, gray: true, scale: 3 });
  const topRes = (await tKor.recognize(topC)).data;
  // 가장 큰 글씨 줄을 제목 1순위로
  const big = (topRes.lines || []).filter(l => hangul(l.text) >= 2 || /[A-Za-z]{3,}/.test(l.text))
    .sort((a, b) => (b.bbox.y1 - b.bbox.y0) - (a.bbox.y1 - a.bbox.y0)).map(l => l.text);
  const titleCands = [...new Set([...titleCandidates(big.join('\n')), ...titleCandidates(topRes.text)])].slice(0, 4);
  onStep('코드 읽는 중…');
  if (!tEng) { tEng = await T.createWorker('eng', 1); await tEng.setParameters({ tessedit_char_whitelist: 'ABCDEFGmajdisuM0123456789#b/()+° |', tessedit_pageseg_mode: '11' }); }
  const chordText = (await tEng.recognize(fullC)).data.text;
  const r = parseScoreText(data.text);
  if (titleCands[0]) r.title = titleCands[0];
  onStep('가사 다듬는 중…');
  r.lyrics = (await polishLyrics(data.text, { title: r.title })).lyrics || r.lyrics;
  const kf = fixKey(r, data.text + '\n' + chordText);
  return { r, via: 'device', titleCands, keyFrom: kf, note };
}

// 키 표기가 없으면 모든 코드로 조를 짐작
function fixKey(r, text) {
  if (r.key && !r.keyGuessed) return 'written';
  const est = estimateKey(chordTokens(text));
  if (est) { r.key = est.key; r.mode = est.mode; return 'chords'; }
  return r.key ? 'first' : '';
}
function fromAi(a) {
  const r = { title: a.title || '', artist: a.artist || '', key: '', mode: 'major', bpm: null, tempo: '', lyrics: tidyLyrics(a.lyrics || '', { title: a.title || '' }) || a.lyrics || '', songForm: a.songForm || '', themes: [] };
  if (a.key) { const m = String(a.key).match(/^([A-G])([#b♯♭]?)(m(?!aj))?/); if (m) setKey(r, m[1] + (m[2] || ''), !!m[3] || a.mode === 'minor'); }
  if (!r.key && Array.isArray(a.chords)) { const e = estimateKey(chordTokens(a.chords.join(' '))); if (e) { r.key = e.key; r.mode = e.mode; } }
  const b = parseInt(a.bpm, 10); if (b >= 40 && b <= 220) { r.bpm = b; r.tempo = tempoFromBpm(b); }
  const lyr = r.lyrics + ' ' + r.title;
  r.themes = THEME_WORDS.filter(([, ws]) => ws.some(w => lyr.includes(w))).map(([t]) => t).slice(0, 3);
  return { r, via: 'ai', titleCands: r.title ? [r.title] : [], keyFrom: r.key ? 'ai' : '' };
}

// 유튜브: 제목+아티스트 → 제목만 → 가사 첫 줄 순서로 찾아봄
export async function findYouTube(queries) {
  if (!cfg.connected) return null;
  for (const q of queries.filter(Boolean)) {
    try { const r = await api('ytsearch', { q }, { timeout: 40000 }); if (r.items && r.items.length) return { items: r.items, q }; }
    catch (e) { if (/unknown|action/i.test(e.message)) return null; }
  }
  return { items: [], q: queries[0] };
}
export const ytSearchUrl = q => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);

// 레퍼런스 영상을 AI가 보고(듣고) 실제 연주 순서(송폼)를 알아냄. 실패하거나 확실하지 않으면 null
export let lastVideoMeta = { bpm: 0, key: '' };
export async function videoSongForm(youtube, { title = '', lyrics = '', hint = '' } = {}) {
  if (!youtube || !cfg.connected) return null;
  lastVideoMeta = { bpm: 0, key: '' };
  try {
    const r = await api('ytform', { video: youtube, title, lyrics: String(lyrics || '').slice(0, 1500), hint }, { timeout: 280000 });
    if (!r || !r.ok || r.sameSong === false || (r.confidence || 0) < 0.45) return null;
    lastVideoMeta = { bpm: r.bpm || 0, key: r.key || '' };   // 영상에서 들은 템포·키(빈칸 채우기용)
    if (!r.songForm || r.songForm.split(' - ').length < 3) return null;
    return r.songForm;
  } catch { return null; }
}

// 가사 읽기용 악보 사진(AI에 보낼 크기의 JPEG)
export async function pageJpeg(blob) { return jpeg(await toCanvas(blob, { max: 2200 })); }

// 서버에 AI 키가 있는지(10분 동안 기억). 모르면 null
let aiCache = null, aiAt = 0;
export async function aiReady() {
  if (!cfg.connected) return false;
  if (aiCache !== null && Date.now() - aiAt < 600000) return aiCache;
  try { const f = (await api('ping', {}, { timeout: 20000 })).features || {}; aiCache = !!f.ai; aiAt = Date.now(); return aiCache; }
  catch { return null; }
}
export const AI_HINT = 'AI 키가 설정되어 있지 않아 정확도가 낮아요. 관리자가 설정 → 「AI 인식 켜기」에서 Gemini 키를 넣으면 가사·송폼을 훨씬 정확하게 읽어요';
