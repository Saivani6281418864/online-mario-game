$(function () {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const W = canvas.width;
  const H = canvas.height;
  const FLOOR = 475;

  let running = false;
  let soundOn = true;
  let score = 0;
  let coinCount = 0;
  let lives = 3;
  let level = 1;
  let cameraX = 0;
  let frame = 0;
  let keys = {};
  let audioContext = null;

  const player = {
    x: 70, y: FLOOR - 52, w: 34, h: 48,
    vx: 0, vy: 0, speed: 4.2, jumpPower: 13.5,
    onGround: false, invulnerable: 0
  };

  let platforms = [];
  let coins = [];
  let enemies = [];
  let goal = { x: 1780, y: FLOOR - 95, w: 24, h: 95 };
  let worldWidth = 1900;

  function makeLevel() {
    worldWidth = 1900 + (level - 1) * 450;
    platforms = [
      { x: 0, y: FLOOR, w: worldWidth, h: 100 },
      { x: 250, y: 385, w: 130, h: 18 },
      { x: 510, y: 330, w: 150, h: 18 },
      { x: 800, y: 390, w: 140, h: 18 },
      { x: 1080, y: 335, w: 160, h: 18 },
      { x: 1400, y: 385, w: 150, h: 18 }
    ];

    coins = [];
    const coinPositions = [
      [290, 345], [340, 345], [550, 290], [605, 290],
      [700, 425], [850, 350], [900, 350], [1130, 295],
      [1190, 295], [1320, 425], [1450, 345], [1500, 345]
    ];
    coinPositions.forEach(([x, y]) => coins.push({ x, y, r: 11, taken: false }));

    for (let x = 1750; x < worldWidth - 180; x += 500) {
      coins.push({ x, y: 420, r: 11, taken: false });
    }

    enemies = [];
    for (let x = 440; x < worldWidth - 250; x += Math.max(280, 430 - level * 20)) {
      enemies.push({ x, y: FLOOR - 30, w: 32, h: 30, vx: (x % 2 ? 1 : -1) * (1 + level * 0.15), left: x - 65, right: x + 65, alive: true });
    }

    goal = { x: worldWidth - 115, y: FLOOR - 105, w: 25, h: 105 };
  }

  function resetPlayer() {
    player.x = 70;
    player.y = FLOOR - player.h;
    player.vx = 0;
    player.vy = 0;
    player.invulnerable = 0;
    cameraX = 0;
  }

  function updateHud() {
    $("#score").text(score);
    $("#coins").text(coinCount);
    $("#lives").text(lives);
    $("#level").text(level);
  }

  function beep(frequency, duration) {
    if (!soundOn) return;
    try {
      audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.frequency.value = frequency;
      oscillator.type = "square";
      gain.gain.setValueAtTime(0.045, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + duration);
    } catch (error) {
      // Sound is optional; the game still works if browser audio is unavailable.
    }
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x &&
           a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function jump() {
    if (!running) return;
    if (player.onGround) {
      player.vy = -player.jumpPower;
      player.onGround = false;
      beep(520, 0.12);
    }
  }

  function loseLife() {
    if (player.invulnerable > 0) return;
    lives--;
    updateHud();
    beep(150, 0.3);
    if (lives <= 0) {
      finishGame(false);
    } else {
      resetPlayer();
      player.invulnerable = 100;
    }
  }

  function finishGame(won) {
    running = false;
    $("#endIcon").text(won ? "🏆" : "💫");
    $("#endTitle").text(won ? "You Win!" : "Game Over");
    $("#endMessage").text(won ? "Amazing! You completed the adventure." : "You ran out of lives. Give it another try!");
    $("#endScreen").removeClass("hidden");
  }

  function startGame() {
    score = 0;
    coinCount = 0;
    lives = 3;
    level = 1;
    frame = 0;
    keys = {};
    makeLevel();
    resetPlayer();
    updateHud();
    $("#welcomeScreen, #endScreen").addClass("hidden");
    running = true;
    requestAnimationFrame(gameLoop);
  }

  function nextLevel() {
    level++;
    score += 100;
    makeLevel();
    resetPlayer();
    updateHud();
    beep(760, 0.25);
  }

  function update() {
    frame++;
    if (player.invulnerable > 0) player.invulnerable--;

    player.vx = 0;
    if (keys.ArrowRight || keys.KeyD) player.vx = player.speed;
    if (keys.ArrowLeft || keys.KeyA) player.vx = -player.speed;

    player.x += player.vx;
    player.x = Math.max(0, Math.min(worldWidth - player.w, player.x));

    // Horizontal collision with platforms.
    for (const p of platforms) {
      if (p.y < FLOOR && rectsOverlap(player, p)) {
        if (player.vx > 0) player.x = p.x - player.w;
        if (player.vx < 0) player.x = p.x + p.w;
      }
    }

    // Gravity and vertical landing.
    const previousBottom = player.y + player.h;
    player.vy += 0.62;
    player.y += player.vy;
    player.onGround = false;

    for (const p of platforms) {
      const horizontal = player.x + player.w > p.x && player.x < p.x + p.w;
      const crossedTop = previousBottom <= p.y && player.y + player.h >= p.y;
      if (horizontal && crossedTop && player.vy >= 0) {
        player.y = p.y - player.h;
        player.vy = 0;
        player.onGround = true;
      }
    }

    if (player.y > H + 100) loseLife();

    // Coin collection.
    for (const coin of coins) {
      if (coin.taken) continue;
      const coinBox = { x: coin.x - coin.r, y: coin.y - coin.r, w: coin.r * 2, h: coin.r * 2 };
      if (rectsOverlap(player, coinBox)) {
        coin.taken = true;
        coinCount++;
        score += 10;
        updateHud();
        beep(850, 0.08);
      }
    }

    // Enemy movement and player collision.
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      enemy.x += enemy.vx;
      if (enemy.x < enemy.left || enemy.x + enemy.w > enemy.right) enemy.vx *= -1;

      if (rectsOverlap(player, enemy)) {
        const playerWasAbove = player.vy > 0 && player.y + player.h - enemy.y < 20;
        if (playerWasAbove) {
          enemy.alive = false;
          player.vy = -8;
          score += 20;
          updateHud();
          beep(300, 0.1);
        } else {
          loseLife();
        }
      }
    }

    if (rectsOverlap(player, goal)) {
      nextLevel();
    }

    cameraX = Math.max(0, Math.min(worldWidth - W, player.x - W * 0.35));
  }

  function drawBackground() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#65cfff");
    sky.addColorStop(1, "#d8f7ff");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Clouds.
    ctx.fillStyle = "rgba(255,255,255,.92)";
    for (let i = 0; i < 8; i++) {
      const x = ((i * 230 - cameraX * 0.35) % (W + 160) + W + 160) % (W + 160) - 80;
      const y = 65 + (i % 3) * 48;
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.arc(x + 25, y - 10, 28, 0, Math.PI * 2);
      ctx.arc(x + 53, y, 21, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant hills.
    for (let i = 0; i < 7; i++) {
      const x = i * 210 - (cameraX * 0.55 % 210);
      ctx.fillStyle = i % 2 ? "#79c96c" : "#55b85d";
      ctx.beginPath();
      ctx.arc(x + 80, FLOOR + 12, 115, Math.PI, 0);
      ctx.fill();
    }
  }

  function drawWorld() {
    ctx.save();
    ctx.translate(-cameraX, 0);

    // Platforms and ground.
    for (const p of platforms) {
      ctx.fillStyle = p.y === FLOOR ? "#a65b2a" : "#c47a3d";
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = "#62bd45";
      ctx.fillRect(p.x, p.y, p.w, 7);
      ctx.strokeStyle = "#77401f";
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x, p.y, p.w, p.h);
      if (p.y === FLOOR) {
        for (let x = p.x + 12; x < p.x + p.w; x += 42) {
          ctx.strokeStyle = "#81451f";
          ctx.beginPath();
          ctx.moveTo(x, p.y + 12);
          ctx.lineTo(x, p.y + 100);
          ctx.stroke();
        }
      }
    }

    // Floating brick blocks.
    [420, 690, 990, 1300].forEach((x, i) => {
      const y = i % 2 ? 285 : 350;
      ctx.fillStyle = "#e58b38";
      ctx.fillRect(x, y, 38, 34);
      ctx.strokeStyle = "#8b481e";
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, 38, 34);
      ctx.beginPath();
      ctx.moveTo(x, y + 17); ctx.lineTo(x + 38, y + 17);
      ctx.moveTo(x + 19, y); ctx.lineTo(x + 19, y + 17);
      ctx.stroke();
    });

    // Coins.
    for (const coin of coins) {
      if (coin.taken) continue;
      const pulse = Math.sin(frame * 0.12 + coin.x) * 2;
      ctx.fillStyle = "#ffd42a";
      ctx.beginPath();
      ctx.ellipse(coin.x, coin.y, 9 + pulse, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#d18a00";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#fff2a6";
      ctx.fillRect(coin.x - 2, coin.y - 7, 3, 10);
    }

    // Enemies.
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      ctx.fillStyle = "#8d4b2c";
      ctx.beginPath();
      ctx.roundRect(enemy.x, enemy.y + 5, enemy.w, enemy.h - 5, 9);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillRect(enemy.x + 7, enemy.y + 10, 6, 7);
      ctx.fillRect(enemy.x + 20, enemy.y + 10, 6, 7);
      ctx.fillStyle = "#222";
      ctx.fillRect(enemy.x + 9, enemy.y + 12, 3, 4);
      ctx.fillRect(enemy.x + 22, enemy.y + 12, 3, 4);
      ctx.fillStyle = "#5d2d1d";
      ctx.fillRect(enemy.x + 5, enemy.y + 27, 9, 4);
      ctx.fillRect(enemy.x + 20, enemy.y + 27, 9, 4);
    }

    // Finish flag.
    ctx.fillStyle = "#4a4a4a";
    ctx.fillRect(goal.x, goal.y, 7, goal.h);
    ctx.fillStyle = "#36bd58";
    ctx.beginPath();
    ctx.moveTo(goal.x + 7, goal.y + 5);
    ctx.lineTo(goal.x + 65, goal.y + 23);
    ctx.lineTo(goal.x + 7, goal.y + 42);
    ctx.closePath();
    ctx.fill();

    // Original cartoon adventurer character.
    if (player.invulnerable === 0 || Math.floor(frame / 5) % 2 === 0) {
      ctx.fillStyle = "#e43c35";
      ctx.fillRect(player.x + 3, player.y, 29, 12);
      ctx.fillRect(player.x, player.y + 9, 34, 7);
      ctx.fillStyle = "#ffd2a1";
      ctx.fillRect(player.x + 7, player.y + 15, 22, 15);
      ctx.fillStyle = "#242b45";
      ctx.fillRect(player.x + 23, player.y + 20, 4, 4);
      ctx.fillStyle = "#2366b2";
      ctx.fillRect(player.x + 4, player.y + 29, 26, 14);
      ctx.fillStyle = "#5a3426";
      ctx.fillRect(player.x + 2, player.y + 42, 13, 6);
      ctx.fillRect(player.x + 19, player.y + 42, 13, 6);
      ctx.fillStyle = "#fff";
      ctx.fillRect(player.x + 11, player.y + 4, 4, 3);
    }

    ctx.restore();
  }

  function draw() {
    drawBackground();
    drawWorld();
  }

  function gameLoop() {
    if (!running) return;
    update();
    draw();
    requestAnimationFrame(gameLoop);
  }

  function setKey(key, value) {
    keys[key] = value;
  }

  $(document).on("keydown", function (event) {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", " "].includes(event.key)) event.preventDefault();
    if (event.key === " " || event.key === "ArrowUp" || event.key === "w" || event.key === "W") jump();
    setKey(event.code, true);
  });

  $(document).on("keyup", function (event) {
    setKey(event.code, false);
  });

  function bindHoldButton(selector, keyName) {
    $(selector).on("pointerdown", function (event) {
      event.preventDefault();
      setKey(keyName, true);
      this.setPointerCapture?.(event.pointerId);
    }).on("pointerup pointercancel pointerleave", function () {
      setKey(keyName, false);
    });
  }

  bindHoldButton("#leftBtn", "ArrowLeft");
  bindHoldButton("#rightBtn", "ArrowRight");
  $("#jumpBtn").on("pointerdown", function (event) {
    event.preventDefault();
    jump();
  });

  $("#startBtn, #restartBtn").on("click", startGame);

  $("#soundBtn").on("click", function () {
    soundOn = !soundOn;
    $(this).text(soundOn ? "🔊 Sound On" : "🔇 Sound Off");
    if (soundOn) beep(600, 0.08);
  });

  // Draw a preview behind the welcome screen.
  makeLevel();
  draw();
  updateHud();
});
