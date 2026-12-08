/**
 * 셀라찬양단 콘티메이커 - 구글 시트/드라이브 저장소 (Apps Script)
 * 창녕중앙교회 셀라찬양단 · 만든 사람: 짱구쌤
 *
 * [설치 방법]
 * 1. 구글 드라이브에서 새 구글 시트를 만든다. (이름 예: 셀라찬양단 콘티 DB)
 * 2. 메뉴 [확장 프로그램] → [Apps Script]를 열고, 이 코드 전체를 붙여넣는다.
 * 3. 아래 TEAM_KEY 값을 팀에서 쓸 비밀번호로 바꾼다. (앱 설정에 같은 값을 입력)
 * 4. 위쪽 함수 선택에서 setup 을 고르고 [실행] → 권한 허용(고급 → 이동 → 허용).
 * 5. [배포] → [새 배포] → 유형: 웹 앱
 *      - 다음 사용자 인증 정보로 실행: 나
 *      - 액세스 권한이 있는 사용자: 모든 사용자
 *    → [배포] 후 나오는 '웹 앱 URL'(…/exec)을 복사해서 앱 [설정]에 붙여넣는다.
 * 6. 코드를 고친 뒤에는 [배포] → [배포 관리] → 연필(수정) → 버전: 새 버전 → [배포].
 * 7. (악보 자동 채우기) 왼쪽 [서비스 +]에서 'Drive API'와 'YouTube Data API v3'를 추가하고,
 *    setup 을 한 번 더 실행해 권한을 허용한 뒤 새 버전으로 배포하세요.
 *
 * 데이터 저장 위치
 *  - 이 시트의 songs / annos / contis / files 탭 : 곡 정보·주석 목록·콘티
 *  - 내 드라이브의 '셀라찬양단_콘티메이커_데이터' 폴더 : 악보 원본 사진, 주석 데이터 파일
 *  - contis 탭의 pin 열 : 콘티별 수정 비밀번호(앱으로는 내려보내지 않음)
 *  - contis 탭의 share 열 : 공유 링크 열쇠(링크를 받은 사람은 그 콘티만 볼 수 있음)
 */

const TEAM_KEY = '여기에-팀-비밀번호';   // ← 꼭 바꾸세요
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
  if (String(req.key || '') !== TEAM_KEY) return json_({ ok: false, error: '팀 비밀번호가 맞지 않습니다.' });
  try {
    switch (req.action) {
      case 'ping':     return json_({ ok: true, name: getSs_().getName(), now: Date.now() });
      case 'pull':     return json_(pull_(Number(req.since) || 0));
      case 'put':      return withLock_(() => put_(req.table, req.record, req.pin, req.newPin));
      case 'checkPin': return json_(checkPin_(req.id, req.pin));
      case 'putFile':  return putFile_(req.id, req.mime, req.data, Number(req.ver) || 0);
      case 'getFile':  return json_(getFile_(req.id));
      case 'trashFiles': return withLock_(() => trashFiles_(req.ids || []));
      case 'scan':     return json_(scan_(req.data, req.mime));
      case 'ytsearch': return json_(ytsearch_(req.q));
      case 'makeShare': return withLock_(() => json_(makeShare_(req.id, !!req.renew, req.k)));
      default:         return json_({ ok: false, error: '알 수 없는 요청: ' + req.action });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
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

// 악보 사진 → 구글 드라이브 글자 인식(한국어) → 글자 돌려줌. 임시 문서는 바로 휴지통으로
function scan_(b64, mime) {
  if (typeof Drive === 'undefined') return { ok: false, code: 'NO_DRIVE_API', error: 'Apps Script에 Drive API 서비스를 추가해 주세요' };
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), mime || 'image/jpeg', 'scan');
  let id;
  if (Drive.Files.insert) id = Drive.Files.insert({ title: '셀라콘티_악보읽기', mimeType: mime || 'image/jpeg' }, blob, { ocr: true, ocrLanguage: 'ko' }).id;          // Drive API v2
  else id = Drive.Files.create({ name: '셀라콘티_악보읽기', mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'ko' }).id; // Drive API v3
  try {
    const text = DocumentApp.openById(id).getBody().getText();
    return { ok: true, text };
  } finally {
    try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {}
  }
}

// 유튜브에서 곡 찾기(시트 주인의 구글 계정으로, 따로 키 필요 없음)
function ytsearch_(q) {
  if (typeof YouTube === 'undefined') return { ok: false, code: 'NO_YT_API', error: 'Apps Script에 YouTube Data API 서비스를 추가해 주세요' };
  const r = YouTube.Search.list('snippet', { q: String(q || '').slice(0, 120), maxResults: 4, type: 'video', regionCode: 'KR', relevanceLanguage: 'ko' });
  return { ok: true, items: (r.items || []).map(i => ({ id: i.id.videoId, title: i.snippet.title, channel: i.snippet.channelTitle })) };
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
  const ids = (conti.items || []).map(it => it.songId);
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
