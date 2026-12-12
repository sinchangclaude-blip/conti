// 실시간 예배: 인도자가 넘기는 곡·쪽 위치를 서버(앱스 스크립트 캐시)에 올리고, 다른 기기는 1초 남짓마다 받아서 따라감
// call(action, payload) → 서버 응답(JSON). 앱에서는 api(), 공유 페이지에서는 share.js 의 call() 을 넘겨 줌

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const needsServerUpdate = e => /알 수 없는 요청|팀 비밀번호|liveGet|liveSet/.test(String(e && e.message || e));

// 실시간 메모 보내기(인도자·단원 누구나): 잠깐 모았다가 한 번에
export function memoSender({ call, contiId, me, onFail = () => {} }) {
  let t = null, last = null, busy = false, again = false;
  const flush = async () => {
    if (busy) { again = true; return; }
    busy = true;
    try { await call('liveMemo', { c: contiId, v: me, memo: last || '' }); } catch (e) { onFail(e); }
    busy = false;
    if (again) { again = false; flush(); }
  };
  return { send(text) { last = text; clearTimeout(t); t = setTimeout(flush, 250); }, clear() { last = ''; flush(); } };
}

export function startLeader({ call, contiId, name = '인도자', onStatus = () => {}, onMemos = () => {} }) {
  const sess = rid();
  let cur = null, sendT = null, beat = null, stopped = false, busy = false, again = false;
  const send = async () => {
    if (stopped || !cur) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      const r = await call('liveSet', { c: contiId, pos: { ...cur, lead: name, sess } });
      onStatus({ ok: true, viewers: r.viewers || 0, memoOff: !!(cur.memo && r.live && !('memo' in r.live)) });
    } catch (e) { onStatus({ ok: false, error: e.message, needUpdate: needsServerUpdate(e) }); }
    busy = false;
    if (again) { again = false; send(); }
  };
  beat = setInterval(send, 6000);                    // 6초마다 다시 알려 줌(새로 들어온 사람·따라보는 사람 수)
  // 단원들의 실시간 메모 받기
  let mv = '';
  (async function memoLoop() {
    while (!stopped) {
      try { const r = await call('liveGet', { c: contiId, mv }); if (r.memos) { mv = r.mver || ''; onMemos(r.memos); } } catch {}
      await new Promise(r => setTimeout(r, document.hidden ? 5000 : 1500));
    }
  })();
  return {
    me: 'L' + sess,
    update(pos) { cur = pos; clearTimeout(sendT); sendT = setTimeout(send, 60); },
    async stop() {
      stopped = true; clearInterval(beat); clearTimeout(sendT);
      try { await call('liveSet', { c: contiId, pos: { ...(cur || {}), lead: name, sess, end: true } }); } catch {}
    }
  };
}

export function startFollower({ call, contiId, onLive = () => {}, onStatus = () => {}, onMemos = () => {} }) {
  let vid = sessionStorage.getItem('liveVid');
  if (!vid) { vid = rid(); sessionStorage.setItem('liveVid', vid); }
  let stopped = false, fails = 0, lastTs = 0, mv = '';
  (async function loop() {
    while (!stopped) {
      try {
        const r = await call('liveGet', { c: contiId, v: vid, mv });
        fails = 0;
        if (r.memos) { mv = r.mver || ''; onMemos(r.memos); }
        onStatus({ ok: true, viewers: r.viewers || 0 });
        const l = r.live;
        if (!l || l.ts !== lastTs) { lastTs = l ? l.ts : 0; onLive(l, r); }
      } catch (e) {
        fails++;
        onStatus({ ok: false, error: e.message, needUpdate: needsServerUpdate(e) });
        if (needsServerUpdate(e)) { stopped = true; break; }
      }
      const wait = document.hidden ? 4000 : Math.min(8000, 1100 + fails * 1500);
      await new Promise(r => setTimeout(r, wait));
    }
  })();
  return { me: vid, stop() { stopped = true; } };
}

// 최근(10분 안) 진행 중인 실시간인지
export const liveActive = (l, now = Date.now()) => !!(l && !l.end && now - (l.ts || 0) < 10 * 60 * 1000);
