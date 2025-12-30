const SAVE_KEY = 'boogiPuzzleSave';

function loadSave() {
  const data = localStorage.getItem(SAVE_KEY);
  if (data) return JSON.parse(data);

  return {
    wallet: { talents: 0 },
    progress: {}
  };
}

function saveGame(data) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}

const GameStore = loadSave();

function formatNumber(n) {
  return new Intl.NumberFormat('ko-KR').format(n);
}

/* =========================
   OCEAN FX - bubbles + mascot
========================= */
(function oceanFX(){
  const screen = document.getElementById("screen-chapter") || document.querySelector(".chapter-screen");
  if (!screen) return;

  // ----- bubbles -----
  const layer = screen.querySelector(".bubble-layer");
  const BUBBLES = ["bubble_1.png", "bubble_2.png"]; // 파일명 정확히

  const MAX = 18;        // 동시에 떠있는 최대 버블 수
  const SPAWN_MS = 520;  // 생성 주기

  function spawnBubble(){
    if (!layer) return;
    if (layer.childElementCount >= MAX) return;

    const img = document.createElement("img");
    img.className = "bubble";
    img.src = BUBBLES[Math.floor(Math.random()*BUBBLES.length)];

    const size = 55 + Math.random()*70; // 55~125
    const x = Math.random() * (window.innerWidth - size);
    const drift = (Math.random()*160 - 80); // 좌우 흔들림
    const dur = 5.0 + Math.random()*4.5;    // 5~9.5초
    const rot = (Math.random()*40 - 20);

    img.style.width = size + "px";
    img.style.left = x + "px";
    img.style.animationDuration = dur + "s";
    img.style.transform = `translate3d(${drift}px,0,0) rotate(${rot}deg)`;

    layer.appendChild(img);
    img.addEventListener("animationend", () => img.remove());
  }

  setInterval(spawnBubble, SPAWN_MS);

  // ----- turtle mascot reacts to user -----
  const turtle = document.getElementById("mascot-turtle");
  if (!turtle) return;

  // 거북이가 마우스를 "따라오되" 조금 느긋하게(힐링)
  let tx = 40, ty = window.innerHeight - 200; // target
  let x = tx, y = ty;                         // current
  let vx = 0, vy = 0;

  // 유저가 움직이면 거북이가 살짝 반응(따라오기)
  window.addEventListener("mousemove", (e) => {
    // 화면 하단쪽만 활동하게: 바다에서 헤엄 느낌
    tx = e.clientX - 80;
    ty = Math.max(e.clientY - 80, window.innerHeight * 0.55);
  });

  // 카드에 올리면 거북이가 살짝 다가가기(유저 행동 반응)
  document.querySelectorAll(".chapter-card").forEach(card => {
    card.addEventListener("mouseenter", () => {
      const r = card.getBoundingClientRect();
      tx = r.left + r.width * 0.15;
      ty = r.top + r.height * 1.05;
    });
  });

  function tick(){
    // 스프링 느낌 (느긋하게)
    const ax = (tx - x) * 0.012;
    const ay = (ty - y) * 0.012;
    vx = (vx + ax) * 0.92;
    vy = (vy + ay) * 0.92;
    x += vx;
    y += vy;

    // 방향(좌/우) 살짝 회전
    const dir = Math.max(-1, Math.min(1, vx * 0.6));
    turtle.style.transform = `translate3d(${x}px,${y}px,0) rotate(${dir*6}deg)`;

    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
