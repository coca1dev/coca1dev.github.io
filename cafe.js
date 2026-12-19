/* ============================================================
   Концепт кафе «Соль»: вкладки меню и демо-форма брони
   ============================================================ */

(() => {
  "use strict";

  /* ------------------------------------------------------------
     Меню
     ------------------------------------------------------------ */

  const tabList = document.querySelector("[data-menu-tabs]");
  const tabs = Array.from(document.querySelectorAll("[data-menu-tab]"));
  const panels = Array.from(document.querySelectorAll("[data-menu-panel]"));

  if (tabList && tabs.length && panels.length) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

    const selectTab = (nextTab, animate = true, focus = false) => {
      if (!nextTab) return;
      const key = nextTab.dataset.menuTab;

      tabs.forEach((tab) => {
        const active = tab === nextTab;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
      });

      panels.forEach((panel) => {
        const active = panel.dataset.menuPanel === key;
        panel.hidden = !active;
        panel.classList.toggle("is-active", active);

        if (!active) return;
        panel.classList.remove("is-entering");
        if (animate && !reduce.matches) {
          void panel.offsetWidth;
          panel.classList.add("is-entering");
        }
      });

      if (focus) nextTab.focus();
    };

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => selectTab(tab));
    });

    tabList.addEventListener("keydown", (event) => {
      const current = tabs.indexOf(document.activeElement);
      if (current < 0) return;

      let next = current;

      switch (event.key) {
        case "ArrowRight":
        case "ArrowDown":
          next = (current + 1) % tabs.length;
          break;
        case "ArrowLeft":
        case "ArrowUp":
          next = (current - 1 + tabs.length) % tabs.length;
          break;
        case "Home":
          next = 0;
          break;
        case "End":
          next = tabs.length - 1;
          break;
        default:
          return;
      }

      event.preventDefault();
      selectTab(tabs[next], true, true);
    });

    const activeTab = tabs.find((tab) => tab.classList.contains("is-active")) || tabs[0];
    selectTab(activeTab, false);
  }

  /* ------------------------------------------------------------
     Демо-форма бронирования
     ------------------------------------------------------------ */

  const form = document.querySelector("[data-booking-form]");
  const success = document.querySelector("[data-booking-success]");
  const summary = document.querySelector("[data-booking-summary]");
  const reset = document.querySelector("[data-booking-reset]");

  if (!form || !success || !summary) return;

  const dateInput = form.querySelector('input[name="date"]');
  const today = new Date();
  const todayISO = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);

  if (dateInput) dateInput.min = todayISO;

  const formatDate = (value) => {
    if (!value) return "";
    const date = new Date(`${value}T12:00:00`);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat("ru-RU", {
      day: "numeric",
      month: "long"
    }).format(date);
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    if (!form.reportValidity()) return;

    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const date = formatDate(String(data.get("date") || ""));
    const time = String(data.get("time") || "");
    const guests = String(data.get("guests") || "");

    summary.textContent = `${name}, ${date} в ${time}. Гостей: ${guests}.`;

    form.hidden = true;
    success.hidden = false;
    success.focus({ preventScroll: true });
    success.scrollIntoView({ block: "center", behavior: "smooth" });
  });

  if (reset) {
    reset.addEventListener("click", () => {
      form.hidden = false;
      success.hidden = true;
      form.reset();
      if (dateInput) dateInput.min = todayISO;
      const first = form.querySelector("input");
      if (first) first.focus({ preventScroll: true });
    });
  }
})();
