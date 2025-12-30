/* =========================================================
   bgm.js
   - 전역 단일 BGM 플레이어(겹침 방지)
   - 화면(screen) 기반 자동 재생
   - 난이도(play) 진입 시 난이도별 BGM 전환
   - 루프 ON, 자연스러운 페이드 IN/OUT
   - 브라우저 자동재생 제한 대응(첫 입력 후 재생)
   ========================================================= */

(function () {
  const FADE_MS = 600; // ✅ 페이드 시간(자연스럽게). 400~900 정도 취향

  const Tracks = {
    Opening: "BGM/Opening.mp3",
    Chapter: "BGM/Chapter.mp3",
    easy: "BGM/easy.mp3",
    medium: "BGM/medium.mp3",
    "medium to hard": "BGM/medium to hard.mp3",
    hard: "BGM/hard.mp3",
  };

  // ---- 내부 상태 ----
  const state = {
    audio: null,
    currentKey: null,
    targetVol: 0.9,
    unlocked: false,
    pendingKey: null,
    fading: false,
  };

  function ensureAudio() {
    if (state.audio) return state.audio;
    const a = new Audio();
    a.loop = true;          // ✅ 반복
    a.volume = 0;           // 페이드로 올릴 것
    a.preload = "auto";
    state.audio = a;
    return a;
  }

  function encodePath(path) {
    // 공백 있는 파일명 대응: "medium to hard.mp3"
    return encodeURI(path);
  }

  function playRaw(path) {
    const a = ensureAudio();
    a.src = encodePath(path);
    a.loop = true;
    // play()는 자동재생 제한으로 실패할 수 있음 -> catch 처리
    return a.play();
  }

  function fadeTo(toVol, ms) {
    const a = ensureAudio();
    const from = a.volume;
    const start = performance.now();
    state.fading = true;

    return new Promise((resolve) => {
      function tick(now) {
        const t = Math.min((now - start) / ms, 1);
        a.volume = from + (toVol - from) * t;
        if (t < 1) requestAnimationFrame(tick);
        else {
          state.fading = false;
          resolve();
        }
      }
      requestAnimationFrame(tick);
    });
  }

  async function switchTo(key) {
    if (!key) return;
    if (state.currentKey === key) return; // 같은 곡이면 유지

    // 아직 언락(사용자 입력) 전이면, 곡만 예약
    if (!state.unlocked) {
      state.pendingKey = key;
      return;
    }

    const path = Tracks[key];
    if (!path) return;

    const a = ensureAudio();

    // 기존 곡이 있으면 페이드아웃
    if (!a.paused && a.src) {
      await fadeTo(0, FADE_MS);
    }

    state.currentKey = key;

    try {
      await playRaw(path);
    } catch (e) {
      // 자동재생 막힘 -> 다시 pending으로
      state.pendingKey = key;
      state.currentKey = null;
      return;
    }

    await fadeTo(state.targetVol, FADE_MS);
  }

  function stop() {
    const a = ensureAudio();
    a.pause();
    a.currentTime = 0;
    a.volume = 0;
    state.currentKey = null;
  }

  function unlockOnce() {
    if (state.unlocked) return;
    state.unlocked = true;

    // pending이 있으면 바로 재생
    if (state.pendingKey) {
      const k = state.pendingKey;
      state.pendingKey = null;
      switchTo(k);
    } else if (!state.currentKey) {
      // 기본: 인트로면 Opening 재생하도록
      // (showScreen 훅이 있다면 거기서 pending이 잡힘)
    }
  }

  // ✅ 첫 사용자 입력으로 오디오 언락
  window.addEventListener("pointerdown", unlockOnce, { once: true });
  window.addEventListener("keydown", unlockOnce, { once: true });

  // ---- 화면(screen) → BGM 매핑 ----
  function bgmKeyForScreen(screenId) {
    if (screenId === "screen-intro") return "Opening";
    if (screenId === "screen-chapter") return "Chapter";
    if (screenId === "screen-stage") return "Chapter";
    // screen-play는 startPlay에서 난이도별로 강제할 거라 여기선 패스
    return null;
  }

  // showScreen을 “수정 없이” 후킹해서 자동 BGM 전환
  function hookShowScreen() {
    if (typeof window.showScreen !== "function") return false;
    if (window.showScreen.__bgmHooked) return true;

    const original = window.showScreen;
    window.showScreen = function (screenId) {
      original(screenId);

      const key = bgmKeyForScreen(screenId);
      if (key) switchTo(key);
    };

    window.showScreen.__bgmHooked = true;
    return true;
  }

  // showScreen이 로드된 뒤에 훅 걸기(파일 로딩 순서 상관없이 안전)
  const hookTimer = setInterval(() => {
    if (hookShowScreen()) clearInterval(hookTimer);
  }, 50);

  // ---- 외부 공개 API ----
  window.BGM = {
    play: (key) => switchTo(key),
    stop,
    // ✅ play 화면 들어갈 때 난이도별로 호출할 함수
    playDifficulty: (chapterId) => switchTo(chapterId),
    setVolume: (v) => {
      state.targetVol = Math.max(0, Math.min(1, v));
      const a = ensureAudio();
      a.volume = state.targetVol;
    },
  };
})();
