/*
 * Pets: Bao the panda and Mochi the cat live on the desktop.
 *
 * Both walk along the top of the terminal window and ride along when it's
 * dragged. Pick either one up and throw it; click to pat. When the window
 * is minimized they wait on the dock. They nap when you go quiet, and
 * "pets", "feed" and "pet" in the terminal look after them.
 *
 * They are built differently:
 *
 *   Bao (panda)  slow, heavy, lazy. Can't jump high, so it climbs the side
 *                of the window to get back up. Tumbles when thrown and sits
 *                there dizzy. Eats bamboo, does rolls, falls off edges.
 *                Sometimes chases Mochi, and never catches it.
 *   Mochi (cat)  fast, light, curious. Jumps about four times her height,
 *                and when the window is higher than that she hops up the
 *                status bar and the lines of text like a ladder. Always
 *                lands on her feet. Chases your cursor and the text caret,
 *                grooms, gets the zoomies, pounces on Bao and rides on him.
 *
 * Tip a phone or tablet and they slide to the low side (Bao on its bottom,
 * Mochi scrambling); shove the window hard and they skid, or go flying.
 *
 * Needs toys.js (idle time and the pointer) and pet-art.js (the drawings)
 * loaded first.
 */
(() => {
  "use strict";

  const T = window.Toys;
  const term = document.getElementById("term");
  const desktop = document.getElementById("desktop");
  const dock = document.querySelector(".dock");
  const ART = window.PetArt;
  if (!T || !term || !ART) return;

  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = window.matchMedia("(max-width: 560px)");
  const STORE = "ms-pets";

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const chance = (p) => Math.random() < p;
  const scale = () => (narrow.matches ? 0.58 : 1); // smaller on phones

  function el(tag, cls, parent = document.body) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.setAttribute("aria-hidden", "true");
    parent.append(node);
    return node;
  }

  const termVisible = () => !term.classList.contains("is-minimized") && !term.classList.contains("is-closed");
  const termMaxed = () => term.classList.contains("is-max");
  const dockVisible = () => desktop && desktop.classList.contains("show-dock");

  /* ========================================================================
     Who they are
     ======================================================================== */

  const SPECIES = {
    panda: {
      name: "Bao",
      title: "panda",
      walk: 40, // px a second
      run: 105,
      climb: 95,
      jump: 170, // the highest it can jump; any higher and it climbs
      gravity: 2500,
      feet: false, // lands on its feet?
      // Holding on: slides once tipped past slope (sine of the angle), or
      // when what it stands on changes speed faster than shove (px/s²);
      // slide is how much it drags once sliding (sine again)
      grip: { slope: 0.24, slide: 0.2, shove: 2600 },
      sleepAfter: 30_000,
      weights: { walk: 30, sit: 18, eat: 20, roll: 8, chase: 12, idle: 12 },
      traits: [
        ["speed", "●●○○○  slow. Waddles, runs only when scared"],
        ["jump", "●○○○○  low. Climbs the side of the window instead"],
        ["weight", "●●●●●  heavy. Tumbles when thrown, lands dizzy"],
        ["grip", "●○○○○  slippery. Slides on its bottom at a small tilt"],
        ["energy", "lazy. Naps after 30 seconds of quiet"],
        ["likes", "bamboo, naps, chasing Mochi (and losing)"],
        ["quirks", "does rolls, falls off edges, lets Mochi ride on its back"],
      ],
    },
    cat: {
      name: "Mochi",
      title: "cat",
      walk: 66,
      run: 230,
      jump: 260, // higher than this, she uses the text as a ladder
      gravity: 2000,
      feet: true,
      grip: { slope: 0.38, slide: 0.3, shove: 4200 },
      sleepAfter: 20_000,
      weights: { walk: 20, sit: 12, groom: 16, zoomies: 10, chase: 24, ride: 8, idle: 10 },
      traits: [
        ["speed", "●●●●●  fast. Sprints, gets the zoomies"],
        ["jump", "●●●●○  high. Pounces; hops up the lines of text like a ladder"],
        ["weight", "●○○○○  light. Always lands on its feet"],
        ["grip", "●●●●○  claws. Holds on till it's steep, then scrambles"],
        ["energy", "sleepy. Naps after 20 seconds, ideally on Bao"],
        ["likes", "your cursor, the text caret, pouncing on Bao"],
        ["quirks", "grooms, runs from Bao, rides on Bao's back"],
      ],
    },
  };

  /* ========================================================================
     Making a pet
     ======================================================================== */

  const pets = {};
  const all = () => Object.values(pets);
  const awake = (p) => p && p.enabled && !p.node.hidden && p.on && !["sleep", "held", "wait"].includes(p.mode);
  const otherOf = (pet) => all().find((o) => o !== pet && o.enabled && !o.node.hidden && o.mode !== "wait");

  function makePet(kind) {
    const sp = SPECIES[kind];
    const node = el("div", `pet pet--${kind}`);
    node.title = `${sp.name} the ${sp.title}. Drag, throw, or click to pat.`;
    node.insertAdjacentHTML("afterbegin", ART[kind].svg);
    const img = node.querySelector(".pet__img");
    const zzz = el("span", "pet__zzz", node);
    zzz.textContent = "z";
    const pet = {
      kind,
      sp,
      node,
      img,
      art: ART[kind],
      look: {}, // pose, eyes, mouth... as last shown
      lx: 0, // where the pupils look
      ly: 0,
      w: 0, // size on screen
      h: 0,
      x: 0, // middle
      y: 0, // feet
      vx: 0,
      vy: 0,
      on: null, // what it stands on: window, dock, floor, back (Bao's), or null in the air
      rel: 0, // x from the left of what it stands on, so it rides along
      mode: "wait",
      dir: 1,
      target: 0,
      speed: 0,
      until: 0,
      jumpTo: null,
      pending: null, // the jump it's crouching for
      pounce: false,
      chase: null,
      noticed: false,
      fleeFrom: null,
      zoom: 0,
      climb: null,
      rung: null, // the line of text (or status bar) it stands on
      rungNext: null, // and the one it's hopping to
      spin: 0,
      slip: 0, // sliding speed along what it stands on
      sliding: false,
      tumble: false, // Bao rolling over and over as it slides
      tumbled: false,
      carry: { x: 0, y: 0 }, // how fast what it stands on was moving
      clock: 0,
      squashUntil: 0,
      blinkAt: performance.now() + rand(2000, 5000),
      grab: null,
      enabled: true,
    };
    sizeUp(pet);
    attachDrag(pet);
    return pet;
  }

  function sizeUp(pet) {
    pet.w = pet.art.w * scale();
    pet.h = pet.art.h * scale();
    pet.node.style.width = `${pet.w}px`;
    pet.node.style.height = `${pet.h}px`;
  }

  // A word or symbol floating up from its head
  function say(pet, text) {
    const bubble = el("span", "pet__say", pet.node);
    bubble.textContent = text;
    bubble.style.left = `${rand(35, 65)}%`;
    bubble.addEventListener("animationend", () => bubble.remove());
  }

  /* ========================================================================
     Where they can stand
     ======================================================================== */

  // Bao's back (or head, when it faces you) is somewhere Mochi can sit
  function backOf(pd) {
    if (!pd || !pd.enabled || pd.node.hidden || !pd.on || narrow.matches) return null;
    if (!["idle", "sit", "sleep", "eat", "happy", "walk", "crouch", "dazed"].includes(pd.mode)) return null;
    const BACK = { stand: [-9, 47], sit: [0, 73], loaf: [-10, 28] }; // [x from middle, height]
    const [dx, top] = BACK[pd.look.pose] || BACK.stand;
    const u = pd.h / pd.art.vh;
    const cx = pd.x + dx * u * pd.dir;
    return { id: "back", x1: cx - 7 * u, x2: cx + 7 * u, y: pd.y - top * u };
  }

  // Mochi's ladder: the top of the status bar and each line of text that's
  // on screen inside the terminal
  const screenEl = document.getElementById("screen");
  const statusEl = term.querySelector(".statusbar");

  function rungRect(node) {
    if (!node || !node.isConnected || !termVisible() || termMaxed()) return null;
    const box = screenEl.getBoundingClientRect();
    if (node === statusEl) {
      const r = term.getBoundingClientRect();
      return { x1: r.left + 18, x2: r.right - 18, y: statusEl.getBoundingClientRect().top + 1 };
    }
    const range = document.createRange();
    range.selectNodeContents(node);
    const t = range.getBoundingClientRect();
    if (!t.width || t.top < box.top + 2 || t.top > box.bottom - 12) return null;
    return { x1: t.left + 6, x2: t.right - 6, y: t.top + 1 };
  }

  function rungs(pet) {
    const found = [];
    const add = (node) => {
      const r = rungRect(node);
      if (r && r.x2 - r.x1 > pet.w * 0.5) found.push({ node, ...r });
    };
    add(statusEl);
    [...document.getElementById("log").children, document.getElementById("form")].forEach(add);
    return found;
  }

  // Where to hop next on the way up to y: the highest rung within a
  // comfortable hop, or within a full jump if nothing's closer
  function nextRung(pet, goalY) {
    const up = rungs(pet).filter((r) => r.y < pet.y - 20 && r.y > goalY + 12);
    const easy = up.filter((r) => r.y >= pet.y - 170);
    const pool = easy.length ? easy : up.filter((r) => r.y >= pet.y - pet.sp.jump);
    if (!pool.length) return null;
    pool.sort((a, b) => a.y - b.y);
    return pool[Math.floor(rand(0, Math.min(2, pool.length)))];
  }

  const reachable = (pet, s) => s.y >= pet.y - pet.sp.jump;

  // Jump to s if it's in reach; otherwise take the next rung of the ladder
  function jumpUp(pet, s, x) {
    if (reachable(pet, s)) {
      jump(pet, s, x);
      return true;
    }
    const r = pet.kind === "cat" && s.id === "window" && nextRung(pet, s.y);
    if (!r) return false;
    pet.rungNext = r.node;
    jump(pet, { id: "nextRung" }, clamp(pet.x + rand(-70, 70), r.x1 + 8, r.x2 - 8));
    return true;
  }

  function surfaces(pet) {
    const list = [];
    if (termVisible() && !termMaxed()) {
      const r = term.getBoundingClientRect();
      const inset = narrow.matches ? 12 : 18;
      if (r.top > pet.h * 0.6) list.push({ id: "window", x1: r.left + inset, x2: r.right - inset, y: r.top + 1 });
    }
    if (dockVisible() && dock) {
      const r = dock.getBoundingClientRect();
      if (r.width) list.push({ id: "dock", x1: r.left + 8, x2: r.right - 8, y: r.top + 1 });
    }
    if (pet.kind === "cat") {
      const back = backOf(pets.panda);
      if (back) list.push(back);
      const rung = pet.rung && rungRect(pet.rung);
      if (rung) list.push({ id: "rung", ...rung });
      const next = pet.rungNext && rungRect(pet.rungNext);
      if (next) list.push({ id: "nextRung", ...next });
    }
    list.push({ id: "floor", x1: pet.w / 2, x2: window.innerWidth - pet.w / 2, y: window.innerHeight });
    return list;
  }

  const surfaceById = (list, id) => list.find((s) => s.id === id);
  const middle = (s) => (s.x1 + s.x2) / 2;

  /* ========================================================================
     Moves
     ======================================================================== */

  function setMode(pet, mode, ms = 0) {
    pet.mode = mode;
    pet.until = performance.now() + ms;
  }

  function moveTo(pet, x, speed, mode = "walk") {
    pet.target = x;
    pet.speed = speed;
    pet.dir = x >= pet.x ? 1 : -1;
    setMode(pet, mode);
  }

  // Crouch, then leap onto surface s near x
  function jump(pet, s, x, { pounce = false } = {}) {
    pet.pending = { id: s.id, x, pounce };
    pet.dir = x >= pet.x ? 1 : -1;
    setMode(pet, "crouch", pet.kind === "cat" ? 240 : 200);
  }

  function launch(pet, s, x) {
    const g = pet.sp.gravity;
    const rise = Math.max(pet.y - s.y, 0) + (pet.kind === "cat" ? 36 : 26);
    const apex = pet.y - rise;
    const up = Math.sqrt((2 * rise) / g);
    const down = Math.sqrt((2 * Math.max(s.y - apex, 1)) / g);
    pet.vy = -Math.sqrt(2 * g * rise);
    pet.vx = (x - pet.x) / Math.max(up + down, 0.2);
    pet.dir = pet.vx >= 0 ? 1 : -1;
    pet.on = null;
    pet.jumpTo = s.id;
    setMode(pet, "jump");
  }

  // A little jump on the spot
  function hop(pet, height = 26) {
    if (!pet.on || pet.mode === "sleep" || pet.mode === "held") return;
    pet.vy = -Math.sqrt(2 * pet.sp.gravity * height);
    pet.vx = 0;
    pet.jumpTo = pet.on;
    pet.on = null;
    setMode(pet, "jump");
  }

  function land(pet, s, impact) {
    // Reached the next rung of the ladder: it becomes the one it stands on
    if (s.id === "nextRung") {
      pet.rung = pet.rungNext;
      s = { ...s, id: "rung" };
    } else if (s.id !== "rung") pet.rung = null;
    pet.rungNext = null;
    pet.on = s.id;
    pet.rel = pet.x - s.x1;
    pet.y = s.y;
    pet.vx = 0;
    pet.vy = 0;
    pet.carry = surfaceVel(pet, s);
    pet.slip = 0;
    pet.sliding = false;
    pet.jumpTo = null;
    pet.spin = 0;
    pet.squashUntil = performance.now() + 150;
    const pounced = pet.pounce;
    pet.pounce = false;

    // Bao comes down hard
    if (!pet.sp.feet && impact > 1150) {
      setMode(pet, "dazed", 1800);
      say(pet, "@");
      return;
    }
    if (s.id === "back") {
      const bao = pets.panda;
      if (bao.mode === "sleep" || T.idleFor() > pet.sp.sleepAfter) return setMode(pet, "sleep");
      setMode(pet, "sit", rand(2500, 5000));
      if (pounced) setTimeout(() => startle(bao, pet), 300);
      return;
    }
    // On a rung: catch its breath, then the next hop
    setMode(pet, "idle", s.id === "rung" ? rand(250, 550) : rand(400, 1200));
  }

  function startle(pet, from) {
    if (!pet.on || pet.mode === "held" || pet.mode === "sleep") return;
    say(pet, "!");
    pet.fleeFrom = from;
    pet.chase = null;
    setMode(pet, "startled", 420);
  }

  function startChase(pet, target) {
    pet.chase = target;
    pet.noticed = false;
    setMode(pet, "chase", pet.kind === "cat" ? 4500 : 5500);
  }

  function giveUp(pet) {
    pet.chase = null;
    if (pet.kind === "panda") say(pet, "…");
    setMode(pet, "sit", rand(1500, 3000));
  }

  // Where Bao hugs the window's side: just outside it, or just inside when
  // the window reaches the edge of the screen (phones)
  function climbX(pet, r, side) {
    const off = pet.h * 0.3;
    if (side === "left") return r.left - off - pet.h / 2 >= 0 ? r.left - off : r.left + off;
    return r.right + off + pet.h / 2 <= window.innerWidth ? r.right + off : r.right - off;
  }

  // Bao gets back onto the window by climbing its side
  function headForClimb(pet) {
    const r = term.getBoundingClientRect();
    pet.climb = { side: pet.x < (r.left + r.right) / 2 ? "left" : "right" };
    setMode(pet, "toClimb");
  }

  function beginClimb(pet, r) {
    if (pet.y - r.bottom > 440) {
      // Too high to reach
      pet.climb = null;
      say(pet, "…");
      setMode(pet, "sit", 12_000);
      return;
    }
    pet.climb = { side: pet.climb.side, phase: "leap", t: 0, fromY: pet.y, rel: 0 };
    pet.on = null;
    setMode(pet, "climb");
  }

  /* ========================================================================
     Pushed about: tipping the phone, shoving the window
     ======================================================================== */

  // Which way the screen is tipped: -1 (left side down) to 1 (right side
  // down), from the phone's sensors where it has them
  const tilt = { x: 0, target: 0, live: false, granted: false, source: "" };

  // From which way is up in the phone's own axes (x to its right, y to its
  // top), how far the screen is tipped sideways; the screen turns with the
  // phone, so its sideways is one of the phone's axes or the other
  function sideways(upX, upY) {
    const turned = screen.orientation ? screen.orientation.angle : window.orientation || 0;
    const a = ((turned % 360) + 360) % 360;
    const upRight = a === 90 ? -upY : a === 180 ? -upX : a === 270 ? upY : upX;
    return clamp(-upRight, -1, 1);
  }

  window.addEventListener("deviceorientation", (e) => {
    if (e.beta == null || e.gamma == null) return; // computers, and phones without a gyroscope, send empty readings
    const b = (e.beta * Math.PI) / 180;
    const g = (e.gamma * Math.PI) / 180;
    tilt.live = true;
    tilt.source = "orientation";
    tilt.target = sideways(-Math.cos(b) * Math.sin(g), Math.sin(b)); // eased in each frame (see trackMotion)
  });

  // Every phone has an accelerometer, and held still it measures which way
  // is up: used when the orientation readings are empty
  window.addEventListener("devicemotion", (e) => {
    if (tilt.source === "orientation") return;
    const m = e.accelerationIncludingGravity;
    if (!m || m.x == null || m.y == null) return;
    const len = Math.hypot(m.x, m.y, m.z || 0);
    if (len < 4) return; // thrown in the air, or no reading
    tilt.live = true;
    tilt.source = "motion";
    tilt.target = sideways(m.x / len, m.y / len);
  });

  const touchy = window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;

  // iPhones and iPads ask first, and only straight after a tap or key
  async function askTilt() {
    const D = window.DeviceOrientationEvent;
    if (!D || typeof D.requestPermission !== "function") return true;
    try {
      tilt.granted = (await D.requestPermission()) === "granted";
    } catch (e) {
      tilt.granted = false;
    }
    if (tilt.granted) await new Promise((r) => setTimeout(r, 500)); // the first reading
    return tilt.live;
  }

  let askedOnTap = false;
  const askOnTap = () => {
    if (askedOnTap || tiltState() !== "ask") return;
    askedOnTap = true;
    askTilt();
  };
  window.addEventListener("touchend", askOnTap, true);
  window.addEventListener("click", askOnTap, true);

  // What the sensors say now, for the tilt command
  const tiltReading = () => ({
    state: tiltState(),
    source: tilt.source,
    degrees: Math.round((Math.asin(tilt.x) * 180) / Math.PI),
    slides: Object.fromEntries(all().map((p) => [p.kind, Math.round((Math.asin(p.sp.grip.slope) * 180) / Math.PI)])),
  });

  function tiltState() {
    if (tilt.live) return "on";
    const D = window.DeviceOrientationEvent;
    if (touchy && D && typeof D.requestPermission === "function" && !tilt.granted) return "ask";
    return "none";
  }

  // How fast the window is being dragged, and the browser window moved
  // about the screen, smoothed over a few frames
  const motion = {
    rect: null,
    at: { x: 0, y: 0, px: 0, py: 0 }, // how far the window and the page have moved, all told
    past: [],
    sx: window.screenX,
    sy: window.screenY,
    iw: window.innerWidth,
    dragAt: -1e9,
    win: { x: 0, y: 0 },
    page: { x: 0, y: 0 },
  };

  function trackMotion(dt, now) {
    const r = term.getBoundingClientRect();
    if (root.classList.contains("is-dragging")) motion.dragAt = now;
    const p = motion.rect;
    let wx = 0;
    let wy = 0;
    // Only a drag counts, and not a resize (or the window re-centring)
    if (p && now - motion.dragAt < 250 && Math.abs(r.width - p.width) < 0.5 && Math.abs(r.height - p.height) < 0.5) {
      wx = r.left - p.left;
      wy = r.top - p.top;
    }
    motion.rect = r;
    let px = 0;
    let py = 0;
    if (window.innerWidth === motion.iw) {
      px = window.screenX - motion.sx;
      py = window.screenY - motion.sy;
    }
    motion.sx = window.screenX;
    motion.sy = window.screenY;
    motion.iw = window.innerWidth;
    const small = (d) => (Math.abs(d) > 160 ? 0 : d); // a big jump is a move to another screen
    const at = motion.at;
    at.x += small(wx);
    at.y += small(wy);
    at.px += small(px);
    at.py += small(py);
    const past = motion.past;
    past.push({ t: now, ...at });
    while (past.length > 2 && now - past[0].t > 100) past.shift();
    const span = (now - past[0].t) / 1000;
    const then = past[0];
    motion.win = span > 0.03 ? { x: (at.x - then.x) / span, y: (at.y - then.y) / span } : { x: 0, y: 0 };
    motion.page = span > 0.03 ? { x: (at.px - then.px) / span, y: (at.py - then.py) / span } : { x: 0, y: 0 };

    // The phone's tilt, eased so a jolt of the hand doesn't count
    tilt.x += (tilt.target - tilt.x) * Math.min(1, dt / 0.12);
  }

  function surfaceVel(pet, s) {
    if (s.id === "back") return pet.carry; // goes wherever Bao goes
    const { page, win } = motion;
    if (s.id === "window" || s.id === "rung" || s.id === "nextRung") return { x: win.x + page.x, y: win.y + page.y };
    return { x: page.x, y: page.y };
  }

  // Sliding, when it can't hold on. Returns true while it has this frame.
  function slide(pet, s, dt, now) {
    const sp = pet.sp;
    const grip = sp.grip;
    const w = surfaceVel(pet, s);
    const was = pet.carry;
    pet.carry = w;
    if (s.id === "back") return false;
    const dvx = w.x - was.x;
    const dvy = w.y - was.y;

    // Going up fast and stopped dead: it keeps going, into the air
    if (was.y < -240 && dvy / dt > sp.gravity * 0.8) {
      pet.on = null;
      pet.rung = null;
      pet.vx = was.x + pet.slip;
      pet.vy = was.y;
      pet.slip = 0;
      pet.sliding = false;
      pet.pending = null;
      setMode(pet, "fall");
      say(pet, "!");
      return true;
    }

    const G = 1800 * scale();
    const slope = tilt.live ? tilt.x : 0;
    const steep = Math.abs(slope) > grip.slope;
    const shoved = Math.abs(dvx) / dt > grip.shove;
    if (!pet.sliding) {
      if (!steep && !shoved) return false;
      pet.sliding = true;
      pet.slip = 0;
      pet.tumble = false;
      pet.tumbled = false;
      pet.pending = null;
      pet.climb = null;
      pet.chase = null;
      setMode(pet, "slide");
    }
    // Inertia: what it stands on sped up or stopped, and it didn't
    pet.slip -= dvx;
    // The slope pulls it down, and it drags
    pet.slip += G * slope * dt;
    const drag = G * grip.slide * dt;
    pet.slip = Math.abs(pet.slip) > drag ? pet.slip - Math.sign(pet.slip) * drag : 0;
    pet.slip = clamp(pet.slip, -650, 650);

    // Bumps into the side of the screen and stays pressed against it
    let x = pet.x + pet.slip * dt;
    const left = pet.w / 2;
    const right = window.innerWidth - pet.w / 2;
    if (x < left || x > right) {
      const hit = Math.abs(pet.slip);
      x = clamp(x, left, right);
      pet.slip = 0;
      if (hit > 140) {
        pet.squashUntil = now + 180;
        say(pet, hit > 380 && pet.kind === "panda" ? "@" : "!");
        if (hit > 380) pet.tumbled = true;
      }
    }
    pet.rel += x - pet.x;
    pet.x = x;

    // Bao faces where it's going; Mochi faces uphill, claws out
    const way = Math.sign(pet.slip || slope) || pet.dir;
    pet.dir = pet.kind === "cat" ? -way : way;
    pet.speed = sp.run;
    pet.clock += dt * 3;
    if (pet.kind === "panda") {
      pet.tumble = Math.abs(pet.slip) > (pet.tumble ? 140 : 380);
      if (pet.tumble) {
        pet.tumbled = true;
        pet.spin += pet.slip * dt * 2.2;
      } else pet.spin = 0;
    }

    // Off the end of what it stood on
    if (pet.x < s.x1 - 14 || pet.x > s.x2 + 14) {
      pet.on = null;
      pet.rung = null;
      pet.vx = w.x + pet.slip;
      pet.vy = Math.min(w.y, 0);
      pet.slip = 0;
      pet.sliding = false;
      pet.tumble = false;
      setMode(pet, "fall");
      return true;
    }

    // Came to a stop, and it's level enough to stand
    if (!pet.slip && !steep) {
      pet.sliding = false;
      pet.tumble = false;
      pet.spin = 0;
      if (pet.kind === "panda" && pet.tumbled) setMode(pet, "dazed", 1600);
      else setMode(pet, "idle", rand(500, 1000));
    }
    return true;
  }

  /* ========================================================================
     Each frame
     ======================================================================== */

  function stepPet(pet, dt, now) {
    const hidden = !pet.enabled || pet.mode === "wait" || termMaxed() || root.classList.contains("is-saver");
    pet.node.hidden = hidden;
    if (hidden) return;

    const list = surfaces(pet);
    if (pet.mode === "held") {
      // follows the pointer (see attachDrag)
    } else if (pet.mode === "climb") {
      stepClimb(pet, dt);
    } else if (pet.on) {
      stepGround(pet, dt, now, list);
    } else {
      stepAir(pet, dt, list);
    }
    render(pet, now);
  }

  function stepGround(pet, dt, now, list) {
    const s = surfaceById(list, pet.on);
    if (!s) {
      // What it stood on went away (window minimized, Bao moved off)
      pet.on = null;
      setMode(pet, "fall");
      return;
    }
    pet.y = s.y;
    pet.x = s.x1 + pet.rel;
    const sp = pet.sp;

    // The window shrank or moved out from under it
    if (pet.x < s.x1 - 14 || pet.x > s.x2 + 14) {
      pet.on = null;
      pet.vx = pet.carry.x;
      pet.slip = 0;
      pet.sliding = false;
      setMode(pet, "fall");
      return;
    }

    if (slide(pet, s, dt, now)) return;

    const advance = (target, speed) => {
      const d = target - pet.x;
      if (Math.abs(d) > 0.5) pet.dir = d > 0 ? 1 : -1;
      const step = Math.sign(d) * Math.min(Math.abs(d), speed * dt);
      pet.rel += step;
      pet.x += step;
      pet.clock += dt * Math.min(speed / 40, 3.5);
      return Math.abs(target - pet.x) < 1;
    };

    switch (pet.mode) {
      case "walk":
      case "run":
        if (advance(pet.target, pet.speed)) setMode(pet, "idle", rand(500, 1500));
        else if (T.idleFor() > sp.sleepAfter) setMode(pet, "idle");
        else if (pet.mode === "walk") {
          const ptr = T.pointer();
          if (ptr.onDesktop && now - ptr.t < 1200 && pet.kind === "cat") setMode(pet, "idle");
        }
        break;

      case "flee":
        if (advance(pet.target, sp.run) || now > pet.until) {
          pet.fleeFrom = null;
          setMode(pet, "idle", rand(600, 1400));
        }
        break;

      case "zoomies":
        if (advance(pet.target, sp.run)) {
          pet.zoom -= 1;
          if (pet.zoom > 0) pet.target = pet.x > middle(s) ? rand(s.x1, middle(s)) : rand(middle(s), s.x2);
          else setMode(pet, "sit", rand(1500, 3000));
        }
        break;

      case "roll":
        advance(pet.x + pet.dir * 50, 120);
        pet.spin += 420 * dt * pet.dir;
        if (now > pet.until) {
          pet.spin = 0;
          setMode(pet, "sit", 1200);
        }
        break;

      case "toClimb": {
        if (!termVisible() || termMaxed() || !pet.climb) {
          pet.climb = null;
          setMode(pet, "idle", 800);
          break;
        }
        const r = term.getBoundingClientRect();
        const x = clamp(climbX(pet, r, pet.climb.side), s.x1, s.x2);
        if (advance(x, sp.run * 0.7)) beginClimb(pet, r);
        break;
      }

      case "chase": {
        const t = pet.chase;
        if (!t || !t.enabled || t.node.hidden || now > pet.until || t.mode === "held") {
          giveUp(pet);
          break;
        }
        if (t.on !== pet.on) {
          // Mochi follows Bao anywhere; Bao can't keep up
          const ts = t.on && surfaceById(list, t.on);
          if (pet.kind === "cat" && ts && t.on !== "back") {
            if (!jumpUp(pet, ts, clamp(t.x, ts.x1, ts.x2))) giveUp(pet);
          } else if (pet.kind === "panda" || !t.on) giveUp(pet);
          break;
        }
        const d = t.x - pet.x;
        if (pet.kind === "cat") {
          const back = Math.abs(d) < 80 && t.mode !== "sleep" && surfaceById(list, "back");
          if (back) {
            pet.chase = null;
            jump(pet, back, middle(back), { pounce: true });
            break;
          }
        } else {
          // Mochi notices Bao coming and bolts
          if (!pet.noticed && Math.abs(d) < 150 && awake(t)) {
            pet.noticed = true;
            startle(t, pet);
          }
          if (Math.abs(d) < 28) {
            pet.chase = null;
            say(pet, "♥");
            setMode(pet, "happy", 1200);
            break;
          }
        }
        advance(clamp(t.x - Math.sign(d) * 26, s.x1, s.x2), pet.kind === "cat" ? sp.run : sp.run * 0.8);
        break;
      }

      case "crouch":
        if (now >= pet.until) {
          const p = pet.pending;
          const target = p && surfaceById(list, p.id);
          pet.pending = null;
          if (target) {
            pet.pounce = p.pounce;
            launch(pet, target, p.id === "back" ? middle(target) : p.x);
          } else setMode(pet, "idle", 500);
        }
        return;

      case "startled":
        if (now >= pet.until) {
          // Mochi often leaps somewhere else; otherwise run for it
          if (pet.kind === "cat" && chance(0.5)) {
            const away = list.filter((x) => ![pet.on, "back", "rung", "nextRung"].includes(x.id) && reachable(pet, x));
            const to = away[Math.floor(rand(0, away.length))];
            if (to) {
              jump(pet, to, clamp(pet.x + rand(-160, 160), to.x1, to.x2));
              return;
            }
          }
          const from = pet.fleeFrom;
          moveTo(pet, from && from.x > pet.x ? s.x1 : s.x2, sp.run, "flee");
          pet.until = now + 1800;
        }
        return;

      default:
        think(pet, s, list, now);
        return;
    }

    // Walked, rolled or got pushed off the edge
    if (pet.x < s.x1 - 14 || pet.x > s.x2 + 14) {
      const speed = pet.mode === "roll" ? 120 : pet.speed || sp.walk;
      pet.on = null;
      pet.vx = pet.dir * speed * 0.7;
      setMode(pet, "fall");
    }
  }

  function stepAir(pet, dt, list) {
    const sp = pet.sp;
    const prevY = pet.y;
    pet.vy += sp.gravity * dt;
    pet.x += pet.vx * dt;
    pet.y += pet.vy * dt;
    pet.vx *= 0.995;
    if (pet.x < pet.w / 2) {
      pet.x = pet.w / 2;
      pet.vx = Math.abs(pet.vx) * 0.5;
    } else if (pet.x > window.innerWidth - pet.w / 2) {
      pet.x = window.innerWidth - pet.w / 2;
      pet.vx = -Math.abs(pet.vx) * 0.5;
    }
    // Bao tumbles; Mochi twists round to land on its feet
    if (!sp.feet && pet.mode !== "jump") pet.spin += pet.vx * dt * 1.4;
    if (pet.vy <= 0) return;

    // Bao landing on Mochi: bounces off, Mochi bolts
    const cat = pets.cat;
    if (pet.kind === "panda" && cat.enabled && !cat.node.hidden && cat.on && cat.mode !== "held") {
      const top = cat.y - cat.h * 0.55;
      if (Math.abs(cat.x - pet.x) < cat.w * 0.4 && prevY <= top && pet.y >= top) {
        pet.y = top;
        pet.vy = -520;
        pet.vx = (pet.x < cat.x ? -1 : 1) * 120;
        say(cat, "!");
        if (cat.mode === "sleep") setMode(cat, "idle");
        startle(cat, pet);
        return;
      }
    }

    // Land on the first thing crossed on the way down (a missed pounce
    // lands on whatever is underneath)
    const hit = list.find(
      (s) =>
        prevY <= s.y + 1 &&
        pet.y >= s.y &&
        pet.x >= s.x1 - 6 &&
        pet.x <= s.x2 + 6
    );
    if (hit) {
      pet.x = clamp(pet.x, hit.x1, hit.x2);
      land(pet, hit, pet.vy);
    }
  }

  function stepClimb(pet, dt) {
    if (!termVisible() || termMaxed() || !pet.climb) {
      pet.climb = null;
      setMode(pet, "fall");
      return;
    }
    const r = term.getBoundingClientRect();
    const c = pet.climb;
    const left = c.side === "left";
    pet.dir = left ? 1 : -1;
    pet.x = climbX(pet, r, c.side); // hugging the edge
    if (c.phase === "leap") {
      c.t += dt;
      const k = Math.min(c.t / 0.4, 1);
      const ease = 1 - (1 - k) * (1 - k);
      pet.y = c.fromY + (r.bottom - 6 - c.fromY) * ease;
      c.rel = pet.y - r.top;
      if (k === 1) c.phase = "up";
      return;
    }
    c.rel -= pet.sp.climb * dt;
    pet.clock += dt * 2.4;
    pet.y = r.top + c.rel;
    if (c.rel > r.height + 20) {
      // The window moved up and away
      pet.climb = null;
      setMode(pet, "fall");
    } else if (c.rel <= pet.w * 0.35) {
      // At the top: over the edge and onto the window
      pet.climb = null;
      pet.x = left ? r.left + 4 : r.right - 4;
      pet.y = r.top;
      pet.vy = -380;
      pet.vx = left ? 150 : -150;
      pet.on = null;
      pet.jumpTo = "window";
      setMode(pet, "jump");
    }
  }

  /* --- Deciding what to do next ------------------------------------------- */

  function think(pet, s, list, now) {
    const sp = pet.sp;
    const other = otherOf(pet);

    // Nap time: next to (or on) the other one if it's already asleep
    if (T.idleFor() > sp.sleepAfter) {
      if (pet.mode === "sleep") return;
      if (pet.kind === "cat" && pet.on !== "back" && other && other.mode === "sleep") {
        const back = surfaceById(list, "back");
        if (back && reachable(pet, back)) return jump(pet, back, middle(back));
      }
      if (other && other.mode === "sleep" && other.on === pet.on && pet.on !== "back" && Math.abs(other.x - pet.x) > 60) {
        return moveTo(pet, clamp(other.x - Math.sign(other.x - pet.x) * 44, s.x1, s.x2), sp.walk);
      }
      return setMode(pet, "sleep");
    }
    if (pet.mode === "sleep") return setMode(pet, "idle", 600);
    if (now < pet.until) return;

    if (reduceMotion.matches) return setMode(pet, chance(0.7) ? "sit" : "idle", rand(4000, 9000));

    // On the floor: go home (the dock while the window is away)
    if (pet.on === "floor") {
      const dockS = surfaceById(list, "dock");
      const win = surfaceById(list, "window");
      let home = dockS || win;
      if (pet.kind === "cat" && dockS && pets.panda.on === "dock") home = surfaceById(list, "back") || home;
      if (home) {
        if (pet.kind === "panda" && home.id === "window" && pet.y - home.y > sp.jump) return headForClimb(pet);
        const x = home.id === "back" ? middle(home) : clamp(pet.x + rand(-40, 40), home.x1 + 6, home.x2 - 6);
        if (!reachable(pet, home)) {
          // Too high for one jump: up the ladder, from under the window
          if (Math.abs(pet.x - x) > 260) return moveTo(pet, clamp(x, s.x1, s.x2), sp.run, "run");
          if (jumpUp(pet, home, x)) return;
          return setMode(pet, "sit", rand(3000, 6000));
        }
        if (Math.abs(pet.x - x) < 300 || chance(0.5)) return jump(pet, home, x);
        return moveTo(pet, clamp(x, s.x1, s.x2), sp.run, "run");
      }
    }

    // Halfway up the ladder: keep climbing, or drop down if the window's gone
    if (pet.on === "rung") {
      const win = surfaceById(list, "window");
      if (win && jumpUp(pet, win, clamp(pet.x + rand(-60, 60), win.x1 + 8, win.x2 - 8))) return;
      const down = list.find((x) => !["rung", "nextRung", "back"].includes(x.id) && x.y > pet.y);
      if (down) return jump(pet, down, clamp(pet.x, down.x1, down.x2));
      return setMode(pet, "sit", 2000);
    }

    // Riding on Bao: mostly stay put
    if (pet.on === "back") {
      if (chance(0.35)) {
        const down = list.find((x) => x.id !== "back");
        return jump(pet, down, clamp(pet.x + rand(-90, 90), down.x1, down.x2));
      }
      return setMode(pet, chance(0.5) ? "groom" : "sit", rand(2500, 5000));
    }

    // The cursor moving across the desktop: Mochi always goes for it
    const ptr = T.pointer();
    if (ptr.onDesktop && now - ptr.t < 1200 && ptr.y < s.y + 10) {
      const x = clamp(ptr.x, s.x1, s.x2);
      if (Math.abs(x - pet.x) > 24 && (pet.kind === "cat" || chance(0.5))) {
        return moveTo(pet, x, pet.kind === "cat" ? sp.run : sp.walk * 1.6, "run");
      }
    }

    const back = surfaceById(list, "back");
    const options = Object.entries(sp.weights).filter(([what]) => {
      if (what === "chase") return awake(other) && other.mode !== "climb" && (pet.kind === "cat" || other.on === pet.on);
      if (what === "ride") return Boolean(back) && pets.panda.on === pet.on;
      if (what === "roll") return s.x2 - s.x1 > 220;
      return true;
    });
    let roll = Math.random() * options.reduce((sum, [, w]) => sum + w, 0);
    const [what] = options.find(([, w]) => (roll -= w) < 0) || ["idle"];

    switch (what) {
      case "walk":
        return moveTo(pet, rand(s.x1, s.x2), sp.walk);
      case "sit":
        return setMode(pet, "sit", rand(2500, 6000));
      case "eat":
        return setMode(pet, "eat", rand(3000, 6000));
      case "groom":
        return setMode(pet, "groom", rand(2500, 5000));
      case "roll":
        pet.dir = s.x2 - pet.x > pet.x - s.x1 ? 1 : -1;
        return setMode(pet, "roll", 900);
      case "zoomies":
        pet.zoom = 3 + Math.floor(rand(0, 3));
        pet.target = pet.x > middle(s) ? rand(s.x1, middle(s)) : rand(middle(s), s.x2);
        say(pet, "!");
        return setMode(pet, "zoomies");
      case "chase":
        return startChase(pet, other);
      case "ride":
        return jump(pet, back, middle(back));
      default:
        return setMode(pet, "idle", rand(1000, 2500));
    }
  }

  /* --- Drawing ------------------------------------------------------------ */

  // What it looks like doing what it's doing
  function lookFor(pet, now) {
    const cat = pet.kind === "cat";
    const look = {
      pose: "stand",
      gait: "",
      eyes: "open",
      brow: "normal",
      mouth: "smile",
      prop: "",
      blush: "0",
      sweat: "0",
      ground: pet.on ? "1" : "0",
    };
    switch (pet.mode) {
      case "walk":
      case "toClimb":
        look.gait = "walk";
        break;
      case "climb":
        Object.assign(look, { gait: "walk", brow: "angry", mouth: "smirk", ground: "0" }); // hard work
        break;
      case "run":
        Object.assign(look, { gait: "run", mouth: "open" });
        break;
      case "chase":
        Object.assign(look, cat ? { gait: "run", eyes: "focus", brow: "angry", mouth: "smirk" } : { gait: "run", brow: "angry", mouth: "open" });
        break;
      case "flee":
        Object.assign(look, { gait: "run", eyes: "wide", brow: "worried", mouth: "open", sweat: "1" });
        break;
      case "zoomies":
        Object.assign(look, { gait: "run", eyes: "wide", brow: "raised", mouth: "open" });
        break;
      case "crouch":
        Object.assign(look, cat ? { eyes: "focus", brow: "angry", mouth: "smirk" } : { brow: "angry", mouth: "smirk" });
        break;
      case "jump":
        Object.assign(look, cat ? { gait: "leap", eyes: "focus", brow: "angry", mouth: "smirk" } : { gait: "leap", eyes: "wide", brow: "raised", mouth: "open" });
        break;
      case "fall":
        Object.assign(look, { gait: cat ? "leap" : "flail", eyes: "wide", brow: "worried", mouth: "open" });
        break;
      case "held":
        Object.assign(look, cat ? { gait: "dangle", eyes: "wide", brow: "worried", mouth: "open" } : { gait: "dangle", eyes: "open", brow: "raised" });
        break;
      case "startled":
        Object.assign(look, { eyes: "wide", brow: "raised", mouth: "open", sweat: "1" });
        break;
      case "roll":
        Object.assign(look, { eyes: "happy", brow: "raised", mouth: "open" });
        break;
      case "sit":
        look.pose = "sit";
        break;
      case "dazed":
        Object.assign(look, { pose: "sit", eyes: "dizzy", brow: "worried", mouth: "flat" });
        break;
      case "happy":
        Object.assign(look, { pose: "sit", eyes: "happy", brow: "raised", mouth: "open", blush: "1" });
        break;
      case "eat":
        Object.assign(look, {
          pose: "sit",
          prop: cat ? "fish" : "bamboo",
          eyes: "happy",
          brow: "raised",
          mouth: Math.floor(now / 280) % 2 ? "open" : "smile", // chewing
          blush: "1",
        });
        break;
      case "groom":
        Object.assign(look, { pose: "sit", prop: "paw", eyes: "happy", brow: "raised", mouth: "tongue" });
        break;
      case "sleep":
        Object.assign(look, { pose: "loaf", eyes: "sleep" });
        break;
      case "slide":
        if (cat) Object.assign(look, pet.slip ? { gait: "run", eyes: "wide", brow: "worried", mouth: "open" } : { eyes: "wide", brow: "worried", mouth: "flat" });
        else if (pet.tumble) Object.assign(look, { eyes: "wide", brow: "raised", mouth: "open" });
        else Object.assign(look, { pose: "sit", eyes: "wide", brow: "raised", mouth: pet.slip ? "open" : "flat", sweat: "1" });
        break;
    }
    // Blinks now and then
    if (look.eyes === "open" && now > pet.blinkAt) {
      if (now > pet.blinkAt + 150) pet.blinkAt = now + rand(2500, 6000);
      else look.eyes = "blink";
    }
    return look;
  }

  // How long one stride takes, so the paws keep pace with the ground
  // rather than skating over it
  function stride(pet, look) {
    if (look.gait !== "walk" && look.gait !== "run") return;
    const speed = pet.mode === "climb" ? pet.sp.climb || pet.sp.walk : pet.speed || pet.sp.walk;
    const cyc = clamp(((look.gait === "run" ? 0.62 : 0.34) * pet.h) / Math.max(speed, 20), 0.18, 0.9);
    if (!pet.cyc || Math.abs(cyc - pet.cyc) / pet.cyc > 0.15) {
      pet.cyc = cyc;
      pet.node.style.setProperty("--cyc", `${cyc.toFixed(3)}s`);
    }
  }

  // The pupils turn towards the pointer
  function lookAt(pet, look) {
    let lx = 0;
    let ly = 0;
    const ptr = T.pointer();
    if ((look.eyes === "open" || look.eyes === "focus") && ptr.t) {
      const hx = pet.x + (look.pose === "stand" ? 0.24 * pet.w * pet.dir : 0);
      const hy = pet.y - pet.h * 0.64;
      const dx = ptr.x - hx;
      const dy = ptr.y - hy;
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(d / 50, 1) * 1.3;
      lx = (dx / d) * k * pet.dir;
      ly = (dy / d) * k;
    }
    if (Math.abs(lx - pet.lx) > 0.05 || Math.abs(ly - pet.ly) > 0.05) {
      pet.lx = lx;
      pet.ly = ly;
      pet.node.style.setProperty("--lx", `${lx.toFixed(2)}px`);
      pet.node.style.setProperty("--ly", `${ly.toFixed(2)}px`);
    }
  }

  function render(pet, now) {
    const look = lookFor(pet, now);
    for (const [key, value] of Object.entries(look)) {
      if (pet.look[key] !== value) pet.node.dataset[key] = value;
    }
    pet.look = look;
    stride(pet, look);
    lookAt(pet, look);

    const S = scale();
    let turn = 0; // the drawing's angle
    let bob = 0;
    let sx = 1;
    let sy = 1;
    let center = false; // turn round the middle rather than the feet
    switch (pet.mode) {
      case "walk":
      case "toClimb":
      case "run":
      case "flee":
      case "chase":
      case "zoomies":
        break; // the drawing bobs along with its steps
      case "held":
        turn = Math.sin(now / 140) * 12;
        break;
      case "jump":
      case "fall":
        if (pet.sp.feet) turn = clamp(pet.vy / 55, -22, 22);
        else if (pet.mode === "fall") {
          turn = pet.spin;
          center = true;
        }
        break;
      case "roll":
        turn = pet.spin;
        center = true;
        break;
      case "climb":
        turn = -90;
        center = true;
        break;
      case "slide":
        if (pet.tumble) {
          turn = pet.spin;
          center = true;
        }
        break;
      case "happy":
        bob = -Math.abs(Math.sin(now / 110)) * 5 * S;
        break;
      case "startled":
        bob = -Math.abs(Math.sin(now / 70)) * 7 * S;
        break;
      case "crouch":
        sx = 1.12;
        sy = 0.78;
        break;
      case "sleep":
        sy = 1 + Math.sin(now / 650) * 0.035; // breathing
        break;
      case "dazed":
        turn = Math.sin(now / 160) * 7;
        break;
    }
    if (now < pet.squashUntil) {
      sx *= 1.14;
      sy *= 0.8;
    }
    // On a tipped phone, standing pets lean to stay upright
    if (tilt.live && pet.on && Math.abs(tilt.x) > 0.06 && !center && pet.mode !== "climb") {
      turn += -Math.asin(tilt.x) * (180 / Math.PI) * 0.6 * pet.dir;
    }

    const x = Math.round(pet.x - pet.w / 2);
    const below = ((pet.art.vh - pet.art.foot) / pet.art.vh) * pet.h; // the drawing's margin under its feet
    const y = pet.mode === "climb" ? Math.round(pet.y - pet.w / 2 - pet.h / 2) : Math.round(pet.y - pet.h + below + bob);
    pet.node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    pet.img.style.transformOrigin = center ? "50% 50%" : "50% 100%";
    pet.img.style.transform = `rotate(${turn * pet.dir}deg) scaleX(${pet.dir}) scale(${sx}, ${sy})`;
    pet.node.classList.toggle("is-sleeping", pet.mode === "sleep");
  }

  /* --- Picking them up, throwing them, patting them ----------------------- */

  function attachDrag(pet) {
    const node = pet.node;
    node.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      node.setPointerCapture(e.pointerId);
      pet.grab = { dx: pet.x - e.clientX, dy: pet.y - e.clientY, sx: e.clientX, sy: e.clientY, moved: false, trail: [] };
    });

    node.addEventListener("pointermove", (e) => {
      const g = pet.grab;
      if (!g) return;
      if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 4) return;
      if (!g.moved) {
        g.moved = true;
        pet.on = null;
        pet.climb = null;
        pet.chase = null;
        setMode(pet, "held");
        say(pet, pet.kind === "cat" ? "!" : "?");
        root.classList.add("is-holding-pet");
      }
      pet.x = e.clientX + g.dx;
      pet.y = e.clientY + g.dy;
      g.trail.push({ x: pet.x, y: pet.y, t: performance.now() });
      if (g.trail.length > 6) g.trail.shift();
    });

    const letGo = () => {
      const g = pet.grab;
      if (!g) return;
      pet.grab = null;
      root.classList.remove("is-holding-pet");
      if (!g.moved) return pat(pet);
      // Thrown: keep the speed it was moving at
      const a = g.trail[0];
      const b = g.trail[g.trail.length - 1];
      const dt = a && b ? Math.max((b.t - a.t) / 1000, 0.016) : 1;
      pet.vx = a && b ? clamp((b.x - a.x) / dt, -1000, 1000) : 0;
      pet.vy = a && b ? clamp((b.y - a.y) / dt, -1000, 1000) : 0;
      pet.jumpTo = null;
      setMode(pet, "fall");
    };
    node.addEventListener("pointerup", letGo);
    node.addEventListener("pointercancel", letGo);
  }

  function pat(pet) {
    if (!pet.enabled || !pet.on) return false;
    T.poke();
    if (pet.mode === "sleep") {
      say(pet, "♥"); // happy, but stays asleep
      return true;
    }
    pet.chase = null;
    setMode(pet, "happy", 1400);
    say(pet, pet.kind === "cat" ? "♪" : "♥");
    return true;
  }

  function feed(pet) {
    if (!pet.enabled || !pet.on || pet.mode === "held") return false;
    T.poke();
    pet.chase = null;
    setMode(pet, "eat", pet.kind === "cat" ? 5000 : 8000);
    say(pet, pet.kind === "cat" ? "♥" : "♪");
    return true;
  }

  function drop(pet, x) {
    pet.x = clamp(x, pet.w, window.innerWidth - pet.w);
    pet.y = -pet.h;
    pet.vx = 0;
    pet.vy = 0;
    pet.on = null;
    pet.climb = null;
    pet.chase = null;
    pet.jumpTo = null;
    setMode(pet, "fall");
    if (reduceMotion.matches) {
      const s = surfaces(pet)[0];
      pet.x = clamp(pet.x, s.x1, s.x2);
      land(pet, s, 0);
    }
  }

  function mood(pet) {
    if (!pet.enabled) return "put away";
    const friend = pet.kind === "cat" ? "Bao" : "Mochi";
    if (pet.on === "back") return pet.mode === "sleep" ? "napping on Bao" : "riding on Bao";
    if (pet.on === "rung" || ((pet.rung || pet.rungNext) && ["crouch", "jump"].includes(pet.mode))) return "hopping up the text like a ladder";
    const moods = {
      wait: "on the way",
      idle: "looking around",
      walk: "wandering",
      run: "running",
      toClimb: "heading for the window",
      climb: "climbing the window",
      flee: `running away from ${friend}`,
      chase: `chasing ${friend}`,
      zoomies: "has the zoomies",
      roll: "doing a roll",
      sit: "sitting",
      eat: pet.kind === "cat" ? "eating a fish" : "eating bamboo",
      groom: "grooming",
      sleep: "napping",
      happy: "happy",
      startled: "startled!",
      dazed: "a bit dizzy",
      held: "being carried",
      crouch: "about to jump",
      jump: "jumping",
      fall: "falling!",
      slide: pet.slip ? (pet.tumble ? "tumbling!" : "sliding!") : "pressed against the side",
    };
    if (termMaxed()) return "hiding while the window is big";
    return moods[pet.mode] || "around";
  }

  /* ========================================================================
     Reacting to the terminal
     ======================================================================== */

  // Typing: Mochi sometimes comes over to watch the caret
  window.addEventListener("keydown", (e) => {
    const cat = pets.cat;
    if (e.target.id !== "cmd" || !cat || !awake(cat) || cat.on !== "window") return;
    if (!["idle", "sit", "groom"].includes(cat.mode) || !chance(0.25)) return;
    const caret = document.getElementById("caret");
    const s = caret && surfaceById(surfaces(cat), "window");
    if (s) moveTo(cat, clamp(caret.getBoundingClientRect().left, s.x1, s.x2), cat.sp.walk);
  });

  // Commands (shell.js announces each one)
  window.addEventListener("shell:command", (e) => {
    const { name, ok } = e.detail || {};
    all().forEach((pet) => {
      if (!awake(pet) || ["crouch", "climb", "toClimb"].includes(pet.mode)) return;
      if (name === "sudo") startle(pet, null);
      else if (!ok && chance(0.7)) say(pet, "?");
      else if (name === "clear") hop(pet, 34);
      else if (ok && chance(pet.kind === "cat" ? 0.25 : 0.1)) hop(pet);
    });
  });

  T.onWake(() =>
    all().forEach((pet) => {
      if (pet.mode === "sleep" && pet.on !== "back") setMode(pet, "happy", 900);
      else if (pet.mode === "sleep") setMode(pet, "sit", 1500);
    })
  );

  /* ========================================================================
     Start
     ======================================================================== */

  function loadEnabled() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORE) || "{}") || {};
      if (saved.panda === undefined && localStorage.getItem("ms-panda") === "off") saved.panda = false;
    } catch (e) {
      saved = {};
    }
    return { panda: saved.panda !== false, cat: saved.cat !== false };
  }

  function saveEnabled() {
    root.classList.toggle("has-pets", all().some((p) => p.enabled)); // phones keep a shelf for them
    try {
      localStorage.setItem(STORE, JSON.stringify({ panda: pets.panda.enabled, cat: pets.cat.enabled }));
    } catch (e) {
      /* storage blocked: lasts until you leave */
    }
  }

  pets.panda = makePet("panda");
  pets.cat = makePet("cat");
  const enabled = loadEnabled();
  pets.panda.enabled = enabled.panda;
  pets.cat.enabled = enabled.cat;
  root.classList.toggle("has-pets", enabled.panda || enabled.cat);

  narrow.addEventListener("change", () => all().forEach(sizeUp));

  // They drop in one after the other
  setTimeout(() => drop(pets.panda, term.getBoundingClientRect().right - 110), 1800);
  setTimeout(() => drop(pets.cat, term.getBoundingClientRect().left + 170), 3400);

  let last = performance.now();
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    requestAnimationFrame(loop);
    trackMotion(dt, now);
    all().forEach((pet) => stepPet(pet, dt, now));
  }
  requestAnimationFrame(loop);

  const find = (name) => (name === "panda" || name === "bao" ? pets.panda : name === "cat" || name === "mochi" ? pets.cat : null);

  T.pets = {
    kinds: ["panda", "cat"],
    find: (name) => {
      const pet = find(name);
      return pet && { kind: pet.kind, name: pet.sp.name };
    },
    list: () =>
      all().map((pet) => ({
        kind: pet.kind,
        name: pet.sp.name,
        title: pet.sp.title,
        enabled: pet.enabled,
        mood: mood(pet),
        traits: pet.sp.traits,
      })),
    set(name, on) {
      const pet = find(name);
      if (!pet) return false;
      const was = pet.enabled;
      pet.enabled = on;
      saveEnabled();
      if (on && !was) drop(pet, rand(window.innerWidth * 0.3, window.innerWidth * 0.7));
      return true;
    },
    pat: (name) => {
      const pet = find(name);
      return pet ? pat(pet) : false;
    },
    feed: (name) => {
      const pet = find(name);
      return pet ? feed(pet) : false;
    },
    tilt: { state: tiltState, ask: askTilt, reading: tiltReading },
  };
})();
