// 공통 도우미: 알림, 모달, 검색(초성), 키·빠르기·주제 목록, 이미지 처리

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const icons = () => window.lucide && lucide.createIcons();

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/* ---------- 음악 정보 ---------- */
export const KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const KEY_LABEL = { 'C#': 'C#/Db', 'Eb': 'Eb/D#', 'F#': 'F#/Gb', 'Ab': 'Ab/G#', 'Bb': 'Bb/A#' };
export const keyName = (k, mode) => k ? k + (mode === 'minor' ? 'm' : '') : '키 미정';
export const TEMPOS = [
  { id: 'slow', label: '느림', range: '~79' },
  { id: 'mid', label: '보통', range: '80~109' },
  { id: 'fast', label: '빠름', range: '110~' }
];
export const tempoLabel = id => (TEMPOS.find(t => t.id === id) || {}).label || '';
export const tempoFromBpm = bpm => !bpm ? '' : bpm < 80 ? 'slow' : bpm < 110 ? 'mid' : 'fast';
export const THEMES = ['경배', '찬양', '감사', '회개', '결단·헌신', '십자가·보혈', '은혜', '사랑', '성령', '기도', '말씀', '믿음', '소망·천국', '위로·평안', '교회·공동체', '선교·전도', '성탄', '부활', '고난주간', '추수감사'];

/* ---------- 한글 초성 검색 ---------- */
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
export function chosung(str) {
  let out = '';
  for (const ch of String(str || '')) {
    const c = ch.charCodeAt(0) - 0xac00;
    out += (c >= 0 && c <= 11171) ? CHO[Math.floor(c / 588)] : ch;
  }
  return out;
}
export const isChosungOnly = q => /^[ㄱ-ㅎ\s]+$/.test(q);
export const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
export function textMatch(text, q) {
  if (!q) return true;
  const nq = norm(q);
  if (isChosungOnly(q)) return norm(chosung(text)).includes(nq);
  return norm(text).includes(nq);
}
// 가사에서 검색어가 들어 있는 줄 찾기(미리보기용)
export function lyricSnippet(lyrics, q) {
  if (!q || !lyrics) return '';
  const lines = String(lyrics).split(/\n/);
  const line = lines.find(l => textMatch(l, q));
  if (!line) return '';
  if (isChosungOnly(q)) return esc(line.trim());
  const idx = line.toLowerCase().indexOf(q.toLowerCase().trim());
  if (idx < 0) return esc(line.trim());
  return esc(line.slice(0, idx)).trimStart() + '<mark>' + esc(line.slice(idx, idx + q.trim().length)) + '</mark>' + esc(line.slice(idx + q.trim().length));
}

/* ---------- 알림·모달 ---------- */
export function toast(msg, type = '') {
  msg = String(msg ?? '');
  if (/\b429\b|RESOURCE_EXHAUSTED|exceeded your current quota/i.test(msg)) msg = 'AI 무료 사용량을 넘었어요. 1분쯤 뒤에 다시 해 주세요 (계속 그러면 오늘 사용량을 다 쓴 거예요 — 내일 다시)';
  else if (msg.length > 180) msg = msg.slice(0, 170) + '…';
  const el = h(`<div class="toast ${type}">${esc(msg)}</div>`);
  $('#toastRoot').appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, type === 'error' ? 4500 : 2500);
}

export function modal({ title, body, actions = [], wide = false, onClose, className = '' }) {
  const el = h(`<div class="modal-back"><div class="modal ${wide ? 'wide' : ''} ${className}" role="dialog">
    <div class="modal-head"><h3>${esc(title || '')}</h3><button class="icon-btn" data-close aria-label="닫기"><i data-lucide="x"></i></button></div>
    <div class="modal-body"></div><div class="modal-foot"></div></div></div>`);
  const bodyEl = $('.modal-body', el);
  if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
  const foot = $('.modal-foot', el);
  if (!actions.length) foot.remove();
  const close = (v) => { el.remove(); onClose && onClose(v); };
  actions.forEach(a => {
    const b = h(`<button class="btn ${a.cls || ''}">${a.icon ? `<i data-lucide="${a.icon}"></i>` : ''}${esc(a.label)}</button>`);
    b.onclick = async () => { const r = a.onClick ? await a.onClick(el) : undefined; if (r !== false) close(a.value); };
    foot.appendChild(b);
  });
  $('[data-close]', el).onclick = () => close();
  el.addEventListener('mousedown', e => { if (e.target === el) el.dataset.downOut = '1'; });
  el.addEventListener('click', e => { if (e.target === el && el.dataset.downOut) close(); el.dataset.downOut = ''; });
  $('#modalRoot').appendChild(el);
  icons();
  return { el, body: bodyEl, close };
}

export function confirmDialog(message, { ok = '확인', danger = false, title = '확인' } = {}) {
  return new Promise(res => {
    modal({
      title, body: `<p class="confirm-msg">${esc(message).replace(/\n/g, '<br>')}</p>`,
      actions: [{ label: '취소', cls: 'ghost', value: false }, { label: ok, cls: danger ? 'danger' : 'primary', value: true }],
      onClose: v => res(!!v)
    });
  });
}

export function promptDialog(message, value = '', { title = '입력', ok = '확인' } = {}) {
  return new Promise(res => {
    const body = h(`<div><p class="confirm-msg">${esc(message)}</p><input class="input" value="${esc(value)}"></div>`);
    const m = modal({
      title, body,
      actions: [{ label: '취소', cls: 'ghost', value: null }, { label: ok, cls: 'primary', onClick: () => { m.result = $('input', body).value.trim(); } }],
      onClose: v => res(v === null ? null : (m.result ?? null))
    });
    const inp = $('input', body); inp.focus(); inp.select();
    inp.onkeydown = e => { if (e.key === 'Enter') { m.result = inp.value.trim(); m.close(); } };
  });
}

export function loadScript(src) {
  return new Promise((res, rej) => {
    if ([...document.scripts].some(s => s.src.endsWith(src))) return res();
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('스크립트를 불러오지 못했어요: ' + src));
    document.head.appendChild(s);
  });
}

export function fmtDate(d) {
  if (!d) return '';
  const t = typeof d === 'number' ? new Date(d) : new Date(d + 'T00:00:00');
  if (isNaN(t)) return d;
  return `${t.getFullYear()}.${String(t.getMonth() + 1).padStart(2, '0')}.${String(t.getDate()).padStart(2, '0')} (${'일월화수목금토'[t.getDay()]})`;
}
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/* ---------- 이미지 ---------- */
export function blobToImage(blob) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { res(img); setTimeout(() => URL.revokeObjectURL(url), 1000); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('이미지를 열 수 없어요')); };
    img.src = url;
  });
}
export const canvasToBlob = (c, type = 'image/png', q) => new Promise(r => c.toBlob(r, type, q));

export function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}
export function base64ToBlob(b64, mime) {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

async function jpegOrientation(blob) {
  const buf = new DataView(await blob.slice(0, 128 * 1024).arrayBuffer());
  if (buf.byteLength < 4 || buf.getUint16(0) !== 0xFFD8) return 1;
  let off = 2;
  while (off + 4 < buf.byteLength) {
    const marker = buf.getUint16(off);
    const len = buf.getUint16(off + 2);
    if (marker === 0xFFE1 && buf.getUint32(off + 4) === 0x45786966) {
      const t = off + 10;
      const le = buf.getUint16(t) === 0x4949;
      const ifd = t + buf.getUint32(t + 4, le);
      const n = buf.getUint16(ifd, le);
      for (let i = 0; i < n; i++) {
        const e = ifd + 2 + i * 12;
        if (e + 10 > buf.byteLength) break;
        if (buf.getUint16(e, le) === 0x0112) return buf.getUint16(e + 8, le);
      }
      return 1;
    }
    if ((marker & 0xFF00) !== 0xFF00) break;
    off += 2 + len;
  }
  return 1;
}

const MAX_PIXELS = 16_000_000; // 태블릿 브라우저 캔버스 한계를 넘지 않도록(B4 300dpi ≈ 1,300만 픽셀)

// 업로드한 사진을 원본 화질 그대로 저장 가능한 형태(JPEG/PNG)로 정리
export async function normalizeImage(file) {
  let blob = file;
  let type = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (type.includes('heic') || type.includes('heif') || /\.(heic|heif)$/.test(name)) {
    await loadScript('lib/heic2any.min.js');
    blob = await window.heic2any({ blob: file, toType: 'image/jpeg', quality: 0.95 });
    if (Array.isArray(blob)) blob = blob[0];
    type = 'image/jpeg';
  }
  if (type === 'image/jpg') type = 'image/jpeg';
  const img = await blobToImage(blob);
  const w0 = img.naturalWidth, h0 = img.naturalHeight;
  let redraw = !(type === 'image/jpeg' || type === 'image/png');
  if (type === 'image/jpeg' && (await jpegOrientation(blob)) > 1) redraw = true;
  if (w0 * h0 > MAX_PIXELS) redraw = true;
  if (!redraw) return { blob, w: w0, h: h0, mime: type };
  const s = Math.min(1, Math.sqrt(MAX_PIXELS / (w0 * h0)));
  const w = Math.round(w0 * s), hh = Math.round(h0 * s);
  const c = document.createElement('canvas');
  c.width = w; c.height = hh;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, hh);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, hh);
  const mime = type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const out = await canvasToBlob(c, mime, 0.95);
  return { blob: out, w, h: hh, mime };
}

export async function makeThumb(blob, width = 480) {
  const img = await blobToImage(blob);
  const s = Math.min(1, width / img.naturalWidth);
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return canvasToBlob(c, 'image/jpeg', 0.82);
}

export function download(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export const safeName = s => String(s || '콘티').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || '콘티';

/* ---------- 유튜브 ---------- */
export function parseYouTube(url) {
  const s = String(url || '').trim();
  if (!s) return null;
  let u;
  try { u = new URL(/^https?:\/\//.test(s) ? s : 'https://' + s); } catch { return null; }
  const host = u.hostname.replace(/^www\.|^m\.|^music\./, '');
  let id = '', list = u.searchParams.get('list') || '';
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    id = u.searchParams.get('v') || '';
    const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{6,})/);
    if (m && m[1] !== 'videoseries') id = m[1];
  } else return null;
  if (id && !/^[\w-]{6,}$/.test(id)) id = '';
  if (list && !/^[\w-]{10,}$/.test(list)) list = '';
  if (!id && !list) return null;
  return { id, list };
}
export const ytThumb = id => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
// youtube.com 으로 재생: 이 브라우저에 유튜브 프리미엄 계정으로 로그인돼 있으면 광고 없이 나옴
// (예전엔 youtube-nocookie.com 이라 로그인 정보가 안 넘어가서 프리미엄이어도 광고가 나왔음)
export const ytEmbed = ({ id, list, ids }) => {
  const q = 'rel=0&playsinline=1&modestbranding=1';
  if (ids && ids.length) return `https://www.youtube.com/embed/${ids[0]}?${q}&playlist=${ids.slice(1).join(',')}`;
  if (id) return `https://www.youtube.com/embed/${id}?${q}${list ? '&list=' + list : ''}`;
  return `https://www.youtube.com/embed/videoseries?${q}&list=${list}`;
};
export const ytOpenUrl = ({ id, list, ids, t }) => {
  if (ids && ids.length) return `https://www.youtube.com/watch_videos?video_ids=${ids.join(',')}`;
  if (id) return `https://www.youtube.com/watch?v=${id}${list ? '&list=' + list : ''}${t ? '&t=' + t + 's' : ''}`;
  return `https://www.youtube.com/playlist?list=${list}`;
};

// 유튜브 '앱'으로 열기 — 앱 안 창(퍼가기)은 브라우저가 유튜브 로그인 쿠키를 막아서 프리미엄이어도 광고가 나올 수 있음.
// 유튜브 앱은 프리미엄 계정 그대로라 광고 없음(안드로이드는 앱을 바로 띄움)
export const ytAppUrl = v => {
  const web = ytOpenUrl(v);
  if (/Android/i.test(navigator.userAgent)) {
    const path = web.replace(/^https:\/\//, '');
    return `intent://${path}#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=${encodeURIComponent(web)};end`;
  }
  return web;
};
export const ytPrefApp = () => localStorage.getItem('ytApp') === '1';

/* ---------- 펜 지우개 버튼 ---------- */
// S펜 버튼(buttons 2), 펜 지우개 끝(buttons 32 / button 5), PC 마우스 오른쪽 버튼
// 펜 옆 버튼·지우개 끝 인식. 기기마다 다르게 알려 줌: 오른쪽 버튼(2) · 지우개(32·5) · 일부 펜은 가운데 버튼(4·1)
export const isEraseButton = e => (e.pointerType === 'pen' || e.pointerType === 'mouse') &&
  (!!(e.buttons & 2) || !!(e.buttons & 32) || e.button === 2 || e.button === 5 ||
   (e.pointerType === 'pen' && (!!(e.buttons & 4) || e.button === 1)));

/* ---------- 화면 크기(배율): 큰 모니터에서는 자동으로 크게 ---------- */
export const UI_SCALES = ['auto', '0.9', '1', '1.15', '1.3', '1.5'];
export function autoUiScale() {
  const w = window.innerWidth, h = window.innerHeight;
  const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  if (coarse || w < 1280) return 1;                       // 휴대폰·태블릿은 그대로
  const s = Math.min(w / 1440, h / 800);                   // 1440×800 화면을 기준(100%)으로
  return Math.max(1, Math.min(1.6, Math.round(s * 20) / 20));
}
export function currentUiScale() {
  const pref = localStorage.getItem('uiScale') || 'auto';
  return pref === 'auto' ? autoUiScale() : (+pref || 1);
}
export function applyUiScale() {
  const z = currentUiScale();
  document.documentElement.style.setProperty('--uiz', String(z));
  document.documentElement.classList.toggle('ui-zoomed', z !== 1);
  return z;
}
let _uizT = 0;
window.addEventListener('resize', () => { clearTimeout(_uizT); _uizT = setTimeout(() => { if ((localStorage.getItem('uiScale') || 'auto') === 'auto') applyUiScale(); }, 200); });

/* ---------- 펜으로 문질러 지우기: 지그재그 판정 (편집기·설정 시험 공용) ---------- */
export function scribbleInfo(pts) {
  const res = { ok: false, rev: 0, ratio: 0, n: pts.length, box: null };
  if (pts.length < 6) return res;
  let L = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  pts.forEach(([x, y], i) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); if (i) L += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]); });
  const w = x1 - x0, hh = y1 - y0, span = Math.max(w, hh);
  res.box = { left: x0, top: y0, w, h: hh };
  if (span < 4) return res;
  // 가로·세로 중 더 많이 되돌아간 쪽 기준(대각선 문지르기도 인식)
  const count = axis => {
    const s = axis ? hh : w; let rev = 0, dir = 0, acc = 0;
    if (s < span * 0.25) return 0;
    for (let i = 1; i < pts.length; i++) {
      acc += pts[i][axis] - pts[i - 1][axis];
      if (Math.abs(acc) < s * 0.15) continue;
      const sg = Math.sign(acc); if (dir && sg !== dir) rev++; dir = sg; acc = 0;
    }
    return rev;
  };
  res.rev = Math.max(count(0), count(1));
  res.ratio = L / Math.max(1, w + hh);
  res.ok = res.rev >= 3 && res.ratio >= 1.8;
  return res;
}
