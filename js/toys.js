/*
 * Toys: little things that live on the desktop around the terminal.
 *
 *  - A pixel panda. It walks along the top of the terminal window and rides
 *    along when you drag the window. It wanders, sits, eats bamboo, chases
 *    your cursor across the desktop, and naps when you go quiet. Pick it up
 *    and throw it; pat it with a click. When the window is minimized it
 *    jumps down and waits on the dock. ("panda off" puts it away.)
 *  - A pair of eyes in the corner that follow your pointer.
 *  - A screensaver: after 90 seconds with no input, falling green code. Any
 *    key or a nudge of the mouse wakes it ("screensaver" starts it now).
 *
 * Load this before shell.js, so a key that wakes the screensaver is caught
 * before the terminal sees it.
 */
(() => {
  "use strict";

  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = window.matchMedia("(max-width: 560px)");
  const PANDA_KEY = "ms-panda";

  const SLEEP_AFTER = 30_000; // the panda and the eyes nod off
  const SAVER_AFTER = 90_000; // the screensaver comes on

  const term = document.getElementById("term");
  const desktop = document.getElementById("desktop");
  const dock = document.querySelector(".dock");
  if (!term) return;

  const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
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

  /* --- Where things are --------------------------------------------------- */

  const termVisible = () => !term.classList.contains("is-minimized") && !term.classList.contains("is-closed");
  const termMaxed = () => term.classList.contains("is-max");
  const dockVisible = () => desktop && desktop.classList.contains("show-dock");

  /* ========================================================================
     The panda
     ======================================================================== */

  // 16 x 15 pixels. K black, W white, E eye shine, P blush, G bamboo,
  // g bamboo joint, L leaf. An outline is added around the whole shape so
  // the black parts show on a dark desktop.
  const HEAD = [
    "..KK........KK..",
    ".KKKKWWWWWWKKKK.",
    ".KKWWWWWWWWWWKK.",
    ".WWWWWWWWWWWWWW.",
    ".WWKKWWWWWWKKWW.",
    ".WKEKKWWWWKKEKW.",
    ".WKKKWWWWWWKKKW.",
    ".WWWWWWKKWWWWWW.",
    "..WWWWWWWWWWWW..",
  ];
  const BODY = ["...KKWWWWWWKK...", "..KKKWWWWWWKKK..", "..KKWWWWWWWWKK..", "...KWWWWWWWWK..."];
  const LEGS = {
    stand: ["...KKK....KKK...", "...KKK....KKK..."],
    stepA: ["...KKK....KKK...", "...KKK.........."],
    stepB: ["...KKK....KKK...", "..........KKK..."],
    sit: ["..KKKWWWWWWKKK..", "..KKK......KKK.."],
  };

  function frame(legs, edit) {
    const rows = [...HEAD, ...BODY.slice(0, legs === "sit" ? 3 : 4), ...LEGS[legs]];
    if (legs === "sit") rows.splice(12, 0, BODY[3]);
    const grid = rows.map((r) => r.split(""));
    if (edit) edit(grid);
    return grid;
  }

  const closeEyes = (g) => {
    g[5][3] = "K";
    g[5][12] = "K";
  };
  const blush = (g) => {
    g[7][2] = "P";
    g[7][13] = "P";
  };
  const bamboo = (chew) => (g) => {
    for (let y = 2; y <= 13; y++) g[y][14] = y === 5 || y === 9 ? "g" : "G";
    g[2][15] = "L";
    g[3][15] = "L";
    g[10][13] = "K"; // paw round the stick
    if (chew) {
      g[8][7] = "K";
      g[8][8] = "K";
    }
  };

  const FRAMES = {
    stand: frame("stand"),
    stepA: frame("stepA"),
    stepB: frame("stepB"),
    sit: frame("sit"),
    sleep: frame("sit", closeEyes),
    happy: frame("sit", blush),
    eat1: frame("sit", bamboo(false)),
    eat2: frame("sit", bamboo(true)),
    blink: frame("stand", closeEyes),
  };

  const COLORS = { K: "#17171a", W: "#f4f2ec", E: "#ffffff", P: "#f2a2b6", G: "#72c04c", g: "#3e8a2c", L: "#9ad866" };
  const SCALE = 3;
  const PW = (16 + 2) * SCALE; // with the outline
  const PH = (15 + 2) * SCALE;

  let sprites = {};
  function drawSprites() {
    const outline = css("--dim") || "#777";
    sprites = {};
    for (const [name, grid] of Object.entries(FRAMES)) {
      const c = document.createElement("canvas");
      c.width = PW;
      c.height = PH;
      const g = c.getContext("2d");
      const filled = (x, y) => grid[y] && grid[y][x] && grid[y][x] !== ".";
      for (let y = -1; y <= 15; y++) {
        for (let x = -1; x <= 16; x++) {
          let color = filled(x, y) ? COLORS[grid[y][x]] : null;
          if (!color && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) color = outline;
          if (!color) continue;
          g.fillStyle = color;
          g.fillRect((x + 1) * SCALE, (y + 1) * SCALE, SCALE, SCALE);
        }
      }
      sprites[name] = c;
    }
  }

  const panda = el("div", "panda");
  panda.title = "Hi! Drag me around, or click to pat me.";
  const pandaCanvas = el("canvas", "panda__img", panda);
  pandaCanvas.width = PW;
  pandaCanvas.height = PH;
  const pandaCtx = pandaCanvas.getContext("2d");
  const zzz = el("span", "panda__zzz", panda);
  zzz.textContent = "z";

  // State. x is the middle of the panda, y is where its feet are.
  const p = {
    x: 0,
    y: -PH,
    vx: 0,
    vy: 0,
    on: null, // id of what it stands on: "window", "dock", "floor", or null in the air
    rel: 0, // x offset from the left of what it stands on, so it rides along
    mode: "wait", // until it drops in; then walk, idle, sit, eat, sleep, happy, fall, held, jump
    dir: 1,
    target: null,
    speed: 0,
    until: 0, // when the current thing it's doing ends
    jumpTo: null,
    shown: "",
  };

  let enabled = true;
  try {
    enabled = localStorage.getItem(PANDA_KEY) !== "off";
  } catch (e) {
    /* storage blocked */
  }

  // What the panda can stand on, measured fresh each frame
  function surfaces() {
    const list = [];
    if (termVisible() && !termMaxed()) {
      const r = term.getBoundingClientRect();
      if (r.top > PH * 0.6) list.push({ id: "window", x1: r.left + 18, x2: r.right - 18, y: r.top + 1 });
    }
    if (dockVisible() && dock) {
      const r = dock.getBoundingClientRect();
      if (r.width) list.push({ id: "dock", x1: r.left + 6, x2: r.right - 6, y: r.top + 1 });
    }
    list.push({ id: "floor", x1: PW / 2, x2: window.innerWidth - PW / 2, y: window.innerHeight });
    return list;
  }

  const surfaceById = (list, id) => list.find((s) => s.id === id);

  function land(s) {
    p.on = s.id;
    p.rel = p.x - s.x1;
    p.y = s.y;
    p.vx = 0;
    p.vy = 0;
    p.jumpTo = null;
    setMode("idle", rand(500, 1400));
  }

  function setMode(mode, ms = 0) {
    p.mode = mode;
    p.until = performance.now() + ms;
  }

  function walkTo(x, fast) {
    p.target = x;
    p.speed = fast ? 120 : 46;
    p.dir = x > p.x ? 1 : -1;
    setMode("walk");
  }

  // A jump that lands on surface s near x
  function jumpTo(s, x) {
    const g = GRAVITY;
    const rise = Math.max(p.y - s.y, 0) + 40; // clears the target by 40px
    const apex = p.y - rise;
    p.vy = -Math.sqrt(2 * g * rise);
    const up = Math.sqrt((2 * rise) / g); // time to the top of the arc
    const down = Math.sqrt((2 * (s.y - apex)) / g); // and from there onto the target
    const t = up + down;
    p.vx = (x - p.x) / Math.max(t, 0.2);
    p.dir = p.vx >= 0 ? 1 : -1;
    p.on = null;
    p.jumpTo = s.id;
    setMode("jump");
  }

  const GRAVITY = 2200;
  let pointer = { x: -1, y: -1, t: 0, onDesktop: false };

  window.addEventListener(
    "pointermove",
    (e) => {
      pointer = {
        x: e.clientX,
        y: e.clientY,
        t: performance.now(),
        onDesktop: !e.target.closest || !e.target.closest(".term, .panda"),
      };
    },
    { passive: true }
  );

  // Decide what to do next when standing still
  function think(s, list) {
    const now = performance.now();

    if (idleFor() > SLEEP_AFTER) {
      if (p.mode !== "sleep") setMode("sleep");
      return;
    }

    // Window gone (minimized or closed) and the dock is up: go and wait there
    if (p.on === "floor") {
      const dockS = surfaceById(list, "dock");
      const winS = surfaceById(list, "window");
      const home = dockS || winS;
      if (home && now > p.until) {
        const x = clamp(p.x, home.x1, home.x2);
        if (Math.abs(p.x - x) < 300 || chance(0.5)) {
          jumpTo(home, clamp(x + rand(-40, 40), home.x1 + 10, home.x2 - 10));
          return;
        }
        walkTo(x, true);
        return;
      }
    }

    // Chase the cursor when it moves across the desktop above this surface
    if (!reduceMotion.matches && pointer.onDesktop && now - pointer.t < 1200 && pointer.y < s.y + 10) {
      const x = clamp(pointer.x, s.x1, s.x2);
      if (Math.abs(x - p.x) > 24) {
        walkTo(x, true);
        return;
      }
    }

    if (now < p.until) return;

    if (reduceMotion.matches) {
      setMode(chance(0.7) ? "sit" : "idle", rand(4000, 9000));
      return;
    }

    const roll = Math.random();
    if (roll < 0.5) walkTo(rand(s.x1, s.x2), false);
    else if (roll < 0.7) setMode("sit", rand(2500, 6000));
    else if (roll < 0.85) setMode("eat", rand(3000, 6000));
    else setMode("idle", rand(1000, 2500));
  }

  /* --- Picking it up and patting it --------------------------------------- */

  let held = null;

  panda.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    panda.setPointerCapture(e.pointerId);
    held = { dx: p.x - e.clientX, dy: p.y - e.clientY, sx: e.clientX, sy: e.clientY, moved: false, trail: [] };
  });

  panda.addEventListener("pointermove", (e) => {
    if (!held) return;
    if (!held.moved && Math.hypot(e.clientX - held.sx, e.clientY - held.sy) < 4) return;
    if (!held.moved) {
      held.moved = true;
      p.on = null;
      setMode("held");
      root.classList.add("is-holding-panda");
    }
    p.x = e.clientX + held.dx;
    p.y = e.clientY + held.dy;
    held.trail.push({ x: p.x, y: p.y, t: performance.now() });
    if (held.trail.length > 6) held.trail.shift();
  });

  function letGo() {
    if (!held) return;
    root.classList.remove("is-holding-panda");
    if (held.moved) {
      // Thrown: keep the speed it was moving at
      const a = held.trail[0];
      const b = held.trail[held.trail.length - 1];
      const dt = a && b ? Math.max((b.t - a.t) / 1000, 0.016) : 1;
      p.vx = a && b ? clamp((b.x - a.x) / dt, -900, 900) : 0;
      p.vy = a && b ? clamp((b.y - a.y) / dt, -900, 900) : 0;
      p.on = null;
      setMode("fall");
    } else {
      pat();
    }
    held = null;
  }

  panda.addEventListener("pointerup", letGo);
  panda.addEventListener("pointercancel", letGo);

  function pat() {
    if (p.on == null) return;
    poke();
    setMode("happy", 1400);
    const heart = el("span", "panda__heart", panda);
    heart.textContent = "♥";
    heart.style.left = `${rand(30, 70)}%`;
    heart.addEventListener("animationend", () => heart.remove());
  }

  onWake(() => {
    if (p.mode === "sleep") setMode("happy", 900);
  });

  /* --- Each frame --------------------------------------------------------- */

  let last = performance.now();
  let walkClock = 0;
  let blinkAt = performance.now() + rand(2000, 5000);

  function step(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    requestAnimationFrame(step);

    const hidden = !enabled || p.mode === "wait" || termMaxed() || narrow.matches || root.classList.contains("is-saver");
    panda.hidden = hidden;
    if (hidden) return;

    const list = surfaces();

    if (p.mode === "held") {
      // follows the pointer, handled in pointermove
    } else if (p.on) {
      const s = surfaceById(list, p.on);
      if (!s) {
        // What it stood on went away (window minimized): fall
        p.on = null;
        setMode("fall");
      } else {
        p.y = s.y;
        p.x = s.x1 + p.rel;
        if (p.mode === "walk") {
          const d = p.target - p.x;
          const move = Math.sign(d) * Math.min(Math.abs(d), p.speed * dt);
          p.rel += move;
          p.x += move;
          walkClock += dt * (p.speed > 60 ? 2.2 : 1);
          if (Math.abs(d) < 1) setMode("idle", rand(600, 1800));
        }
        // Pushed off the edge (window resized or moved under it)
        if (p.x < s.x1 - 14 || p.x > s.x2 + 14) {
          p.on = null;
          p.vx = (p.x < s.x1 ? -1 : 1) * 60;
          setMode("fall");
        } else if (p.mode !== "walk") {
          think(s, list);
        } else if (idleFor() > SLEEP_AFTER) {
          setMode("sleep");
        } else if (pointer.onDesktop && performance.now() - pointer.t < 1200 && p.speed < 60) {
          think(s, list);
        }
      }
    } else {
      // In the air
      const prevY = p.y;
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.995;
      if (p.x < PW / 2) {
        p.x = PW / 2;
        p.vx = Math.abs(p.vx) * 0.5;
      } else if (p.x > window.innerWidth - PW / 2) {
        p.x = window.innerWidth - PW / 2;
        p.vx = -Math.abs(p.vx) * 0.5;
      }
      if (p.vy > 0) {
        // Land on the first surface crossed on the way down. While jumping,
        // only the surface it's jumping to counts, so it can pass in front
        // of the window on the way up to the dock.
        const hit = list.find(
          (s) =>
            (!p.jumpTo || s.id === p.jumpTo || s.id === "floor") &&
            prevY <= s.y + 1 &&
            p.y >= s.y &&
            p.x >= s.x1 - 6 &&
            p.x <= s.x2 + 6
        );
        if (hit) {
          p.x = clamp(p.x, hit.x1, hit.x2);
          land(hit);
        }
      }
    }

    render(now);
  }

  function render(now) {
    let name;
    switch (p.mode) {
      case "walk":
        name = Math.floor(walkClock * 6) % 2 ? "stepA" : "stepB";
        break;
      case "sit":
        name = "sit";
        break;
      case "eat":
        name = Math.floor(now / 320) % 2 ? "eat1" : "eat2";
        break;
      case "sleep":
        name = "sleep";
        break;
      case "happy":
        name = "happy";
        break;
      default:
        name = "stand";
    }
    if ((name === "stand" || name === "sit") && now > blinkAt) {
      if (now > blinkAt + 140) blinkAt = now + rand(2500, 6000);
      else name = name === "sit" ? "sleep" : "blink";
    }
    if (name !== p.shown) {
      pandaCtx.clearRect(0, 0, PW, PH);
      pandaCtx.drawImage(sprites[name], 0, 0);
      p.shown = name;
    }

    let tilt = 0;
    let bob = 0;
    if (p.mode === "walk") {
      tilt = Math.floor(walkClock * 6) % 2 ? 4 : -4;
      bob = Math.floor(walkClock * 6) % 2 ? -2 : 0;
    } else if (p.mode === "held") {
      tilt = Math.sin(now / 140) * 12;
    } else if (p.mode === "fall" || p.mode === "jump") {
      tilt = clamp(p.vx / 40, -15, 15);
    } else if (p.mode === "happy") {
      bob = -Math.abs(Math.sin(now / 110)) * 6;
    }

    const flip = p.mode === "eat" ? p.dir : 1; // the bamboo is held on its facing side
    panda.style.transform = `translate3d(${Math.round(p.x - PW / 2)}px, ${Math.round(p.y - PH + 3 + bob)}px, 0)`;
    pandaCanvas.style.transform = `rotate(${tilt}deg) scaleX(${flip})`;
    panda.classList.toggle("is-sleeping", p.mode === "sleep");
    panda.classList.toggle("is-held", p.mode === "held");
  }

  function startPanda() {
    // Drops in from above, onto the window
    const r = term.getBoundingClientRect();
    p.x = clamp(r.right - 90, PW, window.innerWidth - PW);
    p.y = -PH;
    p.vx = 0;
    p.vy = 0;
    p.on = null;
    setMode("fall");
    if (reduceMotion.matches) {
      const s = surfaces()[0];
      p.x = clamp(p.x, s.x1, s.x2);
      land(s);
    }
  }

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
    if (saverOn || reduceMotion.matches || document.hidden || held) return;
    if (root.classList.contains("is-dragging")) return;
    if (idleFor() > SAVER_AFTER) startSaver();
  }, 1000);

  /* --- Start -------------------------------------------------------------- */

  drawSprites();
  // Colours follow the theme
  new MutationObserver(() => {
    drawSprites();
    p.shown = "";
  }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });

  setTimeout(startPanda, 1800);
  requestAnimationFrame(step);

  window.Toys = {
    panda: {
      get enabled() {
        return enabled;
      },
      set(on) {
        const was = enabled;
        enabled = on;
        try {
          localStorage.setItem(PANDA_KEY, on ? "on" : "off");
        } catch (e) {
          /* storage blocked: lasts until you leave */
        }
        if (on && !was) startPanda();
      },
      pat,
    },
    saver: {
      start() {
        // Started from a command: the Enter that ran it shouldn't wake it
        setTimeout(startSaver, 300);
      },
    },
  };
})();
