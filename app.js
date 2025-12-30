function showScreen(id) {
  // 1) 대상 화면이 존재하는지 먼저 확인 (없으면 크래시 방지)
  const target = document.getElementById(id);
  if (!target) {
    console.warn(`[showScreen] 화면 id="${id}" 를 찾지 못했어. HTML의 section id 확인해줘.`);
    return;
  }

  // 2) 화면 전환
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  target.classList.add('active');

  // 3) 오버레이(거북이/버블) 화면별 표시/숨김 처리
  //    (chapter.js가 제공하는 함수가 있으면 항상 호출)
  if (typeof window.setOverlayByScreen === 'function') {
    window.setOverlayByScreen(id);
  }

  // 4) 화면 바뀔 때마다 달란트 텍스트 갱신 (UI 싱크)
  if (typeof renderWalletTo === 'function') {
    if (id === 'screen-chapter') renderWalletTo('talent-text');
    if (id === 'screen-stage') renderWalletTo('talent-text-stage');

    if (id === 'screen-play') {
      const el = document.getElementById('talent-text-play');
      if (el) el.textContent = formatNumber(GameStore.wallet.talents || 0);
    }
  }
}
