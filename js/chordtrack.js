// 🧰 도구 · 코드 따기 — ① AI: 유튜브 영상을 Gemini가 듣고 마디별 코드 진행 추정(서버 ytchords)
//                        ② 실시간 마이크: 크로마(12음 세기) 분석으로 지금 울리는 코드 표시(보조, 인터넷 불필요)
import { $, $$, esc, toast, parseYouTube } from './util.js';
import { registerTool, toolSong, openTools } from './tools.js';
import { pretty } from './chords.js';

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const TPL = [['', [0, 4, 7]], ['m', [0, 3, 7]], ['7', [0, 4, 7, 10]], ['m7', [0, 3, 7, 10]], ['M7', [0, 4, 7, 11]], ['sus4', [0, 5, 7]]];
const cacheKey = id => 'ytchords:' + id;

// 결과 → 주석용 글자
function toText(r) {
  return (r.key ? `Key ${r.key}${r.bpm ? ' · ♩=' + r.bpm : ''}\n` : '') + r.sections.map(s =>
    `${s.name}  | ${s.bars.join(' | ')} |${s.repeat > 1 ? '  ×' + s.repeat : ''}`).join('\n');
}
// 코드를 누르면 건반에서 구성음 보기
function showOnPiano(ch) {
  const m = String(ch).split(' ')[0].match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/); if (!m) return;
  let q = m[2].replace(/^maj7$/, 'M7').replace(/^min$/, 'm');
  const ok = ['', 'm', '7', 'M7', 'm7', 'sus4', 'sus2', 'add9', '6', '9', 'dim', 'm7b5', 'aug', '7sus4'];
  if (!ok.includes(q)) q = /^m(?!aj)/.test(q) ? 'm' : '';
  localStorage.setItem('pianoRoot', m[1]); localStorage.setItem('pianoQ', q);
  openTools('piano');
}

registerTool('chords', body => {
  const song = toolSong();
  let tab = localStorage.getItem('chordTab') || 'ai';
  let stream = null, ac = null, an = null, raf = 0, chroma = new Float32Array(12), cur = '', since = 0, hist = [], fbuf = null;
  const inEditor = !!document.querySelector('.editor');

  body.innerHTML = `<div class="ct">
    <div class="ct-tabs"><button data-tab="ai">✨ AI 분석</button><button data-tab="mic">🎙 실시간 마이크</button></div>
    <div class="ct-pane" data-p="ai">
      <div class="ct-src">
        <span class="ct-yt"><i data-lucide="youtube"></i></span>
        <div class="ct-srcinfo"><b>${esc(song ? song.title : '유튜브 링크')}</b>
          <input class="ct-url" placeholder="유튜브 링크를 붙여 넣으세요" value="${esc((song && song.youtube) || '')}"></div>
      </div>
      <button class="ct-run"><i data-lucide="sparkles"></i><span>AI로 코드 진행 분석</span></button>
      <div class="ct-out"><p class="ct-empty">영상의 소리를 AI가 듣고 섹션·마디별 코드를 적어 줘요. 1~3분 걸릴 수 있어요.<br>AI가 듣고 추정한 결과라 틀릴 수 있어요 — 꼭 귀로 확인해 주세요.</p></div>
      <button class="ct-insert" disabled><i data-lucide="file-plus-2"></i><span>${inEditor ? '악보 주석으로 넣기' : '악보 편집기에서 주석으로 넣을 수 있어요'}</span></button>
    </div>
    <div class="ct-pane" data-p="mic">
      <div class="ct-live"><b class="ct-now">–</b><small class="ct-sub">마이크를 켜고 연주하거나 스피커로 영상을 틀어 주세요</small></div>
      <div class="ct-meter">${NAMES.map(n => `<i data-n="${n}"><s></s><em>${n}</em></i>`).join('')}</div>
      <div class="ct-hist"></div>
      <button class="ct-mic"><i data-lucide="mic"></i><span>마이크 켜기</span></button>
      <p class="ct-note">실시간은 간단한 3·4화음 위주로 보여 주는 보조 기능이에요. 여러 악기가 섞이면 틀릴 수 있어요.</p>
    </div>
  </div>`;
  const el = body.firstElementChild;
  const setTab = t => { tab = t; localStorage.setItem('chordTab', t); $$('.ct-tabs button', el).forEach(b => b.classList.toggle('on', b.dataset.tab === t)); $$('.ct-pane', el).forEach(p => p.hidden = p.dataset.p !== t); if (t !== 'mic') micOff(); };
  setTab(tab);

  // ---------- ① AI ----------
  let result = null;
  function render(r) {
    result = r;
    $('.ct-out', el).innerHTML = `<div class="ct-meta">${r.key ? `<span>Key <b>${esc(pretty(r.key))}</b></span>` : ''}${r.bpm ? `<span>♩ <b>${r.bpm}</b></span>` : ''}<span class="ct-conf ${r.confidence < 0.5 ? 'low' : ''}">AI 확신 ${Math.round((r.confidence || 0) * 100)}%</span></div>` +
      r.sections.map(s => `<div class="ct-sec"><span class="ct-name">${esc(s.name)}${s.repeat > 1 ? ` <small>×${s.repeat}</small>` : ''}</span>
        <div class="ct-bars">${s.bars.map(b => `<button class="ct-bar" data-ch="${esc(b)}" title="건반에서 보기">${b.split(' ').map(c => esc(pretty(c))).join('<i></i>')}</button>`).join('')}</div></div>`).join('') +
      `<p class="ct-tip">코드를 누르면 건반에서 구성음을 볼 수 있어요</p>`;
    $('.ct-insert', el).disabled = !inEditor;
  }
  const vid = () => { const v = parseYouTube($('.ct-url', el).value.trim()); return v && v.id; };
  try { const id = vid(); const c = id && JSON.parse(localStorage.getItem(cacheKey(id)) || 'null'); if (c) render(c); } catch {}
  async function runAI() {
    const id = vid(); if (!id) { toast('유튜브 영상 링크를 넣어 주세요', 'error'); return; }
    const btn = $('.ct-run', el); let waiting = false; btn.disabled = true; btn.classList.add('busy'); $('span', btn).textContent = 'AI가 영상을 듣는 중… (1~3분)';
    try {
      let api, cfg;
      try { ({ api, cfg } = await import('./store.js')); } catch { throw new Error('AI 분석은 콘티메이커 앱에서 쓸 수 있어요'); }
      if (!cfg.connected) throw new Error('팀 서버에 연결된 상태에서 쓸 수 있어요');
      const r = await api('ytchords', { video: id, title: song ? song.title : '', key: song ? song.key : '', form: song ? song.songForm : '' }, { timeout: 290000 });
      if (r && r.code === 'QUOTA') {
        toast(r.error, 'error');
        if (r.retry && !r.daily) {   // 기다릴 시간 동안 버튼에 남은 초 표시
          let left = r.retry; btn.disabled = true;
          const iv = setInterval(() => { left--; $('span', btn).textContent = left > 0 ? `${left}초 뒤에 다시 할 수 있어요` : 'AI로 코드 진행 분석'; if (left <= 0) { clearInterval(iv); btn.disabled = false; } }, 1000);
          btn.classList.remove('busy'); waiting = true; return;
        }
        return;
      }
      if (!r || !r.ok) throw new Error(r && r.code === 'NO_AI' ? 'AI 키가 없어요 — 관리자가 설정 → AI 인식에서 Gemini 키를 넣어 주세요' : (r && r.error) || '분석하지 못했어요');
      if (r.sameSong === false) toast('영상이 이 곡과 다른 것 같아요. 결과를 꼭 확인해 주세요', 'error');
      localStorage.setItem(cacheKey(id), JSON.stringify(r)); render(r);
    } catch (e) {
      const msg = String(e.message || e);
      toast(/알 수 없는 요청|unknown/i.test(msg) ? '서버(Apps Script)를 새 버전으로 배포해야 써요' : msg, 'error');
    } finally { if (waiting) return; btn.disabled = false; btn.classList.remove('busy'); $('span', btn).textContent = result ? 'AI로 다시 분석' : 'AI로 코드 진행 분석'; }
  }

  // ---------- ② 실시간 마이크(크로마 템플릿 매칭) ----------
  function analyse() {
    an.getFloatFrequencyData(fbuf);
    const sr = ac.sampleRate, n = an.fftSize, frame = new Float32Array(12), bass = new Float32Array(12);
    let energy = 0;
    for (let i = 2; i < fbuf.length; i++) {
      const f = i * sr / n; if (f < 55) continue; if (f > 2100) break;
      const mag = Math.pow(10, fbuf[i] / 20); if (!isFinite(mag)) continue;
      const midi = 69 + 12 * Math.log2(f / 440), pc = ((Math.round(midi) % 12) + 12) % 12, w = 1 - Math.abs(midi - Math.round(midi)) * 1.6;
      if (w <= 0) continue;
      frame[pc] += mag * mag * w; energy += mag * mag; if (f < 260) bass[pc] += mag * mag * w;
    }
    const mx = Math.max(...frame) || 1;
    for (let k = 0; k < 12; k++) chroma[k] = chroma[k] * 0.75 + (frame[k] / mx) * 0.25;   // 부드럽게
    $$('.ct-meter i', el).forEach((m, k) => m.firstElementChild.style.height = Math.round(chroma[k] * 100) + '%');
    if (energy < 1e-6) { show('', 0); return; }
    let best = '', bs = 0, norm = Math.hypot(...chroma) || 1;
    for (let r = 0; r < 12; r++) for (const [q, iv] of TPL) {
      let dot = 0; iv.forEach((s, j) => { dot += chroma[(r + s) % 12] * (j === 0 ? 1.15 : 1); });
      const score = dot / (norm * Math.sqrt(iv.length)) - (iv.length > 3 ? 0.04 : 0);   // 4화음은 조금 깐깐하게
      if (score > bs) { bs = score; best = NAMES[r] + q; }
    }
    const bmax = bass.indexOf(Math.max(...bass)), root = NAMES.indexOf(best.match(/^[A-G]#?/)[0]);
    if (bs > 0.55 && bass[bmax] > 0 && bmax !== root) best += '/' + NAMES[bmax];
    show(bs > 0.55 ? best : '', bs);
  }
  function show(ch, score) {
    const now = performance.now();
    if (ch !== cur) { cur = ch; since = now; }
    $('.ct-now', el).textContent = cur ? pretty(cur) : '–';
    el.classList.toggle('hearing', !!cur);
    $('.ct-sub', el).textContent = cur ? `일치도 ${Math.min(100, Math.round(score * 100))}%` : '듣는 중…';
    if (cur && now - since > 450 && hist[hist.length - 1] !== cur) {   // 0.45초 이상 이어진 코드만 기록
      hist.push(cur); hist = hist.slice(-24);
      $('.ct-hist', el).innerHTML = hist.map(c => `<button class="ct-bar" data-ch="${esc(c)}">${esc(pretty(c))}</button>`).join('');
      $('.ct-hist', el).scrollLeft = 1e6;
    }
  }
  function loop() { analyse(); raf = requestAnimationFrame(loop); }
  async function micOn() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume();
      an = ac.createAnalyser(); an.fftSize = 8192; an.smoothingTimeConstant = 0.5; an.minDecibels = -100;
      ac.createMediaStreamSource(stream).connect(an); fbuf = new Float32Array(an.frequencyBinCount);
      const mb = $('.ct-mic', el); mb.classList.add('on'); mb.innerHTML = '<i data-lucide="mic-off"></i><span>마이크 끄기</span>'; window.lucide && lucide.createIcons();
      loop();
    } catch (e) { toast(e && e.name === 'NotAllowedError' ? '마이크 권한을 허용해 주세요' : '마이크를 켜지 못했어요: ' + (e.message || e), 'error'); micOff(); }
  }
  function micOff() {
    cancelAnimationFrame(raf); raf = 0;
    if (stream) stream.getTracks().forEach(t => t.stop()); stream = null;
    if (ac) ac.close().catch(() => {}); ac = null;
    const mb = $('.ct-mic', el); if (mb && mb.classList.contains('on')) { mb.classList.remove('on'); mb.innerHTML = '<i data-lucide="mic"></i><span>마이크 켜기</span>'; window.lucide && lucide.createIcons(); }
  }

  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) setTab(b.dataset.tab);
    else if (b.classList.contains('ct-run')) runAI();
    else if (b.classList.contains('ct-mic')) stream ? micOff() : micOn();
    else if (b.dataset.ch) showOnPiano(b.dataset.ch);
    else if (b.classList.contains('ct-insert') && result) {
      window.dispatchEvent(new CustomEvent('sela-insert-text', { detail: { text: toText(result) } }));
    }
  });
  return micOff;
});
