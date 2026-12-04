/**
 * WormSurveGame
 * Core game state and FIFO Queue-based movement logic, separated from rendering.
 */

const DIRECTIONS = {
  UP: { x: 0, y: -1, name: "UP" },
  DOWN: { x: 0, y: 1, name: "DOWN" },
  LEFT: { x: -1, y: 0, name: "LEFT" },
  RIGHT: { x: 1, y: 0, name: "RIGHT" },
};

const GAME_STATUS = {
  READY: "READY",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  GAME_OVER: "GAME OVER",
};

const SPEED_PRESETS = {
  SLOW: { label: "Slow", baseTickMs: 300, minTickMs: 140 },
  NORMAL: { label: "Normal", baseTickMs: 220, minTickMs: 110 },
  FAST: { label: "Fast", baseTickMs: 145, minTickMs: 80 },
};

class WormSurveGame {
  constructor(QueueClass, gridSize = 20) {
    this.QueueClass = QueueClass;
    this.gridSize = gridSize;
    this.worm = new this.QueueClass();

    this.speedPresetKey = "NORMAL";
    this.baseTickMs = SPEED_PRESETS.NORMAL.baseTickMs;
    this.minTickMs = SPEED_PRESETS.NORMAL.minTickMs;
    this.initialFoodCount = 3;

    this.reset();
  }

  /**
   * Resets the entire game state to initial values.
   */
  reset() {
    this.worm.clear();

    // Initialize worm with 3 segments near the center.
    // Enqueued tail-to-head so FRONT = tail (7,10) and REAR = head (9,10).
    const startY = Math.floor(this.gridSize / 2);
    const startX = Math.floor(this.gridSize / 2) - 1;
    this.worm.enqueue({ x: startX - 2, y: startY });
    this.worm.enqueue({ x: startX - 1, y: startY });
    this.worm.enqueue({ x: startX, y: startY });

    this.direction = DIRECTIONS.RIGHT;
    this.directionBuffer = [];

    this.foods = [];
    this.walls = [];

    this.score = 0;
    this.foodEaten = 0;
    this.elapsedMs = 0;
    this.status = GAME_STATUS.READY;
    this.updateTickInterval();

    // Visual feedback timers (decayed by renderer/main loop)
    this.collisionFlash = 0;
    this.eatFlash = 0;
    this.lastWallSpawn = null;

    // DSA Queue Operations tracking for live visualization
    this.lastQueueState = {
      enqueueText: "Ready — Waiting to start",
      dequeueText: "Ready — Waiting to start",
      eventType: "IDLE", // IDLE | MOVE | GROWTH | COLLISION | GAME_OVER
      lastDequeued: null,
      lastEnqueued: this.worm.peekRear(),
    };

    // Spawn initial glowing food balls
    for (let i = 0; i < this.initialFoodCount; i++) {
      this.spawnFood();
    }
  }

  /**
   * Starts or resumes the game.
   */
  start() {
    if (this.status === GAME_STATUS.GAME_OVER) {
      this.reset();
    }
    this.status = GAME_STATUS.PLAYING;
  }

  /**
   * Toggles between PLAYING and PAUSED.
   */
  togglePause() {
    if (this.status === GAME_STATUS.PLAYING) {
      this.status = GAME_STATUS.PAUSED;
    } else if (this.status === GAME_STATUS.PAUSED) {
      this.status = GAME_STATUS.PLAYING;
    }
  }

  /**
   * Queues a direction change while preventing immediate 180-degree reversal.
   * @param {{x: number, y: number, name: string}} newDir
   */
  setDirection(newDir) {
    if (this.status !== GAME_STATUS.PLAYING) {
      return;
    }

    const lastPlannedDir =
      this.directionBuffer.length > 0
        ? this.directionBuffer[this.directionBuffer.length - 1]
        : this.direction;

    // Ignore same direction or exact opposite direction (180-degree reversal)
    if (
      (newDir.x === lastPlannedDir.x && newDir.y === lastPlannedDir.y) ||
      (newDir.x === -lastPlannedDir.x && newDir.y === -lastPlannedDir.y)
    ) {
      return;
    }

    if (this.directionBuffer.length < 2) {
      this.directionBuffer.push(newDir);
    }
  }

  /**
   * Advances the survival timer by deltaMs when actively playing.
   * @param {number} deltaMs
   */
  updateTimer(deltaMs) {
    if (this.status === GAME_STATUS.PLAYING) {
      this.elapsedMs += deltaMs;
    }
  }

  /**
   * Executes one grid movement tick using FIFO Queue operations.
   */
  tick() {
    if (this.status !== GAME_STATUS.PLAYING) {
      return;
    }

    if (this.worm.isEmpty()) {
      this.triggerGameOver();
      return;
    }

    if (this.directionBuffer.length > 0) {
      this.direction = this.directionBuffer.shift();
    }

    const currentHead = this.worm.peekRear();
    const nextHead = {
      x: currentHead.x + this.direction.x,
      y: currentHead.y + this.direction.y,
    };

    // D. WALL COLLISION (obstacle wall or arena boundary)
    if (this.isOutOfBounds(nextHead) || this.isWallAt(nextHead.x, nextHead.y)) {
      const removedTail = this.worm.dequeue();
      this.collisionFlash = 1.0;

      if (this.worm.isEmpty()) {
        this.lastQueueState = {
          enqueueText: "SKIPPED (Wall Collision)",
          dequeueText: removedTail
            ? `DEQUEUE (${removedTail.x}, ${removedTail.y}) — Queue empty!`
            : "Queue empty",
          eventType: "GAME_OVER",
          lastDequeued: removedTail,
          lastEnqueued: null,
        };
        this.triggerGameOver();
      } else {
        this.lastQueueState = {
          enqueueText: "SKIPPED (Wall Collision)",
          dequeueText: `DEQUEUE (${removedTail.x}, ${removedTail.y}) — Tail lost!`,
          eventType: "COLLISION",
          lastDequeued: removedTail,
          lastEnqueued: null,
        };
      }
      return;
    }

    // Check if nextHead lands on a food ball
    const foodIndex = this.foods.findIndex(
      (food) => food.x === nextHead.x && food.y === nextHead.y
    );

    if (foodIndex !== -1) {
      // C. GROWTH: ENQUEUE new head, do NOT DEQUEUE oldest segment
      this.worm.enqueue(nextHead);
      this.foods.splice(foodIndex, 1);

      this.foodEaten += 1;
      this.score += 10 + this.walls.length * 2;
      this.eatFlash = 1.0;

      // Spawn a new food ball and a new obstacle wall
      this.spawnFood();
      this.spawnWall();

      // Gradually increase difficulty as more walls appear
      this.tickIntervalMs = Math.max(
        this.minTickMs,
        this.baseTickMs - this.foodEaten * 3
      );

      this.lastQueueState = {
        enqueueText: `ENQUEUE (${nextHead.x}, ${nextHead.y}) — New head`,
        dequeueText: "SKIPPED (Growth +1 segment)",
        eventType: "GROWTH",
        lastDequeued: null,
        lastEnqueued: nextHead,
      };
    } else {
      // A. ENQUEUE new head at REAR, B. DEQUEUE oldest tail from FRONT
      this.worm.enqueue(nextHead);
      const removedTail = this.worm.dequeue();

      this.lastQueueState = {
        enqueueText: `ENQUEUE (${nextHead.x}, ${nextHead.y}) — New head`,
        dequeueText: `DEQUEUE (${removedTail.x}, ${removedTail.y}) — Oldest tail`,
        eventType: "MOVE",
        lastDequeued: removedTail,
        lastEnqueued: nextHead,
      };
    }
  }

  /**
   * Transitions game to GAME OVER state.
   */
  triggerGameOver() {
    this.status = GAME_STATUS.GAME_OVER;
  }

  /**
   * Checks if coordinates are outside the square arena.
   */
  isOutOfBounds(cell) {
    return (
      cell.x < 0 ||
      cell.x >= this.gridSize ||
      cell.y < 0 ||
      cell.y >= this.gridSize
    );
  }

  /**
   * Checks if an obstacle wall occupies (x, y).
   */
  isWallAt(x, y) {
    return this.walls.some((w) => w.x === x && w.y === y);
  }

  /**
   * Checks if any worm segment occupies (x, y).
   */
  isWormAt(x, y) {
    const segments = this.worm.toArray();
    return segments.some((seg) => seg.x === x && seg.y === y);
  }

  /**
   * Checks if a food ball occupies (x, y).
   */
  isFoodAt(x, y) {
    return this.foods.some((f) => f.x === x && f.y === y);
  }

  /**
   * Returns a random empty grid cell not occupied by worm, food, or walls.
   * @param {boolean} avoidImmediateHead - If true, avoids spawning directly in front of the head when possible.
   * @returns {{x: number, y: number}|null}
   */
  getRandomEmptyCell(avoidImmediateHead = false) {
    const emptyCells = [];
    const head = this.worm.peekRear();
    const nextX = head ? head.x + this.direction.x : -1;
    const nextY = head ? head.y + this.direction.y : -1;

    for (let y = 0; y < this.gridSize; y++) {
      for (let x = 0; x < this.gridSize; x++) {
        if (this.isWormAt(x, y) || this.isFoodAt(x, y) || this.isWallAt(x, y)) {
          continue;
        }
        if (avoidImmediateHead && x === nextX && y === nextY) {
          continue;
        }
        emptyCells.push({ x, y });
      }
    }

    if (emptyCells.length === 0) {
      return avoidImmediateHead ? this.getRandomEmptyCell(false) : null;
    }

    const randomIndex = Math.floor(Math.random() * emptyCells.length);
    return emptyCells[randomIndex];
  }

  /**
   * Spawns a food ball at a random valid empty cell.
   */
  spawnFood() {
    const cell = this.getRandomEmptyCell(false);
    if (cell) {
      this.foods.push({
        x: cell.x,
        y: cell.y,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  /**
   * Spawns one obstacle wall at a random valid empty cell.
   */
  spawnWall() {
    const cell = this.getRandomEmptyCell(true);
    if (cell) {
      const wall = { x: cell.x, y: cell.y, spawnedAt: this.elapsedMs };
      this.walls.push(wall);
      this.lastWallSpawn = wall;
    }
  }

  /**
   * Formats survival time as MM:SS.
   */
  getFormattedTime() {
    const totalSeconds = Math.floor(this.elapsedMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(
      2,
      "0"
    )}`;
  }

  /**
   * Changes the speed preset (SLOW | NORMAL | FAST) and updates tick speed immediately.
   * @param {string} presetKey
   */
  setSpeedPreset(presetKey) {
    const preset = SPEED_PRESETS[presetKey];
    if (!preset) return;
    this.speedPresetKey = presetKey;
    this.baseTickMs = preset.baseTickMs;
    this.minTickMs = preset.minTickMs;
    this.updateTickInterval();
  }

  /**
   * Recalculates tick interval based on current speed preset and food eaten.
   */
  updateTickInterval() {
    this.tickIntervalMs = Math.max(
      this.minTickMs,
      this.baseTickMs - this.foodEaten * 3
    );
  }

  /**
   * Returns a snapshot of current game statistics and queue state.
   */
  getSnapshot() {
    return {
      score: this.score,
      wormLength: this.worm.size(),
      foodEaten: this.foodEaten,
      wallCount: this.walls.length,
      formattedTime: this.getFormattedTime(),
      status: this.status,
      speedPresetKey: this.speedPresetKey,
      front: this.worm.peek(),
      rear: this.worm.peekRear(),
      queueSize: this.worm.size(),
      segments: this.worm.toArray(),
      lastQueueState: this.lastQueueState,
    };
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { WormSurveGame, DIRECTIONS, GAME_STATUS, SPEED_PRESETS };
}
