/*
 * Screensavers, the old way: after a few minutes with no input one of
 * them fills the screen, and any key or a nudge of the mouse wakes it.
 *
 *   Starfield       flying through space
 *   Bouncing Lines  two shapes bouncing round the screen, leaving trails
 *   Flying Icons    the desktop's own icons flying out at you
 *   Marquee         your own words scrolling across
 *   Code Rain       falling green code
 *
 * Display Properties (js/desk.js) picks one, sets the wait, and shows it
 * running in its little monitor through Saver.preview().
 *
 * Load this before desk.js, so a key that wakes the screensaver is caught
 * before anything else sees it.
 */
(() => {
  "use strict";

  const root = document.documentElement;
  const screen = document.getElementById("screen");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const KEY = "ms-saver";

  if (!screen) return;

  /* --- Settings ------------------------------------------------------------ */

  const DEFAULTS = { id: "starfield", wait: 2, text: "shafickOS · Mohammed Shafick, software developer" };

  function load() {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) };
    } catch (e) {
      return { ...DEFAULTS };
    }
  }

  let settings = load();

  /* --- The screensavers ------------------------------------------------------
     Each one is made for a canvas of w x h (CSS pixels) and gives back a
     step(dt) that draws the next frame, dt seconds after the last. */

  const rand = (a, b) => a + Math.random() * (b - a);

  // Starfield: stars rush past from a point in the middle
  function starfield(ctx, w, h) {
    const n = Math.round(Math.min(800, Math.max(90, (w * h) / 1500)));
    const star = (far) => ({ x: rand(-1, 1), y: rand(-1, 1), z: far ? 1 : rand(0.02, 1) });
    const stars = Array.from({ length: n }, () => star(false));
    const k = Math.max(w, h) * 0.5;
    return (dt) => {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      stars.forEach((s, i) => {
        const z0 = s.z;
        s.z -= dt * 0.32;
        const px = w / 2 + (s.x / s.z) * k;
        const py = h / 2 + (s.y / s.z) * k;
        if (s.z <= 0.01 || px < -10 || px > w + 10 || py < -10 || py > h + 10) {
          stars[i] = star(true);
          return;
        }
        const near = 1 - s.z;
        const size = 1 + near * near * near * 4 * (k / 640);
        const c = Math.round(150 + near * 105);
        ctx.fillStyle = `rgb(${c},${c},${c})`;
        ctx.strokeStyle = ctx.fillStyle;
        // Close ones leave a short streak behind them
        if (near > 0.6) {
          ctx.lineWidth = size * 0.7;
          ctx.beginPath();
          ctx.moveTo(w / 2 + (s.x / z0) * k, h / 2 + (s.y / z0) * k);
          ctx.lineTo(px, py);
          ctx.stroke();
        }
        ctx.fillRect(px - size / 2, py - size / 2, size, size);
      });
    };
  }

  // Bouncing Lines: two four-cornered shapes, each with a fading trail,
  // slowly changing colour
  function lines(ctx, w, h) {
    const speed = Math.max(w, h) / 5;
    const shape = (hue) => ({
      hue,
      pts: Array.from({ length: 4 }, () => ({ x: rand(0, w), y: rand(0, h), vx: rand(0.4, 1) * speed * (Math.random() < 0.5 ? -1 : 1), vy: rand(0.4, 1) * speed * (Math.random() < 0.5 ? -1 : 1) })),
      trail: [],
    });
    const shapes = [shape(rand(0, 360)), shape(rand(0, 360))];
    let gap = 0;
    return (dt) => {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      gap += dt;
      shapes.forEach((s) => {
        s.hue = (s.hue + dt * 24) % 360;
        s.pts.forEach((p) => {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.x < 0 || p.x > w) (p.vx = -p.vx), (p.x = Math.min(Math.max(p.x, 0), w));
          if (p.y < 0 || p.y > h) (p.vy = -p.vy), (p.y = Math.min(Math.max(p.y, 0), h));
        });
        if (gap > 0.06) {
          s.trail.unshift(s.pts.map((p) => [p.x, p.y]));
          s.trail.length = Math.min(s.trail.length, 9);
        }
        ctx.lineWidth = Math.max(1, w / 900);
        s.trail.forEach((pts, i) => {
          ctx.strokeStyle = `hsla(${s.hue}, 100%, 60%, ${1 - i / 9})`;
          ctx.beginPath();
          pts.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.closePath();
          ctx.stroke();
        });
      });
      if (gap > 0.06) gap = 0;
    };
  }

  // Flying Icons: the desktop's icons (the same pictures as in desk.css)
  // flying out from the middle, growing as they come
  const ICONS = ["folder", "doc", "mail", "globe", "pc", "picture", "paint", "help"];
  let iconImages = null;

  function pictures() {
    if (iconImages) return iconImages;
    const css = getComputedStyle(root);
    iconImages = ICONS.map((name) => {
      const m = css.getPropertyValue(`--ico-${name}`).match(/url\(["']?(.*?)["']?\)\s*$/s);
      if (!m) return null;
      const img = new Image();
      img.src = m[1].replace(/\\(.)/g, "$1");
      return img;
    }).filter(Boolean);
    return iconImages;
  }

  function flyingIcons(ctx, w, h) {
    const imgs = pictures();
    const k = Math.max(w, h) * 0.5;
    const big = Math.min(w, h) / 6;
    // Kept near the middle, so they come close and big before leaving
    const one = (far) => ({ x: rand(-0.42, 0.42), y: rand(-0.42, 0.42), z: far ? 1 : rand(0.12, 1), img: imgs[Math.floor(Math.random() * imgs.length)] });
    const icons = Array.from({ length: 30 }, () => one(false));
    ctx.imageSmoothingEnabled = false;
    return (dt) => {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      icons.sort((a, b) => b.z - a.z); // the far ones first, so the near ones cover them
      icons.forEach((s, i) => {
        s.z -= dt * 0.17;
        const size = big * (0.15 / Math.max(s.z, 0.02));
        const px = w / 2 + (s.x / s.z) * k - size / 2;
        const py = h / 2 + (s.y / s.z) * k - size / 2;
        if (s.z <= 0.05 || px > w || py > h || px + size < 0 || py + size < 0) {
          icons[i] = one(true);
          return;
        }
        if (s.img.complete && s.img.naturalWidth) ctx.drawImage(s.img, px, py, size, size);
      });
    };
  }

  // Marquee: words crossing the screen, a new height and colour each time
  function marquee(ctx, w, h, opts) {
    const text = (opts.text || DEFAULTS.text).trim() || DEFAULTS.text;
    const size = Math.max(10, Math.round(h / 9));
    const font = `italic 700 ${size}px Georgia, "Times New Roman", serif`;
    ctx.font = font;
    const width = ctx.measureText(text).width;
    let x = w;
    let y = 0;
    let hue = 0;
    const next = () => {
      x = w;
      y = rand(size * 1.2, h - size * 0.4);
      hue = rand(0, 360);
    };
    next();
    return (dt) => {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      x -= dt * Math.max(w / 7, size * 2.6);
      if (x < -width) next();
      ctx.font = font;
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = `hsl(${hue}, 90%, 62%)`;
      ctx.fillText(text, x, y);
    };
  }

  // Code Rain: columns of falling characters, the newest bright
  function codeRain(ctx, w, h) {
    const GLYPHS = "01{}[]()<>/\\;:=+*#$&%|~?!abcdefghijklmnopqrstuvwxyzSHAFICK";
    const SIZE = Math.max(8, Math.min(16, Math.round(w / 60)));
    const drops = Array.from({ length: Math.ceil(w / SIZE) }, () => Math.floor(-40 * Math.random()));
    const heads = drops.map(() => "");
    let wait = 0;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    return (dt) => {
      wait += dt;
      if (wait < 0.05) return; // 20 steps a second
      wait = 0;
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      ctx.font = `${SIZE - 4}px "Martian Mono", ui-monospace, monospace`;
      ctx.textBaseline = "top";
      drops.forEach((d, i) => {
        const x = i * SIZE;
        const y = d * SIZE;
        if (heads[i]) {
          ctx.fillStyle = "#000";
          ctx.fillRect(x, y - SIZE, SIZE, SIZE);
          ctx.fillStyle = "#33ff66";
          ctx.fillText(heads[i], x + 2, y - SIZE + 1);
        }
        const ch = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        ctx.fillStyle = "#000";
        ctx.fillRect(x, y, SIZE, SIZE);
        ctx.fillStyle = "#e6ffe9";
        ctx.fillText(ch, x + 2, y + 1);
        heads[i] = ch;
        if (y > h && Math.random() < 0.05) {
          drops[i] = 0;
          heads[i] = "";
        } else drops[i] = d + 1;
      });
    };
  }

  const EFFECTS = {
    starfield: ["Starfield", starfield],
    lines: ["Bouncing Lines", lines],
    icons: ["Flying Icons", flyingIcons],
    marquee: ["Marquee", marquee],
    rain: ["Code Rain", codeRain],
  };

  // Runs a screensaver on a canvas until the returned function is called
  function run(canvas, opts) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const effect = (EFFECTS[opts.id] || EFFECTS.starfield)[1];
    const step = effect(ctx, w, h, opts);
    let frame = 0;
    let last = performance.now();
    const tick = (now) => {
      frame = requestAnimationFrame(tick);
      step(Math.min((now - last) / 1000, 0.1)); // a slow frame shouldn't jump
      last = now;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }

  /* --- Idle time ---------------------------------------------------------- */

  let lastInput = performance.now();
  let pointer = { x: 0, y: 0 };
  const idleFor = () => performance.now() - lastInput;

  ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"].forEach((type) =>
    window.addEventListener(type, () => (lastInput = performance.now()), { capture: true, passive: true })
  );
  window.addEventListener("pointermove", (e) => (pointer = { x: e.clientX, y: e.clientY }), { passive: true });

  /* --- Full screen --------------------------------------------------------- */

  const saver = document.createElement("div");
  saver.className = "saver";
  saver.setAttribute("aria-hidden", "true");
  const canvas = document.createElement("canvas");
  canvas.className = "saver__canvas";
  saver.append(canvas);
  screen.append(saver);

  let on = false;
  let halt = null;
  let from = { x: 0, y: 0 };

  function start(opts = settings) {
    if (on) return;
    on = true;
    from = { ...pointer };
    root.classList.add("is-saver");
    saver.classList.add("is-on");
    halt = run(canvas, opts);
  }

  let wokeAt = 0;
  function stop() {
    if (!on) return;
    on = false;
    wokeAt = performance.now();
    if (halt) halt();
    root.classList.remove("is-saver");
    saver.classList.remove("is-on");
    lastInput = performance.now();
  }

  // While it's on, the first key, click or real mouse move only wakes it
  const swallow = (e) => {
    if (!on) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    stop();
  };
  window.addEventListener("keydown", swallow, true);
  window.addEventListener("pointerdown", swallow, true);
  window.addEventListener("wheel", swallow, { capture: true, passive: false });
  window.addEventListener(
    "pointermove",
    (e) => {
      if (on && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12) stop();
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
    if (on || !settings.wait || reduceMotion.matches || document.hidden) return;
    if (root.classList.contains("is-dragging") || root.classList.contains("is-overlay")) return;
    if (idleFor() > settings.wait * 60_000) start();
  }, 1000);

  window.Saver = {
    effects: Object.entries(EFFECTS).map(([id, [name]]) => [id, name]),
    get settings() {
      return { ...settings };
    },
    save(next) {
      settings = { ...settings, ...next };
      try {
        localStorage.setItem(KEY, JSON.stringify(settings));
      } catch (e) {
        /* storage blocked: lasts until you leave */
      }
    },
    // Runs one on a small canvas (the Display Properties monitor)
    preview: (el, opts) => run(el, { ...settings, ...opts }),
    // From the Start menu or the Preview button: the click that asked for
    // it shouldn't wake it straight away
    start: (opts) => setTimeout(() => start({ ...settings, ...opts }), 300),
  };
})();
