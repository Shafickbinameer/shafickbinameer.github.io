// Full-screen menu: the header button opens and closes it.
// Open: the page behind goes inert and stops scrolling, focus moves to the
// first link. Close (button, Escape or picking a link): focus returns to
// the button once the fade-out ends.
(() => {
  const root = document.documentElement;
  const btn = document.getElementById("menu-btn");
  const menu = document.getElementById("site-menu");
  if (!btn || !menu) return;

  const label = btn.querySelector(".menu-label");
  const page = document.getElementById("main");
  const FADE_OUT = 300; // matches the .menu opacity transition
  let closeTimer;

  const isOpen = () => btn.getAttribute("aria-expanded") === "true";

  const open = () => {
    clearTimeout(closeTimer);
    menu.hidden = false;
    void menu.offsetWidth; // let the hidden state paint, so the fade runs
    menu.classList.add("is-open");
    root.classList.add("menu-open");
    btn.setAttribute("aria-expanded", "true");
    label.textContent = "Close";
    if (page) page.inert = true;
    menu.querySelector("a")?.focus({ preventScroll: true });
  };

  const close = ({ returnFocus = true } = {}) => {
    menu.classList.remove("is-open");
    root.classList.remove("menu-open");
    btn.setAttribute("aria-expanded", "false");
    label.textContent = "Menu";
    if (page) page.inert = false;
    if (returnFocus) btn.focus({ preventScroll: true });
    closeTimer = setTimeout(() => {
      menu.hidden = true;
    }, FADE_OUT);
  };

  btn.addEventListener("click", () => (isOpen() ? close() : open()));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen()) close();
  });

  // Choosing a link closes the menu (and lets the link do its job).
  menu.addEventListener("click", (e) => {
    if (e.target.closest("a")) close({ returnFocus: false });
  });
})();

// Header section name: once a section has slid up and docked against the
// header, the header shows that section's name (its data-section), until the
// section scrolls away or the page goes back up.
(() => {
  const header = document.querySelector(".site-header");
  const slot = document.querySelector(".header-section");
  const sections = [...document.querySelectorAll("[data-section]")];
  if (!header || !slot || !sections.length) return;
  const name = slot.querySelector(".header-section-name");
  let queued = false;

  const update = () => {
    queued = false;
    const line = header.getBoundingClientRect().bottom;
    const current = sections.filter((s) => {
      const r = s.getBoundingClientRect();
      return r.top <= line + 2 && r.bottom > line;
    }).pop();
    if (current) {
      if (name.textContent !== current.dataset.section) name.textContent = current.dataset.section;
      slot.classList.add("is-shown");
    } else {
      slot.classList.remove("is-shown");
    }
  };

  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };

  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  update();
})();

// Stacking panels: each panel is sticky so the next one slides over it. A
// panel that fits under the header pins right there; a taller one pins only
// once its bottom has reached the bottom of the screen, so all of it can be
// read first. Sets --stick-top on each panel.
(() => {
  const header = document.querySelector(".site-header");
  const panels = [...document.querySelectorAll(".panel")];
  if (!header || !panels.length) return;

  const place = () => {
    const line = (parseFloat(getComputedStyle(header).top) || 0) + header.offsetHeight;
    const screen = window.innerHeight;
    for (const p of panels) {
      p.style.setProperty("--stick-top", `${Math.min(line, screen - p.offsetHeight)}px`);
    }
  };

  window.addEventListener("resize", place);
  if ("ResizeObserver" in window) new ResizeObserver(place).observe(document.body);
  place();
})();

// Logo and "Home": on this page they scroll back to the top (closing the
// menu if it is open) instead of reloading the page.
(() => {
  const here = (a) => {
    const url = new URL(a.href, location.href);
    const path = (p) => p.replace(/index\.html$/, "");
    return url.origin === location.origin && path(url.pathname) === path(location.pathname);
  };

  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href="index.html"]');
    if (!a || !here(a) || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    const btn = document.getElementById("menu-btn");
    if (btn?.getAttribute("aria-expanded") === "true") btn.click();
    window.scrollTo({ top: 0 });
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  });
})();
