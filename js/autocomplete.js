// ✨ 악보 한 번에 완성: 곡 정보(송폼·템포·키)가 채워지면 → 레퍼런스 영상에서 송폼·템포·키 →
//    첫 페이지에 송폼 글자상자·♩템포, 모든 페이지에 AI 섹션 네모(Intro·Verse 1·Chorus…)를 기본 주석으로 저장
import { getSong, saveSong, listAnnos, getAnnoContent, saveAnnoContent, api, cfg } from './store.js';
import { findBase } from './parts.js';
import { loadPageImage } from './render.js';
import { pageJpeg, aiReady, videoSongForm, lastVideoMeta } from './autofill.js';
import { blobToBase64, toast, h, $ } from './util.js';
import { tempoObject, tempoText } from './compose.js';
import { formFromVideo } from './afqueue.js';

const SF_FONT = 'Pretendard Variable, Pretendard, sans-serif';
const FLAT2KEY = { Db: 'C#', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', 'A#': 'Bb', Cb: 'B', Fb: 'E', 'E#': 'F', 'B#': 'C' };
export function keyFromName(k) {   // "F#m" → { key: 'F#', mode: 'minor' }
  const m = String(k || '').match(/^([A-G][#b]?)(m)?$/); if (!m) return null;
  return { key: FLAT2KEY[m[1]] || m[1], mode: m[2] ? 'minor' : 'major' };
}
// 편집기의 섹션 네모와 같은 모양(JSON)
function boxStamp(text, x, y, col, fs) {
  const txt = new fabric.Text(text, { fontSize: fs, fill: col, fontFamily: SF_FONT, fontWeight: '850', originX: 'center', originY: 'center', left: 0, top: 0 });
  const padX = fs * 0.42, padY = fs * 0.2;
  const rect = new fabric.Rect({ width: txt.width + padX * 2, height: txt.height + padY * 2, originX: 'center', originY: 'center', left: 0, top: 0, rx: fs * 0.1, ry: fs * 0.1,
    fill: 'rgba(255,255,255,0.92)', stroke: col, strokeWidth: fs * 0.11 });
  const g = new fabric.Group([rect, txt], { left: x, top: y, originX: 'left', originY: 'bottom' });
  const o = g.toObject(); o.sfMark = true; return o;
}
function songFormBox(text, w, hh) {
  const o = new fabric.Textbox(text, { fontFamily: SF_FONT, fontWeight: '900', textAlign: 'center', backgroundColor: 'rgba(255,255,255,0.9)', erasable: false,
    fill: localStorage.getItem('sfColor2') || '#3b3790', fontSize: w / 1000 * 40, width: w * 0.92, left: w * 0.04 });
  o.initDimensions();
  const pos = localStorage.getItem('sfPos') || 'top', margin = hh * 0.01;
  o.set('top', pos === 'bottom' ? hh + margin : -(o.height + margin));
  const j = o.toObject(); j.sf = true; j.sfPos = pos; return j;
}

const busy = new Set();
// onStep(글자): 진행 상황 · 반환: 넣은 것 요약
export async function finishSong(id, { onStep = () => {}, marks = true } = {}) {
  if (busy.has(id)) return null; busy.add(id);
  const done = [];
  try {
    let s = await getSong(id); if (!s || !(s.pages || []).length) return null;
    const ai = cfg.connected && (await aiReady()) !== false;
    // 1) 레퍼런스 영상 → 송폼(없거나 악보에서 읽은 것이면)·템포·키 빈칸
    if (ai && s.youtube && s.songFormSrc !== 'video') {
      onStep('🎬 레퍼런스 영상을 듣는 중… (송폼·템포·키)');
      if (s.vf === 'pending') await formFromVideo(id);
      else {
        const f = await videoSongForm(s.youtube, { title: s.title, lyrics: s.lyrics, hint: s.songForm || '' });
        s = await getSong(id);
        if (f && f !== s.songForm) { if (s.songForm) s.songFormScore = s.songForm; s.songForm = f; s.songFormSrc = 'video'; done.push('송폼'); }
        if (!s.bpm && lastVideoMeta.bpm) { s.bpm = lastVideoMeta.bpm; done.push('템포'); }
        if (!s.key && lastVideoMeta.key) { const k = keyFromName(lastVideoMeta.key); if (k) { s.key = k.key; s.mode = k.mode; done.push('키'); } }
        delete s.vf; await saveSong(s);
      }
      s = await getSong(id);
    }
    // 2) 기본 주석에 송폼·템포·섹션 표시
    const annos = await listAnnos(id);
    const anno = findBase(annos, s) || { songId: id, name: '기본' };
    const content = await getAnnoContent(anno);
    content.pages = content.pages || {};
    let changed = false;
    for (const [i, p] of s.pages.entries()) {
      let objs = (content.pages[p.id] || []).slice();
      let img = null, w = p.w, hh = p.h;
      const need = () => (async () => { if (!img) { const r = await loadPageImage(p); img = r; w = w || r.img.naturalWidth; hh = hh || r.img.naturalHeight; } return img; })();
      if (i === 0) {
        if (!w || !hh) await need();
        if (s.songForm) {
          const k = objs.findIndex(o => o.sf);
          if (k < 0) { objs.push(songFormBox(s.songForm, w, hh)); changed = true; done.push('송폼 글자'); }
          else if (objs[k].text !== s.songForm) { objs[k] = { ...objs[k], text: s.songForm, styles: [] }; changed = true; }
        }
        if (+s.bpm > 0 && s.tempoMark !== false) {
          const k = objs.findIndex(o => o.tempo);
          if (k < 0) { objs.push(tempoObject(s, w)); changed = true; done.push('템포 표시'); }
          else if (objs[k].text !== tempoText(s.bpm)) { objs[k] = { ...objs[k], text: tempoText(s.bpm), styles: [] }; changed = true; }
        }
      }
      // 섹션 네모: 이미 AI로 넣은 게 있으면 그대로 둠(다시 하려면 편집기의 「섹션 표시 AI」)
      if (marks && ai && s.songForm && !objs.some(o => o.sfMark)) {
        onStep(`🔲 ${i + 1}/${s.pages.length}쪽 섹션 자리 찾는 중…`);
        try {
          const { blob } = await need();
          const r = await api('sfmarks', { data: await blobToBase64(await pageJpeg(blob)), mime: 'image/jpeg', songForm: s.songForm, page: i, pages: s.pages.length }, { timeout: 120000 });
          if (r && r.marks && r.marks.length) {
            const lyricPx = r.lyric ? r.lyric / 1000 * hh : 0, staffPx = r.staff ? r.staff / 1000 * hh : 0;
            let fs = lyricPx ? lyricPx * 1.15 : staffPx ? staffPx * 0.55 : w * 0.022;
            fs = Math.min(w * 0.032, Math.max(w * 0.014, fs));
            const col = localStorage.getItem('sfColor') || '#e03131';
            r.marks.forEach(m => objs.push(boxStamp(m.label, Math.max(0, m.x / 1000 * w), Math.max(fs * 1.5, m.y / 1000 * hh - fs * 0.15), col, fs)));
            changed = true; if (!done.includes('섹션 표시')) done.push('섹션 표시');
          }
        } catch (e) { if (/429|사용량/.test(String(e.message || e))) { onStep('AI 사용량이 차서 섹션 표시는 나중에'); break; } }
      }
      content.pages[p.id] = objs;
    }
    if (changed) {
      await saveAnnoContent(anno, content);
      const f = await getSong(id); if (f && !f.activeAnnoId) { f.activeAnnoId = anno.id; await saveSong(f); }
    }
    return done;
  } finally { busy.delete(id); }
}

// 화면 아래에 진행 상황을 띄우고 백그라운드로 완성
export function finishSongInBackground(id, title) {
  const t = h(`<div class="toast show sticky af-done"><span class="spinner"></span> <span>✨ 「${title}」 악보 완성 중…</span></div>`);
  $('#toastRoot') && $('#toastRoot').appendChild(t);
  finishSong(id, { onStep: m => { const x = t.querySelector('span:last-child'); if (x) x.textContent = `✨ ${title}: ${m}`; } })
    .then(done => { t.remove(); if (done && done.length) toast(`✨ 「${title}」 완성 — ${[...new Set(done)].join(' · ')}을(를) 넣었어요`, 'ok', 6000); })
    .catch(e => { t.remove(); toast('자동 완성 중 오류: ' + (e.message || e), 'error'); });
}
