window.addEventListener('DOMContentLoaded', () => {
  // ✅ 붕어빵 비 시작
  startBoongRain();

  // 비밀번호
  const btn = document.getElementById('password-btn');
  if (btn) {
    btn.onclick = () => {
      const value = document.getElementById('password-input')?.value ?? '';
      const msg = document.getElementById('password-msg');
      if (value === '240606') showScreen('screen-chapter');
      else {
        if (msg) {
          msg.textContent = '비밀번호가 틀렸어요';
          msg.style.color = 'red';
        }
      }
    };
  }
});

function startBoongRain(){
  const layer = document.getElementById('boong-layer');
  console.log('[boong] layer=', layer); // ✅ 이거 콘솔에 null이면 HTML/타이밍 문제
  if (!layer) return;

  const SRC = './photos/boong.png';
  const MAX = 24;
  const SPAWN_MS = 420;

  function spawnOne(){
    if (layer.childElementCount >= MAX) return;

    const img = document.createElement('img');
    img.className = 'boong';
    img.src = SRC;

    const size = 44 + Math.random() * 48;      // 44~92
    const x = Math.random() * (window.innerWidth - size);
    const drift = (Math.random() * 120 - 60);  // 좌우 시작 오프셋
    const rot = (Math.random() * 60 - 30);     // 시작 회전
    const dur = 4.2 + Math.random() * 3.8;     // 4.2~8초

    img.style.width = size + 'px';
    img.style.left = x + 'px';

    // ✅ transform을 직접 넣지 말고 CSS 변수로 전달
    img.style.setProperty('--drift', drift + 'px');
    img.style.setProperty('--rot', rot + 'deg');
    img.style.setProperty('--dur', dur + 's');

    layer.appendChild(img);
    img.addEventListener('animationend', () => img.remove());
  }

  setInterval(spawnOne, SPAWN_MS);
}

window.addEventListener("DOMContentLoaded", () => {
  // ✅ 첫 화면이 intro라면 Opening BGM 예약/재생
  if (window.BGM) BGM.play("Opening");
});
