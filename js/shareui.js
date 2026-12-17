// 공유 링크 만들기 대화상자 (콘티·곡 공용)
import { $, h, esc, icons, toast, modal, confirmDialog, fmtDate, keyName, loadScript } from './util.js';
import { makeShareLink, cfg, getSong } from './store.js';

/* ---------- 카카오톡 카드 그림: 머리 + 곡 목록 ---------- */
const loadImg = src => new Promise((ok, no) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = no; im.src = src; });
async function cardImage(head, sub, list) {
  const W = 800, HEAD = 210, ROW = 64, PAD = 28;
  const H = Math.min(1060, HEAD + (list.length ? PAD + list.length * ROW + PAD : 0)) || 400;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = Math.max(H, list.length ? H : 400);
  const x = cv.getContext('2d');
  const F = (w, s) => `${w} ${s}px Pretendard, "Pretendard Variable", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
  // 머리: 보라 그라데이션 + 아이콘 + 글자
  const g = x.createLinearGradient(0, 0, 0, HEAD); g.addColorStop(0, '#2a2463'); g.addColorStop(1, '#4b3a9c');
  x.fillStyle = g; x.fillRect(0, 0, W, list.length ? HEAD : cv.height);
  const F0 = (w, sz) => `${w} ${sz}px Pretendard, "Pretendard Variable", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
  if (!sub && !list.length) {   // 곡 공유: 머리글 작게 + 곡 제목을 크게(두 줄까지)
    const g2 = x.createLinearGradient(0, 0, 0, cv.height); g2.addColorStop(0, '#2a2463'); g2.addColorStop(1, '#4b3a9c'); x.fillStyle = g2; x.fillRect(0, 0, W, cv.height);
    try { const ic = await loadImg('icons/icon-512.png'); x.drawImage(ic, 40, 40, 72, 72); } catch {}
    x.fillStyle = '#ffd43b'; x.font = F0(800, 26); x.textBaseline = 'middle'; x.fillText('창녕중앙교회 셀라찬양단', 128, 77);
    const t = head.replace(/^🎵\s*/, ''), maxW = W - 80;
    let sz = 84, lines;
    x.font = F0(900, sz); while (x.measureText(t).width > maxW && sz > 56) { sz -= 2; x.font = F0(900, sz); }   // 한 줄에 맞게 줄이기
    const wrap = () => { x.font = F0(900, sz); const out = []; let cur = ''; for (const ch of t) { if (x.measureText(cur + ch).width > maxW && cur) { const sp = cur.lastIndexOf(' '); if (sp > 0) { out.push(cur.slice(0, sp)); cur = cur.slice(sp + 1) + ch; } else { out.push(cur); cur = ch; } } else cur += ch; } out.push(cur); return out; };
    while ((lines = wrap()).length > 2 && sz > 36) sz -= 3;
    if (lines.length > 2) { lines = lines.slice(0, 2); lines[1] = lines[1].replace(/.$/, '…'); }
    x.fillStyle = '#fff'; const lh = sz * 1.18, y0 = 150 + (cv.height - 150 - 30) / 2 - (lines.length - 1) * lh / 2;
    lines.slice(0, 2).forEach((ln, i) => x.fillText(ln.trim(), 40, y0 + i * lh));
    x.textBaseline = 'alphabetic'; return cv;
  }
  try { const ic = await loadImg('icons/icon-512.png'); x.drawImage(ic, 36, (HEAD - 140) / 2, 140, 140); } catch {}
  x.fillStyle = '#ffd43b'; x.font = F(900, 28); x.fillText('창녕중앙교회 셀라찬양단', 200, 62);
  const fit = (t, max, size, weight) => { let s = size; x.font = F(weight, s); while (x.measureText(t).width > max && s > 18) { s -= 1; x.font = F(weight, s); } return s; };
  const ht = head.replace(/^🎵\s*/, '');
  x.fillStyle = '#fff'; fit(ht, W - 230, 38, 900); x.fillText(ht, 200, 112);
  if (sub) { x.fillStyle = '#d9d4ff'; fit(sub, W - 230, 28, 600); x.fillText(sub, 200, 158); }
  if (!list.length) return cv;
  // 곡 목록(흰 바탕): 번호 동그라미 · 제목(길면 글자를 줄여서 전부) · 키
  x.fillStyle = '#ffffff'; x.fillRect(0, HEAD, W, cv.height - HEAD);
  list.forEach((s, i) => {
    const y = HEAD + PAD + i * ROW + ROW / 2;
    if (i) { x.strokeStyle = '#eeedf6'; x.lineWidth = 2; x.beginPath(); x.moveTo(PAD, y - ROW / 2); x.lineTo(W - PAD, y - ROW / 2); x.stroke(); }
    const nt = String(s.n), nw = nt.length > 1 ? 50 : 42;
    x.fillStyle = s.mix ? '#8b7be0' : '#5b4bc4'; x.beginPath(); x.roundRect ? x.roundRect(PAD + (s.mix ? 10 : 0), y - 21, nw, 42, 21) : x.arc(PAD + 22, y, 21, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fff'; x.font = F(800, nt.length > 1 ? 19 : 22); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(nt, PAD + (s.mix ? 10 : 0) + nw / 2, y + 1);
    // 키 배지(오른쪽)
    x.font = F(800, 26); const kw = s.k ? Math.max(54, x.measureText(s.k).width + 26) : 0;
    if (s.k) { x.fillStyle = '#ece9ff'; const bx = W - PAD - kw; x.beginPath(); x.roundRect ? x.roundRect(bx, y - 20, kw, 40, 10) : x.rect(bx, y - 20, kw, 40); x.fill(); x.fillStyle = '#3b3790'; x.fillText(s.k, bx + kw / 2, y + 1); }
    x.textAlign = 'left'; x.fillStyle = '#1d1b2e';
    const tx = PAD + (s.mix ? 10 : 0) + nw + 14;
    fit(s.t, W - tx - PAD - kw - 16, 30, 800); x.fillText(s.t, tx, y + 1);
    x.textBaseline = 'alphabetic';
  });
  return cv;
}

/* ---------- 공유 링크 ---------- */
export async function shareDialog(c, { kind = 'conti', annoId = '' } = {}) {
  const isSong = kind === 'song';
  if (!cfg.connected) return toast('설정에서 구글 시트를 연결해야 공유 링크를 만들 수 있어요', 'error');
  const body = h(`<div class="share-box">
    <p class="confirm-msg"><b>${esc(c.title || (isSong ? '악보' : '콘티'))}</b><br>링크를 받은 사람은 <b>앱 설치나 비밀번호 없이</b> ${isSong ? '이 곡의 악보와 주석(필기·메모), 송폼, 레퍼런스 영상' : '이 콘티의 순서·악보·주석·레퍼런스 영상'}을 볼 수 있어요. 예배용 전자악보·실시간 따라가기·실시간 메모·다운받기도 돼요. (악보와 주석은 고칠 수 없어요)</p>
    ${isSong ? `<div class="ss-mode" role="radiogroup" aria-label="공유 방식">
      <button class="ld-opt" data-mode="view"><span class="ld-ic">📖</span><b>악보만 공유</b><small>받은 사람이 악보·곡 정보를 각자 봐요</small></button>
      <button class="ld-opt" data-mode="lead"><span class="ld-ic">🎤</span><b>인도자로 함께 보기</b><small>보낸 뒤 내 화면이 열리고, 내가 넘기면<br>「함께 보기」 누른 사람 화면도 넘어가요</small></button>
    </div>
    <button class="btn primary lead-go" hidden><i data-lucide="radio"></i>함께 보기 시작 (인도자 화면 열기)</button>` : ''}
    <div class="share-link"><span class="spinner"></span> 링크를 만드는 중…</div>
    <div class="btn-row share-btns" hidden>
      <button class="btn primary" data-s="copy"><i data-lucide="copy"></i>링크 복사</button>
      <button class="btn kakao-btn sm-k" data-s="kakao"><i data-lucide="message-circle"></i>카카오톡 공유</button>
      ${navigator.share ? '<button class="btn ghost" data-s="send"><i data-lucide="send"></i>다른 앱으로</button>' : ''}
      <a class="btn ghost" data-s="open" target="_blank" rel="noopener"><i data-lucide="external-link"></i>열어 보기</a>
    </div>
    <div class="kakao-box" hidden>
      <button class="btn kakao-btn" data-s="kakao"><i data-lucide="message-circle"></i>카카오톡으로 보내기 <small>${isSong ? '「악보·곡 정보」·「함께 보기」' : '「콘티·악보 보기」'} 버튼 카드</small></button>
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
  const dlg = modal({ title: isSong ? '악보 공유' : '콘티 공유 링크', body });
  icons();
  // 곡 공유 방식: 악보만 / 인도자로 함께 보기
  let mode = localStorage.getItem('songShareMode') || 'view';
  const paintMode = () => {
    body.querySelectorAll('[data-mode]').forEach(b => { b.classList.toggle('rec', b.dataset.mode === mode); b.setAttribute('aria-checked', b.dataset.mode === mode); });
    const g = $('.lead-go', body); if (g) g.hidden = mode !== 'lead';
  };
  const startLead = async () => { dlg.close && dlg.close(); const { presentSong } = await import('./library.js'); presentSong(c, { live: 'lead' }); };
  if (isSong) {
    paintMode();
    body.addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (!b) return; mode = b.dataset.mode; localStorage.setItem('songShareMode', mode); paintMode(); if (url) fillMsg(); });
    $('.lead-go', body).onclick = startLead;
  }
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
      const hasMix = (it.mix || []).length;
      lines.push(`${hasMix ? `${n + 1}-1` : n + 1}. ${title}${k ? ` (${k})` : ''}`);
      for (const [mi, m] of (it.mix || []).entries()) { const ms = await getSong(m.songId).catch(() => null); if (ms) lines.push(`   ${n + 1}-${mi + 2}. ${ms.title}${m.part ? ' · ' + m.part : ''} (${keyName(m.key || ms.key, ms.mode)})`); }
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

🎹 「예배용 전자악보로 보기」를 누르면 악보만 크게 보여요 (오른쪽·왼쪽 터치로 넘기기)${mode === 'lead' ? `

👥 함께 보기 (인도자가 넘기는 화면을 같이 봐요)
${url}&live=1` : ''}` : `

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
  $('.kakao-hint', body).innerHTML = kkey ? (isSong ? '받는 사람은 카드의 <b>「악보·곡 정보」</b>나 <b>「함께 보기」</b> 버튼만 누르면 바로 열려요.' : '받는 사람은 카드의 <b>「콘티·악보 보기」</b>나 <b>「실시간 따라가기」</b> 버튼만 누르면 바로 열려요.') : '카카오 키를 한 번 넣으면 링크 대신 <b>「콘티·악보 보기」 버튼 카드</b>로 보낼 수 있어요 (설정 → 공유 · 카카오톡).';
  async function sendKakao() {
    if (!kkey) { toast('설정 → 「공유 · 카카오톡」에서 카카오 JavaScript 키를 먼저 넣어 주세요', 'error'); return; }
    try {
      if (!window.Kakao) await loadScript('https://t1.kakaocdn.net/kakao_js_sdk/2.8.2/kakao.min.js');
      if (!window.Kakao.isInitialized()) window.Kakao.init(kkey);
      const head = isSong ? `🎵 ${c.title || '악보'}` : `🎵 ${c.date ? fmtDate(c.date) + ' ' : ''}${c.service || ''} 찬양 콘티`.replace(/\s+/g, ' ').trim();
      const sub = isSong ? '' : [c.title ? `「${c.title}」` : '', c.leader ? `Worship Leader ${c.leader}` : ''].filter(Boolean).join(' · ');
      // 카드 그림: 셀라 머리 + 오늘 곡 전체(번호·제목·키, 잘리지 않게)를 그려서 카카오 이미지 서버에 올림
      const list = [];
      if (!isSong) for (const [n, it] of (c.items || []).entries()) {
        const sg = await getSong(it.songId).catch(() => null);
        const t = (sg && sg.title) || it.title || '';
        if (t) list.push({ n: (it.mix || []).length ? `${n + 1}-1` : n + 1, t, k: sg ? keyName(it.key || sg.key, sg.mode) : (it.key || '') });
        for (const [mi, m] of (it.mix || []).entries()) { const ms = await getSong(m.songId).catch(() => null); if (ms) list.push({ n: `${n + 1}-${mi + 2}`, t: ms.title + (m.part ? ' · ' + m.part : ''), k: keyName(m.key || ms.key, ms.mode), mix: true }); }
      }
      toast('카카오톡 카드를 만드는 중…');
      let imageUrl = new URL('icons/kakao-banner.png', appBase).href, imageWidth = 800, imageHeight = 400;
      try {
        const cv = await cardImage(head, sub, list);
        const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
        const up = await window.Kakao.Share.uploadImage({ file: [new File([blob], 'sela-conti.png', { type: 'image/png' })] });
        imageUrl = up.infos.original.url; imageWidth = cv.width; imageHeight = cv.height;
      } catch (e) { console.warn('카드 그림 올리기 실패', e); }
      const L = u => ({ webUrl: u, mobileWebUrl: u });
      const liveUrl = url + '&live=1';
      window.Kakao.Share.sendDefault({
        objectType: 'feed',
        // 그림을 누르면 셀라콘티 앱이 열림
        // 날짜·제목·인도자는 그림 위쪽에 이미 있으니 글은 빼고 그림 + 버튼만 (그림을 못 올렸을 때만 글을 붙임)
        content: imageUrl.includes('kakao-banner') ? { title: head.slice(0, 100), description: [sub, order].filter(Boolean).join('\n').slice(0, 300) || '셀라찬양단', imageUrl, imageWidth, imageHeight, link: L(appBase) } : { imageUrl, imageWidth, imageHeight, link: L(appBase) },
        buttons: isSong ? [{ title: '악보·곡 정보', link: L(url) }, { title: '함께 보기', link: L(liveUrl) }] : [{ title: '콘티·악보 보기', link: L(url) }, { title: '실시간 따라가기', link: L(liveUrl) }]
      });
      if (isSong && mode === 'lead') setTimeout(startLead, 400);   // 보낸 뒤 바로 인도자 화면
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

