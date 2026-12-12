// 악보에서 읽은 글자 → 가사 정리
// 1) 기기에서 규칙으로 정리(코드·악상기호·섹션 표시·영어 지시어 빼기, 한 글자씩 끊긴 글자 붙이기)
// 2) 팀 자료(AI)에 연결되어 있으면 AI가 문맥을 보고 오타·띄어쓰기까지 다듬기
import { api, cfg } from './store.js';
import { blobToBase64 } from './util.js';

const CHORD = /^\(?[A-G][#b♯♭]?(m|maj|min|dim|aug|sus|add|M|°|ø|\+)?\d{0,2}(sus\d?|add\d{1,2}|maj\d?|b\d|#\d|\(\w+\))*(\/[A-G][#b♯♭]?)?\)?$/;
const TERMS = /^(rit\.?|ritard\.?|rall\.?|a\s?tempo|d\.?s\.?|d\.?c\.?|al|fine|coda|to|segno|cresc\.?|dim\.?|decresc\.?|p{1,3}|f{1,3}|mp|mf|sfz|fp|repeat|x\d|×\d|\d[x×]|\(\d[x×]\)|\d+\.|intro|verse|v\d?|chorus|ch\.?|c\d?|pre(-?chorus)?|bridge|b|interlude|outro|ending|tag|inst\.?|instrumental|solo|key|tempo|bpm|n\.?c\.?|simile|unison|harmony|piano|guitar|drum|bass|pad|in|out|ad\s?lib|fill|break|stop|hold|fermata|slow|fast|moderato|andante|allegro|adagio|legato|staccato|accent|swing|ballad|rock|gospel|worship)$/i;
const SECTION_KO = /^(전주|간주|후주|후렴|브릿지|\d\s*절|[1-9]절|반복|끝|처음으로|다시|코다|1st|2nd|3rd)$/;
const META = /(작사|작곡|편곡|역사|번역|words|music|lyrics\s*by|arr\.?|composed|copyright|©|ⓒ|\(c\)|ccli|all rights|published|admin|www\.|\.com)/i;
// 가사로 자주 쓰이는 영어(이건 남김)
const EN_KEEP = /^(hallelujah|halleluyah|alleluia|hosanna|amen|jesus|lord|god|holy|glory|praise|worship|king|savior|saviour|love|oh|o|yeah|selah|emmanuel|immanuel|abba|father|spirit|mercy|grace|forever|you|i|my|me|we|our|the|and|is|are|to|of|in|for|your|all|be|will|sing|lift|up|name|heart|soul)$/i;

const hangulCount = s => (s.match(/[가-힣]/g) || []).length;
const latinCount = s => (s.match(/[A-Za-z]/g) || []).length;

function cleanToken(t) {
  const bare = t.replace(/^[(\[{"'“‘]+|[)\]}"'”’.,!?;:]+$/g, '');
  if (!bare) return '';
  if (CHORD.test(bare) || CHORD.test(t)) return '';
  if (EN_KEEP.test(bare)) return '#EN#' + t;                               // 가사에 흔한 영어 낱말은 일단 보류
  if (TERMS.test(bare) || SECTION_KO.test(bare)) return '';
  if (/^[\d\s.,:;/\\|()\-–—=+*#♩♪♫♬𝄞𝄢𝄐%&^~`'"]+$/.test(t)) return '';          // 숫자·기호뿐
  if (/[A-Za-z]/.test(bare) && !/[가-힣]/.test(bare)) return '#EN#' + t;   // 영어는 줄 전체를 보고 결정
  return t.replace(/[|_~=<>{}[\]¦]/g, '');
}

// 음표 밑에 한 글자씩 띄어 쓴 줄이면 붙이기: "주 - 의 사 랑 이" → "주의사랑이"(띄어쓰기는 AI가 다듬음)
function joinSyllables(line) {
  line = line.replace(/([가-힣])\s*[-–—]+\s*(?=[가-힣])/g, '$1').replace(/([가-힣])[-–—_]+(?=\s|$)/g, '$1');
  const toks = line.split(' ').filter(Boolean);
  if (toks.length >= 4) {
    const single = toks.filter(t => /^[가-힣][,.!?]?$/.test(t)).length;
    if (single / toks.length >= 0.6) {
      // 한 글자 덩어리만 이어 붙이고, 두 글자 이상 덩어리 앞뒤는 띄움
      let out = '';
      toks.forEach((t, i) => { const prevSingle = i > 0 && /^[가-힣]$/.test(toks[i - 1]); out += (i && !(prevSingle && /^[가-힣]/.test(t) && t.length <= 2)) ? ' ' + t : t; });
      return out;
    }
  }
  return line;
}

export function tidyLyrics(text, { title = '' } = {}) {
  const src = String(text || '').replace(/\r/g, '').replace(/[♯井＃]/g, '#').split('\n');
  const out = [];
  for (let raw of src) {
    raw = raw.replace(/\s+/g, ' ').trim();
    if (!raw) { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
    if (META.test(raw)) continue;
    if (title && raw.replace(/\s/g, '') === title.replace(/\s/g, '')) continue;
    raw = raw.replace(/^\s*(\d\s*[.)절]|[①-⑨])\s*/, '');                   // 앞의 1. 2. 절 번호
    raw = raw.replace(/\b(verse|chorus|bridge|intro|outro|pre-?chorus|interlude|tag)\s*\d?\s*[:.)]?/gi, ' ');
    let toks = raw.split(' ').map(cleanToken).filter(Boolean);
    const ko = hangulCount(toks.join(''));
    const en = toks.filter(t => t.startsWith('#EN#'));
    // 한글 가사 줄 속에 섞인 영어 지시어는 빼고, 영어만 있는 줄은 영어 가사일 때(낱말 3개 이상)만 남김
    if (ko >= 2) toks = toks.filter(t => !t.startsWith('#EN#') || /^(hallelujah|halleluyah|alleluia|hosanna|amen|selah|emmanuel|immanuel|abba)$/i.test(t.slice(4).replace(/[^A-Za-z]/g, ''))).map(t => t.replace(/^#EN#/, ''));
    else if (en.length >= 3 && en.length === toks.length) toks = toks.map(t => t.slice(4));
    else toks = toks.filter(t => !t.startsWith('#EN#'));
    let line = toks.join(' ').replace(/\s+([,.!?])/g, '$1').trim();
    if (!line) continue;
    if (hangulCount(line) < 2 && latinCount(line) < 6) continue;            // 남은 게 한두 글자뿐이면 잡음
    if (hangulCount(line) && hangulCount(line) / line.replace(/\s/g, '').length < 0.45) continue;   // 깨진 글자 투성이 줄
    line = joinSyllables(line);
    if (out.length && out[out.length - 1] === line) continue;                // 바로 위와 같은 줄
    out.push(line);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// AI로 문맥까지 보고 다듬기(연결 안 됐거나 실패하면 규칙 정리 결과 그대로)
export async function polishLyrics(text, { title = '' } = {}) {
  const base = tidyLyrics(text, { title });
  if (!cfg.connected || !navigator.onLine || !String(text || '').trim()) return { lyrics: base, via: 'rule' };
  try {
    const r = await api('lyricfix', { text: String(text).slice(0, 6000), title }, { timeout: 90000 });
    if (r && r.ok && r.lyrics && hangulCount(r.lyrics) >= Math.min(10, hangulCount(base) * 0.4)) return { lyrics: r.lyrics.trim(), via: 'ai' };
  } catch {}
  return { lyrics: base, via: 'rule' };
}

// 악보 사진들을 AI가 직접 보고 가사만 읽기(가장 정확). 실패하면 null
export async function aiLyricsFromImages(blobs, toJpeg) {
  if (!cfg.connected || !navigator.onLine) return null;
  try {
    const images = [];
    for (const b of blobs.slice(0, 8)) { const j = toJpeg ? await toJpeg(b) : b; images.push({ data: await blobToBase64(j), mime: 'image/jpeg' }); }
    const r = await api('lyrics', { images }, { timeout: 150000 });
    if (r && r.ok && r.lyrics && hangulCount(r.lyrics) + latinCount(r.lyrics) >= 6) return r.lyrics.trim();
  } catch {}
  return null;
}
