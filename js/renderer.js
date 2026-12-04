/**
 * GameRenderer
 * Handles all HTML5 Canvas rendering for WormSurve, completely decoupled from game logic.
 */
class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.logicalSize = 560;
    this.configureCanvas();
  }

  /**
   * Configures HiDPI scaling for crisp neon rendering.
   */
  configureCanvas() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = this.logicalSize * dpr;
    this.canvas.height = this.logicalSize * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * Renders one frame of the game arena.
   * @param {WormSurveGame} game
   * @param {number} timestamp
   */
  render(game, timestamp) {
    const ctx = this.ctx;
    const size = this.logicalSize;
    const cellSize = size / game.gridSize;

    // 1. Background
    ctx.fillStyle = "#080c14";
    ctx.fillRect(0, 0, size, size);

    // 2. Visible neon grid
    this.drawGrid(ctx, size, game.gridSize, cellSize);

    // 3. Obstacle walls (red / orange neon)
    this.drawWalls(ctx, game.walls, cellSize, timestamp);

    // 4. Glowing food balls
    this.drawFoods(ctx, game.foods, cellSize, timestamp);

    // 5. Worm segments (FRONT = tail, REAR = head)
    this.drawWorm(ctx, game, cellSize, timestamp);

    // 6. Arena border & collision/eat feedback flash
    this.drawArenaFlash(ctx, size, game);
  }

  drawGrid(ctx, size, gridSize, cellSize) {
    ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
    ctx.lineWidth = 1;

    ctx.beginPath();
    for (let i = 1; i < gridSize; i++) {
      const pos = Math.floor(i * cellSize) + 0.5;
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
    }
    ctx.stroke();
  }

  drawWalls(ctx, walls, cellSize, timestamp) {
    const pad = Math.max(2, cellSize * 0.1);
    const innerSize = cellSize - pad * 2;
    const pulse = 0.85 + 0.15 * Math.sin(timestamp * 0.004);

    for (const wall of walls) {
      const x = wall.x * cellSize + pad;
      const y = wall.y * cellSize + pad;

      ctx.save();
      ctx.shadowColor = "rgba(255, 71, 87, 0.7)";
      ctx.shadowBlur = 10 * pulse;

      const grad = ctx.createLinearGradient(x, y, x + innerSize, y + innerSize);
      grad.addColorStop(0, "#ff4757");
      grad.addColorStop(1, "#ff7f50");

      ctx.fillStyle = grad;
      this.roundRect(ctx, x, y, innerSize, innerSize, 5);
      ctx.fill();

      // Inner hazard core
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 220, 200, 0.45)";
      ctx.lineWidth = 1.2;
      this.roundRect(ctx, x + 2.5, y + 2.5, innerSize - 5, innerSize - 5, 3);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawFoods(ctx, foods, cellSize, timestamp) {
    for (const food of foods) {
      const cx = food.x * cellSize + cellSize / 2;
      const cy = food.y * cellSize + cellSize / 2;
      const pulse = 0.88 + 0.14 * Math.sin(timestamp * 0.006 + food.phase);
      const radius = cellSize * 0.32 * pulse;

      ctx.save();
      // Outer neon aura
      const aura = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.9);
      aura.addColorStop(0, "rgba(0, 245, 212, 0.95)");
      aura.addColorStop(0.5, "rgba(0, 245, 212, 0.35)");
      aura.addColorStop(1, "rgba(0, 245, 212, 0)");

      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Core glowing ball
      ctx.shadowColor = "#00f5d4";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#5efce8";
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Specular highlight
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx - radius * 0.28, cy - radius * 0.28, radius * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawWorm(ctx, game, cellSize, timestamp) {
    const segments = game.worm.toArray();
    const total = segments.length;
    if (total === 0) return;

    const hitTint = game.collisionFlash > 0.05;

    for (let i = 0; i < total; i++) {
      const seg = segments[i];
      const isHead = i === total - 1; // REAR = Head
      const isTail = i === 0;         // FRONT = Tail

      // Taper slightly toward the tail for organic feel
      const ratio = total > 1 ? i / (total - 1) : 1;
      const scale = isHead ? 0.88 : 0.68 + ratio * 0.16;
      const segSize = cellSize * scale;
      const offset = (cellSize - segSize) / 2;
      const x = seg.x * cellSize + offset;
      const y = seg.y * cellSize + offset;

      ctx.save();

      if (isHead) {
        const pulse = 1 + 0.06 * Math.sin(timestamp * 0.01);
        ctx.shadowColor = hitTint ? "#ff4757" : "#39ff14";
        ctx.shadowBlur = 16 * pulse;
        ctx.fillStyle = hitTint ? "#ff6b81" : "#39ff14";
      } else {
        const greenValue = Math.round(145 + ratio * 85);
        ctx.shadowColor = "rgba(57, 255, 20, 0.35)";
        ctx.shadowBlur = 6;
        ctx.fillStyle = hitTint
          ? `rgba(255, 107, 129, ${0.45 + ratio * 0.45})`
          : `rgb(20, ${greenValue}, 65)`;
      }

      const radius = isHead ? 7 : isTail ? 5 : 6;
      this.roundRect(ctx, x, y, segSize, segSize, radius);
      ctx.fill();

      // Subtle inner shine
      ctx.shadowBlur = 0;
      if (isHead) {
        this.drawHeadDetails(ctx, x, y, segSize, game.direction);
      } else if (isTail) {
        // Small indicator dot on FRONT (tail) segment
        ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
        ctx.beginPath();
        ctx.arc(x + segSize / 2, y + segSize / 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  drawHeadDetails(ctx, x, y, segSize, dir) {
    const cx = x + segSize / 2;
    const cy = y + segSize / 2;
    const eyeOffsetForward = segSize * 0.18;
    const eyeOffsetSide = segSize * 0.22;
    const eyeRadius = Math.max(2.2, segSize * 0.12);

    let eye1, eye2;
    if (dir.x === 1) {
      eye1 = { x: cx + eyeOffsetForward, y: cy - eyeOffsetSide };
      eye2 = { x: cx + eyeOffsetForward, y: cy + eyeOffsetSide };
    } else if (dir.x === -1) {
      eye1 = { x: cx - eyeOffsetForward, y: cy - eyeOffsetSide };
      eye2 = { x: cx - eyeOffsetForward, y: cy + eyeOffsetSide };
    } else if (dir.y === -1) {
      eye1 = { x: cx - eyeOffsetSide, y: cy - eyeOffsetForward };
      eye2 = { x: cx + eyeOffsetSide, y: cy - eyeOffsetForward };
    } else {
      eye1 = { x: cx - eyeOffsetSide, y: cy + eyeOffsetForward };
      eye2 = { x: cx + eyeOffsetSide, y: cy + eyeOffsetForward };
    }

    ctx.fillStyle = "#061108";
    ctx.beginPath();
    ctx.arc(eye1.x, eye1.y, eyeRadius, 0, Math.PI * 2);
    ctx.arc(eye2.x, eye2.y, eyeRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(eye1.x - 0.5, eye1.y - 0.5, eyeRadius * 0.4, 0, Math.PI * 2);
    ctx.arc(eye2.x - 0.5, eye2.y - 0.5, eyeRadius * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  drawArenaFlash(ctx, size, game) {
    if (game.collisionFlash > 0.01) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 71, 87, ${game.collisionFlash * 0.9})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(2, 2, size - 4, size - 4);
      ctx.restore();
    } else if (game.eatFlash > 0.01) {
      ctx.save();
      ctx.strokeStyle = `rgba(0, 245, 212, ${game.eatFlash * 0.7})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(2, 2, size - 4, size - 4);
      ctx.restore();
    }
  }

  roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}
