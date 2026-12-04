/**
 * main.js
 * Connects UI controls, keyboard/touch input, animation loop, and live DSA Queue visualization.
 */

document.addEventListener("DOMContentLoaded", () => {
  // Screens & Overlays
  const startScreen = document.getElementById("start-screen");
  const gameScreen = document.getElementById("game-screen");
  const pauseOverlay = document.getElementById("pause-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");

  // Buttons
  const startBtn = document.getElementById("start-btn");
  const pauseBtn = document.getElementById("pause-btn");
  const resumeOverlayBtn = document.getElementById("resume-overlay-btn");
  const restartBtn = document.getElementById("restart-btn");
  const topMenuBtn = document.getElementById("top-menu-btn");
  const playAgainBtn = document.getElementById("play-again-btn");
  const menuBtn = document.getElementById("menu-btn");

  // Live Stats Elements
  const statScore = document.getElementById("stat-score");
  const statLength = document.getElementById("stat-length");
  const statFood = document.getElementById("stat-food");
  const statTimer = document.getElementById("stat-timer");
  const statStatus = document.getElementById("stat-status");

  // DSA Queue Panel Elements
  const qEnqueue = document.getElementById("q-enqueue");
  const qDequeue = document.getElementById("q-dequeue");
  const qFront = document.getElementById("q-front");
  const qRear = document.getElementById("q-rear");
  const qSize = document.getElementById("q-size");
  const queueVisual = document.getElementById("queue-visual");

  // Game Over Modal Elements
  const finalScore = document.getElementById("final-score");
  const finalFood = document.getElementById("final-food");
  const finalLength = document.getElementById("final-length");
  const finalTime = document.getElementById("final-time");

  // Canvas & Game Instances
  const canvas = document.getElementById("game-canvas");
  const game = new WormSurveGame(Queue, 20);
  const renderer = new GameRenderer(canvas);

  let lastFrameTime = performance.now();
  let tickAccumulator = 0;
  let lastQueueRenderSignature = "";
  let gameOverShown = false;

  // ==================== SCREEN NAVIGATION ====================
  function showStartScreen() {
    game.reset();
    gameOverShown = false;
    tickAccumulator = 0;
    startScreen.classList.add("active");
    gameScreen.classList.remove("active");
    gameoverOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    updateUI();
  }

  function startGame() {
    game.reset();
    game.start();
    gameOverShown = false;
    tickAccumulator = 0;
    startScreen.classList.remove("active");
    gameScreen.classList.add("active");
    gameoverOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    updateUI();
  }

  function restartGame() {
    game.reset();
    game.start();
    gameOverShown = false;
    tickAccumulator = 0;
    gameoverOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    updateUI();
  }

  function handlePauseToggle() {
    if (
      game.status === GAME_STATUS.PLAYING ||
      game.status === GAME_STATUS.PAUSED
    ) {
      game.togglePause();
      updateUI();
    }
  }

  startBtn.addEventListener("click", startGame);
  playAgainBtn.addEventListener("click", restartGame);
  restartBtn.addEventListener("click", restartGame);
  pauseBtn.addEventListener("click", handlePauseToggle);
  resumeOverlayBtn.addEventListener("click", handlePauseToggle);
  topMenuBtn.addEventListener("click", showStartScreen);
  menuBtn.addEventListener("click", showStartScreen);

  // ==================== SPEED CONTROLS ====================
  const speedButtons = document.querySelectorAll(".speed-btn");

  function syncSpeedButtons(activeKey) {
    speedButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-speed") === activeKey);
    });
  }

  speedButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const presetKey = btn.getAttribute("data-speed");
      game.setSpeedPreset(presetKey);
      syncSpeedButtons(game.speedPresetKey);
      btn.blur();
    });
  });

  // ==================== KEYBOARD CONTROLS ====================
  const KEY_TO_DIR = {
    ArrowUp: DIRECTIONS.UP,
    KeyW: DIRECTIONS.UP,
    ArrowDown: DIRECTIONS.DOWN,
    KeyS: DIRECTIONS.DOWN,
    ArrowLeft: DIRECTIONS.LEFT,
    KeyA: DIRECTIONS.LEFT,
    ArrowRight: DIRECTIONS.RIGHT,
    KeyD: DIRECTIONS.RIGHT,
  };

  window.addEventListener("keydown", (e) => {
    if (!gameScreen.classList.contains("active")) return;

    if (e.code === "Space") {
      e.preventDefault();
      handlePauseToggle();
      return;
    }

    const dir = KEY_TO_DIR[e.code];
    if (dir) {
      e.preventDefault();
      game.setDirection(dir);
    }
  });

  // ==================== MOBILE D-PAD & SWIPE ====================
  document.querySelectorAll(".dpad-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dirKey = btn.getAttribute("data-dir");
      if (DIRECTIONS[dirKey]) {
        game.setDirection(DIRECTIONS[dirKey]);
      }
    });
  });

  let touchStartX = 0;
  let touchStartY = 0;

  canvas.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length > 0) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }
    },
    { passive: true }
  );

  canvas.addEventListener(
    "touchend",
    (e) => {
      if (e.changedTouches.length === 0) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        game.setDirection(dx > 0 ? DIRECTIONS.RIGHT : DIRECTIONS.LEFT);
      } else {
        game.setDirection(dy > 0 ? DIRECTIONS.DOWN : DIRECTIONS.UP);
      }
    },
    { passive: true }
  );

  // ==================== UI & DSA VISUALIZER ====================
  function formatCoord(cell) {
    return cell ? `(${cell.x}, ${cell.y})` : "NULL";
  }

  function updateUI() {
    const snap = game.getSnapshot();

    statScore.textContent = snap.score;
    statLength.textContent = snap.wormLength;
    statFood.textContent = snap.foodEaten;
    statTimer.textContent = snap.formattedTime;
    statStatus.textContent = snap.status;

    statStatus.className = "status-pill";
    if (snap.status === GAME_STATUS.PLAYING) {
      statStatus.classList.add("status-playing");
      pauseBtn.textContent = "Pause";
      pauseOverlay.classList.add("hidden");
    } else if (snap.status === GAME_STATUS.PAUSED) {
      statStatus.classList.add("status-paused");
      pauseBtn.textContent = "Resume";
      pauseOverlay.classList.remove("hidden");
    } else if (snap.status === GAME_STATUS.GAME_OVER) {
      statStatus.classList.add("status-over");
      pauseBtn.textContent = "Pause";
      pauseOverlay.classList.add("hidden");
      if (!gameOverShown) {
        gameOverShown = true;
        finalScore.textContent = snap.score;
        finalFood.textContent = snap.foodEaten;
        finalLength.textContent = snap.wormLength;
        finalTime.textContent = snap.formattedTime;
        gameoverOverlay.classList.remove("hidden");
      }
    } else {
      statStatus.classList.add("status-ready");
      pauseBtn.textContent = "Pause";
    }

    // DSA Queue Panel
    qEnqueue.textContent = snap.lastQueueState.enqueueText;
    qDequeue.textContent = snap.lastQueueState.dequeueText;
    qFront.textContent = formatCoord(snap.front);
    qRear.textContent = formatCoord(snap.rear);
    qSize.textContent = snap.queueSize;

    // Re-render visual queue strip only when segments change
    const signature = snap.segments.map((s) => `${s.x},${s.y}`).join("|");
    if (signature !== lastQueueRenderSignature) {
      lastQueueRenderSignature = signature;
      renderQueueVisual(snap.segments);
    }
  }

  function renderQueueVisual(segments) {
    queueVisual.innerHTML = "";
    if (segments.length === 0) {
      const emptyEl = document.createElement("span");
      emptyEl.className = "op-detail";
      emptyEl.textContent = "[ EMPTY QUEUE ]";
      queueVisual.appendChild(emptyEl);
      return;
    }

    segments.forEach((seg, index) => {
      const nodeEl = document.createElement("div");
      nodeEl.className = "q-node";
      if (index === 0) nodeEl.classList.add("is-front");
      if (index === segments.length - 1) nodeEl.classList.add("is-rear");

      const tag =
        segments.length === 1
          ? "F/R "
          : index === 0
          ? "F "
          : index === segments.length - 1
          ? "R "
          : "";
      nodeEl.textContent = `${tag}(${seg.x},${seg.y})`;
      queueVisual.appendChild(nodeEl);

      if (index < segments.length - 1) {
        const arrow = document.createElement("span");
        arrow.className = "q-arrow";
        arrow.textContent = "→";
        queueVisual.appendChild(arrow);
      }
    });

    // Keep REAR (newest head) visible in horizontal scroll
    queueVisual.scrollLeft = queueVisual.scrollWidth;
  }

  // ==================== MAIN GAME LOOP ====================
  function gameLoop(timestamp) {
    const deltaMs = Math.min(timestamp - lastFrameTime, 100);
    lastFrameTime = timestamp;

    if (game.status === GAME_STATUS.PLAYING) {
      game.updateTimer(deltaMs);
      tickAccumulator += deltaMs;

      while (
        tickAccumulator >= game.tickIntervalMs &&
        game.status === GAME_STATUS.PLAYING
      ) {
        tickAccumulator -= game.tickIntervalMs;
        game.tick();
      }
      updateUI();
    }

    // Decay visual flashes smoothly
    if (game.collisionFlash > 0) {
      game.collisionFlash = Math.max(0, game.collisionFlash - deltaMs * 0.004);
    }
    if (game.eatFlash > 0) {
      game.eatFlash = Math.max(0, game.eatFlash - deltaMs * 0.005);
    }

    renderer.render(game, timestamp);
    requestAnimationFrame(gameLoop);
  }

  window.addEventListener("resize", () => {
    renderer.configureCanvas();
  });

  updateUI();
  requestAnimationFrame(gameLoop);
});
