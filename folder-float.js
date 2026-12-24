/* ============================================================
   FolderFloat — vanilla-порт компонента React Bits.
   Папка открывается, записки вылетают и живут в невесомости.
   matter-js подключается с CDN; без него остаётся CSS-дрейф.
   ============================================================ */

(() => {
  "use strict";

  const MatterLib = window.Matter;
  const { Bodies, Body, Composite, Engine } = MatterLib || {};
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const PAD = 28;
  const CHAR = 7.2;
  const GAP = 12;
  const ROW = 48;
  const DRAG_MIN = 4;
  const ZONE_PAD = 8;
  const compact =
    window.innerWidth <= 820 ||
    (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  const PHYSICS_INTERVAL = compact ? 32 : 0;

  const jitter = (index) => {
    const value = Math.sin(index * 12.9898 + 4.1414) * 43758.5453;
    return value - Math.floor(value);
  };

  /* Подписи и адрес приходят из data-атрибутов: экранируем и не пускаем на чужой origin. */
  const escapeHTML = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  const safeHref = (value) => {
    const href = String(value || "").trim();
    if (!href) return "";
    try {
      const url = new URL(href, location.href);
      return url.origin === location.origin ? href : "";
    } catch (_) {
      return "";
    }
  };

  const layout = (list, spread, lift, tilt, sizes) => {
    const rows = [];
    let row = [];
    let width = 0;

    list.forEach((label, index) => {
      const pillWidth = sizes[index]?.w ?? PAD + label.length * CHAR;
      if (row.length && width + GAP + pillWidth > spread * 2) {
        rows.push({ items: row, width });
        row = [];
        width = 0;
      }
      row.push({ index, pillWidth });
      width += (row.length > 1 ? GAP : 0) + pillWidth;
    });
    if (row.length) rows.push({ items: row, width });

    const positions = [];
    rows.forEach((current, rowIndex) => {
      let x = -current.width / 2;
      const shift = (rowIndex % 2 ? 1 : -1) * Math.min(16, spread * 0.1);
      current.items.forEach(({ index, pillWidth }) => {
        const j = jitter(index);
        positions[index] = {
          x: x + pillWidth / 2 + shift + (j - 0.5) * 6,
          y: -lift - rowIndex * ROW - j * 6,
          r: tilt * (j * 2 - 1)
        };
        x += pillWidth + GAP;
      });
    });
    return positions;
  };

  const initialize = (root) => {
    const labels = (root.dataset.items || "").split("|").map((item) => item.trim()).filter(Boolean);
    const label = root.dataset.label || "название бизнеса";
    const sublabel = root.dataset.sublabel || `${labels.length} заметок`;
    const href = safeHref(root.dataset.href);
    if (!labels.length) return;

    if (Engine && !reduce) root.setAttribute("data-physics", "");

    const parent = root.parentElement;
    const available = parent ? parent.clientWidth : 300;
    const inRow =
      parent &&
      parent.classList.contains("works-cards") &&
      window.innerWidth > 900;
    const count = inRow ? parent.querySelectorAll(":scope > .folder-float").length : 1;
    let width = Math.min(300, Math.max(220, available - 40));
    if (inRow && count > 1) {
      /* Ряд папок: учитываем перекрытие соседних карточек (margin-left в style.css). */
      const overlap = Math.min(32, Math.max(12, window.innerWidth * 0.015));
      width = Math.min(300, Math.max(180, Math.floor((available + (count - 1) * overlap) / count) - 12));
    }
    const spread = Math.min(190, Math.round(width * 0.63));

    const settings = {
      width,
      height: 220,
      radius: 4,
      spread,
      lift: 32,
      tilt: 8,
      flapAngle: 34,
      restAngle: 16,
      openDuration: 520,
      stagger: 45,
      drift: 0.5
    };

    root.style.setProperty("--ff-w", `${settings.width}px`);
    root.style.setProperty("--ff-h", `${settings.height}px`);
    root.style.setProperty("--ff-r", `${settings.radius}px`);
    root.style.setProperty("--ff-spread", `${settings.spread}px`);
    root.style.setProperty("--ff-lift", `${settings.lift}px`);
    root.style.setProperty("--ff-angle", `${settings.flapAngle}deg`);
    root.style.setProperty("--ff-rest", `${settings.restAngle}deg`);
    root.style.setProperty("--ff-open", `${settings.openDuration}ms`);
    root.style.setProperty("--ff-close", `${Math.round(settings.openDuration * 0.6)}ms`);
    root.style.setProperty("--ff-stagger", `${settings.stagger}ms`);
    root.style.setProperty("--ff-n", String(labels.length));
    root.style.setProperty(
      "--ff-spring",
      `cubic-bezier(0.34, ${(1 + 0.3 * 1.9).toFixed(2)}, 0.64, 1)`
    );

    const triggerMarkup = href
      ? `<a class="folder-float__trigger" href="${escapeHTML(href)}" aria-label="${escapeHTML(`${label}, ${sublabel} — открыть сайт`)}"></a>`
      : `<button type="button" class="folder-float__trigger" aria-expanded="false" aria-label="${escapeHTML(`${label}, ${sublabel}`)}"></button>`;

    root.innerHTML = `
      <div class="folder-float__items"></div>
      <div class="folder-float__folder">
        <span class="folder-float__back" aria-hidden="true"></span>
        <span class="folder-float__paper" aria-hidden="true"></span>
        <span class="folder-float__front" aria-hidden="true">
          <span class="folder-float__label">${escapeHTML(label)}</span>
          <span class="folder-float__sub">${escapeHTML(sublabel)}</span>
        </span>
        ${triggerMarkup}
      </div>
    `;

    const itemsHost = root.querySelector(".folder-float__items");
    const triggerButton = root.querySelector(".folder-float__trigger");
    const pills = labels.map((text, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "folder-float__item";
      button.tabIndex = -1;
      button.setAttribute("aria-hidden", "true");
      button.innerHTML = `<span class="folder-float__drift">${escapeHTML(text)}</span>`;
      itemsHost.appendChild(button);
      return button;
    });

    let dragClickAt = 0;

    const state = {
      open: false,
      live: false,
      sizes: [],
      positions: [],
      engine: null,
      bodies: [],
      walls: [],
      raf: 0,
      last: 0,
      started: 0,
      drag: null,
      zone: null,
      liveTimer: 0,
      popTimer: 0,
      visible: true,
      lastStep: 0
    };

    const measure = () => {
      state.sizes = pills.map((pill) => ({ w: pill.offsetWidth, h: pill.offsetHeight }));
      if (state.sizes.some((size) => !size.w)) return;
      state.positions = layout(labels, settings.spread, settings.lift, settings.tilt, state.sizes);
      pills.forEach((pill, index) => {
        const position = state.positions[index];
        pill.style.setProperty("--i", String(index));
        pill.style.setProperty("--x", `${position.x.toFixed(1)}px`);
        pill.style.setProperty("--y", `${position.y.toFixed(1)}px`);
        pill.style.setProperty("--r", `${position.r.toFixed(2)}deg`);
      });
    };

    const writePositions = () => {
      state.bodies.forEach((body, index) => {
        const pill = pills[index];
        if (!pill) return;
        pill.style.setProperty("--x", `${body.position.x.toFixed(1)}px`);
        pill.style.setProperty("--y", `${(body.position.y - state.sizes[index].h / 2).toFixed(1)}px`);
      });
    };

    const stopPhysics = () => {
      clearTimeout(state.liveTimer);
      cancelAnimationFrame(state.raf);
      state.raf = 0;
      if (state.engine) {
        writePositions();
        Composite.clear(state.engine.world, false, true);
        Engine.clear(state.engine);
      }
      state.engine = null;
      state.tick = null;
      state.bodies = [];
      state.walls = [];
      state.drag = null;
      state.live = false;
      root.removeAttribute("data-live");
    };

    const startPhysics = () => {
      if (!Engine || !state.open || reduce || state.engine) return;
      measure();

      const engine = Engine.create({ gravity: { x: 0, y: 0 } });
      engine.enableSleeping = false;
      state.engine = engine;

      const ys = state.positions.map((position) => position.y);
      const zone = {
        left: -settings.spread - ZONE_PAD,
        right: settings.spread + ZONE_PAD,
        top: Math.min(...ys) - ZONE_PAD,
        bottom: -settings.lift + Math.max(...state.sizes.map((size) => size.h))
      };
      state.zone = zone;

      state.bodies = pills.map((pill, index) => {
        const { w, h } = state.sizes[index];
        const position = state.positions[index];
        const body = Bodies.rectangle(position.x, position.y + h / 2, w, h, {
          chamfer: { radius: Math.min(h / 2 - 1, 16) },
          restitution: 0.55,
          friction: 0,
          frictionAir: 0.08,
          inertia: Infinity
        });
        body.plugin = { phase: jitter(index) * Math.PI * 2 };
        return body;
      });

      const thickness = 80;
      state.walls = [
        Bodies.rectangle((zone.left + zone.right) / 2, zone.top - thickness / 2, zone.right - zone.left + 2 * thickness, thickness, { isStatic: true }),
        Bodies.rectangle((zone.left + zone.right) / 2, zone.bottom + thickness / 2, zone.right - zone.left + 2 * thickness, thickness, { isStatic: true }),
        Bodies.rectangle(zone.left - thickness / 2, (zone.top + zone.bottom) / 2, thickness, zone.bottom - zone.top + 2 * thickness, { isStatic: true }),
        Bodies.rectangle(zone.right + thickness / 2, (zone.top + zone.bottom) / 2, thickness, zone.bottom - zone.top + 2 * thickness, { isStatic: true })
      ];

      Composite.add(engine.world, [...state.bodies, ...state.walls]);
      state.live = true;
      state.last = 0;
      state.started = performance.now();
      root.setAttribute("data-live", "");

      const tick = (now) => {
        state.raf = 0;
        if (!state.engine) return;
        if (document.hidden || !state.visible) return;
        if (PHYSICS_INTERVAL && now - state.lastStep < PHYSICS_INTERVAL - 2) {
          state.raf = requestAnimationFrame(tick);
          return;
        }
        state.lastStep = now;

        const delta = state.last ? Math.min(PHYSICS_INTERVAL ? 34 : 32, now - state.last) : 16;
        state.last = now;
        const seconds = (now - state.started) / 1000;
        const force = settings.drift * 0.00005 * Math.min(1, seconds / 2);

        state.bodies.forEach((body, index) => {
          if (state.drag && state.drag.index === index) return;
          const phase = body.plugin.phase;
          Body.applyForce(body, body.position, {
            x: Math.sin(seconds * 0.9 + phase) * force * body.mass,
            y: Math.cos(seconds * 1.3 + phase * 1.7) * force * body.mass
          });
        });

        Engine.update(engine, delta);
        writePositions();
        state.raf = requestAnimationFrame(tick);
      };
      state.lastStep = 0;
      state.tick = tick;
      state.raf = requestAnimationFrame(tick);
    };

    const resumePhysics = () => {
      if (!state.engine || state.raf || !state.visible || document.hidden || !state.tick) return;
      state.last = 0;
      state.lastStep = 0;
      state.raf = requestAnimationFrame(state.tick);
    };

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry) return;
          state.visible = entry.isIntersecting;
          if (state.visible) resumePhysics();
        },
        { threshold: 0.05 }
      );
      observer.observe(root);
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) resumePhysics();
    });

    const setOpen = (next) => {
      if (next === state.open) return;
      if (!next) stopPhysics();
      state.open = next;
      if (!href) triggerButton.setAttribute("aria-expanded", String(next));

      if (next) {
        measure();
        root.setAttribute("data-open", "");
        pills.forEach((pill) => {
          pill.tabIndex = 0;
          pill.removeAttribute("aria-hidden");
        });
        clearTimeout(state.liveTimer);
        state.liveTimer = setTimeout(
          startPhysics,
          settings.openDuration + (labels.length - 1) * settings.stagger + 80
        );
      } else {
        root.removeAttribute("data-open");
        pills.forEach((pill) => {
          pill.tabIndex = -1;
          pill.setAttribute("aria-hidden", "true");
        });
      }
    };

    const pick = (index) => {
      const pill = pills[index];
      if (!pill) return;
      pill.setAttribute("data-pop", "");
      clearTimeout(state.popTimer);
      state.popTimer = setTimeout(() => pill.removeAttribute("data-pop"), 320);
      setOpen(false);
    };

    const onDown = (event, index) => {
      if (!state.live || event.button !== 0) return;
      const body = state.bodies[index];
      if (!body) return;
      const rect = itemsHost.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      state.drag = {
        index,
        id: event.pointerId,
        dx: body.position.x - point.x,
        dy: body.position.y - point.y,
        sx: event.clientX,
        sy: event.clientY,
        moved: false,
        rect
      };
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch (_) {
        /* capture не обязателен */
      }
    };

    const onMove = (event, index) => {
      const drag = state.drag;
      if (!drag || drag.index !== index || drag.id !== event.pointerId) return;
      if (!drag.moved && Math.hypot(event.clientX - drag.sx, event.clientY - drag.sy) >= DRAG_MIN) {
        drag.moved = true;
        event.currentTarget.setAttribute("data-drag", "");
      }
      if (!drag.moved) return;

      const body = state.bodies[index];
      const { w, h } = state.sizes[index];
      const zone = state.zone;
      const rect = drag.rect;
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const x = Math.min(zone.right - w / 2, Math.max(zone.left + w / 2, point.x + drag.dx));
      const y = Math.min(zone.bottom - h / 2, Math.max(zone.top + h / 2, point.y + drag.dy));
      Body.setVelocity(body, { x: (x - body.position.x) * 0.6, y: (y - body.position.y) * 0.6 });
      Body.setPosition(body, { x, y });
    };

    const onUp = (event, index) => {
      const drag = state.drag;
      if (!drag || drag.index !== index || drag.id !== event.pointerId) return;
      state.drag = null;
      event.currentTarget.removeAttribute("data-drag");
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch (_) {
        /* уже отпущено */
      }
      if (!drag.moved && event.type === "pointerup") {
        /* На тач-устройствах click может не дойти: звук запускаем до закрытия. */
        if (event.pointerType !== "mouse") {
          root.dispatchEvent(new CustomEvent("spk:button-click", { bubbles: true }));
        }
        pick(index);
      }
      if (drag.moved) dragClickAt = performance.now();
    };

    pills.forEach((pill, index) => {
      pill.addEventListener("pointerdown", (event) => onDown(event, index));
      pill.addEventListener("pointermove", (event) => onMove(event, index));
      pill.addEventListener("pointerup", (event) => onUp(event, index));
      pill.addEventListener("pointercancel", (event) => onUp(event, index));
      pill.addEventListener("click", (event) => {
        /* После перетаскивания браузер всё равно шлёт click — гасим его без звука. */
        if (dragClickAt && performance.now() - dragClickAt < 400) {
          dragClickAt = 0;
          event.stopPropagation();
          event.preventDefault();
          return;
        }
        /* pick идемпотентен: закрывает папку и на pointerup, и на click. */
        pick(index);
      });
    });

    /* Папка с data-href работает как ссылка: клик ведёт на концепт, hover по-прежнему показывает записки. */
    if (!href) {
      triggerButton.addEventListener("click", () => setOpen(!state.open));
    }

    /* На тач-устройствах папка открывается кликом: hover-события там мешают. */
    root.dataset.trigger = window.matchMedia("(hover: hover) and (pointer: fine)").matches
      ? "hover"
      : "click";

    root.addEventListener("pointerenter", (event) => {
      if (root.dataset.trigger !== "hover" || event.pointerType !== "mouse") return;
      setOpen(true);
    });
    root.addEventListener("pointerleave", (event) => {
      if (root.dataset.trigger !== "hover" || event.pointerType !== "mouse") return;
      if (state.drag) return;
      setOpen(false);
    });
    root.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && state.open) {
        event.stopPropagation();
        setOpen(false);
      }
    });

    measure();
    document.fonts?.ready.then(measure);
  };

  document.querySelectorAll("[data-folder-float]").forEach(initialize);
})();
