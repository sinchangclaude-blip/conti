// 실시간 예배 시작 창: 인도자로 시작 / 인도자 화면 따라가기
import { $, h, esc, toast, modal } from './util.js';
import { cfg, api } from './store.js';
import { liveActive } from './live.js';

export async function liveDialog(conti, view, { song = false } = {}) {
  if (!cfg.connected) return toast(song ? '함께 보기는 팀 비밀번호로 연결된 기기에서 쓸 수 있어요. 앱이 없는 분은 공유 링크의 「함께 보기」를 눌러 주세요' : '설정에서 팀 자료(구글 시트)를 연결해야 실시간 예배를 쓸 수 있어요', 'error');
  const body = h(`<div class="live-dlg">
    <p class="muted"><b>${esc(conti.title || '찬양 콘티')}</b> — 인도자가 넘기는 악보 화면을 찬양단 모두가 <b>동시에</b> 따라 봐요. (넘긴 뒤 1~2초 안에 따라와요)</p>
    <div class="ld-state muted small"><span class="spinner"></span> 지금 진행 중인지 확인하는 중…</div>
    <div class="ld-opts">
      <button class="ld-opt lead" data-m="lead"><span class="ld-ic">🎤</span><b>${song ? '인도자' : '인도자로 시작'}</b><small>내가 넘기는 화면이 모두에게 보여요<br>(페달·터치로 평소처럼 넘기면 돼요)</small></button>
      <button class="ld-opt follow" data-m="follow"><span class="ld-ic">👀</span><b>${song ? '회중 (따라 보기)' : '인도자 화면 따라가기'}</b><small>인도자가 넘길 때 내 화면도 자동으로 넘어가요<br>(잠깐 직접 넘겨 봐도 버튼 하나로 다시 따라가요)</small></button>
    </div>
    <p class="muted small">공유 링크로 받은 사람(앱 없는 사람)도 링크 페이지의 <b>${song ? '「함께 보기」 탭' : '「실시간 따라가기」'}</b>로 함께 볼 수 있어요.${song ? ' 인도자는 팀 비밀번호로 연결된 기기에서만 시작할 수 있어요.' : ''}</p>
  </div>`);
  const m = modal({ title: song ? '👥 함께 보기' : '🔴 실시간 예배', body });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    m.close();
    view(conti, { live: b.dataset.m });
  });
  try {
    const r = await api('liveGet', { c: conti.id }, { timeout: 15000 });
    const st = $('.ld-state', body);
    if (liveActive(r.live, r.now)) { st.innerHTML = `🔴 지금 <b>${esc(r.live.lead || '인도자')}</b>님이 진행 중이에요 · 따라보는 사람 ${r.viewers}명`; $('.ld-opt.follow', body).classList.add('rec'); }
    else st.textContent = '아직 진행 중인 실시간이 없어요. 인도자가 먼저 시작하세요.';
  } catch (e) {
    const st = $('.ld-state', body);
    if (/알 수 없는 요청/.test(e.message)) { st.innerHTML = '<span class="warn">서버(앱스 스크립트) 코드를 새 버전으로 바꿔야 실시간 예배를 쓸 수 있어요. 설정 → 「처음 설치 방법」의 「코드 복사」로 새 코드를 붙여넣고 [배포 관리 → 수정 → 새 버전]으로 배포하세요.</span>'; $$opts(body); }
    else st.textContent = '확인하지 못했어요: ' + e.message;
  }
}
function $$opts(body) { body.querySelectorAll('.ld-opt').forEach(b => b.disabled = true); }
