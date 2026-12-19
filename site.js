/* ============================================================
   Главная: шапка, мобильное меню, появление секций
   ============================================================ */

(() => {
  "use strict";

  const header = document.querySelector("[data-header]");
  const root = document.documentElement;

  const setHeaderHeight = () => {
    if (!header) return;
    root.style.setProperty("--header-h", `${header.offsetHeight}px`);
  };

  setHeaderHeight();
  window.addEventListener("resize", setHeaderHeight, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(setHeaderHeight);
  }

  const toggle = document.querySelector("[data-nav-toggle]");
  const nav = document.getElementById("site-nav");

  if (toggle && nav) {
    const setOpen = (open) => {
      toggle.setAttribute("aria-expanded", String(open));
      nav.classList.toggle("is-open", open);
      document.body.classList.toggle("nav-open", open);
    };

    toggle.addEventListener("click", () => {
      setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });

    nav.addEventListener("click", (event) => {
      if (event.target.closest("a")) setOpen(false);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (toggle.getAttribute("aria-expanded") !== "true") return;
      setOpen(false);
      toggle.focus();
    });

    document.addEventListener("click", (event) => {
      if (toggle.getAttribute("aria-expanded") !== "true") return;
      if (nav.contains(event.target) || toggle.contains(event.target)) return;
      setOpen(false);
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 960) setOpen(false);
    });
  }

  if (header) {
    let headerScrolled = null;
    let headerRaf = 0;
    const updateHeader = () => {
      headerRaf = 0;
      const next = window.scrollY > 8;
      if (next === headerScrolled) return;
      headerScrolled = next;
      header.classList.toggle("is-scrolled", next);
    };

    updateHeader();
    window.addEventListener(
      "scroll",
      () => {
        if (!headerRaf) headerRaf = window.requestAnimationFrame(updateHeader);
      },
      { passive: true }
    );
  }

  const process = document.querySelector("[data-process]");

  if (process) {
    const rail = process.querySelector("[data-process-rail]");
    const fill = process.querySelector("[data-process-fill]");
    const counter = process.querySelector("[data-process-current]");
    const labels = Array.from(process.querySelectorAll("[data-process-target]"));
    const views = Array.from(process.querySelectorAll("[data-process-view]"));
    const ticks = Array.from(process.querySelectorAll(".process-rail__tick"));

    if (rail && fill && labels.length === views.length && views.length > 1) {
      let currentStep = 0;
      let dragging = false;
      let pointerId = null;

      const prefersReducedMotion = () =>
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const setProgress = (progress) => {
        const clamped = Math.max(0, Math.min(1, progress));
        rail.style.setProperty("--process-left", `${10 + clamped * 80}%`);
        fill.style.width = `${clamped * 100}%`;
      };

      const setStep = (index, animate = true, moveVisual = true) => {
        const next = Math.max(0, Math.min(views.length - 1, Number(index)));
        if (!Number.isFinite(next)) return;

        currentStep = next;
        const ratio = next / (views.length - 1);
        const title = views[next].querySelector(".process-view__title");

        if (moveVisual) setProgress(ratio);
        rail.setAttribute("aria-valuenow", String(next + 1));
        rail.setAttribute(
          "aria-valuetext",
          `Этап ${next + 1} из ${views.length}: ${title ? title.textContent.trim() : ""}`
        );

        if (counter) counter.textContent = String(next + 1).padStart(2, "0");

        labels.forEach((label, labelIndex) => {
          const active = labelIndex === next;
          label.classList.toggle("is-active", active);
          if (active) label.setAttribute("aria-current", "step");
          else label.removeAttribute("aria-current");
        });

        ticks.forEach((tick, tickIndex) => {
          tick.classList.toggle("is-passed", tickIndex <= next);
        });

        views.forEach((view, viewIndex) => {
          const active = viewIndex === next;
          view.hidden = !active;
          view.classList.toggle("is-active", active);

          if (!active) return;
          view.classList.remove("is-entering");
          if (animate && !prefersReducedMotion()) {
            void view.offsetWidth;
            view.classList.add("is-entering");
          }
        });
      };

      const snapToStep = () => {
        const ratio = currentStep / (views.length - 1);
        window.requestAnimationFrame(() => setProgress(ratio));
      };

      let railRect = null;

      const stepFromPointer = (event) => {
        if (!railRect) railRect = rail.getBoundingClientRect();
        const rect = railRect;
        if (!rect.width) return;

        const position = (event.clientX - rect.left) / rect.width;
        const ratio = Math.max(0, Math.min(1, (position - 0.1) / 0.8));
        const next = Math.round(ratio * (views.length - 1));

        if (next !== currentStep) setStep(next, true, false);
        setProgress(ratio);
      };

      const stopDrag = (event) => {
        if (!dragging) return;
        if (event && event.pointerId !== pointerId) return;

        dragging = false;
        pointerId = null;
        railRect = null;
        rail.classList.remove("is-dragging");
        snapToStep();

        if (event && rail.hasPointerCapture && rail.hasPointerCapture(event.pointerId)) {
          rail.releasePointerCapture(event.pointerId);
        }
      };

      rail.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;

        railRect = null;
        dragging = true;
        pointerId = event.pointerId;
        rail.classList.add("is-dragging");
        if (rail.setPointerCapture) rail.setPointerCapture(event.pointerId);
        rail.focus({ preventScroll: true });
        stepFromPointer(event);
        event.preventDefault();
      });

      rail.addEventListener("pointermove", (event) => {
        if (!dragging || event.pointerId !== pointerId) return;
        stepFromPointer(event);
      });

      rail.addEventListener("pointerup", stopDrag);
      rail.addEventListener("pointercancel", stopDrag);
      rail.addEventListener("lostpointercapture", () => {
        if (!dragging) return;
        dragging = false;
        pointerId = null;
        railRect = null;
        rail.classList.remove("is-dragging");
        snapToStep();
      });
      window.addEventListener("resize", () => { railRect = null; }, { passive: true });
      window.addEventListener("scroll", () => { if (dragging) railRect = null; }, { passive: true });

      rail.addEventListener("keydown", (event) => {
        let next = currentStep;

        switch (event.key) {
          case "ArrowRight":
          case "ArrowUp":
          case "PageUp":
            next += 1;
            break;
          case "ArrowLeft":
          case "ArrowDown":
          case "PageDown":
            next -= 1;
            break;
          case "Home":
            next = 0;
            break;
          case "End":
            next = views.length - 1;
            break;
          default:
            return;
        }

        event.preventDefault();
        setStep(next);
      });

      labels.forEach((label) => {
        label.addEventListener("click", () => {
          setStep(Number(label.dataset.processTarget));
        });
      });

      setStep(0, false);
    }
  }

  const revealItems = document.querySelectorAll("[data-reveal]");

  if (revealItems.length) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduce || !("IntersectionObserver" in window)) {
      revealItems.forEach((element) => element.classList.add("is-visible"));
    } else {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          });
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
      );

      revealItems.forEach((element) => observer.observe(element));
    }
  }

  document.querySelectorAll("[data-year]").forEach((element) => {
    element.textContent = String(new Date().getFullYear());
  });

  const COOKIE_KEY = "spk-cookie-consent";
  let cookieConsent = null;

  try {
    cookieConsent = window.localStorage.getItem(COOKIE_KEY);
  } catch {
    cookieConsent = null;
  }

  if (cookieConsent !== "accepted") {
    const policyHref = document.getElementById("cookies")
      ? "#cookies"
      : "privacy.html#cookies";
    const banner = document.createElement("aside");

    banner.className = "cookie-banner";
    banner.hidden = true;
    banner.setAttribute("aria-label", "Использование cookie");
    banner.innerHTML = `
      <div class="cookie-banner__body">
        <p class="cookie-banner__label"><span aria-hidden="true"></span>Cookie</p>
        <p class="cookie-banner__text">
          Сайт использует технические cookie и локальное хранилище, чтобы запоминать
          настройки и работать корректно. Мы не передаём данные рекламным сетям.
          <a href="${policyHref}">Подробнее</a>
        </p>
      </div>
      <button class="cookie-banner__accept" type="button" data-cookie-accept>Принять</button>
    `;

    const page = document.querySelector(".page");

    if (page && page.parentNode) page.parentNode.insertBefore(banner, page);
    else document.body.append(banner);

    const accept = banner.querySelector("[data-cookie-accept]");

    window.setTimeout(() => {
      banner.hidden = false;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => banner.classList.add("is-visible"));
      });
    }, 600);

    if (accept) {
      accept.addEventListener("click", () => {
        try {
          window.localStorage.setItem(COOKIE_KEY, "accepted");
        } catch {
          /* Выбор не сохранится, но плашка закроется до конца сессии. */
        }

        banner.classList.remove("is-visible");
        window.setTimeout(() => {
          banner.hidden = true;
          banner.remove();
        }, 320);
      });
    }
  }

  /* ------------------------------------------------------------
     Звук нажатия на кнопки
     ------------------------------------------------------------ */

  const CLICK_SOUND_SRC = "audio/button-click.mp3";
  const CLICK_SOUND_TARGETS = [
    "button",
    "a.folder-float__trigger",
    "a.arrow-cta",
    "a.swipe-button",
    "a.slide-cta",
    "a.cta-contact",
    "a.cafe-btn",
    "a.service-card__link",
    "a.text-link",
    "a.case-row"
  ].join(",");

  let clickAudio = null;
  let lastClickAt = 0;
  let lastFolderSoundAt = 0;

  try {
    clickAudio = new Audio(CLICK_SOUND_SRC);
    clickAudio.preload = "auto";
    clickAudio.volume = 0.32;
    clickAudio.load();
  } catch {
    clickAudio = null;
  }

  const playClickSound = () => {
    if (!clickAudio) return;

    const now = performance.now();
    if (now - lastClickAt < 35) return;
    lastClickAt = now;

    try {
      if (clickAudio.readyState > 0) clickAudio.currentTime = 0;

      const playback = clickAudio.play();
      if (playback && typeof playback.catch === "function") {
        playback.catch(() => {});
      }
    } catch {
      /* Браузер может запретить звук — интерфейс продолжает работать. */
    }
  };

  document.addEventListener(
    "click",
    (event) => {
      const target =
        event.target instanceof Element
          ? event.target.closest(CLICK_SOUND_TARGETS)
          : null;

      if (!target) return;
      if (target.disabled || target.getAttribute("aria-disabled") === "true") return;

      /* На тач-устройствах записка папки закрывается до синтеза click. */
      if (
        target.closest(".folder-float__item") &&
        performance.now() - lastFolderSoundAt < 500
      ) {
        return;
      }

      playClickSound();
    },
    { passive: true }
  );

  document.addEventListener("spk:button-click", () => {
    lastFolderSoundAt = performance.now();
    playClickSound();
  });
})();
