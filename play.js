/* =========================================================
   play.js  (정리본 - 수정)
   - 퍼즐 플레이 화면
   - 타이머
   - 성공/실패 모달
   - 중: 원본 5초 블러 -> 퍼즐 5초 블러 반복
   - 중상: 원본 회전(slow)
   - 상: 원본 방향 토글 회전 + (블러 제거) + 방해 이미지 3개
   - ✅ 상: 마우스 커서 JW.png로 덮기(커서 숨김 + 이미지 추적)
   ========================================================= */

/* =========================
   전역 상태
========================= */
let CurrentStage = { chapterId: null, stage: null };
let Timer = { remain: 0, handle: null, running: false };
let SelectedTileIndex = null;

// ✅ HARD 전용: 커서 덮는 이미지(JW.png)
let CursorFX = { 
  el: null, 
  onMove: null,
  angle: 0   // ✅ 회전 각도
};



// 배경 FX 상태
let FX = { handle: null, canvas: null, ctx: null, w: 0, h: 0, t: 0, items: [], mode: null };


// 보드: 각 "칸(cellIndex)"에 어떤 "조각(correctIndex)"이 들어있는지
// 정답일 때는 Board[i].correctIndex === i
let Board = [];

// 효과 상태
let OriginalRotate = { handle: null, deg: 0, dir: 1 };
let ToggleInterval = null;

// ✅ blurHandle: medium에서는 interval, hard에서는 timeout(outer loop)로 사용
let PuzzleDebuff = { blurHandle: null, altMode: null };

let Distractors = { handle: null, items: [] };

/* =========================
   유틸 / 설정
========================= */
function getChapterCfg(chapterId) {
  // CHAPTERS는 chapter.js에 이미 존재(공유 사용)
  return CHAPTERS[chapterId];
}

function stageImagePath(chapterId, stageNumber) {
  return encodeURI(`photos/${chapterId}/${chapterId} (${stageNumber}).jpg`);
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/* =========================
   화면/표시
========================= */
function setPlayTheme(chapterId) {
  const bg = document.getElementById("play-bg");
  if (!bg) return;

  // 난이도별 배경 톤
  if (chapterId === "easy")
    bg.style.background =
      "radial-gradient(circle at 30% 20%, #ff6fb1 0%, #3b0d24 45%, #040008 100%)";
  else if (chapterId === "medium")
    bg.style.background =
      "radial-gradient(circle at 30% 20%, #00d5ff 0%, #071b2a 45%, #00060b 100%)";
  else if (chapterId === "medium to hard")
    bg.style.background =
      "radial-gradient(circle at 30% 20%, #7b6bff 0%, #121034 45%, #05000f 100%)";
  else if (chapterId === "hard")
    bg.style.background =
      "radial-gradient(circle at 30% 20%, #101010 0%, #050505 45%, #000 100%)";
}

function renderPlayWallet() {
  const el = document.getElementById("talent-text-play");
  if (!el) return;
  el.textContent = formatNumber(GameStore.wallet.talents || 0);
}

function renderReward(chapterId) {
  const cfg = getChapterCfg(chapterId);
  const el = document.getElementById("reward-text");
  if (!el) return;
  el.textContent = formatNumber(cfg.reward);
}

/* =========================
   모달
========================= */
function openModal(
  title,
  msg,
  primaryText,
  onPrimary,
  secondaryText = null,
  onSecondary = null
) {
  const modal = document.getElementById("modal");
  const t = document.getElementById("modal-title");
  const m = document.getElementById("modal-msg");
  const p = document.getElementById("modal-primary");
  const s = document.getElementById("modal-secondary");

  if (!modal || !t || !m || !p || !s) return;

  t.textContent = title;
  m.textContent = msg;

  p.textContent = primaryText;
  p.onclick = () => {
    closeModal();
    if (onPrimary) onPrimary();
  };

  if (secondaryText) {
    s.classList.remove("hidden");
    s.textContent = secondaryText;
    s.onclick = () => {
      closeModal();
      if (onSecondary) onSecondary();
    };
  } else {
    s.classList.add("hidden");
    s.onclick = null;
  }

  modal.classList.remove("hidden");
}

function closeModal() {
  const modal = document.getElementById("modal");
  if (!modal) return;
  modal.classList.add("hidden");
}

/* =========================
   타이머
========================= */
function startTimer(totalSec) {
  stopTimer();
  Timer.remain = totalSec;
  Timer.running = true;

  const timerEl = document.getElementById("timer-text");
  if (timerEl) timerEl.textContent = formatTime(Timer.remain);

  Timer.handle = setInterval(() => {
    if (!Timer.running) return;

    Timer.remain -= 1;
    if (timerEl) timerEl.textContent = formatTime(Math.max(Timer.remain, 0));

    if (Timer.remain <= 0) {
      stopTimer();
      onFailTimeout();
    }
  }, 1000);
}

function stopTimer() {
  Timer.running = false;
  if (Timer.handle) {
    clearInterval(Timer.handle);
    Timer.handle = null;
  }
}

/* =========================
   보드 생성/섞기/그리기
========================= */
function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildBoard(size) {
  const total = size * size;
  const pieces = [];
  for (let i = 0; i < total; i++) pieces.push(i);

  shuffleArray(pieces);

  // cellIndex i에 들어있는 조각이 pieces[i]
  Board = pieces.map((pieceCorrectIndex, cellIndex) => ({
    correctIndex: pieceCorrectIndex,
    cellIndex: cellIndex,
  }));
}

function drawBoard(size, imgPath) {
  const boardEl = document.getElementById("puzzle-board");
  if (!boardEl) return;

  boardEl.innerHTML = "";
  boardEl.style.gridTemplateColumns = `repeat(${size}, 1fr)`;

  // 잘라보이게: background-size를 size*100%
  const bgSize = `${size * 100}% ${size * 100}%`;

  Board.forEach((cell, idx) => {
    const tile = document.createElement("div");
    tile.className = "tile";
    tile.dataset.index = String(idx);

    const correct = cell.correctIndex;
    const row = Math.floor(correct / size);
    const col = correct % size;

    tile.style.backgroundImage = `url("${imgPath}")`;
    tile.style.backgroundSize = bgSize;

    // size-1이 0이 되는 경우 방지
    const denom = Math.max(size - 1, 1);
    tile.style.backgroundPosition = `${(col / denom) * 100}% ${(row / denom) * 100}%`;

    tile.addEventListener("click", () => onTileClick(idx));
    boardEl.appendChild(tile);
  });
}

/* =========================
   클릭/스왑/완료 체크
========================= */
function onTileClick(index) {
  const tiles = document.querySelectorAll(".tile");
  if (!tiles || tiles.length === 0) return;

  if (SelectedTileIndex === null) {
    SelectedTileIndex = index;
    tiles[index].classList.add("selected");
    return;
  }

  // 같은 타일 다시 누르면 취소
  if (SelectedTileIndex === index) {
    tiles[index].classList.remove("selected");
    SelectedTileIndex = null;
    return;
  }

  // 스왑
  const a = SelectedTileIndex;
  const b = index;
  [Board[a].correctIndex, Board[b].correctIndex] = [
    Board[b].correctIndex,
    Board[a].correctIndex,
  ];

  // 선택 해제
  tiles[a].classList.remove("selected");
  SelectedTileIndex = null;

  // 다시 그리기
  const cfg = getChapterCfg(CurrentStage.chapterId);
  const imgPath = stageImagePath(CurrentStage.chapterId, CurrentStage.stage);
  drawBoard(cfg.size, imgPath);

  if (isSolved()) {
    onSolved();
  }
}

function isSolved() {
  for (let i = 0; i < Board.length; i++) {
    if (Board[i].correctIndex !== i) return false;
  }
  return true;
}

/* =========================
   성공/실패 처리
========================= */
function onSolved() {
  stopTimer();
  stopEffects();

  const chapterId = CurrentStage.chapterId;
  const stage = CurrentStage.stage;
  const cfg = getChapterCfg(chapterId);

  // 저장 갱신
  ensureProgress(chapterId);
  const prog = GameStore.progress[chapterId];

  // 완료 추가
  if (!prog.cleared.includes(stage)) prog.cleared.push(stage);

  // 다음 스테이지 해금
  if (prog.unlockedMax < stage + 1) prog.unlockedMax = stage + 1;

  // 달란트 지급
  GameStore.wallet.talents = (GameStore.wallet.talents || 0) + cfg.reward;
  saveGame(GameStore);

  openModal(
    "성공!",
    `달란트 +${formatNumber(cfg.reward)} 적립!\n(완료한 스테이지는 잠금 처리됩니다)`,
    "스테이지로",
    () => {
      goStageScreen(chapterId);
    }
  );
}

function onFailTimeout() {
  stopEffects();

  openModal(
    "시간 초과!",
    "실패했어요. 다시 시도할까요? 아니면 포기할까요?",
    "다시 시도",
    () => startPlay(CurrentStage.chapterId, CurrentStage.stage),
    "포기",
    () => goStageScreen(CurrentStage.chapterId)
  );
}

/* =========================
   HARD: 커서 이미지(JW.png) 덮기
========================= */
function startHardCursorImage() {
  if (CursorFX.el) return;

  const root = document.getElementById("screen-play");
  if (!root) return;

  // 상구간에서만 커서 숨김
  root.style.cursor = "none";

  const img = document.createElement("img");
  img.src = "JW.png";
  img.alt = "cursor fx";
  img.style.position = "fixed";
  img.style.left = "0px";
  img.style.top = "0px";
  img.style.width = "500px";
  img.style.height = "900px";
  img.style.pointerEvents = "none";
  img.style.zIndex = "9999";
  // 커서가 가려지는 느낌 (원하면 -50% -50%로 바꾸면 정중앙)
  img.style.transform = "translate(-50%, -50%) rotate(0deg)";

  document.body.appendChild(img);
  CursorFX.el = img;

  CursorFX.onMove = (e) => {
  CursorFX.angle += 1.2; // 🔧 회전 속도 (숫자 키우면 더 빠름)

  img.style.left = e.clientX + "px";
  img.style.top = e.clientY + "px";
  img.style.transform =
    `translate(-50%, -50%) rotate(${CursorFX.angle}deg)`;
};


  window.addEventListener("mousemove", CursorFX.onMove);
}

function stopHardCursorImage() {
  if (CursorFX.onMove) {
    window.removeEventListener("mousemove", CursorFX.onMove);
    CursorFX.onMove = null;
  }
  if (CursorFX.el) {
    CursorFX.el.remove();
    CursorFX.el = null;
  }

  const root = document.getElementById("screen-play");
  if (root) root.style.cursor = "";
}

/* =========================
   효과: 원본 회전 / 블러 / 방해 이미지
========================= */
function stopEffects(){
  // ✅ HARD 커서 이미지 끄기
  stopHardCursorImage();

  // 방향 토글 interval
  if (ToggleInterval){
    clearInterval(ToggleInterval);
    ToggleInterval = null;
  }

  // ✅ 블러 핸들 정리 (medium=interval, hard=timeout)
  if (PuzzleDebuff.blurHandle){
    clearTimeout(PuzzleDebuff.blurHandle);
    clearInterval(PuzzleDebuff.blurHandle);
    PuzzleDebuff.blurHandle = null;
  }
  PuzzleDebuff.altMode = null;

  // FX 캔버스
  fxStop();

  // 원본 회전
  if (OriginalRotate.handle){
    cancelAnimationFrame(OriginalRotate.handle);
    OriginalRotate.handle = null;
  }
  OriginalRotate.deg = 0;
  OriginalRotate.dir = 1;

  // ✅ blur 해제 (퍼즐 + 원본 둘 다)
  const board = document.getElementById("puzzle-board");
  if (board) board.style.filter = "none";

  const originalImg = document.getElementById("original-img");
  if (originalImg) {
    originalImg.style.filter = "none";
    originalImg.style.transform = "rotate(0deg)";
  }

  // 방해 이미지 제거
  Distractors.items.forEach(el => el.remove());
  Distractors.items = [];
  if (Distractors.handle){
    cancelAnimationFrame(Distractors.handle);
    Distractors.handle = null;
  }
}

function startOriginalRotate(mode) {
  const img = document.getElementById("original-img");
  if (!img) return;

  const speed = mode === "slow" ? 0.10 : 0.14;

  function tick() {
    OriginalRotate.deg += speed * OriginalRotate.dir;
    img.style.transform = `rotate(${OriginalRotate.deg}deg)`;
    OriginalRotate.handle = requestAnimationFrame(tick);
  }

  OriginalRotate.handle = requestAnimationFrame(tick);
}

function startOriginalToggleRotate() {
  // 10초마다 방향 토글
  if (ToggleInterval) clearInterval(ToggleInterval);
  ToggleInterval = setInterval(() => {
    OriginalRotate.dir *= -1;
  }, 10000);

  startOriginalRotate("toggle");
}

/* ✅ 중(medium): 원본 5초 블러 -> 퍼즐 5초 블러 반복 */
function startMediumAlternateBlur(){
  const original = document.getElementById("original-img");
  const board = document.getElementById("puzzle-board");
  if (!original || !board) return;

  // 혹시 이전 핸들 남아있으면 정리
  if (PuzzleDebuff.blurHandle){
    clearTimeout(PuzzleDebuff.blurHandle);
    clearInterval(PuzzleDebuff.blurHandle);
    PuzzleDebuff.blurHandle = null;
  }

  const BLUR = "blur(6px)";
  const MS = 5000; // ✅ 5초
  let onOriginal = true;

  // 시작 상태
  original.style.filter = BLUR;
  board.style.filter = "none";

  PuzzleDebuff.altMode = "medium";

  PuzzleDebuff.blurHandle = setInterval(() => {
    onOriginal = !onOriginal;

    if (onOriginal){
      original.style.filter = BLUR;
      board.style.filter = "none";
    } else {
      original.style.filter = "none";
      board.style.filter = BLUR;
    }
  }, MS);
}

/* ✅ 상(hard): 퍼즐 랜덤 블러 (유지시간 증가) */
function startPuzzleBlurDebuff(){
  const board = document.getElementById("puzzle-board");
  if (!board) return;

  // 혹시 중(medium)에서 interval 돌고 있으면 정리
  if (PuzzleDebuff.blurHandle){
    clearTimeout(PuzzleDebuff.blurHandle);
    clearInterval(PuzzleDebuff.blurHandle);
    PuzzleDebuff.blurHandle = null;
  }

  PuzzleDebuff.altMode = "hard";

  const BLUR_ON_MS = 6000; // ✅ 블러 유지시간(원하면 8000/10000으로)
  const loop = () => {
    // 7~13초 랜덤 대기 후 블러 ON
    const wait = 7000 + Math.random()*6000;

    PuzzleDebuff.blurHandle = setTimeout(() => {
      board.style.filter = "blur(6px)";
      setTimeout(() => {
        board.style.filter = "none";
        loop();
      }, BLUR_ON_MS);
    }, wait);
  };

  loop();
}

function startDistractors() {
  const root = document.getElementById("screen-play");
  if (!root) return;

  const makeOne = () => {
    const img = document.createElement("img");
    img.src = "1.jpg";
    img.className = "distractor";
    img.style.position = "absolute";
    img.style.pointerEvents = "none";
    img.style.zIndex = "50";

    const w = 220;
    const h = 220;

    let x = Math.random() * (window.innerWidth - w);
    let y = 60 + Math.random() * (window.innerHeight - 60 - h);

    let vx = (Math.random() * 2.6 + 2.0) * (Math.random() < 0.5 ? -1 : 1);
    let vy = (Math.random() * 2.2 + 1.6) * (Math.random() < 0.5 ? -1 : 1);

    img.style.left = x + "px";
    img.style.top = y + "px";
    img.style.width = w + "px";
    img.style.height = h + "px";
    img.style.opacity = "0.85";

    root.appendChild(img);
    Distractors.items.push(img);

    return { img, w, h, x, y, vx, vy };
  };

  const objs = [makeOne(), makeOne(), makeOne()];

  function tick() {
    for (const o of objs) {
      o.x += o.vx;
      o.y += o.vy;

      if (o.x < 0 || o.x > window.innerWidth - o.w) o.vx *= -1;
      if (o.y < 40 || o.y > window.innerHeight - o.h) o.vy *= -1;

      o.img.style.left = o.x + "px";
      o.img.style.top = o.y + "px";
    }
    Distractors.handle = requestAnimationFrame(tick);
  }

  Distractors.handle = requestAnimationFrame(tick);
}

/* =========================
   플레이 시작(엔트리)
========================= */
function startPlay(chapterId, stageNumber) {
  // 이전 스테이지 잔상 제거
  stopEffects();

  CurrentStage.chapterId = chapterId;
  CurrentStage.stage = stageNumber;
  SelectedTileIndex = null;


  setPlayTheme(chapterId);
  renderPlayWallet();
  renderReward(chapterId);

  const cfg = getChapterCfg(chapterId);
  const imgPath = stageImagePath(chapterId, stageNumber);

  // 원본 이미지
  const original = document.getElementById("original-img");
  if (original) {
    original.src = imgPath;
    original.style.transform = "rotate(0deg)";
    original.style.filter = "none";
  }

  // ✅ 난이도 효과
  if (chapterId === "medium") {
    // 중: 5초마다 원본↔퍼즐 블러 교대
    startMediumAlternateBlur();
  }

  if (chapterId === "medium to hard") {
    // 중상: 천천히 회전
    startOriginalRotate("slow");
  }

  if (chapterId === "hard") {
    // 상: 3디버프
    startOriginalToggleRotate();

    // ✅ [변경] 상구간 블러 제거 (방법 1: 호출 제거)
    // startPuzzleBlurDebuff();

    startDistractors();

    // ✅ [추가] 상구간 커서 JW.png 덮기
    startHardCursorImage();
  }

  // 보드 생성/표시
  buildBoard(cfg.size);
  drawBoard(cfg.size, imgPath);

  // 타이머 시작
  startTimer(cfg.timeSec);

    // ✅ BGM: 플레이 진입 시 난이도 곡 재생
  if (window.BGM) BGM.playDifficulty(chapterId);
  showScreen("screen-play");

  // 난이도별 배경 연출
  if (chapterId === "easy") fxStart("easy");                   // 하: 하트
  else if (chapterId === "medium") fxStart("medium");          // 중: 네온 라인
  else if (chapterId === "medium to hard") fxStart("midhard"); // 중상: pattern 착시
  else if (chapterId === "hard") fxStart("hard");              // 상: 스모크
}

/* =========================
   뒤로 버튼
========================= */
window.addEventListener("DOMContentLoaded", () => {
  const back = document.getElementById("play-back");
  if (back) {
    back.addEventListener("click", () => {
      stopTimer();
      stopEffects();
      goStageScreen(CurrentStage.chapterId || "easy");
    });
  }
});

/* =========================
   FX Canvas (배경 연출)
========================= */
function fxResize(){
  if (!FX.canvas) return;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  FX.w = FX.canvas.clientWidth;
  FX.h = FX.canvas.clientHeight;
  FX.canvas.width = Math.floor(FX.w * dpr);
  FX.canvas.height = Math.floor(FX.h * dpr);
  FX.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function fxStop(){
  if (FX.handle){
    cancelAnimationFrame(FX.handle);
    FX.handle = null;
  }
  FX.items = [];
  FX.t = 0;
  FX.mode = null;
  if (FX.ctx) FX.ctx.clearRect(0,0,FX.w,FX.h);
  window.removeEventListener('resize', fxResize);
}

function fxStart(mode){
  fxStop();

  FX.canvas = document.getElementById('fx-canvas');
  if (!FX.canvas) return;
  FX.ctx = FX.canvas.getContext('2d');
  FX.mode = mode;

  fxResize();
  window.addEventListener('resize', fxResize);

  // 초기 파티클/라인 생성
  if (mode === 'easy') fxSeedHearts();
  if (mode === 'medium') fxSeedNeonLines();
  if (mode === 'midhard') fxSeedPatternFlow();
  if (mode === 'hard') fxSeedSmoke();

  function tick(){
    FX.t += 1;
    const ctx = FX.ctx;
    ctx.clearRect(0,0,FX.w,FX.h);

    if (FX.mode === 'easy') fxDrawHearts();
    else if (FX.mode === 'medium') fxDrawNeonLines();
    else if (FX.mode === 'midhard') fxDrawPatternFlow();
    else if (FX.mode === 'hard') fxDrawSmoke();

    FX.handle = requestAnimationFrame(tick);
  }

  FX.handle = requestAnimationFrame(tick);
}

/* ---------- EASY: 하트 파티클 ---------- */
function fxSeedHearts(){
  FX.items = [];
  for (let i=0;i<24;i++){
    FX.items.push({
      x: Math.random()*FX.w,
      y: FX.h + Math.random()*FX.h*0.6,
      vy: 0.6 + Math.random()*1.2,
      vx: (Math.random()-0.5)*0.6,
      s: 10 + Math.random()*18,
      a: 0.25 + Math.random()*0.35,
      wob: Math.random()*Math.PI*2
    });
  }
}
function fxDrawHearts(){
  const ctx = FX.ctx;
  for (const p of FX.items){
    p.wob += 0.03;
    p.x += p.vx + Math.sin(p.wob)*0.25;
    p.y -= p.vy;
    if (p.y < -40){
      p.y = FX.h + 40;
      p.x = Math.random()*FX.w;
    }

    ctx.globalAlpha = p.a;

    const x = p.x, y = p.y, s = p.s;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x - s, y - s, x - s*1.2, y + s*0.2, x, y + s);
    ctx.bezierCurveTo(x + s*1.2, y + s*0.2, x + s, y - s, x, y);
    ctx.fillStyle = "rgba(255,120,180,1)";
    ctx.fill();

    ctx.globalAlpha = 1;
  }
}

/* ---------- MEDIUM: 네온 라인 ---------- */
function fxSeedNeonLines(){
  FX.items = [];
  const count = 14;
  for (let i=0;i<count;i++){
    FX.items.push({
      y: Math.random()*FX.h,
      x: Math.random()*FX.w,
      vx: (Math.random()<0.5? -1:1) * (1.2 + Math.random()*2.2),
      a: 0.08 + Math.random()*0.12,
      w: 1 + Math.random()*2
    });
  }
}
function fxDrawNeonLines(){
  const ctx = FX.ctx;
  for (const l of FX.items){
    l.x += l.vx;
    if (l.x < -200) l.x = FX.w + 200;
    if (l.x > FX.w + 200) l.x = -200;

    ctx.globalAlpha = l.a;
    ctx.lineWidth = l.w;
    ctx.strokeStyle = "rgba(0,220,255,1)";
    ctx.beginPath();
    ctx.moveTo(l.x - 180, l.y);
    ctx.lineTo(l.x + 180, l.y);
    ctx.stroke();

    ctx.globalAlpha = l.a*0.8;
    ctx.strokeStyle = "rgba(184,76,255,1)";
    ctx.beginPath();
    ctx.moveTo(l.x - 120, l.y - 30);
    ctx.lineTo(l.x + 120, l.y + 30);
    ctx.stroke();

    ctx.globalAlpha = 1;
  }
}

/* ---------- MIDHARD: pattern.png 착시 흐름 ---------- */
let FXPatternImg = null;
function fxSeedPatternFlow(){
  FX.items = [{ ox: 0, oy: 0, vx: 0.35, vy: 0.22, a: 0.18 }];
  if (!FXPatternImg){
    FXPatternImg = new Image();
    FXPatternImg.src = "pattern.png";
  }
}
function fxDrawPatternFlow(){
  const ctx = FX.ctx;
  const p = FX.items[0];

  p.ox += p.vx;
  p.oy += p.vy;

  if (FXPatternImg && FXPatternImg.complete){
    ctx.globalAlpha = p.a;
    const w = FXPatternImg.width || 256;
    const h = FXPatternImg.height || 256;

    for (let y = -h; y < FX.h + h; y += h){
      for (let x = -w; x < FX.w + w; x += w){
        ctx.drawImage(FXPatternImg, x + (p.ox % w), y + (p.oy % h), w, h);
      }
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.globalAlpha = 0.08;
    for (let i=0;i<200;i++){
      ctx.fillRect(Math.random()*FX.w, Math.random()*FX.h, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
}

/* ---------- HARD: 스모크 ---------- */
function fxSeedSmoke(){
  FX.items = [];
  for (let i=0;i<18;i++){
    FX.items.push({
      x: Math.random()*FX.w,
      y: FX.h + Math.random()*FX.h*0.3,
      r: 40 + Math.random()*90,
      vy: 0.18 + Math.random()*0.35,
      vx: (Math.random()-0.5)*0.15,
      a: 0.04 + Math.random()*0.06,
      wob: Math.random()*Math.PI*2
    });
  }
}
function fxDrawSmoke(){
  const ctx = FX.ctx;
  for (const s of FX.items){
    s.wob += 0.01;
    s.x += s.vx + Math.sin(s.wob)*0.2;
    s.y -= s.vy;

    if (s.y < -200){
      s.y = FX.h + 200;
      s.x = Math.random()*FX.w;
    }

    ctx.globalAlpha = s.a;
    const grad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
    grad.addColorStop(0, "rgba(255,255,255,0.22)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI*2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
