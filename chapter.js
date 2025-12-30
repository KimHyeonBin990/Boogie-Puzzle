// chapter.js (FINAL - FIX NaN + PATH FIX)
// - Chapter 카드 클릭 -> Stage 화면으로 이동 + 스테이지 카드(사진) 렌더링
// - Overlay: 거북이(마우스 추적) + 버블(bubble_1.png) 랜덤 생성/상승/소멸 루프
// - showScreen 전환 시: chapter/stage에서만 overlay 보이기
// - ✅ FIX: play.js가 필요로 하는 CHAPTERS(size/timeSec/reward) 복구 -> NaN/퍼즐 미생성 해결

// =========================
// 챕터 설정 (play.js가 쓰는 값 포함!)
// =========================
const CHAPTERS = {
  easy: {
    label: "하",
    title: "하 구간",
    size: 5,          // ✅ 퍼즐 N×N
    timeSec: 150,     // ✅ 제한시간(초)
    reward: 2000,     // ✅ 보상
    stageCount: 17
  },
  medium: {
    label: "중",
    title: "중 구간",
    size: 6,
    timeSec: 420,
    reward: 4000,
    stageCount: 23
  },
  "medium to hard": {
    label: "중상",
    title: "중상 구간",
    size: 7,
    timeSec: 420,
    reward: 8000,
    stageCount: 13,
    originalRotate: true
  },
  hard: {
    label: "상",
    title: "상 구간",
    size: 9,
    timeSec: 1200,
    reward: 50000,
    stageCount: 7
  }
};

let SelectedChapterId = null;

// =========================
// ✅ 썸네일 경로 규칙 (너 폴더 구조에 맞춤)
// photos/easy/easy (1).jpg
// photos/medium/medium (1).jpg
// photos/medium to hard/medium to hard (1).jpg
// photos/hard/hard (1).jpg
// =========================
function getStageThumbUrl(chapterId, i) {
  const folder = encodeURI(chapterId);
  const file = encodeURI(`${chapterId} (${i}).jpg`);
  return `thumbs/${folder}/${file}`; // ✅ 썸네일 전용
}


// =========================
// 진행 저장/로드 유틸 (GameStore 있으면 사용)
// =========================
function ensureProgress(chapterId) {
  if (typeof GameStore !== "object") return;

  if (!GameStore.progress) GameStore.progress = {};
  if (!GameStore.progress[chapterId]) {
    GameStore.progress[chapterId] = { unlockedMax: 1, cleared: [] };
    if (typeof saveGame === "function") saveGame(GameStore);
  }
}

function getProgress(chapterId) {
  if (typeof GameStore !== "object") {
    return { unlockedMax: 1, cleared: [] };
  }
  ensureProgress(chapterId);
  return GameStore.progress[chapterId];
}

function renderWalletTo(elId) {
  const el = document.getElementById(elId);
  if (!el) return;

  const v =
    (typeof GameStore === "object" && GameStore.wallet)
      ? (GameStore.wallet.talents || 0)
      : 0;

  el.textContent = (typeof formatNumber === "function") ? formatNumber(v) : String(v);
}

// =========================
// Overlay 상태
// =========================
const Overlay = {
  root: null,
  bubbleLayer: null,
  turtle: null,
  enabled: false,

  // turtle
  x: 200,
  y: 300,
  tx: 200,
  ty: 300,
  vx: 0,
  vy: 0,
  facing: 1 // 1: 오른쪽, -1: 왼쪽
};

// =========================
// showScreen 훅
// =========================
(function hookShowScreen() {
  if (!window.showScreen) return;
  const _show = window.showScreen;

  window.showScreen = (id) => {
    _show(id);

    setOverlayVisible(id === "screen-chapter" || id === "screen-stage");

    // 화면 바뀔 때 달란트 갱신
    if (id === "screen-chapter") renderWalletTo("talent-text");
    if (id === "screen-stage") renderWalletTo("talent-text-stage");
  };
})();

// =========================
// Overlay 생성
// =========================
function ensureOverlay() {
  if (Overlay.root) return;

  injectOverlayCSS(); // bubbleUp 키프레임 강제 주입

  const root = document.createElement("div");
  root.id = "ocean-overlay";
  root.style.cssText = `
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 50;
    display:none;
  `;
  document.body.appendChild(root);

  const bubbles = document.createElement("div");
  bubbles.id = "bubble-layer";
  bubbles.style.cssText = `
    position:absolute;
    inset:0;
    overflow:hidden;
  `;
  root.appendChild(bubbles);

  const turtle = document.createElement("img");
  turtle.src = "turtle_idle.png";
  turtle.id = "mascot-turtle";
  turtle.style.cssText = `
    position:absolute;
    width:72px;
    transform:translate(-50%,-50%);
    will-change: transform;
    filter: drop-shadow(0 10px 18px rgba(0,0,0,0.25));
  `;
  root.appendChild(turtle);

  Overlay.root = root;
  Overlay.bubbleLayer = bubbles;
  Overlay.turtle = turtle;

  // mouse -> 목표점
  window.addEventListener("mousemove", (e) => {
    Overlay.tx = e.clientX;
    Overlay.ty = e.clientY;
  });

  startBubbleLoop();
  startTurtleLoop();
}

// =========================
// Overlay 표시
// =========================
function setOverlayVisible(on) {
  ensureOverlay();
  Overlay.enabled = on;
  Overlay.root.style.display = on ? "block" : "none";
}

// =========================
// 🫧 버블: 랜덤 생성 -> 위로 상승 -> 자연 소멸 -> 반복
// =========================
function startBubbleLoop() {
  const SRC = "bubble_1.png";
  const MAX = 26;

  function spawn() {
    if (!Overlay.enabled) return;
    if (!Overlay.bubbleLayer) return;
    if (Overlay.bubbleLayer.children.length >= MAX) return;

    const b = document.createElement("img");
    b.src = SRC;
    b.className = "bubble";

    const size = 14 + Math.random() * 34; // 14~48px
    const x = Math.random() * window.innerWidth;
    const drift = (Math.random() * 2 - 1) * (20 + Math.random() * 60); // -80~+80px
    const rise = window.innerHeight * (0.55 + Math.random() * 0.55);
    const dur = 6 + Math.random() * 6;

    b.style.cssText = `
      position:absolute;
      width:${size}px;
      left:${x}px;
      bottom:${-30 - Math.random() * 60}px;
      opacity:0;
      --rise:${rise}px;
      --drift:${drift}px;
      animation: bubbleUp ${dur}s linear forwards;
      will-change: transform, opacity;
      pointer-events:none;
    `;

    Overlay.bubbleLayer.appendChild(b);

    const kill = () => b.remove();
    b.addEventListener("animationend", kill, { once: true });
    setTimeout(kill, (dur + 0.3) * 1000);
  }

  setInterval(spawn, 180);
}

// =========================
// 🐢 거북이 이동 + 방향(좌/우 반전)
// =========================
function startTurtleLoop() {
  function tick() {
    requestAnimationFrame(tick);
    if (!Overlay.enabled || !Overlay.turtle) return;

    const dx = Overlay.tx - Overlay.x;
    const dy = Overlay.ty - Overlay.y;

    Overlay.vx += dx * 0.0014;
    Overlay.vy += dy * 0.0014;
    Overlay.vx *= 0.90;
    Overlay.vy *= 0.90;

    Overlay.x += Overlay.vx;
    Overlay.y += Overlay.vy;

    // ✅ 방향: dx가 +면 오른쪽, -면 왼쪽
    if (dx > -2) Overlay.facing = -1;
    else if (dx < 2) Overlay.facing = 1;

    const pad = 40;
    Overlay.x = Math.max(pad, Math.min(window.innerWidth - pad, Overlay.x));
    Overlay.y = Math.max(pad, Math.min(window.innerHeight - pad, Overlay.y));

    const tilt = Math.max(-10, Math.min(10, Overlay.vy * 0.8));

    Overlay.turtle.style.transform =
      `translate(${Overlay.x}px, ${Overlay.y}px) translate(-50%,-50%) ` +
      `scaleX(${Overlay.facing}) rotate(${tilt}deg)`;
  }
  tick();
}

// =========================
// Stage 화면 렌더링(사진 카드 + 잠금/클리어)
// =========================
function renderStageGrid(chapterId) {
  const cfg = CHAPTERS[chapterId];
  if (!cfg) return;

  // ✅ stage 배경을 챕터별로 바꾸고 싶으면 body dataset 사용
  document.body.dataset.stageChapter = chapterId;

  const titleEl = document.getElementById("stage-title");
  const subEl = document.getElementById("stage-sub");
  if (titleEl) titleEl.textContent = cfg.title;
  if (subEl) subEl.textContent = "스테이지를 선택해줘! (완료한 스테이지는 잠금)";

  renderWalletTo("talent-text-stage");

  const grid = document.getElementById("stage-grid");
  if (!grid) {
    console.warn("[renderStageGrid] #stage-grid not found.");
    return;
  }

  const prog = getProgress(chapterId);
  const clearedSet = new Set(prog.cleared);

  grid.innerHTML = "";

  for (let i = 1; i <= cfg.stageCount; i++) {
    const btn = document.createElement("button");
    btn.className = "stage-tile";

    const isCleared = clearedSet.has(i);
    const isUnlocked = true; // ✅ 전부 플레이 가능


    if (isCleared) btn.classList.add("is-cleared");
    if (isUnlocked && !isCleared) btn.classList.add("is-current");

    const thumbUrl = getStageThumbUrl(chapterId, i);

    btn.innerHTML = `
  <img class="thumb" src="${thumbUrl}" loading="lazy" decoding="async" />
  <div class="shade"></div>
  <div class="no">STAGE ${i}</div>
  <div class="state">${isCleared ? "CLEARED" : "PLAY"}</div>
`;


    btn.addEventListener("click", () => {
      if (isCleared) return;

      // ✅ play.js가 cfg(size/time/reward)를 읽어가야 정상 동작
      if (typeof startPlay === "function") {
        startPlay(chapterId, i);
      } else {
        console.warn("[stage] startPlay is not defined.");
      }
    });

    grid.appendChild(btn);
  }
}

// =========================
// Stage 이동
// =========================
function goStageScreen(chapterId) {
  SelectedChapterId = chapterId;
  renderStageGrid(chapterId);
  showScreen("screen-stage");
}

// =========================
// CSS 주입: bubbleUp keyframes (버블 상승 보장)
// =========================
function injectOverlayCSS() {
  if (document.getElementById("overlay-inline-style")) return;

  const style = document.createElement("style");
  style.id = "overlay-inline-style";
  style.textContent = `
    @keyframes bubbleUp{
      0%   { transform: translate(0, 0) scale(0.95); opacity: 0; }
      10%  { opacity: 0.35; }
      60%  { opacity: 0.28; }
      100% { transform: translate(var(--drift), calc(var(--rise) * -1)) scale(1.05); opacity: 0; }
    }
  `;
  document.head.appendChild(style);
}

// =========================
// 바인딩
// =========================
window.addEventListener("DOMContentLoaded", () => {
  ensureOverlay();

  document.querySelectorAll(".chapter-card").forEach((btn) => {
    btn.addEventListener("click", () => goStageScreen(btn.dataset.chapter));
  });

  const back = document.getElementById("stage-back");
  if (back) {
    back.addEventListener("click", () => {
      showScreen("screen-chapter");
    });
  }

  const active = document.querySelector(".screen.active");
  if (active && active.id) {
    setOverlayVisible(active.id === "screen-chapter" || active.id === "screen-stage");
  }
});
