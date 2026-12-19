/* ============================================================
   Split Reveal — перетаскиваемый переход между страницами.
   Порт логики Animata на vanilla JS: loading → fade-ui → reveal → done.
   ============================================================ */

(() => {
  "use strict";

  const overlay = document.querySelector("[data-split-reveal]");
  if (!overlay) return;

  const veil = document.querySelector("[data-fade-veil]");
  const fill = overlay.querySelector(".split-reveal__fill");
  const count = overlay.querySelector("[data-count]");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const LOAD_MS = 340;
  const FADE_MS = 120;
  const HOLD_MS = 100;
  const REVEAL_MS = 620;
  const VEIL_MS = 160;

  let locked = false;

  const lock = () => {
    if (locked) return;
    locked = true;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
  };

  const unlock = () => {
    if (!locked) return;
    locked = false;
    document.documentElement.style.overflow = "";
    document.body.style.overflow = "";
  };

  const setPhase = (name) => overlay.setAttribute("data-phase", name);

  const show = () => {
    overlay.classList.add("is-active");
    overlay.setAttribute("aria-hidden", "false");
    lock();
  };

  const hide = () => {
    overlay.classList.remove("is-active");
    overlay.setAttribute("aria-hidden", "true");
    overlay.removeAttribute("data-phase");
    unlock();
    document.body.classList.add("is-revealed");
    try {
      history.replaceState(null, "", location.pathname);
    } catch (_) {
      /* file:// может запрещать замену истории */
    }
  };

  const setProgress = (value) => {
    const rounded = Math.round(Math.max(0, Math.min(100, value)));
    fill.style.width = `${rounded}%`;
    count.textContent = String(rounded).padStart(2, "0");
  };

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /* Переходим только на свой адрес: data-атрибут не должен уводить на чужой сайт. */
  const go = (href) => {
    try {
      const url = new URL(href, location.href);
      if (url.origin === location.origin) location.href = url.href;
    } catch (_) {
      /* Некорректный адрес — остаёмся на странице. */
    }
  };

  const animateProgress = (duration) =>
    new Promise((resolve) => {
      const start = performance.now();

      const step = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = t * t * (3 - 2 * t);
        setProgress(eased * 100);

        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };

      requestAnimationFrame(step);
    });

  const coverThenNavigate = async (href) => {
    if (reduce) {
      go(href);
      return;
    }

    show();
    setPhase("loading");
    setProgress(0);

    await animateProgress(LOAD_MS);
    setPhase("fade-ui");
    await wait(FADE_MS);

    go(href);
  };

  const revealPage = async () => {
    if (reduce) {
      hide();
      return;
    }

    show();
    setPhase("loading");
    setProgress(100);
    await wait(HOLD_MS);

    setPhase("reveal");
    document.body.classList.add("is-revealed");
    await wait(REVEAL_MS);
    hide();
  };

  document.querySelectorAll("[data-transition-href]").forEach((element) => {
    element.addEventListener("click", (event) => {
      event.preventDefault();
      coverThenNavigate(element.dataset.transitionHref);
    });
  });

  const fadeAway = () => {
    if (!veil || !document.documentElement.classList.contains("fade-veil-pending")) return;
    document.documentElement.classList.remove("fade-veil-pending");
    try {
      history.replaceState(null, "", location.pathname);
    } catch (_) {
      /* file:// может запрещать замену истории */
    }
  };

  const fadeThenNavigate = async (href) => {
    if (!veil || reduce) {
      go(href);
      return;
    }

    veil.classList.add("is-active");
    await wait(VEIL_MS);
    go(href);
  };

  document.querySelectorAll("[data-fade-href]").forEach((element) => {
    element.addEventListener("click", (event) => {
      event.preventDefault();
      fadeThenNavigate(element.dataset.fadeHref);
    });
  });

  if (document.documentElement.classList.contains("split-reveal-pending")) {
    document.documentElement.classList.remove("split-reveal-pending");
    revealPage();
  } else {
    requestAnimationFrame(() => document.body.classList.add("is-revealed"));
  }

  if (document.documentElement.classList.contains("fade-veil-pending")) {
    setTimeout(fadeAway, 40);
  }
})();
