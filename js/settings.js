// 설정: 구글 시트 연결, 동기화, 오프라인 준비, 화면, 백업, 저장공간
import { $, $$, h, esc, icons, toast, modal, confirmDialog, download, fmtDate, isEraseButton, scribbleInfo, UI_SCALES, autoUiScale, applyUiScale } from './util.js';
import { cfg, api, sync, state, pendingCount, prefetchAll, exportBackup, importBackup, on, db } from './store.js';
import { NEXT_KEYS, PREV_KEYS } from './viewer.js';
import { APP_VERSION } from './version.js';
import { partLabel, partIcon, partDialog } from './parts.js';
import { DEFAULT_DATA_URL } from './join.js';

export function applyTheme() {
  const t = localStorage.getItem('theme') || 'auto';
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

export async function renderSettings() {
  const el = $('#settingsBody');
  const pend = await pendingCount();
  const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
  const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
  const theme = localStorage.getItem('theme') || 'auto';
  el.innerHTML = `
  <div class="settings-grid">
    <section class="card set-card">
      <h2><i data-lucide="cloud"></i>구글 시트·드라이브 연결</h2>
      <p class="muted">악보 사진은 구글 드라이브에, 곡 정보·콘티·주석은 구글 시트에 저장돼요. 같은 주소와 팀 비밀번호를 입력한 팀원은 모두 같은 자료를 함께 써요.</p>
      <div class="conn-state ${cfg.connected ? (state.error ? 'err' : 'ok') : 'off'}">
        ${cfg.connected ? (state.error ? `⚠ 동기화 오류: ${esc(state.error)}` : `● 연결됨 · 마지막 동기화 ${state.lastSync ? new Date(state.lastSync).toLocaleString('ko-KR') : '없음'}`) : '○ 연결 안 됨 — 지금은 이 기기에만 저장돼요'}
        ${pend ? `<br><small>올릴 변경 ${pend}건 대기 중</small>` : ''}
      </div>
      <label class="field full"><span>웹 앱 주소 (…/exec)</span><input id="gsUrl" value="${esc(cfg.url || localStorage.getItem('pendingSetupUrl') || DEFAULT_DATA_URL)}" placeholder="https://script.google.com/macros/s/……/exec" autocomplete="off"></label>
      <label class="field full"><span>팀 비밀번호 <small class="muted">(필요할 때만 — 지금은 비워 둬도 돼요)</small></span><input id="gsKey" type="password" value="${esc(cfg.key)}" autocomplete="off"></label>
      <div class="btn-row">
        <button class="btn primary" id="gsSave"><i data-lucide="plug"></i>연결 테스트 후 저장</button>
        <button class="btn ghost" id="gsSync" ${cfg.connected ? '' : 'disabled'}><i data-lucide="refresh-cw"></i>지금 동기화</button>
        <button class="btn ghost" id="gsFull" ${cfg.connected ? '' : 'disabled'} title="이 기기 자료를 지우지 않고, 서버에 있는 악보·콘티를 처음부터 모두 다시 받아요"><i data-lucide="cloud-download"></i>서버에서 전체 다시 받기</button>
        <button class="btn text" id="gsGuide"><i data-lucide="book-open"></i>처음 설치 방법</button>
        ${cfg.connected ? '<button class="btn text danger" id="gsOff"><i data-lucide="unplug"></i>연결 해제</button>' : ''}
      </div>
    </section>

    <section class="card set-card admin-card">
      <h2><i data-lucide="shield-check"></i>관리자</h2>
      <p class="muted small">악보·콘티 <b>보기·올리기·고치기는 누구나</b> 할 수 있어요. <b>곡 삭제, 기본 주석 지우기, AI 키 같은 시스템 설정</b>은 관리자 비밀번호(숫자 4자리)가 있어야 해요.</p>
      <div class="conn-state ${localStorage.getItem('adminPin') ? 'ok' : 'off'}">${localStorage.getItem('adminPin') ? '● 이 기기는 관리자 모드예요' : '○ 일반 모드'}</div>
      <div class="btn-row">
        ${localStorage.getItem('adminPin') ? '<button class="btn ghost" id="admLock"><i data-lucide="lock"></i>관리자 모드 잠그기</button>' : '<button class="btn primary" id="admUnlock"><i data-lucide="unlock"></i>관리자 모드 켜기</button>'}
        <button class="btn ghost" id="admSet"><i data-lucide="key-round"></i>관리자 비밀번호 만들기·바꾸기</button>
      </div>
    </section>
    <section class="card set-card">
      <h2><i data-lucide="bell"></i>콘티 알림 받기</h2>
      <p class="muted">인도자가 저장된 콘티에서 「🔔 콘티 알림」을 누르면 알려 드려요. 앱을 보고 있으면 화면 위 안내로, 다른 앱을 쓰는 중이면 휴대폰 알림으로 와요.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary" id="notifyOn"><i data-lucide="bell-ring"></i>알림 받기</button><button class="btn ghost" id="notifyOff"><i data-lucide="bell-off"></i>끄기</button></div>
      <div id="notifyState" class="muted small" style="margin-top:6px"></div>
    </section>

    <section class="card set-card">
      <h2><i data-lucide="wifi-off"></i>오프라인 준비</h2>
      <p class="muted">예배당 인터넷이 불안할 때를 대비해, 모든 악보와 주석을 이 기기에 미리 받아 둬요. 한 번 본 악보는 자동으로 저장돼요.</p>
      <button class="btn ghost" id="prefetch" ${cfg.connected ? '' : 'disabled'}><i data-lucide="download-cloud"></i>모든 악보 미리 받기</button>
      <div id="prefetchState" class="muted small"></div>
    </section>

    <section class="card set-card">
      <h2><i data-lucide="sparkles"></i>악보 자동 채우기</h2>
      <p class="muted">악보를 올리면 제목·아티스트·키·빠르기·가사·송폼·레퍼런스 영상을 악보에서 찾아 자동으로 채워요. 채운 칸은 노랗게 표시되고 저장 전에 고칠 수 있어요.</p>
      <label class="mini"><input type="checkbox" id="afToggle" ${localStorage.getItem('autoFill') !== '0' ? 'checked' : ''}> 악보를 올릴 때 자동으로 채우기</label>
      <div class="afq-box">
        <label class="mini"><input type="checkbox" id="afqToggle"> 이 기기에서 <b>남은 곡 AI로 천천히 채우기</b> (폴더째 등록한 곡)</label>
        <div class="row small">하루 <input id="afqDaily" type="number" min="1" max="2000" style="width:80px"> 곡까지 · <span id="afqStat" class="muted"></span></div>
        <p class="muted small">앱이 켜져 있는 동안 몇 초에 한 곡씩 채워요. 여러 기기에서 켜면 겹칠 수 있으니 한 기기(예: 교회 PC)에서만 켜 주세요.</p>
      </div>
      <div class="af-status"><button class="btn ghost sm" id="afCheck"><i data-lucide="refresh-cw"></i>인식 기능 상태 확인</button><span class="muted small" id="afState"></span></div>
      <p class="muted small">정확도: <b>AI 인식</b> &gt; <b>구글 인식</b> &gt; 기기 인식. 구글 인식과 유튜브 찾기는 Apps Script에 <b>Drive API</b>·<b>YouTube Data API v3</b> 서비스를 추가하면 켜져요(아래 '처음 설치 방법' 7번).</p>
      <details class="ai-key"><summary><b>AI 인식 켜기 (무료·꼭 권장)</b> — 가사 정리·송폼·영상 송폼은 AI 키가 있어야 정확해요</summary>
        <ol class="small">
          <li><a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> 에 교회 구글 계정으로 로그인</li>
          <li><b>API 키 만들기</b> → 만들어진 키(<b>AQ.…</b> 또는 AIza…로 시작)를 <b>키 복사</b> 버튼으로 복사</li>
          <li>아래 칸에 붙여넣고 <b>저장</b> — 키는 구글 시트 쪽 서버에만 저장되고 다른 기기엔 보이지 않아요</li>
        </ol>
        <div class="row"><input id="aiKeyIn" type="password" placeholder="AQ.… 또는 AIza… (지우려면 빈 칸으로 저장)" autocomplete="off"><button class="btn primary sm" id="aiKeySave">저장</button></div>
        <p class="muted small">무료 사용량 안에서는 비용이 들지 않아요. 악보 사진이 구글 AI로 보내져 읽혀요.</p>
      </details>
    </section>

    <section class="card set-card">
      <h2><i data-lucide="message-circle"></i>공유 · 카카오톡</h2>
      <p class="muted">카카오 키를 넣으면 콘티를 공유할 때 링크 주소 대신 <b>「콘티·악보 보기」·「실시간 따라가기」 버튼이 달린 카드</b>로 카톡에 보낼 수 있어요. 셀라찬양단 키가 이미 들어 있어서 따로 넣지 않아도 돼요. 다른 키를 쓸 때만 아래에 넣으세요.</p>
      <details><summary><b>카카오 키 만드는 법 (무료 · 5분)</b></summary>
        <ol class="small">
          <li><a href="https://developers.kakao.com" target="_blank" rel="noopener">developers.kakao.com</a> 에 카카오 계정으로 로그인 → <b>앱 만들기</b> (이름: 셀라콘티)</li>
          <li>앱 → <b>플랫폼 키 → JavaScript 키</b>를 복사</li>
          <li>같은 화면(또는 플랫폼 → Web)의 <b>JavaScript SDK 도메인 / 사이트 도메인</b>에 <code>${esc(location.origin)}</code> 추가</li>
          <li>아래 칸에 붙여넣고 저장</li>
        </ol>
      </details>
      <div class="row"><input id="kakaoKeyIn" placeholder="카카오 JavaScript 키 (영문·숫자 32자)" value="${esc(localStorage.getItem('kakaoKey') || '')}" autocomplete="off"><small class="muted">비워 두면 셀라찬양단 기본 키를 써요</small><button class="btn primary sm" id="kakaoKeySave">저장</button></div>
    </section>

    <section class="card set-card">
      <h2><i data-lucide="user-round"></i>내 악기 (이 기기)</h2>
      <p class="muted">주석 편집기의 <b>개인메모 추가</b>로 쓴 메모를 저장할 때 먼저 골라져 있는 악기예요. 저장할 때마다 바꿀 수 있어요.</p>
      <div class="part-now">${partLabel() ? `<span class="part-chip">${partIcon(partLabel())} ${esc(partLabel())}</span>` : '<span class="muted">아직 정하지 않았어요</span>'}</div>
      <div class="btn-row"><button class="btn primary" id="partSet"><i data-lucide="user-round-pen"></i>${partLabel() ? '바꾸기' : '정하기'}</button></div>
    </section>

    <section class="card set-card">
      <h2><i data-lucide="pen-tool"></i>펜 버튼 시험</h2>
      <p class="muted">S펜(또는 지우개 끝이 있는 펜)의 <b>버튼을 누른 채</b> 아래 칸을 문질러 보세요. "지우기 인식됨"이 나오면 주석 편집기에서도 버튼으로 지워져요.</p>
      <div class="pen-test" id="penTest"><span>여기를 펜으로 문질러 보세요</span></div>
      <div class="muted small" id="penTestInfo">아직 신호 없음</div>
      <label class="mini" style="margin-top:10px"><input type="checkbox" id="penBtnToggle" ${localStorage.getItem('penBtnToggle') === '0' ? '' : 'checked'}> <b>펜 옆 버튼으로 지우개 켜고 끄기</b> — 펜을 화면에서 <b>살짝 띄운 채</b> 버튼을 딸깍 누르면 지우개, 한 번 더 누르면 펜</label>
      <label class="mini" style="margin-top:6px"><input type="checkbox" id="scribbleErase" ${localStorage.getItem('scribbleErase') === '0' ? '' : 'checked'}> <b>펜으로 문질러 지우기</b> — 펜 도구로 같은 자리를 <b>지그재그로 여러 번 문지르면</b> 그 아래 주석이 지워져요 (버튼 신호를 안 주는 갤럭시 태블릿용)</label>
      <p class="muted small" style="margin-top:6px">버튼을 누른 채 문질러도 <b>「✓ 지우기 인식됨」</b>이 안 나오면, 갤럭시 <b>설정 → 유용한 기능(고급 기능) → S펜 → Air command(에어 커맨드)</b>를 끄거나 <b>"S펜 버튼으로 열기"</b>를 꺼 주세요. 펜을 먼저 화면에 댄 뒤 버튼을 눌러도 돼요.</p>
      <div class="seg" id="inputSeg"><button data-v="pen">기본 그리기: ✍ 펜</button><button data-v="finger">☝ 손가락</button><button data-v="auto">자동(펜 감지)</button></div>
    </section>

    <section class="card set-card">
      <h2><i data-lucide="presentation"></i>프리젠테이션 · 페이지 터너</h2>
      <p class="muted">블루투스 페이지 터너(발 페달·리모컨)를 기기에 연결한 뒤, 아래 칸을 한 번 누르고 페달을 밟아 보세요. "다음"이나 "이전"이 나오면 프리젠테이션에서도 그대로 넘어가요.</p>
      <div class="key-test" id="keyTest" tabindex="0"><span>여기를 누른 뒤 페이지 터너를 눌러 보세요</span></div>
      <div class="muted small" id="keyTestInfo">아직 신호 없음</div>
      <p class="muted small">· 넘기기: 오른쪽 누르기·왼쪽으로 밀기 / → ↓ PageDown 스페이스 Enter<br>· 이전: 왼쪽 누르기·오른쪽으로 밀기 / ← ↑ PageUp<br>· 숫자 1~9: 그 순서의 곡으로 바로 이동 · 가운데 누르기: 메뉴 보이기/숨기기</p>
    </section>

    <section class="card set-card">
      <h2><i data-lucide="sun-moon"></i>화면</h2>
      <div class="seg" id="themeSeg"><button data-v="auto">기기 설정 따르기</button><button data-v="light">밝게</button><button data-v="dark">어둡게</button></div>
      <h3 class="set-sub">화면 크기 (글자·버튼 배율)</h3>
      <p class="muted small">큰 모니터에서 작게 보이면 키워 보세요. <b>자동</b>은 모니터 크기와 윈도우 디스플레이 배율(출력 설정)에 맞춰 정해요. 악보 편집·프리젠테이션에서는 메뉴·버튼만 커지고 악보는 그대로 선명해요.</p>
      <div class="scale-seg" id="scaleSeg">${UI_SCALES.map(v => `<button data-v="${v}">${v === 'auto' ? `자동 (지금 ${Math.round(autoUiScale() * 100)}%)` : Math.round(+v * 100) + '%'}</button>`).join('')}</div>
    </section>

    <section class="card set-card">
      <h2><i data-lucide="archive"></i>백업 파일</h2>
      <p class="muted">이 기기에 있는 악보·주석·콘티를 파일 하나(.zip)로 저장하거나 불러와요. 구글 연결 없이 다른 기기로 옮길 때 써요.</p>
      <div class="btn-row">
        <button class="btn ghost" id="bkExport"><i data-lucide="file-down"></i>백업 파일 만들기</button>
        <label class="btn ghost"><i data-lucide="file-up"></i>백업 파일 불러오기<input type="file" id="bkImport" accept=".zip" hidden></label>
      </div>
      <div class="muted small">마지막 백업: ${localStorage.getItem('lastBackup') ? fmtDate(+localStorage.getItem('lastBackup')) : '없음'}</div>
    </section>

    <section class="card set-card">
      <h2><i data-lucide="hard-drive"></i>이 기기 저장공간</h2>
      <p>${est ? `사용 ${(est.usage / 1048576).toFixed(1)}MB / 사용 가능 ${(est.quota / 1073741824).toFixed(1)}GB` : '확인할 수 없어요'}</p>
      <p class="muted small">${persisted ? '✓ 브라우저가 이 앱의 자료를 임의로 지우지 않도록 설정됨' : '브라우저가 공간이 부족할 때 임시 자료를 지울 수 있어요.'}</p>
      ${persisted ? '' : '<button class="btn ghost sm" id="persist"><i data-lucide="shield-check"></i>자료 보존 요청</button>'}
      <button class="btn text sm danger" id="clearCache"><i data-lucide="trash"></i>내려받은 사진 캐시 비우기</button>
    </section>

    <section class="card set-card">
      <h2><i data-lucide="info"></i>앱 정보</h2>
      <div class="about"><img src="icons/icon-192.png" alt=""><div><b>셀라찬양단 콘티메이커</b> <small id="appVer">v${APP_VERSION}</small><br><span class="muted">창녕중앙교회 셀라찬양단</span><br><span class="muted small">만든 사람 · 짱구쌤</span></div></div>
      <div class="ver-row"><button class="btn ghost" id="updBtn"><i data-lucide="refresh-cw"></i>새 버전 받기</button><span class="muted small" id="updState"></span></div>
      <button class="btn primary" id="installBtn2"><i data-lucide="smartphone"></i>휴대폰·태블릿에 앱 설치하기</button>
    </section>
  </div>`;
  icons();
  // ---- 새 버전 받기(수동) ----
  const latestVer = async () => { const t = await fetch('sw.js?t=' + Date.now(), { cache: 'no-store' }).then(r => r.text()); const m = t.match(/sela-conti-v([\d.]+)/); return m ? m[1] : ''; };
  const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  (async () => { try { const v = await latestVer(); if (v && newer(v, APP_VERSION)) $('#updState').innerHTML = `<b style="color:#d61f33">새 버전 v${esc(v)}이 있어요</b>`; else if (v) $('#updState').textContent = '최신 버전이에요'; } catch {} })();
  $('#updBtn').onclick = async () => {
    const st = $('#updState'), btn = $('#updBtn');
    if (!navigator.onLine) return toast('인터넷에 연결된 뒤 눌러 주세요');
    btn.disabled = true; st.textContent = '확인 중…';
    try {
      const v = await latestVer();
      if (v && !newer(v, APP_VERSION) && !confirm('이미 최신 버전(v' + APP_VERSION + ')이에요. 그래도 앱 파일을 새로 받을까요?')) { st.textContent = '최신 버전이에요'; btn.disabled = false; return; }
      st.textContent = '새 버전 받는 중… (30초쯤)';
      // 새 버전을 다 받아 둔 다음에 다시 열기(곡·주석·다운받은 콘티 같은 자료는 그대로)
      let ok = false;
      if ('serviceWorker' in navigator && location.protocol === 'https:') {
        try {
          const reg = (await navigator.serviceWorker.getRegistration()) || await navigator.serviceWorker.register('sw.js');
          await reg.update();
          const w = reg.installing || reg.waiting;
          if (w) ok = await new Promise(res => {
            const chk = () => { if (w.state === 'activated') res(true); else if (w.state === 'redundant') res(false); };
            w.addEventListener('statechange', chk); chk(); setTimeout(() => res(false), 90000);
          });
          else ok = reg.active && /sela|sw\.js/.test(reg.active.scriptURL) && !!(await caches.keys()).find(k => k === 'sela-conti-v' + v);
        } catch (e) { ok = false; }
      }
      if (!ok) {   // 서비스 워커로 못 받았으면: 저장본을 지우고 브라우저 임시 저장본도 건너뛰어 새로 받기
        if ('caches' in window) for (const k of await caches.keys()) if (k.startsWith('sela-conti-')) await caches.delete(k);
        if ('serviceWorker' in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
        try { const t = await fetch('sw.js?t=' + Date.now(), { cache: 'no-store' }).then(r => r.text()); const list = (t.match(/const SHELL = \[([\s\S]*?)\];/) || [])[1] || ''; await Promise.all([...list.matchAll(/'([^']+)'/g)].map(m => fetch(m[1], { cache: 'reload' }).catch(() => {}))); } catch {}
      }
      location.reload();
    } catch (e) { st.textContent = '실패: ' + e.message; btn.disabled = false; }
  };
  const curScale = localStorage.getItem('uiScale') || 'auto';
  $('#scaleSeg').querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.v === curScale); b.onclick = () => { localStorage.setItem('uiScale', b.dataset.v); const z = applyUiScale(); renderSettings(); toast(`화면 크기 ${Math.round(z * 100)}%`); }; });
  $('#themeSeg').querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.v === theme); b.onclick = () => { localStorage.setItem('theme', b.dataset.v); applyTheme(); renderSettings(); }; });

  const setupUrl = sessionStorage.getItem('setupUrl');
  if (setupUrl && $('#gsUrl')) {
    sessionStorage.removeItem('setupUrl');
    $('#gsUrl').value = setupUrl;
    const card = $('#gsUrl').closest('section');
    if (card) { card.classList.add('setup-flash'); card.scrollIntoView({ block: 'center' }); }
    setTimeout(() => { $('#gsKey').focus(); toast('데이터 주소를 채워 두었어요. 인도자에게 받은 팀 비밀번호만 넣고 「연결 테스트 후 저장」을 누르세요'); }, 400);
  }
  $('#gsSave').onclick = async () => {
    const url = $('#gsUrl').value.trim(), key = $('#gsKey').value;
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) return toast('주소는 https://script.google.com/…/exec 형태여야 해요', 'error');
    const b = $('#gsSave'); b.disabled = true; b.innerHTML = '<span class="spinner"></span>확인 중…';
    try {
      const r = await api('ping', {}, { url, key, timeout: 30000 });
      cfg.url = url; cfg.key = key;
      toast(`"${r.name}" 시트와 연결했어요`, 'ok');
      await db.meta.delete('pullSince');
      await sync().catch(e => toast('동기화 오류: ' + e.message, 'error'));
    } catch (e) { toast('연결 실패: ' + e.message, 'error'); }
    renderSettings();
  };
  $('#admSet') && ($('#admSet').onclick = async () => { const { setAdminPin } = await import('./admin.js'); await setAdminPin(); renderSettings(); });
  $('#admLock') && ($('#admLock').onclick = async () => { const { lockAdmin } = await import('./admin.js'); lockAdmin(); renderSettings(); });
  $('#admUnlock') && ($('#admUnlock').onclick = async () => { const { requireAdmin } = await import('./admin.js'); await requireAdmin('관리자 모드'); renderSettings(); });
  $('#gsFull').onclick = async () => { try { const { fullResync } = await import('./store.js'); const r = await fullResync(); toast(`서버에서 다시 받았어요 — 악보 ${r.songs}곡 · 콘티 ${r.contis}개`, 'ok'); } catch (e) { toast('받지 못했어요: ' + e.message, 'error'); } renderSettings(); };
  $('#gsSync').onclick = async () => { try { await sync(); toast('동기화 완료', 'ok'); } catch (e) { toast('동기화 오류: ' + e.message, 'error'); } renderSettings(); };
  $('#gsGuide').onclick = showGuide;
  {
    const st = $('#notifyState');
    const paintN = () => { const on = localStorage.getItem('notifyConti') !== '0', perm = 'Notification' in window ? Notification.permission : 'unsupported';
      st.innerHTML = !on ? '꺼져 있어요' : perm === 'granted' ? '🔔 켜져 있어요 · 설치한 앱은 닫아 둬도 가끔(몇 시간마다) 확인해 알려 줘요' : perm === 'denied' ? '⚠ 휴대폰에서 알림이 막혀 있어요. 휴대폰 설정 → 앱 → 크롬(또는 이 앱) → 알림에서 켜 주세요' : perm === 'unsupported' ? '이 브라우저는 휴대폰 알림을 지원하지 않아요. 앱을 열면 화면 안내로 알려 드려요' : '「알림 받기」를 눌러 휴대폰 알림을 허용해 주세요 (지금은 앱을 열었을 때만 화면 안내)'; };
    paintN();
    $('#notifyOn').onclick = async () => { const m = await import('./notify.js'); await m.enableNotify(); paintN(); };
    $('#notifyOff').onclick = async () => { const m = await import('./notify.js'); m.disableNotify(); toast('콘티 알림을 껐어요'); paintN(); };
  }
  const afState = async () => {
    const el = $('#afState');
    if (!cfg.connected) { el.textContent = '구글 시트에 연결하면 확인할 수 있어요'; return; }
    el.textContent = '확인 중…';
    try {
      const f = (await api('ping', {}, { timeout: 30000 })).features;
      el.innerHTML = !f ? '⚠ Apps Script 코드를 새 버전으로 바꿔 주세요' : `AI 인식 ${f.ai ? '✅' : '❌ 키 없음'} · 구글 인식 ${f.drive ? '✅' : '❌'} · 유튜브 ${f.youtube ? '✅' : '🔶 기본 검색'}` +
        (f.ytform ? ` · 영상 송폼·가사 정리 ${f.ai ? '✅' : '❌ (AI 키 필요)'}` : ' · ⚠ 영상 송폼·가사 정리를 쓰려면 Apps Script를 새 버전으로 배포해 주세요');
      if (!f) return;
      if (!f.ai) { const d = $('details.ai-key'); if (d) d.open = true; return; }
      // 키가 있으면 실제로 되는지(사용량 초과·잘못된 키) 짧게 시험
      try { const t = await api('aiTest', {}, { timeout: 40000 }); if (!t.ok) el.innerHTML += `<br><b style="color:#d61f33">⚠ ${esc(t.error || 'AI 시험 실패')}</b>`; else el.innerHTML += ' · AI 연결 시험 ✅'; } catch (e) { if (!/unknown|알 수 없는/.test(e.message)) el.innerHTML += `<br><b style="color:#d61f33">⚠ AI 시험 실패: ${esc(e.message)}</b>`; }
    } catch (e) { el.textContent = '확인 실패: ' + e.message; }
  };
  $('#afCheck').onclick = afState;
  $('#kakaoKeySave').onclick = () => {
    const v = $('#kakaoKeyIn').value.trim();
    if (v && !/^[0-9a-f]{32}$/i.test(v)) return toast('카카오 JavaScript 키는 영문·숫자 32자예요. 다시 복사해 주세요', 'error');
    if (v) localStorage.setItem('kakaoKey', v); else localStorage.removeItem('kakaoKey');
    toast(v ? '카카오 키를 저장했어요. 공유 창에서 「카카오톡으로 보내기」를 쓸 수 있어요' : '카카오 키를 지웠어요', 'ok');
  };
  const pbt = $('#penBtnToggle'); if (pbt) pbt.onchange = () => { localStorage.setItem('penBtnToggle', pbt.checked ? '1' : '0'); toast(pbt.checked ? '펜 버튼으로 지우개를 켜고 꺼요' : '껐어요', 'ok'); };
  const se = $('#scribbleErase'); if (se) se.onchange = () => { localStorage.setItem('scribbleErase', se.checked ? '1' : '0'); toast(se.checked ? '펜으로 문질러 지우기를 켰어요' : '껐어요', 'ok'); };
  $('#aiKeySave').onclick = async () => {
    if (!cfg.connected) return toast('먼저 구글 시트에 연결해 주세요');
    { const { requireAdmin } = await import('./admin.js'); if (!(await requireAdmin('AI 키 설정'))) return; }
    const v = $('#aiKeyIn').value.trim();
    if (v && !/^(AIza[\w-]{20,}|AQ\.[\w.-]{20,})$/.test(v)) return toast('키 모양이 달라요. AQ. 또는 AIza로 시작하는 키를 그대로 붙여넣어 주세요');
    try { const r = await api('aiKey', { value: v }); $('#aiKeyIn').value = ''; toast(r.ai ? 'AI 키가 작동해요 — AI 인식을 켰어요' : 'AI 키를 지웠어요', 'ok'); afState(); }
    catch (e) { toast(/unknown|action/i.test(e.message) ? 'Apps Script 코드를 새 버전으로 바꿔 주세요' : '저장 안 됨: ' + e.message, 'error'); }
  };
  import('./afqueue.js').then(async q => {
    const t = $('#afqToggle'), d = $('#afqDaily'), st = $('#afqStat');
    if (!t) return;
    t.checked = q.afqEnabled(); d.value = q.dailyLimit();
    const paint = async () => { if (!document.body.contains(st)) return; const n = q.afq.remaining ?? (await q.pendingSongs()).length; st.textContent = `남은 곡 ${n.toLocaleString()} · 오늘 ${q.doneToday()}곡 채움${q.afq.status ? ' · ' + q.afq.status : ''}`; };
    q.onAfq(paint); paint();
    t.onchange = () => { q.setAfq(t.checked); paint(); };
    d.onchange = () => { q.setDailyLimit(+d.value); d.value = q.dailyLimit(); if (t.checked) q.startAfq(); paint(); };
  });
  $('#afToggle').onchange = e => { localStorage.setItem('autoFill', e.target.checked ? '1' : '0'); toast(e.target.checked ? '자동 채우기를 켰어요' : '자동 채우기를 껐어요'); };
  $('#partSet').onclick = async () => { if (await partDialog()) { toast('내 파트를 저장했어요', 'ok'); renderSettings(); } };
  // 페이지 터너 시험
  const kt = $('#keyTest'), kti = $('#keyTestInfo');
  kt.addEventListener('keydown', e => {
    e.preventDefault();
    const act = NEXT_KEYS.includes(e.key) ? '▶ 다음' : PREV_KEYS.includes(e.key) ? '◀ 이전' : '알 수 없는 키';
    kt.querySelector('span').textContent = act;
    kt.classList.toggle('ok', act !== '알 수 없는 키');
    kti.textContent = `받은 키: ${e.key === ' ' ? 'Space' : e.key} (code ${e.code || '-'})` + (act === '알 수 없는 키' ? ' — 페이지 터너 설정을 "화살표" 또는 "PageUp/PageDown" 방식으로 바꿔 주세요' : '');
  });
  // 펜 버튼 시험
  const pt = $('#penTest'), pti = $('#penTestInfo');
  const showPen = e => {
    const erase = isEraseButton(e);
    pti.innerHTML = `종류: <b>${e.pointerType}</b> · button ${e.button} · buttons ${e.buttons} · 압력 ${(e.pressure || 0).toFixed(2)}`;
    if (e.buttons || e.type === 'pointerdown') { pt.classList.toggle('erase', erase); pt.querySelector('span').textContent = erase ? '✓ 지우기 인식됨' : (e.pointerType === 'pen' ? '✍ 펜으로 그리기' : e.pointerType === 'touch' ? '☝ 손가락' : '🖱 마우스'); }
  };
  let scr = null;
  let ptHover = false;
  const btnHit = msg => { pt.classList.add('erase'); pt.querySelector('span').textContent = '🔘 펜 버튼 감지! 지우개 전환이 돼요'; pti.innerHTML += `<br><b style="color:#138a4b">✓ ${msg} — 편집기에서 펜 버튼으로 지우개를 켜고 끌 수 있어요</b>`; };
  pt.addEventListener('pointermove', e => {
    if (e.pointerType !== 'pen' || scr) return;
    const on = isEraseButton(e) || (e.buttons !== 0 && !(e.pressure > 0));
    if (on && !ptHover) { showPen(e); btnHit('공중에서 버튼 신호가 들어왔어요'); }
    ptHover = on;
  });
  pt.addEventListener('contextmenu', () => { if (!scr) btnHit('버튼 신호(메뉴)가 들어왔어요'); });
  ['pointerdown', 'pointermove'].forEach(t => pt.addEventListener(t, e => {
    e.preventDefault();
    if (t === 'pointermove' && !e.buttons) { if (e.pointerType === 'pen' && !scr) pti.dataset.hover = '1'; return; }
    showPen(e);
    if (t === 'pointerdown' && e.pointerType === 'pen' && !(e.pressure > 0)) { btnHit('화면에 안 닿았는데 누름 신호가 들어왔어요(압력 0)'); return; }
    if (t === 'pointerdown') { scr = []; try { pt.setPointerCapture(e.pointerId); } catch {} }
    if (scr && (e.buttons || t === 'pointerdown')) ((e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e]).forEach(c => scr.push([c.clientX, c.clientY]));
  }));
  pt.addEventListener('pointerup', e => {
    if (!scr) return; const r = scribbleInfo(scr); scr = null;
    const on = localStorage.getItem('scribbleErase') !== '0';
    pti.innerHTML += `<br>문지르기 인식: 왕복 <b>${r.rev}</b>번 · 길이비 ${r.ratio.toFixed(1)} → ` +
      (r.ok ? (e.pointerType !== 'pen' ? '<b style="color:#d61f33">지그재그는 맞지만 펜이 아니라서(종류: ' + e.pointerType + ') 편집기에서는 안 지워져요</b>' : on ? '<b style="color:#138a4b">✓ 지우개로 인식돼요</b>' : '<b style="color:#d61f33">인식은 되지만 아래 설정이 꺼져 있어요</b>')
        : '그리기로 인식 (같은 자리를 <b>왔다 갔다 3번 이상</b> 문질러 보세요)');
    if (r.ok) { pt.classList.add('erase'); pt.querySelector('span').textContent = '🧽 문지르기 인식됨'; }
  });
  pt.addEventListener('pointercancel', e => { if (e.pointerType === 'pen') pti.innerHTML += ' · <b style="color:#d61f33">신호가 끊겼어요 — 기기 설정(Air command 등)이 펜 버튼을 가로채고 있어요</b>'; });
  pt.addEventListener('contextmenu', e => e.preventDefault());
  const curIn = localStorage.getItem('drawInput2') || 'auto';
  $$('#inputSeg button').forEach(b => {
    b.classList.toggle('on', b.dataset.v === curIn);
    b.onclick = () => { if (b.dataset.v === 'auto') localStorage.removeItem('drawInput2'); else localStorage.setItem('drawInput2', b.dataset.v); renderSettings(); toast('주석 편집기의 기본 그리기 방법을 바꿨어요'); };
  });
  $('#installBtn2').onclick = () => window.showInstall && window.showInstall();
  if ($('#gsOff')) $('#gsOff').onclick = async () => {
    if (!(await confirmDialog('이 기기에서 구글 연결을 해제할까요?\n시트와 드라이브의 자료는 그대로 남아요.', { ok: '해제' }))) return;
    localStorage.removeItem('gs_url'); localStorage.removeItem('gs_key'); renderSettings();
  };
  $('#prefetch').onclick = async () => {
    const st = $('#prefetchState'); $('#prefetch').disabled = true;
    try {
      const r = await prefetchAll((d, t) => st.textContent = `받는 중… ${d} / ${t}`);
      st.textContent = r.fail ? `완료 (${r.fail}개 실패 — 인터넷 연결 확인 후 다시 시도)` : `✓ ${r.total}개 파일 준비 완료. 오프라인에서도 볼 수 있어요`;
    } catch (e) { st.textContent = '실패: ' + e.message; }
    $('#prefetch').disabled = false;
  };
  $('#bkExport').onclick = async () => {
    const b = $('#bkExport'); b.disabled = true; b.innerHTML = '<span class="spinner"></span>만드는 중…';
    try { download(await exportBackup(), `셀라콘티_백업_${new Date().toISOString().slice(0, 10)}.zip`); localStorage.setItem('lastBackup', Date.now()); toast('백업 파일을 만들었어요', 'ok'); }
    catch (e) { toast('백업 실패: ' + e.message, 'error'); }
    renderSettings();
  };
  $('#bkImport').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const replace = await new Promise(res => modal({ title: '백업 불러오기', body: '<p class="confirm-msg">지금 자료와 <b>합칠까요</b>, 아니면 백업 내용으로 <b>바꿀까요</b>?</p>', actions: [{ label: '바꾸기', cls: 'danger ghost', value: 'replace' }, { label: '합치기', cls: 'primary', value: 'merge' }], onClose: v => res(v) }));
    if (!replace) return;
    try { const n = await importBackup(f, replace); toast(`${n}개 항목을 불러왔어요`, 'ok'); } catch (err) { toast('불러오기 실패: ' + err.message, 'error'); }
    renderSettings();
  };
  if ($('#persist')) $('#persist').onclick = async () => { const ok = await navigator.storage.persist(); toast(ok ? '보존 설정 완료' : '브라우저가 요청을 거절했어요(홈 화면에 앱을 추가하면 허용되는 경우가 많아요)'); renderSettings(); };
  $('#clearCache').onclick = async () => {
    if (!cfg.connected) return toast('구글에 연결되지 않은 상태에서는 사진이 이 기기에만 있어서 비울 수 없어요', 'error');
    if (await pendingCount()) return toast('아직 올리지 않은 변경이 있어요. 동기화 후 다시 시도하세요', 'error');
    if (!(await confirmDialog('내려받아 둔 악보 사진 캐시를 비울까요?\n(구글 드라이브의 원본은 그대로예요. 다시 볼 때 새로 받아요)', { ok: '비우기' }))) return;
    await db.files.clear(); toast('캐시를 비웠어요'); renderSettings();
  };
}

async function showGuide() {
  let code = '';
  try { code = await (await fetch('apps-script/Code.gs')).text(); } catch { code = '코드를 불러오지 못했어요. GitHub 저장소의 apps-script/Code.gs 파일을 열어 복사하세요.'; }
  const body = h(`<div class="guide">
    <ol class="steps">
      <li><b>구글 시트 만들기</b> — 구글 드라이브 → 새로 만들기 → Google 스프레드시트. 이름은 <code>셀라찬양단 콘티 DB</code> 처럼 지어 주세요.</li>
      <li><b>Apps Script 열기</b> — 시트 메뉴 <b>확장 프로그램 → Apps Script</b>. 처음 보이는 코드를 모두 지우고 아래 코드를 붙여넣어요.</li>
      <li><b>팀 비밀번호 정하기</b> — 코드 맨 위 <code>TEAM_KEY = '여기에-팀-비밀번호'</code> 의 따옴표 안을 원하는 비밀번호로 바꾸고 저장(💾)해요.</li>
      <li><b>준비 실행</b> — 위쪽 함수 목록(▶ 실행 버튼 오른쪽)에서 <code>setup</code>을 고르고 <b>실행</b> → 권한 검토 → 계정 선택 → <b>고급 → (안전하지 않음)으로 이동 → 허용</b>.<br>
        ⚠ 권한을 허용한 직후에는 실행이 멈출 수 있어요. <b>한 번 더 실행</b>하세요. 아래 <b>실행 로그</b>에 "준비 완료!"가 나오고, 시트에 songs·annos·contis·files 탭이 생기면 성공이에요.<br>
        <small>· 탭이 안 보이면 시트 화면을 새로고침하세요. 새로고침하면 위쪽 메뉴에 <b>🎵 셀라 콘티 → 처음 설정하기</b>가 생기고, 거기서도 실행할 수 있어요.<br>
        · script.google.com에서 따로 만든 스크립트라면 '셀라찬양단 콘티 DB' 시트가 내 드라이브에 새로 생겨요(실행 로그에 주소가 나와요).</small></li>
      <li><b>웹 앱으로 배포</b> — 오른쪽 위 <b>배포 → 새 배포</b> → 톱니바퀴에서 <b>웹 앱</b> 선택 → 실행: <b>나</b>, 액세스 권한: <b>모든 사용자</b> → 배포. 나오는 <b>웹 앱 URL</b>을 복사해요.</li>
      <li><b>악보 자동 채우기 켜기(선택)</b> — Apps Script 왼쪽 <b>서비스 ＋</b> → <b>Drive API</b> 추가, 다시 <b>서비스 ＋</b> → <b>YouTube Data API v3</b> 추가 → <code>setup</code> 한 번 더 실행해 권한 허용 → <b>배포 관리 → 수정 → 새 버전</b>으로 배포.</li>
      <li><b>앱에 연결</b> — 이 화면의 <b>웹 앱 주소</b>와 <b>팀 비밀번호</b> 칸에 붙여넣고 <b>연결 테스트 후 저장</b>. 팀원에게도 주소와 비밀번호를 알려 주면 같은 자료를 함께 써요.</li>
    </ol>
    <div class="code-head"><b>Code.gs</b><button class="btn primary sm" id="copyCode"><i data-lucide="copy"></i>코드 복사</button></div>
    <pre class="code">${esc(code)}</pre>
    <p class="muted small">※ "모든 사용자"로 배포해도 팀 비밀번호가 없으면 자료를 읽거나 쓸 수 없어요. 비밀번호는 찬양팀 안에서만 나눠 주세요.</p>
  </div>`);
  modal({ title: '구글 시트 연결 — 처음 한 번만', body, wide: true });
  $('#copyCode', body).onclick = async () => {
    try { await navigator.clipboard.writeText(code); toast('복사했어요. Apps Script에 붙여넣으세요', 'ok'); }
    catch { const r = document.createRange(); r.selectNodeContents($('.code', body)); getSelection().removeAllRanges(); getSelection().addRange(r); toast('코드가 선택됐어요. 복사(Ctrl+C)하세요'); }
  };
}
