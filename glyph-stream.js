/* ============================================================
   GlyphStream — порт @reactbits-starter/glyph-stream-tw на canvas 2D.
   Жидкий поток глифов следует за курсором, оставляет тающий след
   и разбрызгивается при нажатии. Используется как фон блока этапов.
   ============================================================ */

(() => {
  "use strict";

  const DEFAULTS = {
    colors: ["#5227FF", "#FF9FFC"],
    glyphColor: "rgba(255, 255, 255, 0.82)",
    characters: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
    fontFamily: "Cascadia Mono, Consolas, monospace",
    cellSize: 14,
    cellGap: 2,
    cellRadius: 2,
    glyphScale: 0.56,
    thickness: 0.7,
    trailLength: 0.85,
    smoothing: 0.45,
    wobble: 0.35,
    momentum: 0.7,
    viscosity: 0.15,
    tension: 0.15,
    breakup: 0.9,
    edgeSoftness: 0.5,
    sheen: 0.45,
    splash: true,
    splashSize: 1.2,
    autoplay: false,
    autoplaySpeed: 1,
    idleDelay: 1.5,
    intro: true,
    interactive: true,
    maxDpr: 2
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const lerp = (from, to, t) => from + (to - from) * t;

  const smoothstep = (edge0, edge1, value) => {
    const t = clamp((value - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  const hash = (x, y, z = 0) => {
    let h =
      Math.imul(x + 1, 374761393) ^
      Math.imul(y + 1, 668265263) ^
      Math.imul(z + 1, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };

  const colorProbe = document.createElement("canvas");
  colorProbe.width = 1;
  colorProbe.height = 1;
  const colorProbeCtx = colorProbe.getContext("2d", { willReadFrequently: true });

  const parseColor = (value, fallback = [0, 0, 0, 1]) => {
    if (!colorProbeCtx || typeof value !== "string" || !value.trim()) return fallback;

    try {
      colorProbeCtx.clearRect(0, 0, 1, 1);
      colorProbeCtx.fillStyle = "#000000";
      colorProbeCtx.fillStyle = value;
      colorProbeCtx.fillRect(0, 0, 1, 1);
      const data = colorProbeCtx.getImageData(0, 0, 1, 1).data;
      return [data[0], data[1], data[2], data[3] / 255];
    } catch {
      return fallback;
    }
  };

  const srgbToLinear = (channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };

  const linearToSrgb = (channel) => {
    const c = clamp(channel, 0, 1);
    const srgb = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.round(clamp(srgb, 0, 1) * 255);
  };

  const rgbToOklab = ([r, g, b]) => {
    const R = srgbToLinear(r);
    const G = srgbToLinear(g);
    const B = srgbToLinear(b);

    const l = 0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B;
    const m = 0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B;
    const s = 0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B;

    const l_ = Math.cbrt(l);
    const m_ = Math.cbrt(m);
    const s_ = Math.cbrt(s);

    return [
      0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
      1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
      0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
    ];
  };

  const oklabToRgb = ([L, a, b]) => {
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.291485548 * b;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    return [
      linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
    ];
  };

  const makeLut = (from, to, steps = 48) => {
    const fromLab = rgbToOklab(from);
    const toLab = rgbToOklab(to);

    return Array.from({ length: steps }, (_, index) => {
      const t = steps === 1 ? 0 : index / (steps - 1);
      const rgb = oklabToRgb([
        lerp(fromLab[0], toLab[0], t),
        lerp(fromLab[1], toLab[1], t),
        lerp(fromLab[2], toLab[2], t)
      ]);

      return {
        css: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`,
        alpha: lerp(from[3], to[3], t)
      };
    });
  };

  const roundRectPath = (ctx, x, y, width, height, radius) => {
    const r = clamp(radius, 0, Math.min(width, height) / 2);
    ctx.beginPath();

    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, width, height, r);
      return;
    }

    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  const initGlyphStream = (container) => {
    if (container.dataset.glyphStreamReady === "1") return;
    container.dataset.glyphStreamReady = "1";

    const host = container.closest(".process-slider") || container.parentElement;
    if (!host) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduceMotion.matches || !("IntersectionObserver" in window)) {
      container.hidden = true;
      return;
    }

    let settings;
    try {
      settings = Object.assign({}, DEFAULTS, JSON.parse(container.dataset.glyph || "{}"));
    } catch {
      settings = Object.assign({}, DEFAULTS);
    }

    const canvas = document.createElement("canvas");
    canvas.className = "glyph-stream__canvas";
    canvas.setAttribute("aria-hidden", "true");
    container.append(canvas);

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) {
      container.hidden = true;
      return;
    }

    const getNumber = (value, fallback, min, max) => {
      const number = Number(value);
      return Number.isFinite(number) ? clamp(number, min, max) : fallback;
    };

    const baseCellSize = getNumber(settings.cellSize, DEFAULTS.cellSize, 8, 28);
    const cellGap = getNumber(settings.cellGap, DEFAULTS.cellGap, 0, 8);
    const cellRadius = getNumber(settings.cellRadius, DEFAULTS.cellRadius, 0, 14);
    const glyphScale = getNumber(settings.glyphScale, DEFAULTS.glyphScale, 0, 1);
    const thickness = getNumber(settings.thickness, DEFAULTS.thickness, 0.1, 2);
    const trailLength = getNumber(settings.trailLength, DEFAULTS.trailLength, 0.2, 4);
    const smoothing = getNumber(settings.smoothing, DEFAULTS.smoothing, 0, 1);
    const wobble = getNumber(settings.wobble, DEFAULTS.wobble, 0, 1);
    const momentum = getNumber(settings.momentum, DEFAULTS.momentum, 0, 1);
    const viscosity = getNumber(settings.viscosity, DEFAULTS.viscosity, 0, 1);
    const tension = getNumber(settings.tension, DEFAULTS.tension, 0, 1);
    const breakup = getNumber(settings.breakup, DEFAULTS.breakup, 0, 1);
    const edgeSoftness = getNumber(settings.edgeSoftness, DEFAULTS.edgeSoftness, 0, 1);
    const sheen = getNumber(settings.sheen, DEFAULTS.sheen, 0, 1);
    const splashSize = getNumber(settings.splashSize, DEFAULTS.splashSize, 0, 4);
    const autoplaySpeed = getNumber(settings.autoplaySpeed, DEFAULTS.autoplaySpeed, 0, 4);
    const idleDelay = getNumber(settings.idleDelay, DEFAULTS.idleDelay, 0, 10);
    const maxDpr = getNumber(settings.maxDpr, DEFAULTS.maxDpr, 1, 3);
    const compact =
      window.innerWidth <= 820 ||
      (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    const dprCap = compact ? Math.min(maxDpr, 1.5) : maxDpr;
    const drawInterval = compact ? 32 : 0;

    const characters =
      String(settings.characters || DEFAULTS.characters).replace(/\s+/g, "") ||
      DEFAULTS.characters;
    const fontFamily = String(settings.fontFamily || DEFAULTS.fontFamily);

    const resolveColor = (value, fallback) => {
      if (typeof value === "string" && value.trim().toLowerCase() === "currentcolor") {
        return parseColor(getComputedStyle(host).color, fallback);
      }
      return parseColor(value, fallback);
    };

    const colors =
      Array.isArray(settings.colors) && settings.colors.length >= 2
        ? settings.colors
        : DEFAULTS.colors;
    const freshColor = resolveColor(colors[0], [82, 39, 255, 1]);
    const agedColor = resolveColor(colors[1], [255, 159, 252, 1]);
    const lut = makeLut(freshColor, agedColor, 48);

    const glyphColor = resolveColor(settings.glyphColor, [255, 255, 255, 0.82]);
    const glyphCss = `rgb(${glyphColor[0]},${glyphColor[1]},${glyphColor[2]})`;
    const glyphAlpha = glyphColor[3];

    let width = 0;
    let height = 0;
    let dpr = 1;
    let cellSize = baseCellSize;
    let step = cellSize + cellGap;
    let cols = 0;
    let rows = 0;
    let alpha = new Float32Array(0);
    let colorT = new Float32Array(0);

    const samples = [];
    const drops = [];

    const nozzle = { x: 0, y: 0, vx: 0, vy: 0 };
    const target = { x: 0, y: 0 };
    const lastEmit = { x: 0, y: 0 };
    const pointer = { x: 0, y: 0 };

    let pointerActive = false;
    let awaySince = -Infinity;
    let introStart = 0;
    let introDone = !settings.intro;
    let emitAccumulator = 0;
    let lastStationary = 0;
    let lastAutoSplash = 0;
    let visible = false;
    let running = false;
    let raf = 0;
    let lastTime = 0;
    let lastDraw = 0;
    let startTime = performance.now();
    let tileAtlas = null;
    let tileSize = 0;
    let glyphAtlas = null;
    let glyphTileSize = 0;

    const buildAtlases = () => {
      const radius = Math.min(cellRadius, cellSize / 2);
      const tw = Math.max(1, Math.ceil(cellSize * dpr));
      const tiles = document.createElement("canvas");
      tiles.width = tw;
      tiles.height = tw * lut.length;
      const tg = tiles.getContext("2d");
      if (tg) {
        const r = radius * dpr;
        const size = tw;
        for (let index = 0; index < lut.length; index += 1) {
          const color = lut[index];
          const y = index * tw;
          tg.globalAlpha = color.alpha;
          tg.fillStyle = color.css;
          roundRectPath(tg, 0, y, size, size, r);
          tg.fill();

          if (sheen > 0.01) {
            tg.globalAlpha = sheen * 0.28;
            tg.fillStyle = "#FFFFFF";
            roundRectPath(
              tg,
              dpr,
              y + dpr,
              Math.max(1, (cellSize - 2)) * dpr,
              Math.max(1, cellSize * 0.18) * dpr,
              Math.min(radius, 1.5) * dpr
            );
            tg.fill();
          }
        }
        tg.globalAlpha = 1;
        tileAtlas = tiles;
        tileSize = tw;
      } else {
        tileAtlas = null;
        tileSize = 0;
      }

      const fontSize = Math.max(5, cellSize * glyphScale);
      const gw = Math.max(1, Math.ceil(step * dpr));
      if (fontSize > 1 && glyphAlpha > 0.01) {
        const glyphs = document.createElement("canvas");
        glyphs.width = gw * characters.length;
        glyphs.height = gw;
        const gg = glyphs.getContext("2d");
        if (gg) {
          gg.textAlign = "center";
          gg.textBaseline = "middle";
          gg.font = `600 ${fontSize * dpr}px ${fontFamily}`;
          gg.fillStyle = glyphCss;
          const gy = gw / 2 + cellSize * 0.03 * dpr;
          for (let index = 0; index < characters.length; index += 1) {
            gg.fillText(characters[index], index * gw + gw / 2, gy);
          }
          glyphAtlas = glyphs;
          glyphTileSize = gw;
        } else {
          glyphAtlas = null;
        }
      } else {
        glyphAtlas = null;
      }
    };

    const resize = () => {
      const rect = host.getBoundingClientRect();
      const nextWidth = Math.max(1, Math.round(rect.width));
      const nextHeight = Math.max(1, Math.round(rect.height));
      const nextDpr = Math.min(window.devicePixelRatio || 1, dprCap);

      if (
        nextWidth === width &&
        nextHeight === height &&
        nextDpr === dpr &&
        alpha.length > 0
      ) {
        return;
      }

      width = nextWidth;
      height = nextHeight;
      dpr = nextDpr;
      hostRect = null;

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cellSize = width < 560 ? Math.min(baseCellSize, 11) : baseCellSize;
      step = cellSize + cellGap;
      cols = Math.ceil(width / step) + 1;
      rows = Math.ceil(height / step) + 1;
      alpha = new Float32Array(cols * rows);
      colorT = new Float32Array(cols * rows);
      buildAtlases();

      samples.length = 0;
      drops.length = 0;
      emitAccumulator = 0;

      const startX = introDone ? width * 0.5 : width * 0.04;
      const startY = height * 0.5;

      nozzle.x = startX;
      nozzle.y = startY;
      nozzle.vx = 0;
      nozzle.vy = 0;
      target.x = startX;
      target.y = startY;
      lastEmit.x = startX;
      lastEmit.y = startY;

      if (!introDone) introStart = 0;
    };

    const emitSample = (x, y, speed, scale = 1) => {
      const speedNorm = clamp(speed / 1100, 0, 1);
      const baseRadius =
        step * (0.78 + thickness * 0.72) * (0.9 + speedNorm * 0.45) * scale;
      const life = trailLength * (0.82 + Math.random() * 0.36);

      samples.push({
        x,
        y,
        radius: Math.max(2, baseRadius),
        age: 0,
        life,
        seed: Math.random(),
        shift: (Math.random() - 0.5) * 0.08
      });

      if (samples.length > 180) samples.splice(0, samples.length - 180);
    };

    const spawnSplash = (x, y, scale = 1) => {
      if (!settings.splash) return;

      const count = Math.round(18 + 10 * clamp(scale, 0, 2));
      const power = 120 * splashSize * clamp(scale, 0.4, 2);

      for (let index = 0; index < count; index += 1) {
        const angle = (index / count) * Math.PI * 2 + Math.random() * 0.35;
        const speed = power * (0.55 + Math.random() * 0.8);

        drops.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - power * 0.55,
          age: 0,
          life: 0.55 + Math.random() * 0.55,
          size: cellSize * (0.35 + Math.random() * 0.35),
          colorT: 0.05 + Math.random() * 0.35
        });
      }

      if (drops.length > 120) drops.splice(0, drops.length - 120);
    };

    const update = (now, dt) => {
      for (let index = samples.length - 1; index >= 0; index -= 1) {
        const sample = samples[index];
        sample.age += dt;
        if (sample.age >= sample.life) samples.splice(index, 1);
      }

      for (let index = drops.length - 1; index >= 0; index -= 1) {
        const drop = drops[index];
        drop.age += dt;

        if (drop.age >= drop.life) {
          drops.splice(index, 1);
          continue;
        }

        drop.vy += 780 * dt;
        drop.vx *= Math.exp(-1.8 * dt);
        drop.vy *= Math.exp(-0.35 * dt);
        drop.x += drop.vx * dt;
        drop.y += drop.vy * dt;
      }

      if (!introDone && settings.intro && !pointerActive) {
        if (!introStart) introStart = now;

        const progress = clamp((now - introStart) / 1700, 0, 1);
        const eased = progress * progress * (3 - 2 * progress);

        target.x = lerp(width * 0.04, width * 0.96, eased);
        target.y = height * (0.5 + Math.sin(eased * Math.PI * 2.1) * 0.17);

        if (progress >= 1) {
          introDone = true;
          awaySince = now;
        }
      } else if (pointerActive) {
        target.x = pointer.x;
        target.y = pointer.y;
      } else if (settings.autoplay && now - awaySince >= idleDelay * 1000) {
        const t = (now - startTime) * 0.00024 * autoplaySpeed;

        target.x =
          width *
          (0.5 + Math.sin(t * 1.15) * 0.38 + Math.sin(t * 2.31 + 1.4) * 0.065);
        target.y =
          height *
          (0.52 + Math.cos(t * 1.43) * 0.27 + Math.sin(t * 2.77) * 0.05);

        if (now - lastAutoSplash > 4800 + Math.random() * 2600) {
          spawnSplash(target.x, target.y, 0.6);
          lastAutoSplash = now;
        }
      }

      const spring = 250 - 190 * smoothing;
      const damping = 32 - 24 * wobble;

      nozzle.vx += (target.x - nozzle.x) * spring * dt;
      nozzle.vy += (target.y - nozzle.y) * spring * dt;

      const damp = Math.exp(-damping * dt * (1 - momentum * 0.35));
      nozzle.vx *= damp;
      nozzle.vy *= damp;

      nozzle.x += nozzle.vx * dt;
      nozzle.y += nozzle.vy * dt;

      const pad = cellSize * 0.5;

      if (nozzle.x < pad) {
        nozzle.x = pad;
        nozzle.vx = Math.abs(nozzle.vx) * 0.35;
      } else if (nozzle.x > width - pad) {
        nozzle.x = width - pad;
        nozzle.vx = -Math.abs(nozzle.vx) * 0.35;
      }

      if (nozzle.y < pad) {
        nozzle.y = pad;
        nozzle.vy = Math.abs(nozzle.vy) * 0.35;
      } else if (nozzle.y > height - pad) {
        nozzle.y = height - pad;
        nozzle.vy = -Math.abs(nozzle.vy) * 0.35;
      }

      const dx = nozzle.x - lastEmit.x;
      const dy = nozzle.y - lastEmit.y;
      const distance = Math.hypot(dx, dy);
      const speed = distance / Math.max(dt, 0.001);
      const spacing = Math.max(3, step * 0.42);

      emitAccumulator += distance;

      if (emitAccumulator >= spacing) {
        const count = Math.min(16, Math.floor(emitAccumulator / spacing));

        for (let index = 1; index <= count; index += 1) {
          const t = index / count;
          emitSample(
            lerp(lastEmit.x, nozzle.x, t),
            lerp(lastEmit.y, nozzle.y, t),
            speed
          );
        }

        emitAccumulator -= count * spacing;
      }

      lastEmit.x = nozzle.x;
      lastEmit.y = nozzle.y;

      if (distance < 0.6 && now - lastStationary > 50) {
        emitSample(
          nozzle.x + (Math.random() - 0.5) * 2,
          nozzle.y + (Math.random() - 0.5) * 2,
          0,
          0.72
        );
        lastStationary = now;
      }
    };

    const draw = (now) => {
      ctx.clearRect(0, 0, width, height);
      alpha.fill(0);

      for (let index = 0; index < samples.length; index += 1) {
        const sample = samples[index];
        const lifeT = clamp(sample.age / sample.life, 0, 1);
        const fade = Math.pow(1 - lifeT, 0.9);
        if (fade < 0.015) continue;

        const radius = Math.max(
          1,
          sample.radius * (1 - 0.52 * Math.pow(lifeT, 1.35))
        );
        const soft = Math.max(0.001, 1 - edgeSoftness * 0.88);

        const minCol = Math.max(0, Math.floor((sample.x - radius) / step));
        const maxCol = Math.min(cols - 1, Math.ceil((sample.x + radius) / step));
        const minRow = Math.max(0, Math.floor((sample.y - radius) / step));
        const maxRow = Math.min(rows - 1, Math.ceil((sample.y + radius) / step));

        for (let row = minRow; row <= maxRow; row += 1) {
          const cellY = row * step + cellSize / 2;
          const dy = (cellY - sample.y) / radius;

          for (let col = minCol; col <= maxCol; col += 1) {
            const cellX = col * step + cellSize / 2;
            const dx = (cellX - sample.x) / radius;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance >= 1) continue;

            let edge = 1;
            if (edgeSoftness > 0.001) {
              edge = 1 - smoothstep(soft, 1, distance);
            }
            if (edge <= 0.01) continue;

            let pinch = 1;
            if (lifeT > 0.5 && breakup > 0.001) {
              const tail = (lifeT - 0.5) / 0.5;
              const noise = hash(col, row, Math.floor(sample.seed * 997));

              if (noise < tail * breakup * 0.75) continue;
              pinch = 1 - tail * breakup * 0.25;
            }

            const amount = fade * edge * pinch;
            if (amount <= 0.015) continue;

            const cellIndex = row * cols + col;
            if (amount > alpha[cellIndex]) {
              alpha[cellIndex] = amount;
              colorT[cellIndex] = clamp(lifeT + sample.shift, 0, 1);
            }
          }
        }
      }

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const fontSize = Math.max(5, cellSize * glyphScale);
      const useGlyphs = fontSize > 1 && glyphAtlas && glyphAlpha > 0.01;
      const lutMax = lut.length - 1;
      const epoch = Math.floor(now / 800);

      if (tileAtlas) {
        for (let row = 0; row < rows; row += 1) {
          const y = row * step + cellGap / 2;
          for (let col = 0; col < cols; col += 1) {
            const cellIndex = row * cols + col;
            const amount = alpha[cellIndex];
            if (amount <= 0.02) continue;

            const lutIndex = Math.min(
              lutMax,
              Math.round(colorT[cellIndex] * lutMax)
            );
            const x = col * step + cellGap / 2;

            ctx.globalAlpha = amount * lut[lutIndex].alpha;
            ctx.drawImage(
              tileAtlas,
              0,
              lutIndex * tileSize,
              tileSize,
              tileSize,
              x,
              y,
              cellSize,
              cellSize
            );

            if (useGlyphs) {
              const glyphIndex = Math.min(
                characters.length - 1,
                Math.floor(hash(col, row, epoch) * characters.length)
              );

              ctx.globalAlpha = amount * glyphAlpha;
              ctx.drawImage(
                glyphAtlas,
                glyphIndex * glyphTileSize,
                0,
                glyphTileSize,
                glyphTileSize,
                col * step,
                row * step,
                step,
                step
              );
            }
          }
        }
      } else {
        const radius = Math.min(cellRadius, cellSize / 2);
        for (let row = 0; row < rows; row += 1) {
          for (let col = 0; col < cols; col += 1) {
            const cellIndex = row * cols + col;
            const amount = alpha[cellIndex];
            if (amount <= 0.02) continue;

            const lutIndex = Math.min(
              lutMax,
              Math.round(colorT[cellIndex] * lutMax)
            );
            const color = lut[lutIndex];
            const x = col * step + cellGap / 2;
            const y = row * step + cellGap / 2;

            ctx.globalAlpha = amount * color.alpha;
            ctx.fillStyle = color.css;
            roundRectPath(ctx, x, y, cellSize, cellSize, radius);
            ctx.fill();

            if (sheen > 0.01) {
              ctx.globalAlpha = amount * sheen * 0.28;
              ctx.fillStyle = "#FFFFFF";
              roundRectPath(
                ctx,
                x + 1,
                y + 1,
                Math.max(1, cellSize - 2),
                Math.max(1, cellSize * 0.18),
                Math.min(radius, 1.5)
              );
              ctx.fill();
            }

            if (useGlyphs) {
              const character =
                characters[
                  Math.floor(hash(col, row, epoch) * characters.length)
                ] || "·";
              ctx.globalAlpha = amount * glyphAlpha;
              ctx.fillStyle = glyphCss;
              ctx.fillText(
                character,
                col * step + step / 2,
                row * step + step / 2 + cellSize * 0.03
              );
            }
          }
        }
      }

      for (let index = 0; index < drops.length; index += 1) {
        const drop = drops[index];
        const lifeT = drop.age / drop.life;
        const amount = Math.pow(1 - lifeT, 1.1);
        if (amount <= 0.02) continue;

        const size = Math.max(2, drop.size * (1 - 0.45 * lifeT));
        const col = Math.round((drop.x - cellSize / 2) / step);
        const row = Math.round((drop.y - cellSize / 2) / step);
        if (col < 0 || col >= cols || row < 0 || row >= rows) continue;

        const x = col * step + cellGap / 2 + (cellSize - size) / 2;
        const y = row * step + cellGap / 2 + (cellSize - size) / 2;
        const lutIndex = Math.min(
          lutMax,
          Math.round(drop.colorT * lutMax)
        );
        const color = lut[lutIndex];

        ctx.globalAlpha = amount * color.alpha;
        if (tileAtlas) {
          ctx.drawImage(
            tileAtlas,
            0,
            lutIndex * tileSize,
            tileSize,
            tileSize,
            x,
            y,
            size,
            size
          );
        } else {
          ctx.fillStyle = color.css;
          roundRectPath(ctx, x, y, size, size, Math.min(cellRadius, size / 2));
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
    };

    const frame = (now) => {
      if (!running) return;

      const dt = clamp((now - lastTime) / 1000, 0.001, 0.05);
      lastTime = now;

      update(now, dt);
      if (drawInterval <= 0 || now - lastDraw >= drawInterval) {
        lastDraw = now;
        draw(now);
      }

      raf = window.requestAnimationFrame(frame);
    };

    const start = () => {
      if (running) return;
      resize();
      running = true;
      lastTime = performance.now();
      raf = window.requestAnimationFrame(frame);
    };

    const stop = () => {
      running = false;
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
    };

    let hostRect = null;
    host.addEventListener(
      "pointerenter",
      () => {
        hostRect = host.getBoundingClientRect();
      },
      { passive: true }
    );
    window.addEventListener(
      "scroll",
      () => {
        hostRect = null;
      },
      { passive: true }
    );

    const setPointer = (event) => {
      if (!hostRect) hostRect = host.getBoundingClientRect();
      pointer.x = clamp(event.clientX - hostRect.left, 0, width);
      pointer.y = clamp(event.clientY - hostRect.top, 0, height);
    };

    host.addEventListener(
      "pointerenter",
      (event) => {
        if (!settings.interactive) return;
        pointerActive = true;
        introDone = true;
        awaySince = performance.now();
        setPointer(event);
      },
      { passive: true }
    );

    host.addEventListener(
      "pointermove",
      (event) => {
        if (!settings.interactive) return;
        pointerActive = true;
        introDone = true;
        setPointer(event);
      },
      { passive: true }
    );

    const releasePointer = () => {
      if (!pointerActive) return;
      pointerActive = false;
      awaySince = performance.now();
    };

    host.addEventListener("pointerleave", releasePointer, { passive: true });
    host.addEventListener("pointercancel", releasePointer, { passive: true });
    host.addEventListener(
      "pointerup",
      (event) => {
        if (event.pointerType !== "mouse") releasePointer();
      },
      { passive: true }
    );

    host.addEventListener(
      "pointerdown",
      (event) => {
        if (!settings.interactive || !settings.splash) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;

        setPointer(event);
        spawnSplash(pointer.x, pointer.y, 1);
      },
      { passive: true }
    );

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;

        visible = entry.isIntersecting;

        if (visible) {
          if (!introDone && !introStart) introStart = performance.now();
          start();
        } else {
          stop();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(host);

    if ("ResizeObserver" in window) {
      const resizeObserver = new ResizeObserver(() => {
        if (visible) {
          resize();
        }
      });
      resizeObserver.observe(host);
    }

    window.addEventListener("resize", () => {
      if (visible) resize();
    }, { passive: true });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
      else if (visible) start();
    });

    if (typeof reduceMotion.addEventListener === "function") {
      reduceMotion.addEventListener("change", (event) => {
        if (event.matches) {
          stop();
          container.hidden = true;
        } else {
          container.hidden = false;
          resize();
          if (visible) start();
        }
      });
    }

    resize();
  };

  document.querySelectorAll("[data-glyph-stream]").forEach(initGlyphStream);
})();
