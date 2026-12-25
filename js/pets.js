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
 *   Mochi (cat)  fast, light, curious. Leaps anywhere and always lands on
 *                its feet. Chases your cursor and the text caret, grooms,
 *                gets the zoomies, pounces on Bao and rides on its back.
 *
 * Needs toys.js (idle time and the pointer) loaded first.
 */
(() => {
  "use strict";

  const T = window.Toys;
  const term = document.getElementById("term");
  const desktop = document.getElementById("desktop");
  const dock = document.querySelector(".dock");
  if (!T || !term) return;

  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = window.matchMedia("(max-width: 560px)");
  const STORE = "ms-pets";

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const chance = (p) => Math.random() < p;
  const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const scale = () => (narrow.matches ? 2 : 3); // screen pixels per sprite pixel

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
     Sprites
     ======================================================================== */

  // One letter per pixel. Side views face right and are flipped to face
  // left. An outline is drawn round each shape so the dark fur shows on a
  // dark desktop.
  const COLORS = {
    K: "#17171a", // black fur
    W: "#f4f2ec", // white fur
    w: "#cfcbbf", // white fur in shadow
    E: "#ffffff", // eye shine
    P: "#f2a2b6", // pink
    G: "#72c04c", // bamboo
    g: "#3e8a2c", // bamboo joint
    L: "#9ad866", // bamboo leaf
    O: "#f0a347", // ginger fur
    o: "#c46f22", // ginger stripes
    C: "#fbe6c2", // cream fur
    F: "#8fb3c9", // fish
    f: "#5d7f96", // fish tail
  };

  const PANDA_SIDE = [
    "..............KK......",
    ".............KKKWWW...",
    ".............KKWWWWW..",
    "....WWWWWWKKKWWWKKWW..",
    "...WWWWWWWKKKKWWKEKWWK",
    "..WWWWWWWWKKKKWWKKWWWW",
    ".WWWWWWWWWKKKKWWWWWWw.",
    ".WWWWWWWWWKKKKKwWWWw..",
    "..wwwwwwwwKKKKK.......",
    "..KKKKwwwwKKKK........",
    "..KKKKKwwwKKKK........",
  ];
  const PANDA_LEGS = {
    stand: ["..KKKK....KKKK........", "..KKKK....KKKK........", "..KKKK....KKKK........"],
    walkA: ["..KKKK....KKKK........", ".KK..KK..KK..KK.......", ".KK...KK.KK...KK......"],
    walkB: ["..KKKK....KKKK........", "..KKKK....KKKK........", "...KK......KK........."],
    run1: ["..KKKK....KKKK........", ".KKK.......KKKK.......", "KK...........KKK......"],
    run2: ["...KKKK..KKKK.........", "....KKKKKKK...........", ".....KK.KK............"],
  };
  const PANDA_FRONT = [
    "..KK........KK..",
    ".KKKKWWWWWWKKKK.",
    ".KKWWWWWWWWWWKK.",
    ".WWWWWWWWWWWWWW.",
    ".WWKKWWWWWWKKWW.",
    ".WKEKKWWWWKKEKW.",
    ".WKKKWWWWWWKKKW.",
    ".WWWWWwKKwWWWWW.",
    "..wWWWWWWWWWWw..",
    "...KKWWWWWWKK...",
    "..KKKWWWWWWKKK..",
    "..KKwWWWWWWwKK..",
    "...KwwWWWWwwK...",
    "..KKKwwwwwwKKK..",
    "..KKK......KKK..",
  ];

  const CAT_SIDE = [
    ".O.........O....O.",
    "O.........OPO..OPO",
    "o.........OOOOOOOO",
    ".O........OOOooOOO",
    ".o........OOKOOKOO",
    ".OOOoOOOoOCOKOOKOC",
    "..OOoOOOoOCCCPPCCC",
    "..OOOOOOOO.CCCCCC.",
    "..CCCCCCCCC.......",
  ];
  const CAT_LEGS = {
    stand: ["..OO....OO........", "..OO....OO........", "..CC....CC........"],
    walkA: ["..OO....OO........", ".OO.OO.OO.OO......", "CC..CCCC..CC......"],
    walkB: ["..OO....OO........", "..OO....OO........", "...CC....CC......."],
    run1: [".OO......OO.......", "OO.........OO.....", "C............C...."],
    run2: ["...OO..OO.........", "....OOOO..........", "....CCCC.........."],
  };
  const CAT_FRONT = [
    "...O......O.....",
    "..OPO....OPO....",
    "..OOOOOOOOOO....",
    "..OOOoOOoOOO....",
    "..OKEOOOOKEO....",
    "..OKKOOOOKKO....",
    "..CCCCPPCCCC....",
    "...CCCCCCCC...O.",
    "...OOCCCCOO..O..",
    "..OOOCCCCOOO.O..",
    "..OoOCCCCOoOO...",
    "..OOOOOOOOOO....",
    "..CCC.CC.CCC....",
  ];

  const grid = (rows, edit) => {
    const g = rows.map((r) => r.split(""));
    if (edit) edit(g);
    return g;
  };
  const paint = (...cells) => (g) => cells.forEach(([y, x, c]) => (g[y][x] = c));
  const both = (...edits) => (g) => edits.forEach((edit) => edit(g));

  // Frames shown side on (the rest face you)
  const SIDE = new Set(["stand", "standBlink", "walkA", "walkB", "run1", "run2"]);

  const PANDA_FRAMES = (() => {
    const side = (legs, edit) => grid([...PANDA_SIDE, ...PANDA_LEGS[legs]], edit);
    const front = (edit) => grid(PANDA_FRONT, edit);
    const closed = paint([5, 3, "K"], [5, 12, "K"]);
    const lookUp = paint([4, 3, "E"], [4, 12, "E"], [5, 3, "K"], [5, 12, "K"]);
    const blush = paint([7, 2, "P"], [7, 13, "P"]);
    const bamboo = (chew) => (g) => {
      for (let y = 2; y <= 13; y++) g[y][14] = y === 5 || y === 9 ? "g" : "G";
      g[2][15] = "L";
      g[3][15] = "L";
      g[9][14] = "K"; // paw round the stalk
      if (chew) {
        g[8][7] = "K";
        g[8][8] = "K";
      }
    };
    return {
      stand: side("stand"),
      standBlink: side("stand", paint([4, 17, "K"])),
      walkA: side("walkA"),
      walkB: side("walkB"),
      run1: side("run1"),
      run2: side("run2"),
      sit: front(),
      blink: front(closed),
      sleep: front(closed),
      happy: front(both(lookUp, blush)),
      eat1: front(bamboo(false)),
      eat2: front(bamboo(true)),
    };
  })();

  const CAT_FRAMES = (() => {
    const side = (legs, edit) => grid([...CAT_SIDE, ...CAT_LEGS[legs]], edit);
    const front = (edit) => grid(CAT_FRONT, edit);
    // Eyes: a line low down is closed, a line high up is a happy squint
    const closed = paint([4, 3, "O"], [4, 4, "O"], [4, 9, "O"], [4, 10, "O"]);
    const squint = paint(
      [4, 3, "K"], [4, 4, "K"], [4, 9, "K"], [4, 10, "K"],
      [5, 3, "O"], [5, 4, "O"], [5, 9, "O"], [5, 10, "O"],
      [6, 2, "P"], [6, 11, "P"]
    );
    const paw1 = paint([5, 4, "C"], [6, 4, "C"], [7, 4, "C"], [7, 5, "P"]);
    const paw2 = paint([6, 4, "C"], [7, 4, "C"], [8, 4, "C"], [7, 6, "P"]);
    const fish = paint([12, 12, "F"], [12, 13, "F"], [12, 14, "F"], [11, 15, "f"], [12, 15, "f"], [11, 13, "F"]);
    return {
      stand: side("stand"),
      standBlink: side("stand", paint([4, 12, "O"], [4, 15, "O"])),
      walkA: side("walkA"),
      walkB: side("walkB"),
      run1: side("run1"),
      run2: side("run2"),
      sit: front(),
      blink: front(closed),
      sleep: front(closed),
      happy: front(squint),
      groom1: front(both(closed, paw1)),
      groom2: front(both(closed, paw2)),
      eat1: front(both(closed, fish)),
      eat2: front(both(fish, paint([7, 6, "P"]))),
    };
  })();

  /* ========================================================================
     Who they are
     ======================================================================== */

  const SPECIES = {
    panda: {
      name: "Bao",
      title: "panda",
      frames: PANDA_FRAMES,
      walk: 40, // px a second
      run: 105,
      climb: 95,
      jump: 170, // the highest it can jump; any higher and it climbs
      gravity: 2500,
      feet: false, // lands on its feet?
      sleepAfter: 30_000,
      weights: { walk: 30, sit: 18, eat: 20, roll: 8, chase: 12, idle: 12 },
      traits: [
        ["speed", "●●○○○  slow. Waddles, runs only when scared"],
        ["jump", "●○○○○  low. Climbs the side of the window instead"],
        ["weight", "●●●●●  heavy. Tumbles when thrown, lands dizzy"],
        ["energy", "lazy. Naps after 30 seconds of quiet"],
        ["likes", "bamboo, naps, chasing Mochi (and losing)"],
        ["quirks", "does rolls, falls off edges, lets Mochi ride on its back"],
      ],
    },
    cat: {
      name: "Mochi",
      title: "cat",
      frames: CAT_FRAMES,
      walk: 66,
      run: 230,
      jump: 2000,
      gravity: 2000,
      feet: true,
      sleepAfter: 20_000,
      weights: { walk: 20, sit: 12, groom: 16, zoomies: 10, chase: 24, ride: 8, idle: 10 },
      traits: [
        ["speed", "●●●●●  fast. Sprints, gets the zoomies"],
        ["jump", "●●●●●  high. Leaps anywhere, pounces"],
        ["weight", "●○○○○  light. Always lands on its feet"],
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
    const canvas = el("canvas", "pet__img", node);
    const zzz = el("span", "pet__zzz", node);
    zzz.textContent = "z";
    const pet = {
      kind,
      sp,
      node,
      canvas,
      ctx: canvas.getContext("2d"),
      sprites: {},
      cols: 0, // sprite size in pixels, with the outline
      rows: 0,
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
      spin: 0,
      clock: 0,
      squashUntil: 0,
      blinkAt: performance.now() + rand(2000, 5000),
      grab: null,
      shown: "",
      enabled: true,
    };
    drawSprites(pet);
    sizeUp(pet);
    attachDrag(pet);
    return pet;
  }

  function drawSprites(pet) {
    const frames = pet.sp.frames;
    const maxW = Math.max(...Object.values(frames).map((g) => g[0].length));
    const maxH = Math.max(...Object.values(frames).map((g) => g.length));
    pet.cols = maxW + 2;
    pet.rows = maxH + 2;
    const D = 3; // drawn at 3x, shown at 3x or 2x
    pet.canvas.width = pet.cols * D;
    pet.canvas.height = pet.rows * D;
    const outline = css("--dim") || "#777";
    pet.sprites = {};
    for (const [name, g] of Object.entries(frames)) {
      const c = document.createElement("canvas");
      c.width = pet.cols * D;
      c.height = pet.rows * D;
      const ctx = c.getContext("2d");
      const h = g.length;
      const w = g[0].length;
      const ox = Math.floor((maxW - w) / 2) + 1; // bottom middle, inside the outline
      const oy = maxH - h + 1;
      const filled = (x, y) => g[y] && g[y][x] && g[y][x] !== ".";
      for (let y = -1; y <= h; y++) {
        for (let x = -1; x <= w; x++) {
          let color = filled(x, y) ? COLORS[g[y][x]] : null;
          if (!color && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) color = outline;
          if (!color) continue;
          ctx.fillStyle = color;
          ctx.fillRect((x + ox) * D, (y + oy) * D, D, D);
        }
      }
      pet.sprites[name] = c;
    }
    pet.shown = "";
  }

  function sizeUp(pet) {
    pet.w = pet.cols * scale();
    pet.h = pet.rows * scale();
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
    const S = scale();
    const side = SIDE.has(pd.shown);
    const cx = side ? pd.x - 4 * S * pd.dir : pd.x;
    return { id: "back", x1: cx - 4 * S, x2: cx + 4 * S, y: pd.y - (side ? 11 : 14) * S };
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
    pet.on = s.id;
    pet.rel = pet.x - s.x1;
    pet.y = s.y;
    pet.vx = 0;
    pet.vy = 0;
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
    setMode(pet, "idle", rand(400, 1200));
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
      pet.vx = 0;
      setMode(pet, "fall");
      return;
    }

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
          if (pet.kind === "cat" && ts && t.on !== "back") jump(pet, ts, clamp(t.x, ts.x1, ts.x2));
          else if (pet.kind === "panda" || !t.on) giveUp(pet);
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
            const away = list.filter((x) => x.id !== pet.on && x.id !== "back");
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
        if (back) return jump(pet, back, middle(back));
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
        if (Math.abs(pet.x - x) < 300 || chance(0.5)) return jump(pet, home, x);
        return moveTo(pet, clamp(x, s.x1, s.x2), sp.run, "run");
      }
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

  function frameFor(pet, now) {
    const step = Math.floor(pet.clock * 3) % 2;
    switch (pet.mode) {
      case "walk":
      case "toClimb":
      case "climb":
        return step ? "walkA" : "walkB";
      case "run":
      case "flee":
      case "chase":
      case "zoomies":
        return step ? "run1" : "run2";
      case "sit":
      case "dazed":
        return "sit";
      case "eat":
        return Math.floor(now / 320) % 2 ? "eat1" : "eat2";
      case "groom":
        return Math.floor(now / 420) % 2 ? "groom1" : "groom2";
      case "sleep":
        return "sleep";
      case "happy":
        return "happy";
      case "jump":
      case "fall":
      case "held":
        return pet.kind === "cat" ? "run1" : "stand";
      default:
        return "stand";
    }
  }

  function render(pet, now) {
    let name = frameFor(pet, now);
    if ((name === "stand" || name === "sit") && now > pet.blinkAt) {
      if (now > pet.blinkAt + 140) pet.blinkAt = now + rand(2500, 6000);
      else name = name === "sit" ? "blink" : "standBlink";
    }
    if (name !== pet.shown) {
      pet.ctx.clearRect(0, 0, pet.canvas.width, pet.canvas.height);
      pet.ctx.drawImage(pet.sprites[name], 0, 0);
      pet.shown = name;
    }

    const S = scale();
    const step = Math.floor(pet.clock * 3) % 2;
    let tilt = 0;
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
        bob = step ? -S : 0;
        break;
      case "held":
        tilt = Math.sin(now / 140) * 12;
        break;
      case "jump":
      case "fall":
        if (pet.sp.feet) tilt = clamp(pet.vy / 55, -22, 22);
        else if (pet.mode === "fall") {
          tilt = pet.spin;
          center = true;
        }
        break;
      case "roll":
        tilt = pet.spin;
        center = true;
        break;
      case "climb":
        tilt = -90;
        center = true;
        break;
      case "happy":
        bob = -Math.abs(Math.sin(now / 110)) * 2 * S;
        break;
      case "startled":
        bob = -Math.abs(Math.sin(now / 70)) * 3 * S;
        break;
      case "crouch":
        sx = 1.12;
        sy = 0.78;
        break;
      case "sleep":
        sy = 1 + Math.sin(now / 650) * 0.035; // breathing
        break;
      case "dazed":
        tilt = Math.sin(now / 160) * 7;
        break;
    }
    if (now < pet.squashUntil) {
      sx *= 1.14;
      sy *= 0.8;
    }

    const x = Math.round(pet.x - pet.w / 2);
    const y = pet.mode === "climb" ? Math.round(pet.y - pet.w / 2 - pet.h / 2) : Math.round(pet.y - pet.h + S + bob);
    pet.node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    pet.canvas.style.transformOrigin = center ? "50% 50%" : "50% 100%";
    pet.canvas.style.transform = `rotate(${tilt * pet.dir}deg) scaleX(${pet.dir}) scale(${sx}, ${sy})`;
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
  new MutationObserver(() => all().forEach(drawSprites)).observe(root, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  // They drop in one after the other
  setTimeout(() => drop(pets.panda, term.getBoundingClientRect().right - 110), 1800);
  setTimeout(() => drop(pets.cat, term.getBoundingClientRect().left + 170), 3400);

  let last = performance.now();
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    requestAnimationFrame(loop);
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
  };
})();
