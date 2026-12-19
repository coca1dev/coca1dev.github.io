/* ============================================================
   GradientASCII — порт идеи React Bits на canvas 2D.
   Сцена: тёмный горизонт, ASCII-градиент, реакция на курсор.
   ============================================================ */

(() => {
  "use strict";

  const stage = document.querySelector("[data-ascii-stage]");
  const canvas = stage && stage.querySelector("[data-ascii-canvas]");
  if (!stage || !canvas) return;

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const CHARS = " =+xX0S8#@";
  const COLORS = ["#1e3fd8", "#38bdf8", "#a5d8ff", "#f6f8ff"];
  const DENSITY = 0.78;
  const INTRO_SECONDS = 2.4;
  const TRAIL_LIFE = 0.75;
  const CLICK_LIFE = 1.3;
  const LUT_SIZE = 24;

  const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduce = reduceQuery.matches;

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    cell: 19,
    cellW: 12,
    cols: 0,
    rows: 0,
    rand: null,
    time: 0,
    intro: reduce ? 1 : 0,
    last: 0,
    lastDraw: 0,
    raf: 0,
    visible: true,
    trail: [],
    clicks: []
  };

  const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);

  const smoothstep = (edge0, edge1, value) => {
    const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  const hash = (x, y, z = 0) => {
    const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return value - Math.floor(value);
  };

  const hexToRgb = (hex) => {
    const value = parseInt(hex.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  };

  const stops = COLORS.map(hexToRgb);
  const lut = [];
  for (let i = 0; i < LUT_SIZE; i += 1) {
    const t = i / (LUT_SIZE - 1);
    const scaled = t * (stops.length - 1);
    const index = Math.min(Math.floor(scaled), stops.length - 2);
    const mix = scaled - index;
    const from = stops[index];
    const to = stops[index + 1];
    const r = Math.round(from[0] + (to[0] - from[0]) * mix);
    const g = Math.round(from[1] + (to[1] - from[1]) * mix);
    const b = Math.round(from[2] + (to[2] - from[2]) * mix);
    lut.push(`rgb(${r},${g},${b})`);
  }

  const horizonAt = (x) => {
    const nx = (x - 0.5) * 2;
    return 0.645 + 0.13 * nx * nx + 0.008 * Math.sin(state.time * 0.4 + nx * 2.2);
  };

  const drawBackground = () => {
    const { width, height, time } = state;

    const base = ctx.createLinearGradient(0, 0, 0, height);
    base.addColorStop(0, "#030817");
    base.addColorStop(0.42, "#071331");
    base.addColorStop(0.72, "#0a1d4d");
    base.addColorStop(1, "#030817");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    const sunX = width * (0.5 + 0.05 * Math.sin(time * 0.17));
    const sunY = height * (0.37 + 0.02 * Math.sin(time * 0.23));
    const sun = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, Math.max(width, height) * 0.62);
    sun.addColorStop(0, "rgba(56, 189, 248, 0.24)");
    sun.addColorStop(0.3, "rgba(30, 63, 216, 0.17)");
    sun.addColorStop(1, "rgba(30, 63, 216, 0)");
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, width, height);

    const horizonX = width * 0.5;
    const horizonY = height * horizonAt(0.5);
    const glow = ctx.createRadialGradient(horizonX, horizonY, 0, horizonX, horizonY, width * 0.72);
    glow.addColorStop(0, "rgba(165, 216, 255, 0.16)");
    glow.addColorStop(0.34, "rgba(56, 189, 248, 0.09)");
    glow.addColorStop(1, "rgba(56, 189, 248, 0)");

    ctx.save();
    ctx.translate(horizonX, horizonY);
    ctx.scale(1, 0.36);
    ctx.translate(-horizonX, -horizonY);
    ctx.fillStyle = glow;
    ctx.fillRect(0, horizonY - height * 2, width, height * 4);
    ctx.restore();
  };

  const scrambleAt = (x, y) => {
    if (reduce) return 0;
    const { width, height, trail, clicks } = state;
    const px = x * width;
    const py = y * height;
    let amount = 0;

    for (let i = 0; i < trail.length; i += 1) {
      const point = trail[i];
      const dx = px - point.x * width;
      const dy = py - point.y * height;
      const distance = Math.sqrt(dx * dx + dy * dy) / height;
      const influence = Math.exp(-(distance * distance) / 0.012) * point.life;
      if (influence > amount) amount = influence;
    }

    for (let i = 0; i < clicks.length; i += 1) {
      const click = clicks[i];
      const dx = px - click.x * width;
      const dy = py - click.y * height;
      const distance = Math.sqrt(dx * dx + dy * dy) / height;
      const ring = click.age * 0.7;
      const influence = Math.exp(-((distance - ring) * (distance - ring)) / 0.004) * click.life;
      if (influence > amount) amount = influence;
    }

    return amount;
  };

  const drawGlyphs = () => {
    const { width, height, cell, cellW, cols, rows, time, intro, rand } = state;
    const fontSize = Math.max(9, Math.round(cell * 1.02));

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `400 ${fontSize}px "Cascadia Mono", "SFMono-Regular", Consolas, monospace`;

    for (let row = 0; row < rows; row += 1) {
      const y = (row + 0.5) / rows;

      for (let col = 0; col < cols; col += 1) {
        const x = (col + 0.5) / cols;

        const warpX = x + 0.012 * Math.sin(y * 7.5 + time * 0.35) + 0.006 * Math.sin(y * 15 - time * 0.22);
        const warpY = y + 0.01 * Math.sin(x * 8 + time * 0.28) + 0.004 * Math.sin(x * 19 + time * 0.4);

        const horizon = horizonAt(warpX);
        const edge = warpY - horizon;
        const above = Math.max(0, -edge);
        const below = Math.max(0, edge);

        const rim = Math.exp(-(edge * edge) / 0.0022);
        const sky = Math.exp(-(above * above) / 0.028) * 0.32;
        const under = Math.exp(-(below * below) / 0.008) * 0.1;

        const sunX = 0.72 + 0.04 * Math.sin(time * 0.17);
        const sunY = 0.46;
        const sunDx = warpX - sunX;
        const sunDy = warpY - sunY;
        const sun = Math.exp(-((sunDx * sunDx) / 0.018 + (sunDy * sunDy) / 0.02)) * 0.55;

        let value = clamp(rim + sky + under + sun, 0, 1);

        const order = clamp(Math.abs(edge) * 1.8 + Math.abs(warpX - 0.5) * 0.5, 0, 1);
        const reveal = smoothstep(0, 1, (intro * 1.55 - order) / 0.45);
        value *= reveal;

        if (value < 0.008) continue;

        const index = row * cols + col;
        if (rand[index] > (0.05 + value * 0.95) * DENSITY) continue;

        let character = Math.round(clamp(value, 0, 1) * (CHARS.length - 1));

        if (!reduce && hash(col, row, Math.floor(time * 7)) < 0.08) {
          character = clamp(character + (hash(col, row, 91) > 0.5 ? 1 : -1), 0, CHARS.length - 1);
        }

        if (intro < 1 && hash(col, row, Math.floor(time * 20)) > reveal) {
          character = Math.floor(hash(col, row, Math.floor(time * 24)) * CHARS.length);
        }

        const scramble = scrambleAt(x, y);
        if (scramble > 0.04) {
          value = clamp(value + scramble * 0.7, 0, 1);
          character = Math.floor(hash(col, row, Math.floor(time * 22)) * CHARS.length);
        }

        const colorIndex = Math.min(LUT_SIZE - 1, Math.floor(value * (LUT_SIZE - 1)));
        ctx.globalAlpha = 0.09 + value * 0.62;
        ctx.fillStyle = lut[colorIndex];
        ctx.fillText(CHARS[character], (col + 0.5) * cellW, (row + 0.5) * cell);
      }
    }

    ctx.globalAlpha = 1;
  };

  const draw = () => {
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    drawBackground();
    drawGlyphs();
  };

  const updateTrail = (delta) => {
    if (reduce) return;

    state.trail = state.trail.filter((point) => {
      point.age += delta;
      point.life = Math.max(0, 1 - point.age / TRAIL_LIFE);
      return point.age < TRAIL_LIFE;
    });

    state.clicks = state.clicks.filter((click) => {
      click.age += delta;
      click.life = Math.max(0, 1 - click.age / CLICK_LIFE);
      return click.age < CLICK_LIFE;
    });
  };

  const frame = (now) => {
    state.raf = 0;
    if (!state.visible || document.hidden) return;

    const delta = state.last ? Math.min((now - state.last) / 1000, 0.05) : 1 / 60;
    state.last = now;

    if (!reduce) {
      state.time += delta * 0.55;
      if (state.intro < 1) state.intro = Math.min(1, state.intro + delta / INTRO_SECONDS);
      updateTrail(delta);
    }

    if (now - state.lastDraw > 30) {
      state.lastDraw = now;
      draw();
    }

    if (!reduce) state.raf = requestAnimationFrame(frame);
  };

  const wake = () => {
    if (reduce || state.raf || !state.visible || document.hidden) return;
    state.last = 0;
    state.raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    // clientWidth/Height не зависят от entrance-трансформации сцены
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    state.width = width;
    state.height = height;
    state.dpr = dpr;
    state.cell = width < 520 ? 12 : width < 900 ? 14 : 17;
    state.cellW = state.cell * 0.62;
    state.cols = Math.ceil(width / state.cellW);
    state.rows = Math.ceil(height / state.cell);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const rand = new Float32Array(state.cols * state.rows);
    for (let row = 0; row < state.rows; row += 1) {
      for (let col = 0; col < state.cols; col += 1) {
        rand[row * state.cols + col] = hash(col, row, 0);
      }
    }
    state.rand = rand;

    draw();
    wake();
  };

  const locate = (event) => {
    const rect = stage.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    return { x, y };
  };

  stage.addEventListener(
    "pointermove",
    (event) => {
      if (reduce) return;
      const point = locate(event);
      if (!point) return;

      const last = state.trail[0];
      if (last) {
        const dx = (point.x - last.x) * state.width;
        const dy = (point.y - last.y) * state.height;
        if (dx * dx + dy * dy < 30) return;
      }

      state.trail.unshift({ x: point.x, y: point.y, age: 0, life: 1 });
      if (state.trail.length > 24) state.trail.pop();
      wake();
    },
    { passive: true }
  );

  stage.addEventListener(
    "pointerdown",
    (event) => {
      if (reduce) return;
      const point = locate(event);
      if (!point) return;

      state.clicks.unshift({ x: point.x, y: point.y, age: 0, life: 1 });
      if (state.clicks.length > 4) state.clicks.pop();
      wake();
    },
    { passive: true }
  );

  const observer = new IntersectionObserver(
    (entries) => {
      state.visible = entries.some((entry) => entry.isIntersecting);
      if (state.visible) {
        state.last = 0;
        wake();
      }
    },
    { threshold: 0.01 }
  );
  observer.observe(stage);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      state.last = 0;
      wake();
    }
  });

  const onMotionChange = (event) => {
    reduce = event.matches;
    if (reduce) {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
      state.intro = 1;
      draw();
    } else {
      state.intro = 0;
      state.last = 0;
      wake();
    }
  };

  if (typeof reduceQuery.addEventListener === "function") {
    reduceQuery.addEventListener("change", onMotionChange);
  }

  resize();
})();
