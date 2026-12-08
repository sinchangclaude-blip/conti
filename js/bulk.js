// 폴더 통째로 등록: 폴더 안의 악보 사진을 곡별로 묶어 한꺼번에 등록
// - 파일 이름에서 제목·키·페이지 번호를 읽음(예: "거룩 거룩 거룩 C.jpg", "크리스마스에는1.jpg")
// - 폴더 안에 목차 엑셀(.xls/.xlsx/.csv)이 있으면 번호 파일(0001.bmp)의 제목·첫 가사를 목차에서 가져옴
// - 하위 폴더 이름은 즐겨찾기 폴더로 분류(예: 캐롤, 찬미 예수 2000)
// - 가사·키·송폼·영상은 등록 뒤 'AI로 천천히 채우기'가 하루 정해진 수만큼 채움
import { $, h, esc, icons, toast, modal, confirmDialog, normalizeImage, makeThumb, loadScript, blobToImage, KEYS } from './util.js';
import { listSongs, saveSong, addFile, cfg } from './store.js';
import { setAfq, afqEnabled, dailyLimit } from './afqueue.js';

const IMG = /\.(jpe?g|png|gif|bmp|webp|heic|heif)$/i;
const INDEX = /\.(xlsx?|csv)$/i;
const ENH = { Db: 'C#', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', 'A#': 'Bb' };

const pathOf = f => (f.webkitRelativePath || f.name).replace(/\\/g, '/');
const dirOf = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
// 즐겨찾기 폴더 이름: 고른 폴더 바로 아래 하위 폴더 이름을 짧게 정리
function categoryOf(path) {
  const parts = path.split('/');
  if (parts.length < 3) return '';
  return parts[1].replace(/\([^)]*\)/g, ' ').replace(/전곡|악보|모음/g, ' ').replace(/\s+/g, ' ').trim();
}

// 파일 이름 → { num, base, page, key, mode, anon }
export function parseName(name) {
  let s = name.replace(/\.[^.]+$/, '').normalize('NFC');
  const numOnly = s.match(/^0*(\d{1,5})$/);
  if (numOnly) return { num: +numOnly[1], base: s, page: 0 };
  const anon = /^(?:[A-Z]{2,5}[_-]?\d{3,}|IMG|DSC|KakaoTalk|Screenshot|스크린샷)/i.test(s);
  s = s.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  let page = 0, m;
  if ((m = s.match(/^(.*?\D)((?:\s*-\s*\d{1,2})+)$/))) { page = +m[2].split('-').pop(); s = m[1]; }
  else if ((m = s.match(/^(.*\D)\s*\(?([1-9])\)?$/)) && !anon) { page = +m[2]; s = m[1]; }
  s = s.replace(/^\d{1,2}(?=[가-힣])/, '').trim();       // 앞의 순서 번호(예: 1감사해요)
  let key = '', mode = 'major';
  if ((m = s.match(/^(.*[^A-Z\s#])\s*([A-G])([#b]?)(m?)$/)) && !anon && m[1].trim().length >= 2) {
    const k = ENH[m[2] + m[3]] || (m[2] + m[3]);
    if (KEYS.includes(k)) { key = k; mode = m[4] ? 'minor' : 'major'; s = m[1]; }
  }
  return { base: s.replace(/[\s\-+]+$/, '').trim(), page, key, mode, anon };
}

// 목차 엑셀/CSV → Map(번호 → {title, first})
async function readIndex(file) {
  await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
  const wb = /\.csv$/i.test(file.name) ? XLSX.read(await file.text(), { type: 'string' }) : XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  const map = new Map();
  for (const r of rows) {
    const ni = r.findIndex(v => /^\d{1,5}$/.test(String(v).trim()));
    if (ni < 0) continue;
    const texts = r.slice(ni + 1).map(v => String(v).trim()).filter(v => v && !/^\d+$/.test(v));
    if (!texts.length) continue;
    map.set(+String(r[ni]).trim(), { title: texts[0], first: texts[1] && texts[1] !== texts[0] ? texts[1] : '' });
  }
  return map.size >= 5 ? map : null;
}

// 복사 방지로 색이 뒤섞인 그림(대부분 검은색) 알아보기
async function isScrambled(blob) {
  const img = await blobToImage(blob);
  const w = 160, hh = Math.max(1, Math.round(img.naturalHeight * w / img.naturalWidth));
  const c = document.createElement('canvas'); c.width = w; c.height = hh;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false; ctx.drawImage(img, 0, 0, w, hh);
  const d = ctx.getImageData(0, 0, w, hh).data;
  let dark = 0, n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 270) dark++;
  return dark / n > 0.55;
}

// 파일 목록 → 등록 계획
async function makePlan(files, existingSrc) {
  const all = files.map(f => ({ f, path: pathOf(f) }));
  const indexes = [];
  for (const x of all.filter(x => INDEX.test(x.f.name))) {
    try { const m = await readIndex(x.f); if (m) indexes.push({ dir: dirOf(x.path), map: m, name: x.f.name }); } catch (e) { console.warn(e); }
  }
  const skipped = [];
  const groups = new Map();
  const badSrc = new Set(JSON.parse(localStorage.getItem('bulkBad') || '[]'));
  let unreadable = 0;
  for (const x of all) {
    if (!IMG.test(x.f.name)) { if (!/thumbs\.db|desktop\.ini|^\./i.test(x.f.name) && !INDEX.test(x.f.name)) skipped.push([x.path, '사진 파일이 아님']); continue; }
    if (x.f.size < 3000) { skipped.push([x.path, '너무 작은 그림']); continue; }
    const dir = dirOf(x.path), p = parseName(x.f.name);
    let gk, title, first = '', needsTitle = false, num = null, book = '';
    if (p.num != null) {
      const idx = indexes.filter(i => dir.startsWith(i.dir)).sort((a, b) => b.dir.length - a.dir.length)[0];
      const hit = idx && idx.map.get(p.num);
      num = p.num; book = categoryOf(x.path) || dir.split('/').pop();
      gk = dir + '|#' + p.num;
      if (hit) { title = hit.title; first = hit.first; } else { title = `${book} ${p.num}번`; needsTitle = true; }
    } else {
      gk = dir + '|' + p.base.toLowerCase() + '|' + p.key + '|' + (/\.bmp$/i.test(x.f.name) ? 'bmp' : 'img') + (p.anon ? '|' + x.f.name : '');
      title = p.base; needsTitle = p.anon || !p.base;
    }
    if (!groups.has(gk)) groups.set(gk, { title, first, needsTitle, num, book, key: p.key || '', mode: p.mode || 'major', cat: categoryOf(x.path), files: [], src: '' });
    groups.get(gk).files.push({ f: x.f, page: p.page || 0, path: x.path });
  }
  const list = [];
  for (const g of groups.values()) {
    g.files.sort((a, b) => a.page - b.page || a.path.localeCompare(b.path, 'ko', { numeric: true }));
    // 같은 곡 안의 똑같은 파일(크기가 같음)은 하나만
    const seen = new Set();
    g.files = g.files.filter(x => { if (seen.has(x.f.size)) { skipped.push([x.path, '같은 파일이 이미 있음']); return false; } seen.add(x.f.size); return true; });
    g.src = g.files[0].path;
    if (existingSrc.has(g.src)) continue;
    if (badSrc.has(g.src)) { unreadable++; continue; }
    list.push(g);
  }
  list.sort((a, b) => (a.cat || '').localeCompare(b.cat || '', 'ko') || (a.num ?? 1e9) - (b.num ?? 1e9) || a.title.localeCompare(b.title, 'ko'));
  return { list, skipped, indexes, unreadable, already: [...groups.values()].length - list.length - unreadable };
}

export async function openBulkImport(onDone) {
  const body = h(`<div class="bulk">
    <p>폴더를 고르면 안의 악보 사진을 <b>곡별로 묶어 한꺼번에 등록</b>해요. 하위 폴더까지 모두 읽어요.</p>
    <ul class="small muted">
      <li>파일 이름이 곡 제목이 돼요. 끝의 <b>1, 2</b>나 <b>-1-2</b>는 같은 곡의 페이지로, 끝의 <b>C, Em</b> 같은 글자는 키로 읽어요.</li>
      <li>폴더 안에 <b>목차 엑셀</b>(번호·제목·첫 가사)이 있으면 0001.bmp 같은 번호 파일의 제목을 목차에서 가져와요.</li>
      <li>하위 폴더 이름(예: 캐롤)은 <b>폴더</b>로 분류돼요. 한 번 등록한 파일은 다시 골라도 건너뛰어요.</li>
    </ul>
    <div class="bulk-pick"><button class="btn primary" type="button" data-pick="dir"><i data-lucide="folder-open"></i>폴더 고르기</button>
      <button class="btn ghost" type="button" data-pick="files"><i data-lucide="images"></i>사진 여러 장 고르기</button></div>
    <input type="file" class="in-dir" webkitdirectory directory multiple hidden>
    <input type="file" class="in-files" accept="image/*,.bmp,.heic,.heif,.xls,.xlsx,.csv" multiple hidden>
    <div class="bulk-plan"></div>
  </div>`);
  let stop = false, running = false;
  const m = modal({ title: '폴더 통째로 등록', body, wide: true, onClose: () => { stop = true; if (running) toast('등록을 멈췄어요. 같은 폴더를 다시 고르면 이어서 해요'); onDone && onDone(); } });
  const plan = $('.bulk-plan', body);
  $('[data-pick=dir]', body).onclick = () => $('.in-dir', body).click();
  $('[data-pick=files]', body).onclick = () => $('.in-files', body).click();
  const picked = async input => {
    const files = [...input.files]; input.value = '';
    if (!files.length) return;
    plan.innerHTML = `<p><span class="spinner"></span> 파일 ${files.length}개를 살펴보는 중…</p>`;
    const songs = await listSongs();
    const res = await makePlan(files, new Set(songs.map(s => s.src).filter(Boolean)));
    showPlan(res);
  };
  $('.in-dir', body).onchange = e => picked(e.target);
  $('.in-files', body).onchange = e => picked(e.target);

  function showPlan({ list, skipped, indexes, already, unreadable }) {
    const byCat = {};
    list.forEach(g => { const k = g.cat || '(폴더 없음)'; byCat[k] = (byCat[k] || 0) + 1; });
    const pages = list.reduce((n, g) => n + g.files.length, 0);
    plan.innerHTML = `<div class="bulk-sum">
        <div class="big">${list.length.toLocaleString()}곡 <small>(사진 ${pages.toLocaleString()}장)</small></div>
        <div class="cats">${Object.entries(byCat).map(([k, v]) => `<span class="chip sm">📁 ${esc(k)} ${v}</span>`).join('')}</div>
        ${indexes.length ? `<p class="small">📑 목차 사용: ${indexes.map(i => esc(i.name) + ` (${i.map.size}곡)`).join(', ')}</p>` : ''}
        ${already ? `<p class="small muted">이미 등록된 ${already}곡은 건너뛰어요</p>` : ''}
        ${unreadable ? `<p class="small muted">지난번에 읽을 수 없었던 ${unreadable}곡(복사 방지 파일)은 건너뛰어요</p>` : ''}
        ${skipped.length ? `<details class="small"><summary>건너뛰는 파일 ${skipped.length}개</summary><div class="skip-list">${skipped.slice(0, 300).map(([p, r]) => `<div>${esc(p)} — ${esc(r)}</div>`).join('')}</div></details>` : ''}
        <details class="small"><summary>등록될 곡 미리 보기</summary><div class="skip-list">${list.slice(0, 400).map(g => `<div>${g.cat ? `[${esc(g.cat)}] ` : ''}<b>${esc(g.title)}</b>${g.key ? ' · ' + esc(g.key + (g.mode === 'minor' ? 'm' : '')) : ''}${g.files.length > 1 ? ` · ${g.files.length}장` : ''}${g.needsTitle ? ' <span class="warn">제목 확인 필요</span>' : ''}</div>`).join('')}${list.length > 400 ? `<div>… 외 ${list.length - 400}곡</div>` : ''}</div></details>
        <label class="mini"><input type="checkbox" class="af-after" ${cfg.connected ? 'checked' : 'disabled'}> 등록 뒤 이 기기에서 <b>AI로 가사·키·송폼·영상 천천히 채우기</b> (하루 ${dailyLimit()}곡)</label>
        <p class="small muted">등록하는 동안 이 화면을 켜 두세요. 사진은 이 기기에 먼저 저장되고 구글 드라이브로 차례로 올라가요.</p>
      </div>
      <div class="bulk-actions"><button class="btn primary bulk-go" ${list.length ? '' : 'disabled'}><i data-lucide="play"></i>${list.length.toLocaleString()}곡 등록 시작</button></div>`;
    icons();
    const go = $('.bulk-go', plan);
    if (go) go.onclick = () => run(list, $('.af-after', plan).checked);
  }

  async function run(list, afAfter) {
    if (list.length > 300 && !(await confirmDialog(`${list.length.toLocaleString()}곡을 등록해요. 곡이 많으면 시간이 꽤 걸려요(사진 준비는 몇 분, 구글 드라이브 업로드는 더 오래).\n중간에 멈춰도 같은 폴더를 다시 고르면 이어서 해요.`, { ok: '시작' }))) return;
    running = true; stop = false;
    try { await navigator.storage?.persist?.(); } catch {}
    let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch {}
    $('.bulk-pick', body).hidden = true;
    plan.innerHTML = `<div class="bulk-run">
      <div class="bar"><i style="width:0%"></i></div>
      <div class="row-between"><b class="cnt">0 / ${list.length}</b><span class="eta muted small"></span></div>
      <div class="cur muted small"></div>
      <div class="bulk-actions"><button class="btn ghost bulk-stop"><i data-lucide="square"></i>멈추기</button></div>
      <details class="small fails" hidden><summary>등록하지 못한 곡 <span class="nf">0</span></summary><div class="skip-list"></div></details>
    </div>`;
    icons();
    $('.bulk-stop', plan).onclick = () => { stop = true; };
    const t0 = Date.now();
    let ok = 0, fail = 0;
    const failBox = $('.fails', plan);
    const addFail = (g, why) => { fail++; failBox.hidden = false; $('.nf', failBox).textContent = fail; $('.skip-list', failBox).append(h(`<div>${esc(g.src)} — ${esc(why)}</div>`)); };
    for (let i = 0; i < list.length && !stop; i++) {
      const g = list[i];
      $('.cur', plan).textContent = `${g.cat ? '[' + g.cat + '] ' : ''}${g.title}`;
      try {
        const pages = [];
        for (const x of g.files) {
          const r = await normalizeImage(x.f);
          if (!pages.length && await isScrambled(r.blob)) { const e = new Error('읽을 수 없는 그림(복사 방지로 색이 뒤섞인 파일)'); e.bad = true; throw e; }
          pages.push({ id: await addFile(r.blob), w: r.w, h: r.h, mime: r.mime, _blob: r.blob });
        }
        const thumbId = await addFile(await makeThumb(pages[0]._blob));
        pages.forEach(p => delete p._blob);
        await saveSong({
          title: g.title, artist: g.num != null && g.book ? `${g.book} ${g.num}번` : '', key: g.key, mode: g.mode, bpm: null, tempo: '',
          themes: [], folders: g.cat ? [g.cat] : [], lyrics: g.first || '', songForm: '', youtube: '',
          pages, thumbId, src: g.src, af: 'pending', afStub: !!g.first, needsTitle: !!g.needsTitle, createdAt: Date.now()
        });
        ok++;
      } catch (e) { addFail(g, e.message); if (e.bad) { const bad = new Set(JSON.parse(localStorage.getItem('bulkBad') || '[]')); bad.add(g.src); localStorage.setItem('bulkBad', JSON.stringify([...bad])); } }
      const done = i + 1, per = (Date.now() - t0) / done, left = Math.round(per * (list.length - done) / 1000);
      $('.bar i', plan).style.width = (done / list.length * 100).toFixed(1) + '%';
      $('.cnt', plan).textContent = `${done.toLocaleString()} / ${list.length.toLocaleString()}`;
      $('.eta', plan).textContent = left > 5 ? `남은 시간 약 ${left > 90 ? Math.round(left / 60) + '분' : left + '초'}` : '';
      if (done % 25 === 0) await new Promise(r => setTimeout(r, 30));   // 화면이 멈추지 않게 잠깐 쉼
    }
    try { lock && lock.release(); } catch {}
    running = false;
    $('.bulk-stop', plan).remove();
    $('.cur', plan).innerHTML = `<b>${stop ? '멈췄어요' : '끝났어요'}</b> — ${ok.toLocaleString()}곡 등록${fail ? `, ${fail}곡 실패` : ''}. ${stop ? '같은 폴더를 다시 고르면 이어서 해요.' : ''}<br>구글 드라이브 업로드는 위쪽 동기화 표시에서 진행 상황을 볼 수 있어요.`;
    if (ok && afAfter) { if (!afqEnabled()) setAfq(true); else import('./afqueue.js').then(m => m.startAfq()); }
    onDone && onDone();
  }
}
