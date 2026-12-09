// 공유 링크 만들기 대화상자 (콘티·곡 공용)
import { $, h, esc, icons, toast, modal, confirmDialog, fmtDate } from './util.js';
import { makeShareLink, cfg } from './store.js';

/* ---------- 공유 링크 ---------- */
export async function shareDialog(c, { kind = 'conti', annoId = '' } = {}) {
  const isSong = kind === 'song';
  if (!cfg.connected) return toast('설정에서 구글 시트를 연결해야 공유 링크를 만들 수 있어요', 'error');
  const body = h(`<div class="share-box">
    <p class="confirm-msg"><b>${esc(c.title || (isSong ? '악보' : '콘티'))}</b><br>링크를 받은 사람은 <b>앱 설치나 비밀번호 없이</b> ${isSong ? '이 곡의 악보와 주석(필기·메모), 송폼, 레퍼런스 영상' : '이 콘티의 순서·악보·주석·레퍼런스 영상'}을 볼 수 있어요. (보기만 가능, 수정은 안 돼요)</p>
    <div class="share-link"><span class="spinner"></span> 링크를 만드는 중…</div>
    <div class="btn-row share-btns" hidden>
      <button class="btn primary" data-s="copy"><i data-lucide="copy"></i>링크 복사</button>
      ${navigator.share ? '<button class="btn ghost" data-s="send"><i data-lucide="send"></i>카톡 등으로 보내기</button>' : ''}
      <a class="btn ghost" data-s="open" target="_blank" rel="noopener"><i data-lucide="external-link"></i>열어 보기</a>
    </div>
    <div class="share-msg" hidden>
      <div class="sm-head"><b>단톡방에 보낼 메시지</b><label class="sm-opt"><input type="checkbox" class="sm-guide" checked> 단원용 앱 설치·연결 안내 넣기</label></div>
      <textarea class="input sm-text" rows="12"></textarea>
      <div class="btn-row">
        <button class="btn primary" data-s="copymsg"><i data-lucide="clipboard-copy"></i>메시지 복사</button>
        ${navigator.share ? '<button class="btn ghost" data-s="sendmsg"><i data-lucide="send"></i>메시지 보내기(카톡 등)</button>' : ''}
      </div>
    </div>
    <p class="muted small" style="margin-top:14px">링크가 퍼져서 곤란하면 <button class="btn text sm" data-s="renew">새 링크 만들기</button>를 누르세요. 예전 링크는 더 이상 열리지 않아요.</p>
  </div>`);
  modal({ title: isSong ? '악보 공유 링크' : '콘티 공유 링크', body });
  icons();
  let url = '';
  const dep = (cfg.url.match(/\/macros\/s\/([^/]+)\/exec/) || [])[1] || '';
  const appBase = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
  const setupLink = dep ? `${appBase}#setup=${dep}` : appBase;
  const fillMsg = () => {
    const head = isSong
      ? `[셀라찬양단] 🎵 악보 · ${c.title || ''}`
      : `[셀라찬양단] 🎵 ${c.date ? fmtDate(c.date) + ' ' : ''}${c.service || ''} 찬양 콘티`.replace(/\s+/g, ' ').trim() + (c.title ? `\n「${c.title}」` : '') + (c.leader ? `\n인도: ${c.leader}` : '');
    let t = `${head}

📖 ${isSong ? '악보' : '콘티·악보'} 보기 (앱 설치·로그인 없이 바로)
${url}

🎹 예배 때 전자악보로 보기
링크를 열고 「예배용 전자악보로 보기」를 누르세요.
· 화면 오른쪽 터치 = 다음 쪽, 왼쪽 = 이전 쪽
· 가운데 터치 = 곡 목록·주석 켜기/끄기
· 블루투스 페이지 넘김 페달도 돼요
· 예배 중에는 화면이 꺼지지 않아요`;
    if ($('.sm-guide', body).checked) t += `

📲 찬양단원 앱 설치·데이터 연결 (처음 한 번만)
① 아래 링크를 열면 앱이 열려요 (데이터 주소는 자동으로 들어가 있어요)
${setupLink}
② 앱 설치: 안드로이드는 크롬 메뉴 ⋮ → 「앱 설치」, 아이폰은 사파리 공유 버튼 → 「홈 화면에 추가」
③ 앱을 열면 뜨는 「셀라찬양단 자료 연결」 창에 인도자에게 따로 받은 팀 비밀번호만 넣고 「연결하기」를 누르면 끝!
※ 팀 비밀번호는 단톡방에 올리지 말고 개인적으로 받아 주세요.`;
    $('.sm-text', body).value = t;
  };
  body.addEventListener('change', e => { if (e.target.closest('.sm-guide')) fillMsg(); });
  const load = async renew => {
    $('.share-link', body).innerHTML = '<span class="spinner"></span> 링크를 만드는 중…';
    try {
      url = await makeShareLink(c, renew, kind, annoId);
      $('.share-link', body).innerHTML = `<input class="input" readonly value="${esc(url)}">`;
      $('.share-btns', body).hidden = false;
      $('[data-s=open]', body).href = url;
      $('.share-msg', body).hidden = false;
      fillMsg();
      if (renew) toast('새 링크를 만들었어요. 예전 링크는 막혔어요', 'ok');
    } catch (e) { $('.share-link', body).innerHTML = `<div class="warn">${esc(e.message)}</div>`; }
  };
  body.addEventListener('click', async e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    if (b.dataset.s === 'copy') {
      try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요. 단톡방에 붙여넣으세요', 'ok'); }
      catch { const i = $('.share-link input', body); i.select(); toast('링크가 선택됐어요. 복사하세요'); }
    } else if (b.dataset.s === 'copymsg') {
      const t = $('.sm-text', body).value;
      try { await navigator.clipboard.writeText(t); toast('메시지를 복사했어요. 단톡방에 붙여넣으세요', 'ok'); }
      catch { $('.sm-text', body).select(); toast('메시지가 선택됐어요. 복사하세요'); }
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

