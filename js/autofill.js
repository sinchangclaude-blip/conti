// 악보 자동 채우기: 악보 사진의 글자를 읽어 제목·아티스트·키·빠르기·가사·송폼·주제를 짐작하고, 유튜브 영상을 찾음
import { loadScript, blobToBase64, blobToImage, canvasToBlob, KEYS, tempoFromBpm } from './util.js';
import { api, cfg } from './store.js';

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
  const lines = String(text || '').replace(/\r/g, '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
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

// 글자 읽기 크기 줄이기(서버로 보내는 양을 줄임, 글자 인식에는 2000px 정도면 충분)
async function shrink(blob, max = 2200) {
  const img = await blobToImage(blob);
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  if (s >= 1 && blob.size < 2.5e6) return blob;
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
  return canvasToBlob(c, 'image/jpeg', 0.9);
}

let tWorker = null;
// 악보 사진 → 글자. 구글 드라이브 글자 인식이 되면 그것을, 안 되면 기기 안에서(Tesseract) 읽음
export async function readScoreText(blob, onStep = () => {}) {
  if (cfg.connected) {
    try {
      onStep('구글 글자 인식으로 악보 읽는 중…');
      const small = await shrink(blob);
      const r = await api('scan', { data: await blobToBase64(small), mime: small.type || 'image/jpeg' }, { timeout: 90000 });
      return { text: r.text, via: 'google' };
    } catch (e) { if (!/NO_DRIVE_API|Drive API/.test(e.message + (e.code || ''))) console.warn(e); onStep('기기에서 악보 읽는 중… (구글 글자 인식을 켜면 더 정확해요)'); }
  } else onStep('기기에서 악보 읽는 중…');
  await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
  if (!tWorker) tWorker = await Tesseract.createWorker('kor+eng', 1);
  const { data } = await tWorker.recognize(await blobToImage(blob));
  return { text: data.text, via: 'device' };
}

export async function findYouTube(q) {
  if (!cfg.connected || !q) return null;
  try { return (await api('ytsearch', { q }, { timeout: 30000 })).items || []; } catch { return null; }
}
export const ytSearchUrl = q => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
