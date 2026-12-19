/* ============================================================
   Бегущая строка в духе Animata Container Marquee:
   несколько повторов, плавный край, пауза при наведении.
   Плюс перетаскивание мышью с «ледяной» инерцией.
   ============================================================ */

(() => {
  "use strict";

  const REPEAT = 5;

  const initialize = (marquee) => {
    const track = marquee.querySelector(".marquee__track");
    const originalGroup = track && track.querySelector(".marquee__group");
    if (!track || !originalGroup) return;

    const groups = track.querySelectorAll(".marquee__group");
    for (let index = groups.length; index < REPEAT; index += 1) {
      const clone = originalGroup.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      track.appendChild(clone);
    }

    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compact =
      window.innerWidth <= 820 ||
      (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    const APPLY_INTERVAL = compact ? 32 : 0;
    const DURATION = 44;
    const FRICTION = 0.32;
    const MAX_THROW = 760;

    const state = {
      x: 0,
      velocity: 0,
      groupWidth: 1,
      dragging: false,
      pointerId: null,
      lastX: 0,
      lastTime: 0,
      hover: false,
      autoFactor: reduceQuery.matches ? 0 : 1,
      raf: 0,
      last: 0,
      lastApply: 0,
      visible: true
    };

    const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);

    const wrap = () => {
      const width = state.groupWidth;
      while (state.x > 0) state.x -= width;
      while (state.x <= -width) state.x += width;
    };

    const apply = () => {
      track.style.transform = `translate3d(${state.x.toFixed(2)}px, 0, 0)`;
    };

    const measure = () => {
      state.groupWidth = Math.max(1, originalGroup.getBoundingClientRect().width);
      wrap();
      apply();
    };

    const frame = (now) => {
      state.raf = 0;
      if (!state.visible || document.hidden) {
        state.last = 0;
        return;
      }

      const delta = state.last ? Math.min((now - state.last) / 1000, 0.05) : 1 / 60;
      state.last = now;

      if (!state.dragging) {
        const target = state.hover ? 0 : 1;
        state.autoFactor += (target - state.autoFactor) * Math.min(1, delta * 6);

        const auto = reduceQuery.matches ? 0 : -(state.groupWidth / DURATION) * state.autoFactor;
        state.x += (auto + state.velocity) * delta;

        state.velocity *= Math.exp(-FRICTION * delta);
        if (Math.abs(state.velocity) < 2) state.velocity = 0;
      }

      wrap();
      if (!APPLY_INTERVAL || state.dragging || now - state.lastApply >= APPLY_INTERVAL - 2) {
        state.lastApply = now;
        apply();
      }

      const moving =
        state.dragging ||
        Math.abs(state.velocity) > 2 ||
        (!reduceQuery.matches && !state.hover && state.autoFactor > 0.01);

      if (moving) state.raf = requestAnimationFrame(frame);
      else state.last = 0;
    };

    const wake = () => {
      if (!state.raf) {
        state.last = 0;
        state.raf = requestAnimationFrame(frame);
      }
    };

    const marqueeBox = marquee.getBoundingClientRect();
    const trackBox = track.getBoundingClientRect();
    state.x = trackBox.left - marqueeBox.left;
    track.style.animation = "none";
    measure();

    marquee.addEventListener(
      "pointerdown",
      (event) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;

        state.dragging = true;
        state.pointerId = event.pointerId;
        state.lastX = event.clientX;
        state.lastTime = performance.now();
        state.velocity = 0;
        marquee.classList.add("is-dragging");

        try {
          marquee.setPointerCapture(event.pointerId);
        } catch (_) {
          /* capture не обязателен */
        }

        wake();
      }
    );

    marquee.addEventListener(
      "pointermove",
      (event) => {
        state.hover = true;
        if (!state.dragging || event.pointerId !== state.pointerId) return;

        const now = performance.now();
        const dx = event.clientX - state.lastX;
        const delta = Math.max((now - state.lastTime) / 1000, 0.008);

        state.x += dx;
        state.velocity = clamp(state.velocity * 0.35 + (dx / delta) * 0.65, -MAX_THROW, MAX_THROW);
        state.lastX = event.clientX;
        state.lastTime = now;

        wrap();
        apply();
        wake();
      },
      { passive: true }
    );

    const release = (event) => {
      if (!state.dragging) return;
      if (event.pointerId != null && event.pointerId !== state.pointerId) return;

      state.dragging = false;
      marquee.classList.remove("is-dragging");

      try {
        marquee.releasePointerCapture(state.pointerId);
      } catch (_) {
        /* уже отпущено */
      }

      if (performance.now() - state.lastTime > 120) state.velocity = 0;
      state.pointerId = null;
      wake();
    };

    marquee.addEventListener("pointerup", release);
    marquee.addEventListener("pointercancel", release);
    marquee.addEventListener("lostpointercapture", release);

    marquee.addEventListener("pointerenter", () => {
      state.hover = true;
      wake();
    });

    marquee.addEventListener("pointerleave", () => {
      if (state.dragging) return;
      state.hover = false;
      wake();
    });

    const onMotionChange = (event) => {
      if (event.matches) {
        state.autoFactor = 0;
        state.velocity = 0;
      } else {
        state.autoFactor = 1;
      }
      wake();
    };

    if (typeof reduceQuery.addEventListener === "function") {
      reduceQuery.addEventListener("change", onMotionChange);
    }

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(marquee);
    resizeObserver.observe(originalGroup);

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry) return;
          state.visible = entry.isIntersecting;
          if (state.visible) wake();
        },
        { threshold: 0.01 }
      );
      observer.observe(marquee);
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) wake();
    });

    wake();
  };

  document.querySelectorAll(".marquee").forEach(initialize);
})();
