/* ============================================================
   ShapeWaves — порт идеи React Bits на canvas 2D.
   Поле из квадратов, кругов и треугольников, расцвечиваемое
   волнами и всплесками. Цвета под палитру сайта.
   ============================================================ */

(() => {
  "use strict";

  const root = document.querySelector(".shape-waves");
  const canvas = root && root.querySelector(".shape-waves__canvas");
  if (!root || !canvas) return;

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const CELL = 17;
  const WAVE_FRICTION = 0.94;
  const WAVE_SPEED = 0.42;
  const WAVE_DECAY = 0.972;
  const SIM_STEP = 1 / 60;
  const BASE = "165, 216, 255"; // --soft
  const HOVER = "30, 63, 216"; // --blue
  const BASE_FILL = `rgba(${BASE}, 0.5)`;
  const HOVER_FILL = `rgba(${HOVER}, 0.9)`;
  const compact =
    window.innerWidth <= 820 ||
    (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  const drawInterval = compact ? 40 : 32;

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    cols: 0,
    rows: 0,
    time: 0,
    intro: reduce ? 1 : 0,
    raf: 0,
    last: 0,
    lastDraw: 0,
    heights: null,
    previous: null,
    charges: null,
    chargeActive: false,
    backlog: 0,
    pointer: { x: -9999, y: -9999 },
    rect: { left: 0, top: 0, width: 0, height: 0 },
    ready: false
  };

  const hash = (x, y) => {
    const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return value - Math.floor(value);
  };

  const resize = () => {
    state.width = Math.max(1, root.clientWidth);
    state.height = Math.max(1, root.clientHeight);
    state.dpr = Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 1.75);
    state.cols = Math.ceil(state.width / CELL);
    state.rows = Math.ceil(state.height / CELL);

    canvas.width = Math.round(state.width * state.dpr);
    canvas.height = Math.round(state.height * state.dpr);
    const rootRect = root.getBoundingClientRect();
    state.rect.left = rootRect.left;
    state.rect.top = rootRect.top;
    state.rect.width = rootRect.width;
    state.rect.height = rootRect.height;

    const count = state.cols * state.rows;
    state.heights = new Float32Array(count);
    state.previous = new Float32Array(count);
    state.charges = new Float32Array(count);
    state.hashGrid = new Float32Array(count);
    state.radialGrid = new Float32Array(count);
    state.rowSin = new Float32Array(state.rows);
    const halfW = state.width / 2;
    const halfH = state.height / 2;
    for (let row = 0; row < state.rows; row += 1) {
      const y = (row + 0.5) * CELL;
      state.rowSin[row] = Math.sin(row * 0.13) * 1.6;
      for (let col = 0; col < state.cols; col += 1) {
        const index = row * state.cols + col;
        const x = (col + 0.5) * CELL;
        state.hashGrid[index] = hash(col, row);
        state.radialGrid[index] =
          Math.sqrt((x - halfW) * (x - halfW) + (y - halfH) * (y - halfH)) / halfW;
      }
    }
    state.chargeActive = false;
    draw();
  };

  const splash = (x, y, strength) => {
    const col = Math.floor(x / CELL);
    const row = Math.floor(y / CELL);
    const radius = 3;
    let touched = false;

    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const c = col + dx;
        const r = row + dy;
        if (c < 0 || c >= state.cols || r < 0 || r >= state.rows) continue;
        const distance = Math.hypot(dx, dy);
        if (distance > radius) continue;
        const bump = strength * Math.exp(-(distance * distance) / 3.2);
        const index = r * state.cols + c;
        state.heights[index] = Math.min(1.2, state.heights[index] + bump);
        touched = true;
      }
    }
    if (touched) state.chargeActive = true;
  };

  const stepRipples = () => {
    const { cols, rows, heights, previous, charges } = state;
    let peak = 0;

    for (let row = 0; row < rows; row += 1) {
      const up = (row === 0 ? row : row - 1) * cols;
      const down = (row === rows - 1 ? row : row + 1) * cols;
      const base = row * cols;

      for (let col = 0; col < cols; col += 1) {
        const index = base + col;
        const left = base + (col === 0 ? col : col - 1);
        const right = base + (col === cols - 1 ? col : col + 1);
        const height = heights[index];
        const laplacian =
          heights[left] + heights[right] + heights[up + col] + heights[down + col] - 4 * height;
        const velocity = (height - previous[index]) * WAVE_FRICTION;
        const next = (height + velocity + WAVE_SPEED * laplacian) * WAVE_DECAY;

        previous[index] = next;
        const charge = Math.min(1, Math.max(0, next));
        charges[index] = charge;
        if (charge > peak) peak = charge;
      }
    }

    const swap = state.heights;
    state.heights = state.previous;
    state.previous = swap;
    return peak;
  };

  const updateCharges = (delta) => {
    if (!state.chargeActive) return;
    state.backlog = Math.min(state.backlog + delta, SIM_STEP * 4);
    let peak = 1;

    while (state.backlog >= SIM_STEP) {
      state.backlog -= SIM_STEP;
      peak = stepRipples();
    }

    if (peak < 0.01) {
      state.heights.fill(0);
      state.previous.fill(0);
      state.charges.fill(0);
      state.chargeActive = false;
    }
  };

  const drawShape = (type, x, y, radius) => {
    if (type === 0) {
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      return;
    }
    if (type === 1) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x, y - radius);
    ctx.lineTo(x + radius, y + radius * 0.8);
    ctx.lineTo(x - radius, y + radius * 0.8);
    ctx.closePath();
    ctx.fill();
  };

  const draw = () => {
    const { width, height, cols, rows, time, intro, charges, hashGrid, radialGrid, rowSin } = state;

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (let row = 0; row < rows; row += 1) {
      const rowWave = rowSin[row];
      const cosPhase = row * 0.19 - time * 0.7;
      const rowTerm = Math.cos(cosPhase) * 0.2;
      for (let col = 0; col < cols; col += 1) {
        const index = row * cols + col;
        const wave = Math.sin(col * 0.16 + time + rowWave) * 0.28 + rowTerm;
        const tone = wave < -0.5 ? 0 : wave > 0.5 ? 1 : 0.5 + wave;
        const band = tone >= 2 / 3 ? 2 : tone >= 1 / 3 ? 1 : 0;
        const shape = 2 - band;
        const radius = band === 2 ? CELL * 0.24 : band === 1 ? CELL * 0.24 * 0.725 : CELL * 0.24 * 0.45;

        const reveal = (intro - radialGrid[index] * 0.7 - hashGrid[index] * 0.12) / 0.25;
        if (reveal <= 0) continue;
        const clampedReveal = reveal > 1 ? 1 : reveal;

        const charge = charges[index] || 0;
        ctx.fillStyle = charge > 0.14 ? HOVER_FILL : BASE_FILL;
        ctx.globalAlpha = intro * clampedReveal * (0.5 + charge * 0.5);
        drawShape(shape, (col + 0.5) * CELL, (row + 0.5) * CELL, radius);
      }
    }

    ctx.globalAlpha = 1;

    if (!state.ready) {
      state.ready = true;
      root.dataset.ready = "true";
    }
  };

  const frame = (now) => {
    state.raf = 0;
    if (document.hidden) return;

    const delta = state.last ? Math.min((now - state.last) / 1000, 0.05) : 1 / 60;
    state.last = now;
    state.time += delta * 0.1;
    if (state.intro < 1) state.intro = Math.min(1, state.intro + delta / 1.6);
    updateCharges(delta);

    if (now - state.lastDraw > drawInterval) {
      state.lastDraw = now;
      draw();
    }

    if (!reduce) state.raf = requestAnimationFrame(frame);
  };

  const wake = () => {
    if (reduce || state.raf || document.hidden) return;
    state.last = 0;
    state.raf = requestAnimationFrame(frame);
  };

  window.addEventListener(
    "pointermove",
    (event) => {
      const rect = state.rect;
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;
      const previous = state.pointer;
      const travelled = Math.hypot(x - previous.x, y - previous.y);
      const strength = Math.min(0.7, 0.18 + travelled * 0.004);
      splash(x, y, strength);
      state.pointer.x = x;
      state.pointer.y = y;
      wake();
    },
    { passive: true }
  );

  window.addEventListener(
    "pointerdown",
    (event) => {
      const rect = state.rect;
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;
      splash(x, y, 0.9);
      wake();
    },
    { passive: true }
  );

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) wake();
  });

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(root);

  resize();
  if (!reduce) wake();
})();
