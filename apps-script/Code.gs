/**
 * 셀라찬양단 콘티메이커 - 구글 시트/드라이브 저장소 (Apps Script)
 * 창녕중앙교회 셀라찬양단 · 만든 사람: 짱구쌤
 *
 * [설치 방법]
 * 1. 구글 드라이브에서 새 구글 시트를 만든다. (이름 예: 셀라찬양단 콘티 DB)
 * 2. 메뉴 [확장 프로그램] → [Apps Script]를 열고, 이 코드 전체를 붙여넣는다.
 * 3. (선택) OPEN_ACCESS 가 true 면 비밀번호 없이 누구나 읽고 써요. false 로 바꾸면 TEAM_KEY 비밀번호가 있어야 해요.
 *    곡 삭제·기본 주석 삭제·AI 키 설정은 앱 설정의 「관리자 비밀번호(숫자 4자리)」로 지켜요.
 * 4. 위쪽 함수 선택에서 setup 을 고르고 [실행] → 권한 허용(고급 → 이동 → 허용).
 * 5. [배포] → [새 배포] → 유형: 웹 앱
 *      - 다음 사용자 인증 정보로 실행: 나
 *      - 액세스 권한이 있는 사용자: 모든 사용자
 *    → [배포] 후 나오는 '웹 앱 URL'(…/exec)을 복사해서 앱 [설정]에 붙여넣는다.
 * 6. 코드를 고친 뒤에는 [배포] → [배포 관리] → 연필(수정) → 버전: 새 버전 → [배포].
 * 7. (악보 자동 채우기) 왼쪽 [서비스 +]에서 'Drive API'와 'YouTube Data API v3'를 추가하고,
 *    setup 을 한 번 더 실행해 권한을 허용한 뒤 새 버전으로 배포하세요.
 *    (선택) 더 정확한 AI 인식: aistudio.google.com 에서 무료 Gemini API 키를 받아 앱 설정에 붙여넣기.
 * 8. (실시간 예배) 이 코드로 바꿔 붙여넣은 뒤 6번처럼 '새 버전'으로 배포하면
 *    인도자가 넘기는 악보 화면을 모두가 동시에 따라 볼 수 있어요. (추가 서비스·권한 필요 없음)
 *
 * 데이터 저장 위치
 *  - 이 시트의 songs / annos / contis / files 탭 : 곡 정보·주석 목록·콘티
 *  - 내 드라이브의 '셀라찬양단_콘티메이커_데이터' 폴더 : 악보 원본 사진, 주석 데이터 파일
 *  - contis 탭의 pin 열 : 콘티별 수정 비밀번호(앱으로는 내려보내지 않음)
 *  - contis 탭의 share 열 : 공유 링크 열쇠(링크를 받은 사람은 그 콘티만 볼 수 있음)
 */

const TEAM_KEY = '여기에-팀-비밀번호';   // ← 꼭 바꾸세요
// 누구나(비밀번호 없이) 악보·콘티를 읽고 쓰게 할지. true 면 TEAM_KEY 없이도 사용 가능.
// 곡·악보 파일 삭제, 기본 주석 버전 삭제, AI 키 같은 시스템 설정은 '관리자 비밀번호(숫자 4자리)'가 있어야 해요.
const OPEN_ACCESS = true;
const FOLDER_NAME = '셀라찬양단_콘티메이커_데이터';

// 탭별로 사람이 보기 쉬운 열(앞쪽) + 전체 데이터(json 열)
const TABLES = {
  songs:  ['id', 'title', 'artist', 'key', 'mode', 'bpm', 'tempo', 'themes', 'youtube'],
  annos:  ['id', 'songId', 'name'],
  contis: ['id', 'title', 'date', 'service', 'leader', 'playlist']
};
const TAIL = ['updatedAt', 'serverTs', 'deleted', 'json'];
const tailOf = name => name === 'contis' ? TAIL.concat(['pin', 'share']) : name === 'songs' ? TAIL.concat(['share']) : TAIL;

function setup() {
  const ss = getSs_();
  Object.keys(TABLES).forEach(name => getSheet_(name));
  getFilesSheet_();
  const folder = getFolder_();
  const def = ss.getSheetByName('시트1') || ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);
  const msg = '준비 완료! songs·annos·contis·files 탭을 만들었어요.\n'
    + '시트 주소: ' + ss.getUrl() + '\n드라이브 폴더: ' + folder.getName() + '\n'
    + '이제 [배포] → [새 배포] → 웹 앱으로 배포하세요.';
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert('셀라 콘티 준비 완료', msg, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return msg;
}

// 시트를 열 때 위쪽 메뉴에 '셀라 콘티'를 추가 → 여기서도 처음 설정을 실행할 수 있어요
function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu('🎵 셀라 콘티')
      .addItem('처음 설정하기 (탭 만들기)', 'setup')
      .addToUi();
  } catch (e) {}
}

// 시트 찾기: 시트에서 [확장 프로그램 → Apps Script]로 열었으면 그 시트,
// script.google.com 에서 따로 만든 스크립트라면 '셀라찬양단 콘티 DB' 시트를 새로 만들어 사용
function getSs_() {
  let active = null;
  try { active = SpreadsheetApp.getActive(); } catch (e) {}
  if (active) return active;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create('셀라찬양단 콘티 DB');
  props.setProperty('SHEET_ID', ss.getId());
  return ss;
}

function doGet() {
  return json_({ ok: true, app: '셀라찬양단 콘티메이커', message: '연결 주소가 맞습니다. 이 주소를 앱 설정에 붙여넣으세요.' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: '잘못된 요청' }); }
  // 공유 링크: 팀 비밀번호 없이, 링크 열쇠로 그 콘티 하나만 볼 수 있음
  if (req.action === 'shared' || req.action === 'sharedFile') {
    try { return json_(req.action === 'shared' ? shared_(req.c, req.t, req.k, req.a) : sharedFile_(req.c, req.t, req.id, req.k, req.a)); }
    catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
  }
  // 실시간 예배: 인도자가 보고 있는 곡·쪽 위치 받기(보기 전용, 비밀번호 필요 없음)
  if (req.action === 'liveMemo') {   // 실시간 메모(인도자·단원 누구나) — 공유 링크로 보는 단원도 보낼 수 있게 비밀번호 확인 전에
    try { return json_(liveMemo_(req.c, req.v, req.memo)); } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
  }
  if (req.action === 'liveGet') {
    try { return json_(liveGet_(req.c, req.v, req.mv)); } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
  }
  if (!OPEN_ACCESS && String(req.key || '') !== TEAM_KEY) return json_({ ok: false, error: '팀 비밀번호가 맞지 않습니다.' });
  try {
    // 관리자 비밀번호가 필요한 일
    const needAdmin = (req.action === 'trashFiles' && (req.ids || []).some(id => String(id).indexOf('anno_') !== 0)) || req.action === 'aiKey' ||
      (req.action === 'put' && req.record && req.record.deleted && (req.table === 'songs' || (req.table === 'annos' && !req.record.owner)));
    if (needAdmin) { const a = adminOk_(req.admin); if (!a.ok) return json_(a); }
    switch (req.action) {
      case 'adminCheck': return json_(adminCheck_(req.admin));
      case 'adminSet':   return json_(adminSet_(req.admin, req.newAdmin));
      case 'ping':     return json_({ ok: true, name: getSs_().getName(), now: Date.now(), features: features_() });
      case 'pull':     return json_(pull_(Number(req.since) || 0));
      case 'put':      return withLock_(() => put_(req.table, req.record, req.pin, req.newPin));
      case 'checkPin': return json_(checkPin_(req.id, req.pin));
      case 'putFile':  return putFile_(req.id, req.mime, req.data, Number(req.ver) || 0);
      case 'getFile':  return json_(getFile_(req.id));
      case 'trashFiles': return withLock_(() => trashFiles_(req.ids || []));
      case 'scan':     return json_(scan_(req.data, req.mime, req.top));
      case 'aiKey':    return json_(setAiKey_(req.value));
      case 'ytsearch': return json_(ytsearch_(req.q));
      case 'aiTest':   return json_(aiPing_());
      case 'sfmarks':  return json_(sfMarks_(req.data, req.mime, req.songForm, req.page, req.pages));
      case 'lyrics':   return json_(lyricsScan_(req.images));
      case 'lyricfix': return json_(lyricFix_(req.text, req.title));
      case 'ytform':   return json_(ytform_(req.video, req.title, req.lyrics, req.hint));
      case 'ytchords': return json_(ytchords_(req.video, req.title, req.key, req.form));
      case 'arrange':  return json_(arrange_(req.spec, req.images));
      case 'ytfills':  return json_(ytfills_(req.video, req.which, req.hint));
      case 'liveSet':  return json_(liveSet_(req.c, req.pos));
      case 'makeShare': return withLock_(() => json_(makeShare_(req.id, !!req.renew, req.k)));
      default:         return json_({ ok: false, error: '알 수 없는 요청: ' + req.action });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

/* ---------- 실시간 예배(인도자 화면 따라가기) ----------
 * 위치는 시트가 아니라 빠른 캐시에만 6시간 보관해요. 따라보는 사람 수는 최근 15초 안에 물어본 기기 수예요. */
function liveKey_(c) { const id = String(c || '').replace(/[^\w-]/g, '').slice(0, 80); if (!id) throw new Error('콘티가 없어요'); return id; }
function liveViewers_(cache, id, v) {
  const k = 'livev_' + id, now = Date.now();
  let m = {}; try { m = JSON.parse(cache.get(k) || '{}'); } catch (e) {}
  Object.keys(m).forEach(x => { if (now - m[x] > 15000) delete m[x]; });
  if (v) { m[String(v).slice(0, 40)] = now; cache.put(k, JSON.stringify(m), 21600); }
  return Object.keys(m).length;
}
function liveSet_(c, pos) {
  const cache = CacheService.getScriptCache(), id = liveKey_(c);
  if (!pos) { cache.remove('live_' + id); return { ok: true, live: null }; }
  const v = { i: Number(pos.i) || 0, p: Number(pos.p) || 0, sid: String(pos.sid || '').slice(0, 60), lead: String(pos.lead || '').slice(0, 40),
    sess: String(pos.sess || '').slice(0, 40), end: !!pos.end, memo: String(pos.memo || '').slice(0, 60000), ts: Date.now() };
  cache.put('live_' + id, JSON.stringify(v), 21600);
  if (v.end) liveMemoClear_(cache, id);
  return { ok: true, live: v, viewers: liveViewers_(cache, id, '') };
}
function liveGet_(c, viewer, mv) {
  const cache = CacheService.getScriptCache(), id = liveKey_(c);
  let live = null; try { live = JSON.parse(cache.get('live_' + id) || 'null'); } catch (e) {}
  const out = { ok: true, live, now: Date.now(), viewers: liveViewers_(cache, id, viewer) };
  // 실시간 메모: 바뀌었을 때만 보냄
  const mver = cache.get('lmver_' + id) || '';
  out.mver = mver;
  if (mver && String(mv || '') !== mver) out.memos = liveMemos_(cache, id);
  return out;
}
// 실시간 메모: 사람마다(기기마다) 따로 보관, 모두가 함께 봄. 실시간을 끝내면 지워짐
function liveMemo_(c, v, memo) {
  const cache = CacheService.getScriptCache(), id = liveKey_(c);
  v = String(v || '').replace(/[^\w-]/g, '').slice(0, 40);
  if (!v) return { ok: false, error: '기기 표시가 없어요' };
  memo = String(memo || '').slice(0, 60000);
  const lock = LockService.getScriptLock();
  try { lock.waitLock(5000); } catch (e) {}
  try {
    let idx = []; try { idx = JSON.parse(cache.get('lmidx_' + id) || '[]'); } catch (e) {}
    if (memo) { cache.put('lmemo_' + id + '_' + v, memo, 21600); if (idx.indexOf(v) < 0) idx.push(v); }
    else { cache.remove('lmemo_' + id + '_' + v); idx = idx.filter(x => x !== v); }
    cache.put('lmidx_' + id, JSON.stringify(idx.slice(-60)), 21600);
    const mver = String(Date.now());
    cache.put('lmver_' + id, mver, 21600);
    return { ok: true, mver: mver };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}
function liveMemos_(cache, id) {
  let idx = []; try { idx = JSON.parse(cache.get('lmidx_' + id) || '[]'); } catch (e) {}
  if (!idx.length) return {};
  const got = cache.getAll(idx.map(v => 'lmemo_' + id + '_' + v));
  const out = {};
  idx.forEach(v => { const t = got['lmemo_' + id + '_' + v]; if (t) out[v] = t; });
  return out;
}
function liveMemoClear_(cache, id) {
  let idx = []; try { idx = JSON.parse(cache.get('lmidx_' + id) || '[]'); } catch (e) {}
  cache.removeAll(idx.map(v => 'lmemo_' + id + '_' + v).concat(['lmidx_' + id]));
  cache.put('lmver_' + id, String(Date.now()), 21600);
}

/* ---------- 레코드 ---------- */

function pull_(since) {
  const out = { ok: true, now: Date.now() };
  Object.keys(TABLES).forEach(name => {
    const sh = getSheet_(name);
    const cols = TABLES[name].concat(tailOf(name));
    const last = sh.getLastRow();
    out[name] = [];
    if (last < 2) return;
    const values = sh.getRange(2, 1, last - 1, cols.length).getValues();
    const iTs = cols.indexOf('serverTs'), iJson = cols.indexOf('json');
    values.forEach(r => {
      if (Number(r[iTs]) > since && r[iJson]) {
        try { out[name].push(JSON.parse(r[iJson])); } catch (e) {}
      }
    });
  });
  return out;
}

function put_(table, rec, pin, newPin) {
  if (!TABLES[table]) throw new Error('잘못된 표 이름');
  if (!rec || !rec.id) throw new Error('id 없음');
  const sh = getSheet_(table);
  const cols = TABLES[table].concat(tailOf(table));
  const row = findRow_(sh, rec.id);
  let savedPin = '', savedShare = '';
  if (table === 'contis' && newPin && !/^[0-9]{4}$/.test(String(newPin))) throw new Error('비밀번호는 숫자 4자리여야 해요');
  if (row) {
    const cur = sh.getRange(row, 1, 1, cols.length).getValues()[0];
    if (cols.indexOf('share') >= 0) savedShare = String(cur[cols.indexOf('share')] || '');
    if (table === 'contis') {
      savedPin = pinStr_(cur[cols.indexOf('pin')]);
      if (savedPin) {
        if (tooMany_(rec.id)) return json_({ ok: false, code: 'PIN', error: '비밀번호를 여러 번 틀려서 10분 동안 막혔어요.' });
        if (pinStr_(pin) !== savedPin) { failed_(rec.id); return json_({ ok: false, code: 'PIN', error: '수정 비밀번호가 맞지 않아 콘티를 고칠 수 없어요.' }); }
        if (newPin) savedPin = String(newPin);   // 비밀번호 변경(기존 번호 확인 후)
      }
      // 비밀번호가 없던 기존 콘티에 남이 새 번호를 거는 것은 막음
    }
    if (Number(cur[cols.indexOf('updatedAt')]) > Number(rec.updatedAt)) {
      // 내용은 더 최근 것이 이미 있음. 비밀번호 변경만은 반영
      if (table === 'contis' && newPin && savedPin === String(newPin)) sh.getRange(row, cols.indexOf('pin') + 1).setValue(savedPin);
      return json_({ ok: true, stale: true });
    }
  } else if (table === 'contis' && newPin) {
    savedPin = String(newPin);               // 처음 저장할 때 작성자가 정한 번호
  }
  const ts = Date.now();
  const text = JSON.stringify(rec);
  if (text.length > 49000) throw new Error('데이터가 너무 큽니다(가사·메모를 줄여 주세요).');
  const values = cols.map(c => {
    if (c === 'serverTs') return ts;
    if (c === 'json') return text;
    if (c === 'pin') return savedPin;
    if (c === 'share') return savedShare;
    if (c === 'deleted') return rec.deleted ? 'Y' : '';
    const v = rec[c];
    if (v === undefined || v === null) return '';
    return Array.isArray(v) ? v.join(', ') : String(v);
  });
  if (row) sh.getRange(row, 1, 1, cols.length).setValues([values]);
  else sh.appendRow(values);
  return json_({ ok: true, serverTs: ts });
}

function checkPin_(id, pin) {
  const sh = getSheet_('contis');
  const cols = TABLES.contis.concat(tailOf('contis'));
  const row = findRow_(sh, id);
  if (!row) return { ok: true, valid: true, none: true };
  const saved = pinStr_(sh.getRange(row, cols.indexOf('pin') + 1).getValue());
  if (!saved) return { ok: true, valid: true };
  if (tooMany_(id)) return { ok: false, error: '비밀번호를 여러 번 틀려서 10분 동안 막혔어요. 잠시 후 다시 해 주세요.' };
  const valid = saved === pinStr_(pin);
  if (!valid) failed_(id);
  return { ok: true, valid };
}

// 비밀번호 틀린 횟수 제한: 콘티마다 10분에 5번
/* ---------- 관리자 비밀번호(숫자 4자리, 스크립트 속성 ADMIN_PIN) ---------- */
function adminPin_() { return String(PropertiesService.getScriptProperties().getProperty('ADMIN_PIN') || ''); }
function adminOk_(pin) {
  const saved = adminPin_();
  if (!saved) return { ok: true, none: true };                 // 아직 정하지 않았으면 통과(앱에서 만들도록 안내)
  if (tooMany_('__admin')) return { ok: false, code: 'ADMIN', error: '관리자 비밀번호를 여러 번 틀려서 10분 동안 막혔어요.' };
  if (pinStr_(pin) !== saved) { failed_('__admin'); return { ok: false, code: 'ADMIN', error: '관리자 비밀번호가 필요해요(또는 맞지 않아요).' }; }
  return { ok: true };
}
function adminCheck_(pin) {
  const saved = adminPin_();
  if (!saved) return { ok: true, valid: false, none: true };
  const r = adminOk_(pin);
  if (!r.ok && /막혔/.test(r.error)) return r;
  return { ok: true, valid: r.ok };
}
function adminSet_(cur, next) {
  if (!/^[0-9]{4}$/.test(String(next || ''))) throw new Error('관리자 비밀번호는 숫자 4자리여야 해요');
  const saved = adminPin_();
  if (saved) { const r = adminOk_(cur); if (!r.ok) return r; }
  PropertiesService.getScriptProperties().setProperty('ADMIN_PIN', String(next));
  return { ok: true };
}
function tooMany_(id) { return Number(CacheService.getScriptCache().get('pinfail_' + id) || 0) >= 5; }
function failed_(id) {
  const c = CacheService.getScriptCache();
  c.put('pinfail_' + id, String(Number(c.get('pinfail_' + id) || 0) + 1), 600);
}
function pinStr_(v) {
  const s = String(v === undefined || v === null ? '' : v).trim();
  return s ? s.padStart(4, '0') : '';
}

/* ---------- 악보 자동 채우기: 글자 읽기(OCR)·유튜브 찾기 ---------- */

// 어떤 인식 기능이 켜져 있는지(설정 화면에 표시)
const SERVER_VER = '2026-12-25d';   // 서버 코드 버전(배포 확인용)
function features_() {
  return { live: true, drive: typeof Drive !== 'undefined', youtube: typeof YouTube !== 'undefined', ai: !!PropertiesService.getScriptProperties().getProperty('GEMINI_KEY'), ytform: true, ytchords: true, lyrics: true, sfmarks: true, liveMemo: true, arrange: true, ytfills: true, ver: SERVER_VER, models: (function () { try { const k = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY'); return k ? models_(k) : []; } catch (e) { return []; } })() };
}
// Gemini API 키 저장(선택). 빈 값이면 지움. 키는 서버(스크립트 속성)에만 저장되고 앱에는 돌려주지 않음
function setAiKey_(v) {
  const p = PropertiesService.getScriptProperties();
  v = String(v || '').trim();
  if (!v) { p.deleteProperty('GEMINI_KEY'); return { ok: true, ai: false }; }
  const t = aiPing_(v);                       // 저장 전에 키가 실제로 되는지 시험
  if (!t.ok) return { ok: false, code: 'BAD_KEY', error: t.error };
  p.setProperty('GEMINI_KEY', v);
  return { ok: true, ai: true, model: t.model };
}
// AI 키가 실제로 작동하는지 아주 짧게 시험
function aiPing_(key) {
  key = key || PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (!key) return { ok: false, code: 'NO_AI', error: 'AI 키가 저장되어 있지 않아요' };
  try { const o = geminiJson_(key, [{ text: 'JSON으로만 답하세요: {"ok":true}' }]); return { ok: !!o, model: models_(key)[0] }; }
  catch (e) {
    const m = String(e.message || e);
    return { ok: false, error: /API_KEY_INVALID|API key not valid|400|401|UNAUTHENTICATED/.test(m) ? 'AI 키가 맞지 않아요(키를 다시 복사해 주세요)' : /429|RESOURCE_EXHAUSTED|quota/i.test(m) ? 'AI 무료 사용량을 다 썼어요(내일 다시 되거나, 다른 키를 쓰세요)' : /403|PERMISSION/.test(m) ? 'AI 키에 권한이 없어요(Generative Language API 사용 설정 확인)' : 'AI 시험 실패: ' + m.slice(0, 120) };
  }
}

// 악보 읽기: ① Gemini AI(키가 있으면) → ② 구글 드라이브 글자 인식 → 실패하면 앱이 기기에서 읽음
function scan_(b64, mime, topB64) {
  const out = { ok: true, via: '' };
  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (key) {
    try { out.ai = gemini_(key, b64, mime); out.via = 'ai'; return out; }
    catch (e) { out.aiError = String(e.message || e).slice(0, 200); }
  }
  if (typeof Drive === 'undefined') { if (out.aiError) return { ok: false, code: 'AI_FAIL', error: 'AI 인식 실패: ' + out.aiError }; return { ok: false, code: 'NO_DRIVE_API', error: 'Apps Script에 Drive API 서비스를 추가해 주세요' }; }
  out.text = driveOcr_(b64, mime);
  if (topB64) { try { out.top = driveOcr_(topB64, 'image/jpeg'); } catch (e) {} }
  out.via = 'google';
  return out;
}
function driveOcr_(b64, mime) {
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), mime || 'image/jpeg', 'scan');
  let id;
  if (Drive.Files.insert) id = Drive.Files.insert({ title: '셀라콘티_악보읽기', mimeType: mime || 'image/jpeg' }, blob, { ocr: true, ocrLanguage: 'ko' }).id;          // Drive API v2
  else id = Drive.Files.create({ name: '셀라콘티_악보읽기', mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'ko' }).id; // Drive API v3
  try { return DocumentApp.openById(id).getBody().getText(); }
  finally { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {} }
}
// 지금 쓸 수 있는 Gemini 모델 고르기: 구글에 목록을 물어 가장 최신 Flash 모델부터(6시간 기억). 모델이 바뀌거나 없어져도 코드 수정 없이 따라감
function models_(key) {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('gemModels');
  if (hit) return JSON.parse(hit);
  let list = [];
  try {
    const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key }, muteHttpExceptions: true });
    if (r.getResponseCode() === 200) {
      const ver = n => { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
      list = (JSON.parse(r.getContentText()).models || [])
        .filter(m => (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0)
        .map(m => String(m.name || '').replace(/^models\//, ''))
        .filter(n => /^gemini-[\d.]+-flash(-\d+)?$|^gemini-[\d.]+-flash-preview(-[\d-]+)?$|^gemini-flash-latest$/.test(n))
        .sort((a, b) => {
          const pa = /preview|exp/.test(a) ? 1 : 0, pb = /preview|exp/.test(b) ? 1 : 0;
          if (a === 'gemini-flash-latest') return -1; if (b === 'gemini-flash-latest') return 1;
          return ver(b) - ver(a) || pa - pb;
        });
    }
  } catch (e) {}
  if (!list.length) list = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-2.5-flash'];
  list = list.slice(0, 4);
  cache.put('gemModels', JSON.stringify(list), 21600);
  return list;
}
function dropModel_(model) {   // 없어진 모델은 목록에서 빼고 다음부터 안 씀
  const cache = CacheService.getScriptCache();
  const hit = cache.get('gemModels'); if (!hit) return;
  const list = JSON.parse(hit).filter(m => m !== model);
  if (list.length) cache.put('gemModels', JSON.stringify(list), 21600); else cache.remove('gemModels');
}

// 가사 정리 규칙(악보 사진 읽기·가사 다듬기 공통)
const LYRIC_RULES = '가사 규칙:\n' +
  '1) 노래로 부르는 가사만 남기세요. 코드(G, Am7, D/F#), 악상기호·지시어(rit., a tempo, D.S., D.C., Fine, Coda, mp, mf, cresc., ×2, repeat 등), 섹션 표시(Intro, Verse, V1, Chorus, C, Bridge, 후렴, 간주 등), 작사·작곡·저작권 줄, 제목, 쪽 번호, 마디 번호는 모두 빼세요.\n' +
  '2) 음표 밑에 한 글자씩 띄어 쓰였거나 하이픈(-)으로 끊긴 글자는 붙여서, 한국어 맞춤법에 맞는 자연스러운 띄어쓰기로 쓰세요. (예: "주 - 의 사 랑 이" → "주의 사랑이")\n' +
  '3) 인식이 잘못된 글자는 문맥(찬양 가사에 자주 쓰는 말: 주님, 예수, 은혜, 영광, 찬양, 십자가, 보혈, 성령, 할렐루야, 아멘 등)을 보고 맞는 말로 고치세요. 뜻이 통하는 문장이 되게 하되, 악보에 없는 가사를 새로 지어내지는 마세요.\n' +
  '4) 한 소절(프레이즈)마다 줄을 바꾸고, 절·후렴이 바뀌면 빈 줄로 나누세요. 1절과 2절이 음표 밑에 위아래로 겹쳐 있으면 1절을 먼저 모두 쓰고 빈 줄 뒤에 2절을 쓰세요. 같은 후렴이 반복 표시로만 있으면 한 번만 쓰세요.\n' +
  '5) 가사 자체가 영어(Hallelujah, Hosanna, Amen, 영어 가사 곡)인 경우만 영어를 남기세요.';

// 악보 한 쪽에서 각 섹션(Intro·Verse·Chorus…)이 시작하는 자리 찾기 → 앱이 그 자리에 섹션 네모를 주석으로 넣음
function sfMarks_(b64, mime, songForm, page, pages) {
  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (!key) return { ok: false, code: 'NO_AI', error: 'AI 키가 없어요(설정 → 악보 자동 채우기 → AI 인식 켜기)' };
  const prompt = '이 이미지는 한국 교회 찬양 악보의 ' + ((Number(page) || 0) + 1) + '쪽' + (pages > 1 ? '(전체 ' + pages + '쪽)' : '') + '입니다.\n' +
    (songForm ? '이 곡의 송폼(연주 순서): ' + String(songForm).slice(0, 160) + '\n' : '') +
    '악보에서 각 섹션이 시작되는 자리를 찾으세요. 섹션: Intro(전주), Verse 1/2/3(1절·2절, 가사가 처음 나오는 부분), Pre-Chorus, Chorus(후렴, 보통 가장 많이 반복되고 제목 가사가 들어감), Bridge, Interlude(간주), Tag, Outro/Ending(후주).\n' +
    '규칙: 악보에 실제로 적힌 순서대로, 같은 자리는 한 번만. 악보에 이미 섹션 이름이 적혀 있으면 그것을 따르고, 없으면 가사 내용과 반복 구조로 판단하세요. 한 줄(단) 안에서 섹션이 바뀌면 바뀌는 마디의 위치를 쓰세요. 이 쪽에 없는 섹션은 넣지 마세요.\n' +
    '위치는 그 섹션 첫 마디의 오선(가장 위 줄) 바로 위 왼쪽 끝 지점을, 이미지 왼쪽 위를 0, 오른쪽 아래를 1000으로 한 좌표로 쓰세요.\n' +
    '또 이 악보 오선 한 단(5줄의 맨 위 줄부터 맨 아래 줄까지)의 높이와 가사 글자 높이를 같은 좌표 단위(세로 0~1000)로 쓰세요.\n' +
    'JSON으로만 답하세요: {"marks":[{"label":"Verse 1","x":0~1000,"y":0~1000}],"staff":오선 한 단 높이,"lyric":가사 글자 높이}';
  const o = geminiJson_(key, [{ text: prompt }, { inline_data: { mime_type: mime || 'image/jpeg', data: b64 } }]);
  const OK = ['Intro', 'Verse', 'Verse 1', 'Verse 2', 'Verse 3', 'Pre-Chorus', 'Chorus', 'Chorus 2', 'Bridge', 'Interlude', 'Instrumental', 'Tag', 'Outro', 'Ending'];
  const marks = (o.marks || []).map(m => ({ label: String(m.label || '').trim(), x: Number(m.x), y: Number(m.y) }))
    .filter(m => OK.indexOf(m.label) >= 0 && m.x >= 0 && m.x <= 1000 && m.y >= 0 && m.y <= 1000).slice(0, 16);
  const staff = Number(o.staff), lyric = Number(o.lyric);
  return { ok: true, marks: marks, staff: staff > 0 && staff < 200 ? staff : 0, lyric: lyric > 0 && lyric < 100 ? lyric : 0 };
}

// 악보 사진 여러 장에서 가사만 읽기
function lyricsScan_(images) {
  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (!key) return { ok: false, code: 'NO_AI', error: 'AI 키가 없어요' };
  const parts = [{ text: '다음은 한국 교회 찬양 악보 사진입니다(여러 장이면 순서대로 이어지는 한 곡). 악보에서 가사만 읽어 정리하세요.\n' + LYRIC_RULES + '\nJSON으로만 답하세요: {"lyrics":"정리된 가사(줄바꿈 \\n)"}' }];
  (images || []).slice(0, 8).forEach(im => parts.push({ inline_data: { mime_type: im.mime || 'image/jpeg', data: im.data } }));
  const o = geminiJson_(key, parts);
  return { ok: true, lyrics: String(o.lyrics || '').trim() };
}
// 글자 인식(OCR) 결과를 문맥에 맞는 가사로 다듬기
function lyricFix_(text, title) {
  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (!key) return { ok: false, code: 'NO_AI', error: 'AI 키가 없어요' };
  text = String(text || '').slice(0, 6000);
  if (!text.trim()) return { ok: true, lyrics: '' };
  const o = geminiJson_(key, [{ text: '다음은 찬양 악보' + (title ? ' "' + String(title).slice(0, 60) + '"' : '') + '를 글자 인식(OCR)한 결과라 코드·악상기호·영어·깨진 글자가 섞여 있어요. 이 안에서 가사만 골라 정리하세요.\n' + LYRIC_RULES + '\n\n--- 인식 결과 ---\n' + text + '\n--- 끝 ---\nJSON으로만 답하세요: {"lyrics":"정리된 가사(줄바꿈 \\n)"}' }]);
  return { ok: true, lyrics: String(o.lyrics || '').trim() };
}
function geminiJson_(key, parts, temp) {
  const body = { contents: [{ parts: parts }], generationConfig: { responseMimeType: 'application/json', temperature: temp == null ? 0.1 : temp } };
  let last = '';
  for (const model of models_(key)) {
    const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body), muteHttpExceptions: true });
    const code = r.getResponseCode(), txt = r.getContentText();
    if (code === 200) {
      try {
        const j = JSON.parse(txt);
        const raw = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(x => x.text || '').join('').replace(/^```(?:json)?|```$/g, '').trim();
        return JSON.parse(raw);
      } catch (e) { last = 'parse ' + e.message; continue; }
    }
    last = (last ? last + ' / ' : '') + model + ': ' + code + ' ' + txt.replace(/\s+/g, ' ').slice(0, code === 429 ? 3000 : 120); if (code === 404) dropModel_(model);
    if (code === 401 || code === 403 || (code === 400 && /API_KEY|API key/.test(txt))) break;
  }
  throw new Error(last);
}

function gemini_(key, b64, mime) {
  const prompt = '이 이미지는 한국 교회 찬양 악보입니다. 악보에서 보이는 정보만 읽어서 JSON으로 답하세요. 모르면 빈 문자열.\n' +
    '{"title":"곡 제목(악보 맨 위 가장 큰 글씨)","artist":"작사·작곡·편곡자 또는 출처(©)","key":"조성 영문(예: G, Bb, F#). 조표와 코드로 판단","mode":"major 또는 minor",' +
    '"bpm":숫자 또는 null,"songForm":"섹션 순서(예: Intro - V1 - C - V2 - C - B - C - Outro)","lyrics":"가사 전체(아래 가사 규칙대로 정리)","chords":["악보에 나오는 코드를 순서대로"]}\n' + LYRIC_RULES;
  const body = { contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime || 'image/jpeg', data: b64 } }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.1 } };
  let last = '';
  for (const model of models_(key)) {
    const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body), muteHttpExceptions: true });
    const code = r.getResponseCode(), txt = r.getContentText();
    if (code === 200) {
      const j = JSON.parse(txt);
      const t = (((j.candidates || [])[0] || {}).content || {}).parts;
      const raw = (t || []).map(x => x.text || '').join('').replace(/^```(?:json)?|```$/g, '').trim();
      return JSON.parse(raw);
    }
    last = (last ? last + ' / ' : '') + model + ': ' + code + ' ' + txt.replace(/\s+/g, ' ').slice(0, code === 429 ? 3000 : 120); if (code === 404) dropModel_(model);
    if (code === 401 || code === 403 || (code === 400 && /API_KEY|API key/.test(txt))) break;   // 키 문제면 다른 모델도 같음
  }
  throw new Error(last);
}

// 유튜브 영상의 실제 진행 순서(송폼) 알아내기: Gemini가 영상(소리·자막)을 직접 보고 섹션 순서를 적음
const SF_LABELS = ['Intro', 'V', 'V1', 'V2', 'V3', 'Pre', 'C', 'C2', 'B', 'Interlude', 'Tag', 'Outro', 'Ending', '전조'];
function ytform_(video, title, lyrics, hint) {
  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (!key) return { ok: false, code: 'NO_AI', error: 'AI 키가 없어요(설정 → AI 키)' };
  const m = String(video || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/) || String(video || '').match(/^([\w-]{11})$/);
  if (!m) return { ok: false, error: '유튜브 링크가 아니에요' };
  const url = 'https://www.youtube.com/watch?v=' + m[1];
  const prompt = '이 영상은 한국 교회 찬양 "' + String(title || '').slice(0, 80) + '" 연주 영상입니다. 영상의 소리와 화면 자막(가사)을 처음부터 끝까지 듣고, 이 영상에서 실제로 연주된 순서대로 송폼을 적으세요.\n' +
    '규칙: 섹션 이름은 ' + SF_LABELS.join(', ') + ' 중에서만 쓰고 " - "로 이으세요. 같은 섹션이 연달아 반복되면 "C ×2"처럼 쓰세요. 가사가 같은 부분은 같은 이름(1절 V1, 2절 V2, 후렴 C, 브릿지 B, 프리코러스 Pre). 조가 바뀌면 그 자리에 "전조". 기도·멘트만 있는 부분은 빼세요.\n' +
    (lyrics ? '참고용 악보 가사(섹션 구분에 활용):\n' + String(lyrics).slice(0, 1500) + '\n' : '') +
    (hint ? '악보에 적힌 송폼(참고만, 영상과 다르면 영상 기준): ' + String(hint).slice(0, 120) + '\n' : '') +
    '함께: 영상에서 연주된 템포(BPM, 4분음표 기준 정수)와 키(예: G, Eb, F#m — 마이너면 m)를 들리는 대로.\n' +
    'JSON으로만 답하세요: {"songForm":"Intro - V1 - C - ...","bpm":숫자 또는 0,"key":"G","confidence":0~1 사이 숫자(영상이 이 곡이 아니거나 확실하지 않으면 낮게),"sameSong":true/false}';
  const body = { contents: [{ parts: [{ file_data: { file_uri: url }, video_metadata: { fps: 0.2 } }, { text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.1, mediaResolution: 'MEDIA_RESOLUTION_LOW' } };
  let last = '';
  for (const model of models_(key)) {
    const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body), muteHttpExceptions: true });
    const code = r.getResponseCode(), txt = r.getContentText();
    if (code === 200) {
      try {
        const j = JSON.parse(txt);
        const raw = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(x => x.text || '').join('').replace(/^```(?:json)?|```$/g, '').trim();
        const o = JSON.parse(raw);
        // 허용된 섹션 이름만 남기기
        const toks = String(o.songForm || '').split(/\s*-\s*|\s*→\s*/).map(t => t.trim()).filter(t => {
          const b = t.replace(/\s*[×x]\s*\d+$/, '').trim(); return SF_LABELS.indexOf(b) >= 0;
        }).map(t => t.replace(/\s*[x×]\s*(\d+)$/, ' ×$1'));
        const bpm = Math.round(Number(o.bpm) || 0), vk = String(o.key || '').trim().match(/^([A-G][#b]?)(m)?$/);
        return { ok: true, songForm: toks.join(' - '), bpm: bpm >= 40 && bpm <= 220 ? bpm : 0, key: vk ? vk[0] : '', confidence: Number(o.confidence) || 0, sameSong: o.sameSong !== false, model: model };
      } catch (e) { last = 'parse ' + String(e.message || e); continue; }
    }
    last = (last ? last + ' / ' : '') + model + ': ' + code + ' ' + txt.replace(/\s+/g, ' ').slice(0, code === 429 ? 3000 : 120); if (code === 404) dropModel_(model);
    if (code === 401 || code === 403 || code === 429 || (code === 400 && /API_KEY|API key/.test(txt))) break;
  }
  return quotaErr_(last) || { ok: false, error: '영상 분석 실패: ' + last.slice(0, 300) };
}

// Gemini 사용량 초과(429)면 알아보기 쉬운 안내 + 몇 초 뒤 다시 할 수 있는지
function quotaErr_(last) {
  if (!/: 429 /.test(String(last))) return null;
  const m = String(last).match(/retryDelay"?\s*:\s*"?(\d+)/);
  const sec = m ? Number(m[1]) : 0;
  const daily = /PerDay|per day|daily/i.test(last);
  return { ok: false, code: 'QUOTA', retry: sec, daily: daily,
    error: daily ? 'AI 무료 사용량을 오늘 다 썼어요. 내일 다시 해 주세요 (Google AI Studio에서 결제를 켜면 바로 쓸 수 있어요)'
                 : 'AI 무료 사용량을 잠깐 넘었어요. ' + (sec ? sec + '초' : '1분쯤') + ' 뒤에 다시 눌러 주세요' };
}

// 유튜브 영상의 코드 진행을 마디별로(Gemini가 영상 소리를 듣고 추정)
function ytchords_(video, title, songKey, form) {
  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (!key) return { ok: false, code: 'NO_AI', error: 'AI 키가 없어요(설정 → AI 키)' };
  const m = String(video || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/) || String(video || '').match(/^([\w-]{11})$/);
  if (!m) return { ok: false, error: '유튜브 링크가 아니에요' };
  const url = 'https://www.youtube.com/watch?v=' + m[1];
  const prompt = '이 영상은 한국 교회 찬양 "' + String(title || '').slice(0, 80) + '" 연주 영상입니다. 베이스와 건반·기타 소리를 처음부터 끝까지 듣고, 실제로 연주된 코드 진행을 마디 단위로 적으세요.\n' +
    '규칙: 섹션은 연주 순서대로, 이름은 ' + SF_LABELS.join(', ') + ' 중에서. 각 섹션의 bars 배열은 한 마디에 한 칸, 한 마디에 코드가 둘이면 "G D"처럼 띄어 쓰기. 코드 표기는 G, D/F#, Em7, Cmaj7 대신 CM7, Asus4, Bm7b5 같은 일반 표기. 같은 진행이 그대로 반복되는 섹션은 한 번만 적고 repeat에 횟수. 연주가 끝난 뒤 멘트·기도는 빼기.\n' +
    (songKey ? '악보의 키: ' + String(songKey).slice(0, 6) + ' (영상이 다른 키면 영상 기준으로 적고 key에 그 키)\n' : '') +
    (form ? '악보의 송폼(참고): ' + String(form).slice(0, 120) + '\n' : '') +
    'JSON으로만 답하세요: {"key":"G","bpm":숫자,"sections":[{"name":"Intro","bars":["G","D/F#","Em7","C"],"repeat":1}],"confidence":0~1(확실하지 않으면 낮게),"sameSong":true/false}';
  const body = { contents: [{ parts: [{ file_data: { file_uri: url }, video_metadata: { fps: 0.2 } }, { text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.1, mediaResolution: 'MEDIA_RESOLUTION_LOW' } };
  const CH = /^[A-G][#b]?[a-zA-Z0-9#b+()]*(\/[A-G][#b]?)?$/;
  let last = '';
  for (const model of models_(key)) {
    const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body), muteHttpExceptions: true });
    const code = r.getResponseCode(), txt = r.getContentText();
    if (code === 200) {
      try {
        const j = JSON.parse(txt);
        const raw = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(x => x.text || '').join('').replace(/^```(?:json)?|```$/g, '').trim();
        const o = JSON.parse(raw);
        const secs = (o.sections || []).slice(0, 24).map(s => ({
          name: SF_LABELS.indexOf(String(s.name || '').trim()) >= 0 ? String(s.name).trim() : String(s.name || '').slice(0, 12),
          bars: (s.bars || []).slice(0, 64).map(b => String(b || '').trim().split(/\s+/).filter(c => CH.test(c)).slice(0, 4).join(' ')).filter(Boolean),
          repeat: Math.max(1, Math.min(8, Number(s.repeat) || 1))
        })).filter(s => s.bars.length);
        if (!secs.length) { last = model + ': 코드 없음'; continue; }
        return { ok: true, key: String(o.key || '').slice(0, 4), bpm: Number(o.bpm) || 0, sections: secs, confidence: Number(o.confidence) || 0, sameSong: o.sameSong !== false, model: model };
      } catch (e) { last = 'parse ' + String(e.message || e); continue; }
    }
    last = (last ? last + ' / ' : '') + model + ': ' + code + ' ' + txt.replace(/\s+/g, ' ').slice(0, code === 429 ? 3000 : 120); if (code === 404) dropModel_(model);
    if (code === 401 || code === 403 || code === 429 || (code === 400 && /API_KEY|API key/.test(txt))) break;
  }
  return quotaErr_(last) || { ok: false, error: '영상 분석 실패: ' + last.slice(0, 300) };
}

// 유튜브에서 곡 찾기: YouTube 서비스가 있으면 그것으로, 없거나 실패하면 유튜브 검색 결과 페이지에서 직접 찾음
function ytsearch_(q) {
  q = String(q || '').slice(0, 120);
  let items = [], err = '';
  if (typeof YouTube !== 'undefined') {
    try {
      const r = YouTube.Search.list('snippet', { q: q, maxResults: 5, type: 'video', regionCode: 'KR', relevanceLanguage: 'ko' });
      items = (r.items || []).map(i => ({ id: i.id.videoId, title: i.snippet.title, channel: i.snippet.channelTitle }));
    } catch (e) { err = String(e.message || e); }
  }
  if (!items.length) { try { items = ytScrape_(q); } catch (e) { err = err || String(e.message || e); } }
  return items.length ? { ok: true, items: items } : { ok: true, items: [], error: err };
}
function ytScrape_(q) {
  const html = UrlFetchApp.fetch('https://www.youtube.com/results?hl=ko&gl=KR&search_query=' + encodeURIComponent(q),
    { muteHttpExceptions: true, headers: { 'Accept-Language': 'ko-KR,ko;q=0.9' } }).getContentText();
  const m = html.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
  const out = [], seen = {};
  if (m) {
    (function walk(o) {
      if (!o || typeof o !== 'object' || out.length >= 5) return;
      if (o.videoRenderer && o.videoRenderer.videoId) {
        const v = o.videoRenderer, id = v.videoId;
        if (!seen[id]) { seen[id] = 1; out.push({ id: id, title: ((v.title || {}).runs || []).map(r => r.text).join(''), channel: (((v.ownerText || {}).runs || [])[0] || {}).text || '' }); }
        return;
      }
      for (const k in o) walk(o[k]);
    })(JSON.parse(m[1]));
  } else {
    const re = /"videoId":"([\w-]{11})"/g; let x;
    while ((x = re.exec(html)) && out.length < 5) if (!seen[x[1]]) { seen[x[1]] = 1; out.push({ id: x[1], title: '', channel: '' }); }
  }
  return out;
}

/* ---------- 공유 링크 ---------- */

// k: 'song'이면 곡 하나(주석 포함), 아니면 콘티
function shareRow_(id, k) {
  const table = k === 'song' ? 'songs' : 'contis';
  const sh = getSheet_(table);
  const cols = TABLES[table].concat(tailOf(table));
  const row = findRow_(sh, id);
  if (!row) return null;
  const v = sh.getRange(row, 1, 1, cols.length).getValues()[0];
  return { sh, cols, row, rec: JSON.parse(v[cols.indexOf('json')] || '{}'), share: String(v[cols.indexOf('share')] || '') };
}

function makeShare_(id, renew, k) {
  const r = shareRow_(id, k);
  if (!r) return { ok: false, error: (k === 'song' ? '곡이' : '콘티가') + ' 아직 서버에 올라가지 않았어요. 잠시 후 다시 해 주세요.' };
  let t = r.share;
  if (!t || renew) {
    t = Utilities.getUuid().replace(/-/g, '').slice(0, 20);
    r.sh.getRange(r.row, r.cols.indexOf('share') + 1).setValue(t);
  }
  return { ok: true, token: t };
}

// 확인 후 보여줄 '콘티' 모양 자료를 돌려줌(곡 공유는 곡 하나짜리 콘티처럼)
function sharedCheck_(c, t, k, a) {
  const r = shareRow_(String(c || ''), k);
  if (!r || !r.share || r.share !== String(t || '') || r.rec.deleted) throw new Error('공유 링크가 없거나 만료되었어요. 보낸 분께 새 링크를 받아 주세요.');
  if (k === 'song') return { id: r.rec.id, isSong: true, title: r.rec.title, items: [{ songId: r.rec.id, annoId: String(a || '') }] };
  return r.rec;
}

function sharedData_(conti) {
  const ids = [];   // 콘티 곡 + 곡 믹스로 이어 붙인 곡
  (conti.items || []).forEach(it => { ids.push(it.songId); (it.mix || []).forEach(m => ids.push(m.songId)); });
  const all = pull_(0);
  const list = all.songs.filter(s => ids.indexOf(s.id) >= 0 && !s.deleted);
  const annos = all.annos.filter(a => ids.indexOf(a.songId) >= 0 && !a.deleted);
  return { songs: list, annos };
}

function shared_(c, t, k, a) {
  const conti = sharedCheck_(c, t, k, a);
  const d = sharedData_(conti);
  return { ok: true, conti, songs: d.songs.map(s => { const x = Object.assign({}, s); delete x.lyrics; return x; }), annos: d.annos };
}

function sharedFile_(c, t, id, k, a) {
  const conti = sharedCheck_(c, t, k, a);
  const d = sharedData_(conti);
  const allowed = {};
  d.songs.forEach(s => { (s.pages || []).forEach(p => allowed[p.id] = 1); if (s.thumbId) allowed[s.thumbId] = 1; });
  d.annos.forEach(x => allowed['anno_' + x.id] = 1);
  if (!allowed[id]) throw new Error('공유한 자료에 없는 파일이에요');
  return getFile_(id);
}

/* ---------- 파일(악보 사진, 주석 데이터) ---------- */

function putFile_(id, mime, b64, ver) {
  if (!id || !b64) throw new Error('파일 정보 없음');
  // 이미 더 새 버전(주석)이 있으면 건너뜀
  const known = withLock_(() => { const fsh = getFilesSheet_(); const r = findRow_(fsh, id); return r ? Number(fsh.getRange(r, 4).getValue()) || 0 : -1; });
  if (known > ver) return json_({ ok: true, stale: true });
  // 드라이브 업로드는 잠금 밖에서(여러 명이 동시에 올려도 기다리지 않게)
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), mime || 'application/octet-stream', id);
  const file = getFolder_().createFile(blob);
  let stale = false;
  withLock_(() => {
    const fsh = getFilesSheet_();
    const row = findRow_(fsh, id);
    if (row && (Number(fsh.getRange(row, 4).getValue()) || 0) > ver) { stale = true; return; }
    if (row) { try { DriveApp.getFileById(fsh.getRange(row, 2).getValue()).setTrashed(true); } catch (e) {} }
    const vals = [id, file.getId(), mime, ver];
    if (row) fsh.getRange(row, 1, 1, 4).setValues([vals]); else fsh.appendRow(vals);
  });
  if (stale) { try { file.setTrashed(true); } catch (e) {} return json_({ ok: true, stale: true }); }
  return json_({ ok: true, driveId: file.getId() });
}

function getFile_(id) {
  const fsh = getFilesSheet_();
  const row = findRow_(fsh, id);
  if (!row) return { ok: false, error: '파일을 찾을 수 없습니다: ' + id };
  const driveId = fsh.getRange(row, 2).getValue();
  const blob = DriveApp.getFileById(driveId).getBlob();
  return { ok: true, mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}

function trashFiles_(ids) {
  const fsh = getFilesSheet_();
  ids.forEach(id => {
    const row = findRow_(fsh, id);
    if (!row) return;
    try { DriveApp.getFileById(fsh.getRange(row, 2).getValue()).setTrashed(true); } catch (e) {}
    fsh.deleteRow(row);
  });
  return json_({ ok: true });
}

/* ---------- 도우미 ---------- */

function getSheet_(name) {
  const ss = getSs_();
  let sh = ss.getSheetByName(name);
  if (sh) {
    // 새 버전에서 열이 늘어난 경우 제목 줄만 보충(기존 자료는 그대로)
    const cols = TABLES[name].concat(tailOf(name));
    const lastCol = sh.getLastColumn();
    if (lastCol < cols.length) {
      sh.getRange(1, lastCol + 1, 1, cols.length - lastCol).setValues([cols.slice(lastCol)]).setFontWeight('bold').setBackground('#e8ecf5');
      if (name === 'contis') { try { sh.hideColumns(cols.length - 1, 2); } catch (e) {} }
    }
  }
  if (!sh) {
    sh = ss.insertSheet(name);
    const cols = TABLES[name].concat(tailOf(name));
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#e8ecf5');
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
    sh.getRange(colLetter_(1) + ':' + colLetter_(cols.length)).setNumberFormat('@'); // 열 전체를 글자 형식으로(0123 같은 번호 보존)
    sh.setFrozenRows(1);
    sh.setColumnWidth(TABLES[name].length + TAIL.length, 300);
    if (name === 'contis') sh.hideColumns(cols.length - 1, 2); // 비밀번호·공유 열 숨김
  }
  return sh;
}

function getFilesSheet_() {
  const ss = getSs_();
  let sh = ss.getSheetByName('files');
  if (!sh) {
    sh = ss.insertSheet('files');
    sh.getRange(1, 1, 1, 4).setValues([['id', 'driveId', 'mime', 'ver']]).setFontWeight('bold').setBackground('#e8ecf5');
    sh.getRange('A:C').setNumberFormat('@');
    sh.setFrozenRows(1);
  }
  return sh;
}

function getFolder_() {
  const props = PropertiesService.getScriptProperties();
  const saved = props.getProperty('FOLDER_ID');
  if (saved) { try { return DriveApp.getFolderById(saved); } catch (e) {} }
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
  props.setProperty('FOLDER_ID', folder.getId());
  return folder;
}

function findRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const f = sh.getRange(2, 1, last - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
  return f ? f.getRow() : 0;
}

function colLetter_(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}


/* ---------- ✨ AI 반주: 곡에 맞는 인트로·인터루드·엔딩을 파트별로 작곡 ----------
 * 박은 4분음표=1(6/8·12/8도 같음, 8분음표=0.5). 음이름은 "E4"처럼(가온다 C4). */
function arrange_(spec, images) {
  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (!key) return { ok: false, code: 'NO_AI', error: 'AI 키가 없어요' };
  spec = spec || {};
  const kindName = { intro: '인트로(전주)', inter: '인터루드(간주)', ending: '엔딩(후주)' }[spec.kind] || '인트로';
  const bpb = { '4/4': 4, '3/4': 3, '6/8': 3, '12/8': 6 }[spec.ts] || 4, bars = Math.max(1, Math.min(16, Number(spec.bars) || 4));
  const parts = (spec.parts || []).filter(p => ['keys', 'pad', 'guitar', 'bass', 'drums'].indexOf(p) >= 0);
  const feel = { soft: '잔잔하고 여백 있게', mid: '보통 세기로 자연스럽게', big: '힘 있고 꽉 차게' }[spec.feel] || '자연스럽게';
  const prompt = '당신은 한국 교회 찬양팀 편곡자입니다. 첨부한 악보(있으면)와 정보를 보고 이 곡에 어울리는 ' + kindName + '를 ' + bars + '마디로 작곡하세요.\n' +
    '곡: ' + String(spec.title || '').slice(0, 80) + ' / 키: ' + String(spec.key || 'C').slice(0, 4) + (spec.mode === 'minor' ? ' minor' : ' major') + ' / 박자: ' + (spec.ts || '4/4') + ' / 빠르기: ' + (Number(spec.bpm) || '모름') + ' / 느낌: ' + feel + '\n' +
    (spec.songForm ? '송폼: ' + String(spec.songForm).slice(0, 120) + '\n' : '') +
    (spec.songKey && String(spec.songKey) !== String(spec.key) ? '전조: 원곡 키 ' + String(spec.songKey).slice(0, 4) + ' → 이 부분은 ' + String(spec.key).slice(0, 4) + ' 키로(참고 코드는 이미 옮겨 둠). ' + (spec.kind === 'inter' || spec.kind === 'ending' ? '앞 키에서 자연스럽게 넘어가도록 첫 마디 경과 화음을 고려.' : '') + '\n' : '') +
    (spec.chords && spec.chords.length ? '참고 코드(곡에서 찾은 것, 마디 순): ' + spec.chords.slice(0, 32).join(' | ') + '\n' : '') +
    '규칙:\n- 박(beat)은 4분음표=1, 한 마디는 ' + bpb + '박, 전체 0 ~ ' + (bars * bpb) + ' 미만. 6/8·12/8도 4분음표=1로(8분음표=0.5, 점4분=1.5).\n' +
    '- 길이(dur): w h q e s hd qd ed 중 하나.\n- 음이름은 영문+옥타브(가온다 C4), 샵·플랫은 키에 맞게(E4, F#4, Bb3).\n' +
    '- 인트로는 곡의 후렴(또는 1절) 멜로디·진행을 살려 자연스럽게 시작하고 마지막 마디는 1절로 넘어가게(보통 V). 인터루드는 분위기를 이어 다음 섹션으로. 엔딩은 마지막에 으뜸화음으로 확실히 끝내기.\n' +
    '- chords: 마디마다 하나("G"), 한 마디에 둘이면 "G D".\n' +
    (parts.indexOf('keys') >= 0 ? '- keys(메인 건반 오른손): 실제로 반주할 수 있는 피아노 오른손. 위 음은 멜로디처럼 이어지고 그 아래 코드톤 2개를 함께(같은 박에 음마다 한 줄씩), 범위 E4~G5.\n- keysL(메인 건반 왼손): 피아노 왼손 반주(근음·5도·옥타브, 6/8·12/8은 아르페지오), 같은 박 여러 음 가능, 범위 C2~C4.\n' : '') +
    (parts.indexOf('pad') >= 0 ? '- pad(건반 2, 세컨 건반): 스트링·브라스 패드. 코드를 2~3음으로 길게(w/h/hd), 같은 박에 여러 음을 각각 적기, 범위 G3~E5. 건반 1과 겹치지 않게 아래쪽에서 받쳐 주기.\n' : '') +
    (parts.indexOf('guitar') >= 0 ? '- guitar: 일렉 솔로/리드 라인(한 번에 한 음), 범위 E4~C6, 노래하듯 프레이즈.\n' : '') +
    (parts.indexOf('bass') >= 0 ? '- bass: 베이스 라인(한 번에 한 음), 범위 E1~G3, 근음 중심 + 경과음.\n' : '') +
    (parts.indexOf('drums') >= 0 ? '- drums: [박, 파트, 길이, 세기0.2~1, 플램0/1]. 파트: bd sn xs hh ohh hp ride crash t1 t2 ft. 그루브 + 4마디마다 필인, 끝/다음 섹션 첫 박 직전까지.\n' : '') +
    'JSON으로만 답하세요: {"chords":["G","D/F#",...],' + (parts.indexOf('keys') >= 0 ? '"keys":[[0,"h","D4"],[0,"h","G4"],[0,"h","B4"],...],"keysL":[[0,"qd","G2"],[1.5,"e","D3"],...],' : '') + (parts.indexOf('pad') >= 0 ? '"pad":[[0,"w","G3"],[0,"w","B3"],[0,"w","D4"],...],' : '') + (parts.indexOf('guitar') >= 0 ? '"guitar":[[0,"q","D5"],...],' : '') + (parts.indexOf('bass') >= 0 ? '"bass":[[0,"h","G2"],...],' : '') + (parts.indexOf('drums') >= 0 ? '"drums":[[0,"bd","e",0.9,0],...],' : '') + '"comment":"편곡 의도 한 줄(한국어)"}';
  const ps = [];
  (images || []).slice(0, 2).forEach(im => { if (im && im.data) ps.push({ inline_data: { mime_type: im.mime || 'image/jpeg', data: im.data } }); });
  ps.push({ text: prompt });
  try { return { ok: true, result: geminiJson_(key, ps, 0.7) }; }
  catch (e) { return quotaErr_(String(e.message || e)) || { ok: false, error: '작곡 실패: ' + String(e.message || e).slice(0, 200) }; }
}

/* ---------- 🥁 유튜브 레슨 영상에서 드럼 필인 받아 적기 ---------- */
function ytfills_(video, which, hint) {
  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (!key) return { ok: false, code: 'NO_AI', error: 'AI 키가 없어요(설정 → AI 키)' };
  const m = String(video || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/) || String(video || '').match(/^([\w-]{11})$/);
  if (!m) return { ok: false, error: '유튜브 링크가 아니에요' };
  const url = 'https://www.youtube.com/watch?v=' + m[1];
  const prompt = '이 영상은 드럼 필인(fill-in) 레슨/연주 영상입니다. 영상을 보고 들으면서 소개되는 필인들을 순서대로 드럼 악보 데이터로 받아 적으세요.' +
    (which ? ' 특히 "' + String(which).slice(0, 60) + '"번째(또는 그 이름의) 필인은 꼭 정확하게.' : '') + (hint ? ' 참고: ' + String(hint).slice(0, 120) : '') + '\n' +
    '규칙: 박은 4분음표=1(6/8·12/8도 4분음표=1, 8분음표=0.5). 필인 앞 그루브는 빼고 필인만, 다음 마디 첫 박 착지(크래쉬+킥)는 포함. ts는 4/4 3/4 6/8 12/8 중. len은 필인 길이(0.5=1~2박, 1, 2, 4 마디). cat은 intro build ending 중 어울리는 것.\n' +
    'hits: [박, 파트, 길이, 세기0.2~1, 플램0/1] — 파트: bd sn xs hh ohh hp ride crash t1 t2 ft, 길이: w h q e s qd hd ed.\n' +
    '필인이 마디 중간(예: 3박)에서 시작하면 그 박 그대로(예: 2부터). 최대 12개.\n' +
    'JSON으로만 답하세요: {"title":"영상 제목","bpm":숫자,"fills":[{"no":1,"name":"한국어 이름(특징)","desc":"한 줄 설명","ts":"4/4","len":1,"cat":"build","hits":[[0,"sn","s",1,0]]}],"confidence":0~1}';
  const body = { contents: [{ parts: [{ file_data: { file_uri: url }, video_metadata: { fps: 1 } }, { text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.1 } };
  let last = '';
  for (const model of models_(key)) {
    const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body), muteHttpExceptions: true });
    const code = r.getResponseCode(), txt = r.getContentText();
    if (code === 200) {
      try {
        const j = JSON.parse(txt);
        const raw = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(x => x.text || '').join('').replace(/^```(?:json)?|```$/g, '').trim();
        const o = JSON.parse(raw);
        if (!(o.fills || []).length) { last = model + ': 필인 없음'; continue; }
        return { ok: true, title: String(o.title || '').slice(0, 120), bpm: Number(o.bpm) || 0, fills: o.fills.slice(0, 12), confidence: Number(o.confidence) || 0, model: model };
      } catch (e) { last = 'parse ' + String(e.message || e); continue; }
    }
    last = (last ? last + ' / ' : '') + model + ': ' + code + ' ' + txt.replace(/\s+/g, ' ').slice(0, code === 429 ? 3000 : 120); if (code === 404) dropModel_(model);
    if (code === 401 || code === 403 || code === 429 || (code === 400 && /API_KEY|API key/.test(txt))) break;
  }
  return quotaErr_(last) || { ok: false, error: '영상 분석 실패: ' + last.slice(0, 300) };
}
