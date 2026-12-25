/*
 * Toys: little things that live on the desktop around the terminal.
 *
 *  - A pair of eyes in the corner that follow your pointer.
 *  - A screensaver: after 90 seconds with no input, falling green code. Any
 *    key or a nudge of the mouse wakes it ("screensaver" starts it now).
 *
 * The pets live in pets.js, which uses the idle time and pointer from here.
 *
 * Load this before shell.js, so a key that wakes the screensaver is caught
 * before the terminal sees it.
 */
(() => {
  "use strict";

  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = window.matchMedia("(max-width: 560px)");

  const SLEEP_AFTER = 30_000; // the eyes nod off
  const SAVER_AFTER = 90_000; // the screensaver comes on

  if (!document.getElementById("term")) return;

  const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const rand = (a, b) => a + Math.random() * (b - a);
  const chance = (p) => Math.random() < p;

  function el(tag, cls, parent = document.body) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.setAttribute("aria-hidden", "true");
    parent.append(node);
    return node;
  }

  /* --- Idle time ---------------------------------------------------------- */

  let lastInput = performance.now();
  const idleFor = () => performance.now() - lastInput;
  const listeners = [];
  const onWake = (fn) => listeners.push(fn);

  function poke() {
    const wasIdle = idleFor() > SLEEP_AFTER;
    lastInput = performance.now();
    if (wasIdle) listeners.forEach((fn) => fn());
  }

  ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"].forEach((type) =>
    window.addEventListener(type, poke, { capture: true, passive: true })
  );

  // Text typing out in the terminal counts as something happening
  setInterval(() => {
    if (window.Shell && window.Shell.busy) lastInput = performance.now();
  }, 1000);

  /* --- The pointer, for the pets and the screensaver --------------------- */

  let pointer = { x: -1, y: -1, t: 0, onDesktop: false };
  window.addEventListener(
    "pointermove",
    (e) => {
      pointer = {
        x: e.clientX,
        y: e.clientY,
        t: performance.now(),
        onDesktop: !e.target.closest || !e.target.closest(".term, .pet"),
      };
    },
    { passive: true }
  );

  /* ========================================================================
     The eyes
     ======================================================================== */

  const eyes = el("div", "eyes");
  const pupils = [0, 1].map(() => el("i", null, el("span", "eye", eyes)));

  window.addEventListener(
    "pointermove",
    (e) => {
      if (narrow.matches || root.classList.contains("is-saver")) return;
      pupils.forEach((pupil) => {
        const eye = pupil.parentElement.getBoundingClientRect();
        const cx = eye.left + eye.width / 2;
        const cy = eye.top + eye.height / 2;
        const a = Math.atan2(e.clientY - cy, e.clientX - cx);
        const dist = Math.min(Math.hypot(e.clientX - cx, e.clientY - cy) / 8, 1);
        const rx = (eye.width / 2 - 8) * dist;
        const ry = (eye.height / 2 - 9) * dist;
        pupil.style.transform = `translate(${Math.cos(a) * rx}px, ${Math.sin(a) * ry}px)`;
      });
    },
    { passive: true }
  );

  function blinkEyes() {
    eyes.classList.add("is-blinking");
    setTimeout(() => eyes.classList.remove("is-blinking"), 150);
  }

  (function scheduleBlink() {
    setTimeout(() => {
      if (!eyes.classList.contains("is-sleepy")) blinkEyes();
      scheduleBlink();
    }, rand(2500, 7000));
  })();

  eyes.addEventListener("click", blinkEyes);
  setInterval(() => eyes.classList.toggle("is-sleepy", idleFor() > SLEEP_AFTER), 1000);

  /* ========================================================================
     The screensaver
     ======================================================================== */

  const saver = el("div", "saver");
  const saverCanvas = el("canvas", "saver__rain", saver);
  const saverHint = el("p", "saver__hint", saver);
  saverHint.textContent = "shafick-os · press a key or move the mouse";
  const saverCtx = saverCanvas.getContext("2d");
  const GLYPHS = "01{}[]()<>/\\;:=+*#$&%|~?!abcdefghijklmnopqrstuvwxyzSHAFICK";
  let saverOn = false;
  let saverFrame = 0;
  let saverStart = { x: 0, y: 0 };
  let drops = [];
  let heads = [];
  let saverLast = 0;

  function startSaver() {
    if (saverOn) return;
    saverOn = true;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    saverCanvas.width = Math.floor(window.innerWidth * dpr);
    saverCanvas.height = Math.floor(window.innerHeight * dpr);
    saverCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    saverCtx.fillStyle = css("--bar") || "#000";
    saverCtx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    const size = 16;
    drops = Array.from({ length: Math.ceil(window.innerWidth / size) }, () => Math.floor(rand(-40, 0)));
    heads = drops.map(() => "");
    saverStart = { x: pointer.x, y: pointer.y };
    root.classList.add("is-saver");
    saver.classList.add("is-on");
    if (window.Shell && window.Shell.busy) window.Shell.skip();
    saverLast = 0;
    saverFrame = requestAnimationFrame(rain);
  }

  function rain(now) {
    saverFrame = requestAnimationFrame(rain);
    if (now - saverLast < 50) return; // 20 frames a second is plenty
    saverLast = now;
    const size = 16;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const bg = css("--bar") || "#000";
    const green = css("--green") || "#0f0";
    const bright = css("--fg") || "#fff";
    saverCtx.globalAlpha = 0.12;
    saverCtx.fillStyle = bg;
    saverCtx.fillRect(0, 0, w, h);
    saverCtx.globalAlpha = 1;
    saverCtx.font = `${size - 4}px "Martian Mono", ui-monospace, monospace`;
    saverCtx.textBaseline = "top";
    drops.forEach((d, i) => {
      const x = i * size;
      const y = Math.floor(d) * size;
      // The last head turns green; a new bright head goes below it
      if (heads[i]) {
        saverCtx.fillStyle = bg;
        saverCtx.fillRect(x, y - size, size, size);
        saverCtx.fillStyle = green;
        saverCtx.fillText(heads[i], x + 2, y - size + 1);
      }
      const ch = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      saverCtx.fillStyle = bg;
      saverCtx.fillRect(x, y, size, size);
      saverCtx.fillStyle = bright;
      saverCtx.fillText(ch, x + 2, y + 1);
      heads[i] = ch;
      if (y > h && chance(0.05)) {
        drops[i] = 0;
        heads[i] = "";
      } else drops[i] = Math.floor(d) + 1;
    });
  }

  let wokeAt = 0;
  function stopSaver() {
    if (!saverOn) return;
    saverOn = false;
    wokeAt = performance.now();
    cancelAnimationFrame(saverFrame);
    root.classList.remove("is-saver");
    saver.classList.remove("is-on");
    lastInput = performance.now();
  }

  // While it's on, the first key, click or real mouse move only wakes it
  const swallow = (e) => {
    if (!saverOn) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    stopSaver();
  };
  window.addEventListener("keydown", swallow, true);
  window.addEventListener("pointerdown", swallow, true);
  window.addEventListener("wheel", swallow, { capture: true, passive: false });
  window.addEventListener(
    "pointermove",
    (e) => {
      if (saverOn && Math.hypot(e.clientX - saverStart.x, e.clientY - saverStart.y) > 12) stopSaver();
    },
    true
  );
  // ...and the click that follows the waking press
  window.addEventListener(
    "click",
    (e) => {
      if (performance.now() - wokeAt < 600) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );

  setInterval(() => {
    if (saverOn || reduceMotion.matches || document.hidden || root.classList.contains("is-holding-pet")) return;
    if (root.classList.contains("is-dragging")) return;
    if (idleFor() > SAVER_AFTER) startSaver();
  }, 1000);

  /* --- Shared with pets.js and shell.js ---------------------------------- */

  window.Toys = {
    idleFor,
    onWake,
    poke,
    pointer: () => pointer,
    saver: {
      start() {
        // Started from a command: the Enter that ran it shouldn't wake it
        setTimeout(startSaver, 300);
      },
    },
  };
})();
