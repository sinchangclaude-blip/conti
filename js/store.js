// 데이터 저장소: 기기 캐시(IndexedDB) + 구글 시트/드라이브 동기화(Apps Script)
import { uid, blobToBase64, base64ToBlob } from './util.js';

export const db = new Dexie('contiMaker');
db.version(1).stores({
  songs: 'id, title, updatedAt',
  annos: 'id, songId, updatedAt',
  contis: 'id, date, updatedAt',
  files: 'id',          // {id, blob, ver}
  outbox: '++seq, k',   // {k, kind:'put'|'file'|'trash', table, id, ids}
  meta: 'k'
});

const bus = new EventTarget();
export const on = (ev, fn) => bus.addEventListener(ev, e => fn(e.detail));
const emit = (ev, detail) => bus.dispatchEvent(new CustomEvent(ev, { detail }));

/* ---------- 설정 ---------- */
export const cfg = {
  get url() { return localStorage.getItem('gs_url') || ''; },
  set url(v) { localStorage.setItem('gs_url', v.trim()); },
  get key() { return localStorage.getItem('gs_key') || ''; },
  set key(v) { localStorage.setItem('gs_key', v); },
  get connected() { return !!this.url; }            // 비밀번호 없이도 연결(서버가 열린 방식일 때)
};

/* ---------- 서버 호출 ---------- */
// 구글 서버의 일시 오류(「서버 오류가 발생했습니다. 잠시 기다린 후…」)는 조금 쉬었다가 두 번까지 다시
export async function api(action, payload = {}, opts = {}) {
  for (let i = 0; ; i++) {
    try { return await apiOnce(action, payload, opts); }
    catch (e) {
      if (i >= 2 || e.code || !/서버 오류가 발생|server error occurred|try again later|잠시 기다린 후/i.test(e.message || '')) throw e;
      await new Promise(ok => setTimeout(ok, 1200 * (i + 1) + Math.random() * 800));
    }
  }
}
async function apiOnce(action, payload = {}, { url = cfg.url, key = cfg.key, timeout = 120000 } = {}) {
  if (!url) throw new Error('구글 시트가 연결되지 않았어요');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, key, admin: localStorage.getItem('adminPin') || undefined, ...payload }),
      signal: ctrl.signal, redirect: 'follow'
    });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('연결 주소를 확인해 주세요(웹 앱 URL이 아니거나 권한 설정이 "모든 사용자"가 아니에요)'); }
    if (!data.ok) { const err = new Error(data.error || '서버 오류'); err.code = data.code; if (data.code === 'ADMIN') localStorage.removeItem('adminPin'); throw err; }
    return data;
  } catch (e) {
    if (e.code) throw e;
    if (e.name === 'AbortError') throw new Error('서버 응답이 너무 늦어요');
    if (e instanceof TypeError) throw new Error('인터넷 연결 또는 연결 주소를 확인해 주세요');
    throw e;
  } finally { clearTimeout(t); }
}

/* ---------- 기록 ---------- */
const alive = r => r && !r.deleted;

export async function listSongs() { return (await db.songs.toArray()).filter(alive); }
export const getSong = id => db.songs.get(id);
export async function listAnnos(songId) { return (await db.annos.where('songId').equals(songId).toArray()).filter(alive).sort((a, b) => a.createdAt - b.createdAt); }
export const getAnno = id => db.annos.get(id);
export async function listContis() { return (await db.contis.toArray()).filter(alive); }
export const getConti = id => db.contis.get(id);

async function enqueue(item) {
  // 같은 대상의 이전 대기 작업은 지우고 최신 것만 남김
  await db.outbox.where('k').equals(item.k).delete();
  await db.outbox.add(item);
  emit('pending', await db.outbox.count());
  scheduleSync();
}

async function putRecord(table, rec) {
  rec.updatedAt = Date.now();
  await db[table].put(rec);
  await enqueue({ k: table + ':' + rec.id, kind: 'put', table, id: rec.id });
  emit('changed', { table, id: rec.id });
  return rec;
}

export async function saveSong(song) {
  if (!song.id) { song.id = uid(); song.createdAt = Date.now(); }
  return putRecord('songs', song);
}
export async function saveConti(c) {
  if (!c.id) { c.id = uid(); c.createdAt = Date.now(); }
  try { const k = 'notifSeenContis', a = JSON.parse(localStorage.getItem(k) || '[]'); if (!a.includes(c.id)) { a.push(c.id); localStorage.setItem(k, JSON.stringify(a.slice(-500))); } } catch {}   // 내가 만든 콘티는 「새 콘티」 알림에서 빼기
  return putRecord('contis', c);
}
export async function saveAnnoMeta(a) {
  if (!a.id) { a.id = uid(); a.createdAt = Date.now(); }
  return putRecord('annos', a);
}

export async function deleteSong(song) {
  const annos = await listAnnos(song.id);
  for (const a of annos) { a.deleted = true; await putRecord('annos', a); }
  const ids = [...(song.pages || []).map(p => p.id), song.thumbId, ...annos.map(a => 'anno_' + a.id)].filter(Boolean);
  song.deleted = true;
  await putRecord('songs', song);
  await enqueue({ k: 'trash:' + song.id, kind: 'trash', ids });
  await db.files.bulkDelete(ids);
}
export async function deleteAnno(a) {
  a.deleted = true;
  await putRecord('annos', a);
  await enqueue({ k: 'trash:' + a.id, kind: 'trash', ids: ['anno_' + a.id] });
}
export async function deleteConti(c) { c.deleted = true; return putRecord('contis', c); }

/* ---------- 파일(사진·주석) ---------- */
export async function addFile(blob, id = uid(), ver = 0) {
  await db.files.put({ id, blob, ver });
  await enqueue({ k: 'file:' + id, kind: 'file', id });
  return id;
}

const inflight = new Map();
export async function getFile(id, ver = 0, { strict = false } = {}) {
  if (!id) return null;
  const f = await db.files.get(id);
  if (f && (f.ver || 0) >= (ver || 0)) return f.blob;
  if (!cfg.connected) return f ? f.blob : null;
  if (strict && inflight.has(id)) { try { return await inflight.get(id); } catch (e) { throw e; } }
  if (inflight.has(id)) return inflight.get(id);
  const p = (async () => {
    try {
      const r = await api('getFile', { id });
      const blob = base64ToBlob(r.data, r.mime);
      await db.files.put({ id, blob, ver });
      return blob;
    } catch (e) {
      if (f && !strict) return f.blob;
      throw e;
    } finally { inflight.delete(id); }
  })();
  inflight.set(id, p);
  return p;
}
export const isCached = async id => !!(await db.files.get(id));

// 주석 내용: { pages: { "0": [fabric 객체...], ... } }
// strict: 불러오기에 실패하면 빈 주석 대신 오류를 냄(편집기에서 서버 주석을 빈 내용으로 덮어쓰지 않도록)
export async function getAnnoContent(anno, { strict = false } = {}) {
  if (!anno || !anno.id) return { pages: {} };
  try {
    const blob = await getFile('anno_' + anno.id, anno.contentVer || 0, { strict });
    if (!blob) { if (strict && anno.contentVer && cfg.connected) throw new Error('주석 파일이 없어요'); return { pages: {} }; }
    return JSON.parse(await blob.text());
  } catch (e) { if (strict) throw e; console.warn(e); return { pages: {} }; }
}
// 페이지별 주석 꺼내기: 페이지 고유 id 기준(순서를 바꾸거나 지워도 제자리)
export const pageAnno = (content, page) => (content.pages && page && content.pages[page.id]) || [];
export async function saveAnnoContent(anno, content) {
  if (!anno.id) { anno.id = uid(); anno.createdAt = Date.now(); }
  anno.contentVer = Date.now();
  const blob = new Blob([JSON.stringify(content)], { type: 'application/json' });
  await addFile(blob, 'anno_' + anno.id, anno.contentVer);
  await saveAnnoMeta(anno);
}

/* ---------- 동기화 ---------- */
let syncing = null, timer = null;
export const state = { online: navigator.onLine, lastSync: Number(localStorage.getItem('lastSync') || 0), error: '' };

export function scheduleSync(ms = 1500) {
  clearTimeout(timer);
  timer = setTimeout(() => sync().catch(() => {}), ms);
}

export async function pendingCount() { return db.outbox.count(); }

export function sync() {
  if (!cfg.connected) return Promise.resolve();
  if (syncing) return syncing;
  syncing = (async () => {
    emit('sync', 'start');
    try {
      // 서버 자료를 먼저 받아 화면에 보이게 하고(보낼 게 많거나 하나가 막혀도 받기는 항상 됨),
      // 그다음 이 기기에서 고친 것을 보냄 — 받을 때 아직 안 보낸 항목은 덮어쓰지 않음
      await pull();
      let pushErr = null;
      try { await push(); } catch (e) { pushErr = e; }
      if (pushErr) throw pushErr;
      state.error = '';
      state.lastSync = Date.now();
      localStorage.setItem('lastSync', state.lastSync);
      emit('sync', 'done');
    } catch (e) {
      state.error = e.message;
      emit('sync', 'error');
      throw e;
    } finally {
      syncing = null;
      emit('pending', await db.outbox.count());
    }
  })();
  return syncing;
}

async function push() {
  const items = await db.outbox.orderBy('seq').toArray();
  let firstErr = null;
  for (const it of items) {
    try { await pushOne(it); }
    catch (e) {
      // 구글 서버의 일시 오류 등으로 한 항목이 실패해도 나머지는 계속 올림(실패한 것은 다음 동기화 때 다시)
      if (!firstErr) firstErr = e;
      if (e.name === 'AbortError' || /인터넷 연결/.test(e.message)) break;
    }
  }
  if (firstErr) throw firstErr;
}
async function pushOne(it) {
  {
    if (it.kind === 'file') {
      const f = await db.files.get(it.id);
      if (f) {
        const mime = f.blob.type || 'application/octet-stream';
        await api('putFile', { id: it.id, mime, ver: f.ver || 0, data: await blobToBase64(f.blob) });
      }
    } else if (it.kind === 'put') {
      const rec = await db[it.table].get(it.id);
      if (rec) {
        const extra = it.table === 'contis' ? { pin: pins.get(it.id), newPin: pins.pending(it.id) } : {};
        try {
          const r = await api('put', { table: it.table, record: rec, ...extra });
          if (extra.newPin) { pins.set(it.id, extra.newPin); pins.clearPending(it.id); }
          if (r.stale) {
            // 다른 기기에서 더 최근에 고친 내용이 있음 → 서버 내용으로 맞춤
            await db[it.table].update(it.id, { updatedAt: 0 });
            await db.meta.delete('pullSince');
            emit('stale', { table: it.table, rec });
          }
        } catch (e) {
          if (e.code === 'ADMIN') {
            // 관리자 비밀번호 없이 지우려 함: 서버에서는 지우지 않고 다시 받아 원래대로
            await db.outbox.delete(it.seq);
            await db[it.table].update(it.id, { updatedAt: 0, deleted: false });
            await db.meta.delete('pullSince');
            emit('adminRejected', rec);
            return;
          }
          if (e.code !== 'PIN') throw e;
          // 비밀번호가 맞지 않음: 이 기기의 변경을 버리고 서버 내용으로 되돌림
          await db.outbox.delete(it.seq);
          await db.contis.update(it.id, { updatedAt: 0 });
          await db.meta.delete('pullSince');
          pins.remove(it.id);
          pins.clearPending(it.id);
          emit('pinRejected', rec);
          return;
        }
      }
    } else if (it.kind === 'trash') {
      try { await api('trashFiles', { ids: it.ids }); }
      catch (e) { if (e.code !== 'ADMIN') throw e; }   // 관리자 아님: 서버 파일은 그대로 두고 넘어감
    }
    await db.outbox.delete(it.seq);
    emit('pending', await db.outbox.count());
  }
}
const transient = e => /서버 오류|server error|잠시 (기다린|후)|try again|Service invoked too many|timed out|Lock/i.test(e && e.message || '');

// 「바뀐 것만 받기」 기준 시각이 남아 있는데 기기 자료가 비거나 빠진 경우(저장공간 정리·백업 바꾸기 등)를 막으려고
// 하루에 한 번(그리고 새 버전마다 한 번)은 처음부터 전부 받음 — 받기만 하고 지우지는 않음
const FULL_PULL_TAG = '3.75.4';
async function pull() {
  const lastFull = +(localStorage.getItem('lastFullPull') || 0);
  if (localStorage.getItem('fullPullTag') !== FULL_PULL_TAG || Date.now() - lastFull > 86400000) await db.meta.delete('pullSince');
  const since = Number((await db.meta.get('pullSince'))?.v || 0);
  const r = await api('pull', { since: Math.max(0, since - 5000) });
  const pending = new Set((await db.outbox.toArray()).map(o => o.k));
  let changed = 0;
  for (const table of ['songs', 'annos', 'contis']) {
    for (const rec of r[table] || []) {
      if (pending.has(table + ':' + rec.id)) continue;
      const cur = await db[table].get(rec.id);
      if (cur && cur.updatedAt >= rec.updatedAt) continue;
      await db[table].put(rec);
      changed++;
    }
  }
  await db.meta.put({ k: 'pullSince', v: r.now });
  if (!since) { localStorage.setItem('lastFullPull', Date.now()); localStorage.setItem('fullPullTag', FULL_PULL_TAG); }
  if (changed) emit('changed', { remote: true, count: changed });
}

window.addEventListener('online', () => { state.online = true; scheduleSync(500); });
window.addEventListener('offline', () => { state.online = false; emit('sync', 'offline'); });
setInterval(() => { if (document.visibilityState === 'visible') scheduleSync(0); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(300); });

// 서버에서 처음부터 전부 다시 받기(이 기기 자료가 비었거나 빠졌을 때) — 지우는 것 없이 받기만 함
export async function fullResync() {
  await db.meta.delete('pullSince');
  await sync();
  return { songs: (await listSongs()).length, contis: (await listContis()).length };
}

/* ---------- 오프라인 준비: 모든 악보 내려받기 ---------- */
export async function prefetchAll(onProgress) {
  const songs = await listSongs();
  const ids = [];
  for (const s of songs) { (s.pages || []).forEach(p => ids.push([p.id, 0])); if (s.thumbId) ids.push([s.thumbId, 0]); }
  for (const a of (await db.annos.toArray()).filter(alive)) ids.push(['anno_' + a.id, a.contentVer || 0]);
  let done = 0, fail = 0;
  for (const [id, ver] of ids) {
    try { await getFile(id, ver); } catch { fail++; }
    onProgress && onProgress(++done, ids.length);
  }
  return { total: ids.length, fail };
}

/* ---------- 백업 ---------- */
export async function exportBackup() {
  const zip = new JSZip();
  const data = { app: 'conti-maker', v: 1, at: Date.now(), songs: await db.songs.toArray(), annos: await db.annos.toArray(), contis: await db.contis.toArray() };
  zip.file('data.json', JSON.stringify(data));
  const files = await db.files.toArray();
  const vers = {};
  for (const f of files) { zip.file('files/' + f.id, f.blob); vers[f.id] = { ver: f.ver || 0, type: f.blob.type }; }
  zip.file('files.json', JSON.stringify(vers));
  return zip.generateAsync({ type: 'blob' });
}

export async function importBackup(file, mode = 'merge') {
  const zip = await JSZip.loadAsync(file);
  const data = JSON.parse(await zip.file('data.json').async('string'));
  if (data.app !== 'conti-maker') throw new Error('셀라 콘티 백업 파일이 아니에요');
  const vers = JSON.parse(await zip.file('files.json').async('string'));
  if (mode === 'replace') { await db.songs.clear(); await db.annos.clear(); await db.contis.clear(); await db.meta.delete('pullSince'); }
  let n = 0;
  for (const id of Object.keys(vers)) {
    const local = await db.files.get(id);
    if (local && (local.ver || 0) >= (vers[id].ver || 0)) continue; // 이미 같거나 더 새 파일이 있으면 건너뜀
    if (!local && cfg.connected && !id.startsWith('anno_') && mode === 'merge') {
      // 서버에 이미 있을 수 있는 사진은 기기에만 넣고 다시 올리지 않음
      const b0 = await zip.file('files/' + id).async('blob');
      await db.files.put({ id, blob: new Blob([b0], { type: vers[id].type }), ver: vers[id].ver || 0 });
      continue;
    }
    const b = await zip.file('files/' + id).async('blob');
    await addFile(new Blob([b], { type: vers[id].type }), id, vers[id].ver);
  }
  for (const table of ['songs', 'annos', 'contis']) {
    for (const rec of data[table]) {
      const cur = await db[table].get(rec.id);
      if (mode === 'merge' && cur && cur.updatedAt >= rec.updatedAt) continue;
      await db[table].put(rec);
      await enqueue({ k: table + ':' + rec.id, kind: 'put', table, id: rec.id });
      n++;
    }
  }
  emit('changed', { import: true });
  return n;
}

export async function trashFiles(ids) {
  ids = ids.filter(Boolean);
  if (!ids.length) return;
  await db.files.bulkDelete(ids);
  await enqueue({ k: 'trash:' + ids.join(','), kind: 'trash', ids });
}

/* ---------- 콘티 수정 비밀번호(숫자 4자리) ---------- */
const PK = 'contiPins', PPK = 'contiPinsPending';
const rd = k => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } };
const wr = (k, v) => localStorage.setItem(k, JSON.stringify(v));
export const pins = {
  get: id => rd(PK)[id] || '',
  has: id => !!rd(PK)[id],
  set(id, pin) { const m = rd(PK); m[id] = pin; wr(PK, m); },
  remove(id) { const m = rd(PK); delete m[id]; wr(PK, m); },
  pending: id => rd(PPK)[id] || '',
  setPending(id, pin) { const m = rd(PPK); m[id] = pin; wr(PPK, m); if (!this.has(id)) this.set(id, pin); },
  clearPending(id) { const m = rd(PPK); delete m[id]; wr(PPK, m); }
};
// 이 기기에서 수정할 수 있는 콘티인가?
export const canEdit = c => !c || !c.id || !c.locked || pins.has(c.id);
export async function verifyPin(c, pin) {
  if (!/^[0-9]{4}$/.test(pin)) return false;
  if (cfg.connected) {
    const r = await api('checkPin', { id: c.id, pin });
    if (r.none) return pins.get(c.id) ? pins.get(c.id) === pin : true;
    if (r.valid) pins.set(c.id, pin);
    return r.valid;
  }
  return pins.get(c.id) === pin;
}

/* ---------- 공유 링크 ---------- */
export async function makeShareLink(target, renew = false, kind = 'conti', annoId = '') {
  if (!cfg.connected) throw new Error('구글 시트에 연결해야 공유 링크를 만들 수 있어요');
  const m = cfg.url.match(/\/macros\/s\/([^/]+)\/exec/);
  if (!m) throw new Error('웹 앱 주소 형식을 확인해 주세요');
  // 방금 고친 곡·주석·콘티를 먼저 올림 — 다른 항목 때문에 동기화가 실패해도 링크 만들기는 계속
  let syncErr = null;
  try { await sync(); if (await db.outbox.count()) await sync(); } catch (e) { syncErr = e; }
  let r;
  for (let i = 0; ; i++) {
    try { r = await api('makeShare', { id: target.id, renew, k: kind === 'song' ? 'song' : '' }); break; }
    catch (e) {
      if (i < 2 && transient(e)) { await new Promise(ok => setTimeout(ok, 1500 * (i + 1))); continue; }   // 구글 서버 일시 오류: 조금 뒤 다시
      if (transient(e)) throw new Error('구글 서버가 잠시 응답하지 않아요. 1~2분 뒤 다시 눌러 주세요.');
      if (syncErr && /올라가지 않았/.test(e.message)) throw new Error(e.message + ' (동기화 오류: ' + syncErr.message + ')');
      throw e;
    }
  }
  const base = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
  // 우리 팀 기본 서버면 서버 주소(s=)는 빼서 링크를 짧게
  const sPart = m[1] === 'AKfycbwHOLKGkWo_qeHH8pbK66S5bIkETsMD5_46DlpMZIKf9pD-9MO1ZjtZKrTpaxzfk8L3Lw' ? '' : `s=${m[1]}&`;
  return `${base}share.html#${sPart}c=${encodeURIComponent(target.id)}&t=${r.token}` + (kind === 'song' ? `&k=song${annoId ? '&a=' + encodeURIComponent(annoId) : ''}` : '');
}
