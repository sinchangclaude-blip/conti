// 공유 링크 만들기 대화상자 (콘티·곡 공용)
import { $, h, esc, icons, toast, modal, confirmDialog, fmtDate, keyName, loadScript } from './util.js';
import { makeShareLink, cfg, getSong } from './store.js';

/* ---------- 공유 링크 ---------- */
export async function shareDialog(c, { kind = 'conti', annoId = '' } = {}) {
  const isSong = kind === 'song';
  if (!cfg.connected) return toast('설정에서 구글 시트를 연결해야 공유 링크를 만들 수 있어요', 'error');
  const body = h(`<div class="share-box">
    <p class="confirm-msg"><b>${esc(c.title || (isSong ? '악보' : '콘티'))}</b><br>링크를 받은 사람은 <b>앱 설치나 비밀번호 없이</b> ${isSong ? '이 곡의 악보와 주석(필기·메모), 송폼, 레퍼런스 영상' : '이 콘티의 순서·악보·주석·레퍼런스 영상'}을 볼 수 있어요. 예배용 전자악보·실시간 따라가기·실시간 메모·다운받기도 돼요. (악보와 주석은 고칠 수 없어요)</p>
    <div class="share-link"><span class="spinner"></span> 링크를 만드는 중…</div>
    <div class="btn-row share-btns" hidden>
      <button class="btn primary" data-s="copy"><i data-lucide="copy"></i>링크 복사</button>
      <button class="btn kakao-btn sm-k" data-s="kakao"><i data-lucide="message-circle"></i>카카오톡 공유</button>
      ${navigator.share ? '<button class="btn ghost" data-s="send"><i data-lucide="send"></i>다른 앱으로</button>' : ''}
      <a class="btn ghost" data-s="open" target="_blank" rel="noopener"><i data-lucide="external-link"></i>열어 보기</a>
    </div>
    <div class="kakao-box" hidden>
      <button class="btn kakao-btn" data-s="kakao"><i data-lucide="message-circle"></i>카카오톡으로 보내기 <small>「콘티·악보 보기」 버튼 카드</small></button>
      <p class="muted small kakao-hint"></p>
    </div>
    <div class="share-msg" hidden>
      <div class="sm-head"><b>단톡방에 보낼 메시지</b><label class="sm-opt"><input type="checkbox" class="sm-guide" checked> 앱 설치 안내도 넣기</label></div>
      <textarea class="input sm-text" rows="12"></textarea>
      <div class="btn-row">
        <button class="btn primary" data-s="copymsg"><i data-lucide="clipboard-copy"></i>메시지 복사</button>
        ${navigator.share ? '<button class="btn ghost" data-s="sendmsg"><i data-lucide="send"></i>메시지 보내기(다른 앱)</button>' : ''}
      </div>
    </div>
    <p class="muted small" style="margin-top:14px">링크가 퍼져서 곤란하면 <button class="btn text sm" data-s="renew">새 링크 만들기</button>를 누르세요. 예전 링크는 더 이상 열리지 않아요.</p>
  </div>`);
  modal({ title: isSong ? '악보 공유 링크' : '콘티 공유 링크', body });
  icons();
  let url = '';
  const dep = (cfg.url.match(/\/macros\/s\/([^/]+)\/exec/) || [])[1] || '';
  const appBase = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
  // 오늘 찬양 순서(제목·키)
  let order = '';
  if (!isSong) {
    const lines = [];
    for (const [n, it] of (c.items || []).entries()) {
      const sg = await getSong(it.songId).catch(() => null);
      const title = (sg && sg.title) || it.title || '';
      if (!title) continue;
      const k = sg ? keyName(it.key || sg.key, sg.mode) : (it.key || '');
      lines.push(`${n + 1}. ${title}${k ? ` (${k})` : ''}`);
    }
    order = lines.join('\n');
  }
  const fillMsg = () => {
    const head = isSong
      ? `[셀라찬양단] 🎵 악보 · ${c.title || ''}`
      : `[셀라찬양단] 🎵 ${c.date ? fmtDate(c.date) + ' ' : ''}${c.service || ''} 찬양 콘티`.replace(/\s+/g, ' ').trim() + (c.title ? `\n「${c.title}」` : '') + (c.leader ? `\n인도: ${c.leader}` : '');
    let t = `${head}${order ? `

🎶 오늘 찬양
${order}` : ''}

📖 ${isSong ? '악보' : '콘티·악보'} 보기 (앱 설치·로그인 없이 바로)
${url}${isSong ? `

🎹 「예배용 전자악보로 보기」를 누르면 악보만 크게 보여요 (오른쪽·왼쪽 터치로 넘기기)` : `

🔴 예배 시간엔 「실시간 따라가기」를 눌러 주세요
· 인도자가 넘기면 내 화면도 자동으로 넘어가요
· 「실시간 메모」로 표시하면 인도자·단원 모두의 화면에 바로 보여요
· 화면이 꺼지지 않고, 터치나 블루투스 페달로도 넘겨요`}

📥 인터넷이 약한 곳이면 링크에서 「이 기기에 다운받기」를 미리 눌러 두세요.`;
    if ($('.sm-guide', body).checked) t += `

📲 앱으로 쓰려면 (선택 · 비밀번호 필요 없어요)
${appBase}
안드로이드: 크롬 ⋮ → 「앱 설치」 / 아이폰: 사파리 공유 → 「홈 화면에 추가」`;
    $('.sm-text', body).value = t;
  };
  // ---- 카카오톡 공유: 링크 주소 대신 「콘티·악보 보기」 버튼이 달린 카드로 보냄 ----
  const kkey = (localStorage.getItem('kakaoKey') || '37d57d7fb451ec90795cb91bde1c710a').trim();   // 셀라찬양단 카카오 JavaScript 키(웹페이지에 공개되는 키 · 등록한 도메인에서만 동작)
  $('.kakao-hint', body).innerHTML = kkey ? '받는 사람은 카드의 <b>「콘티·악보 보기」</b>나 <b>「실시간 따라가기」</b> 버튼만 누르면 바로 열려요.' : '카카오 키를 한 번 넣으면 링크 대신 <b>「콘티·악보 보기」 버튼 카드</b>로 보낼 수 있어요 (설정 → 공유 · 카카오톡).';
  async function sendKakao() {
    if (!kkey) { toast('설정 → 「공유 · 카카오톡」에서 카카오 JavaScript 키를 먼저 넣어 주세요', 'error'); return; }
    try {
      if (!window.Kakao) await loadScript('https://t1.kakaocdn.net/kakao_js_sdk/2.8.2/kakao.min.js');
      if (!window.Kakao.isInitialized()) window.Kakao.init(kkey);
      const head = isSong ? `🎵 ${c.title || '악보'}` : `🎵 ${c.date ? fmtDate(c.date) + ' ' : ''}${c.service || ''} 찬양 콘티`.replace(/\s+/g, ' ').trim();
      const sub = isSong ? '셀라찬양단 악보' : [c.title ? `「${c.title}」` : '', c.leader ? `인도 ${c.leader}` : ''].filter(Boolean).join(' · ');
      // 카드: 배너 그림 + 제목 + 곡 목록(번호·제목·키, 최대 6곡이 한눈에) + 버튼 2개
      const list = [];
      if (!isSong) for (const [n, it] of (c.items || []).entries()) {
        const sg = await getSong(it.songId).catch(() => null);
        const t = (sg && sg.title) || it.title || '';
        if (t) list.push({ item: `${n + 1}. ${t}`.slice(0, 20), itemOp: sg ? keyName(it.key || sg.key, sg.mode) : (it.key || ' ') });
      }
      const L = u => ({ webUrl: u, mobileWebUrl: u });
      const liveUrl = url + '&live=1';
      const tpl = {
        objectType: 'feed',
        content: { title: head.slice(0, 100), description: sub || '셀라찬양단', imageUrl: new URL('icons/kakao-banner.png', appBase).href, imageWidth: 800, imageHeight: 400, link: L(url) },
        buttons: isSong ? [{ title: '악보 보기', link: L(url) }] : [{ title: '콘티·악보 보기', link: L(url) }, { title: '실시간 따라가기', link: L(liveUrl) }]
      };
      if (list.length) {
        // 카카오 목록 칸은 5줄 + 마지막 요약 1줄 = 6곡까지 한 번에
        const ic = { items: list.slice(0, 5) };
        if (list.length >= 6) { ic.sum = list[5].item; ic.sumOp = list[5].itemOp + (list.length > 6 ? ` 외 ${list.length - 6}곡` : ''); }
        tpl.itemContent = ic;
      }
      window.Kakao.Share.sendDefault(tpl);
    } catch (e) { toast('카카오톡 공유 실패: ' + e.message + ' (카카오 디벨로퍼스에 사이트 도메인이 등록됐는지 확인)', 'error'); }
  }
  body.addEventListener('change', e => { if (e.target.closest('.sm-guide')) fillMsg(); });
  const load = async renew => {
    $('.share-link', body).innerHTML = '<span class="spinner"></span> 링크를 만드는 중…';
    try {
      url = await makeShareLink(c, renew, kind, annoId);
      $('.share-link', body).innerHTML = `<input class="input" readonly value="${esc(url)}">`;
      $('.share-btns', body).hidden = false;
      $('[data-s=open]', body).href = url;
      $('.share-msg', body).hidden = false;
      $('.kakao-box', body).hidden = false;
      fillMsg();
      if (renew) toast('새 링크를 만들었어요. 예전 링크는 막혔어요', 'ok');
    } catch (e) { $('.share-link', body).innerHTML = `<div class="warn">${esc(e.message)}</div>`; }
  };
  body.addEventListener('click', async e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    if (b.dataset.s === 'copy') {
      try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요. 단톡방에 붙여넣으세요', 'ok'); }
      catch { const i = $('.share-link input', body); i.select(); toast('링크가 선택됐어요. 복사하세요'); }
    } else if (b.dataset.s === 'kakao') {
      sendKakao();
    } else if (b.dataset.s === 'copymsg') {
      const t = $('.sm-text', body).value;
      // 하이퍼텍스트로도 복사: 주소 대신 「콘티·악보 보기」·「앱 열기」 글자를 누르면 열림(메일·노트·밴드 글쓰기 등 서식을 받는 곳)
      // 카카오톡·문자는 서식을 못 받아서 자동으로 짧은 주소가 붙음
      const html = esc(t).split('\n').map(line => line.replace(/https?:\/\/\S+/g, u => {
        const label = u === esc(url) ? (isSong ? '👉 악보 보기' : '👉 콘티·악보 보기') : '👉 셀라콘티 앱 열기';
        return `<a href="${u}">${label}</a>`;
      })).join('<br>');
      try {
        if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([t], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
        else await navigator.clipboard.writeText(t);
        toast('메시지를 복사했어요. 단톡방에 붙여넣으세요', 'ok');
      } catch {
        try { await navigator.clipboard.writeText(t); toast('메시지를 복사했어요', 'ok'); } catch { $('.sm-text', body).select(); toast('메시지가 선택됐어요. 복사하세요'); }
      }
    } else if (b.dataset.s === 'sendmsg') {
      navigator.share({ text: $('.sm-text', body).value }).catch(() => {});
    } else if (b.dataset.s === 'send') {
      navigator.share({ title: c.title || '찬양 콘티', text: `[셀라찬양단] ${isSong ? '악보 · ' : ''}${c.title || '찬양 콘티'}${c.date ? ' (' + fmtDate(c.date) + ')' : ''}`, url }).catch(() => {});
    } else if (b.dataset.s === 'renew') {
      if (await confirmDialog('새 링크를 만들까요?\n예전에 보낸 링크는 더 이상 열리지 않아요.', { ok: '새로 만들기' })) load(true);
    }
  });
  load(false);
}

