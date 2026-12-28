/*
 * Desk: the whole site is an old 90s-style desktop.
 *
 * The files are the [data-path] elements inside #fs in index.html; edit
 * them there. Folders are made from the paths. Opening a file picks the
 * program from its name:
 *
 *   folders       a folder window, with the files inside as icons
 *   .txt / .md    Notepad
 *   .jpg / .png   the picture viewer
 *
 * Settings, help and shut down are windows of their own (see "Apps").

 * Every window can be moved, resized, minimized to the taskbar, maximized
 * and closed. The address bar follows the window in front, so links like
 * /#/about or /#/projects/report-studio open that window and can be shared.
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const layer = $("windows");
  const tasks = $("tasks");
  const screen = $("screen");
  const narrow = window.matchMedia("(max-width: 560px)");
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const DESK_KEY = "ms-desk-color";
  const CRT_KEY = "ms-crt";
  const DRIVE = "C:\\My Documents";

  // Desktop colours for Display Properties
  const COLORS = [
    ["Teal", "#008080"],
    ["Navy", "#000080"],
    ["Plum", "#5a2a6e"],
    ["Maroon", "#6b1a1a"],
    ["Olive", "#5c6b1e"],
    ["Forest", "#1f5a3a"],
    ["Slate", "#3a4a5c"],
    ["Black", "#101010"],
  ];

  /* --- Little helpers ------------------------------------------------------ */

  function make(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function icon(name, cls = "") {
    const i = make("span", `ico ico--${name} ${cls}`.trim());
    i.setAttribute("aria-hidden", "true");
    return i;
  }

  function btn(label, onClick, cls = "btn") {
    const b = make("button", cls, label);
    b.type = "button";
    if (onClick) b.addEventListener("click", onClick);
    return b;
  }

  // Double-click opens, like the real thing; on a touch screen one tap
  // does, and so does Enter or Space from the keyboard
  function onOpen(el, open) {
    el.addEventListener("click", (event) => {
      if (event.detail === 0 || !finePointer) open();
    });
    el.addEventListener("dblclick", open);
  }

  /* --- Files ----------------------------------------------------------------- */

  const makeDir = (name, parent) => ({ type: "dir", name, parent, children: new Map() });
  const home = makeDir("", null);

  document.querySelectorAll("#fs [data-path]").forEach((el) => {
    const parts = el.dataset.path.split("/");
    let dir = home;
    parts.slice(0, -1).forEach((part) => {
      if (!dir.children.has(part)) dir.children.set(part, makeDir(part, dir));
      dir = dir.children.get(part);
    });
    const name = parts[parts.length - 1];
    dir.children.set(name, { type: "file", name, parent: dir, el });
  });

  function find(parts) {
    let node = home;
    for (const part of parts) {
      if (!node || node.type !== "dir") return null;
      node = node.children.get(part);
    }
    return node || null;
  }

  function partsOf(node) {
    const parts = [];
    for (let n = node; n && n !== home; n = n.parent) parts.unshift(n.name);
    return parts;
  }

  const isPicture = (node) => /\.(jpe?g|png|gif|webp)$/i.test(node.name);
  const visible = (dir) => [...dir.children.values()].filter((n) => !n.name.startsWith("."));
  const readme = (dir) => dir && dir.type === "dir" && dir.children.get("README.md");

  function iconName(node) {
    if (node.type === "dir") return "folder";
    if (isPicture(node)) return "picture";
    if (node.name === "contact.txt") return "mail";
    return "doc";
  }

  // What a file is, for the status bar and the side of a folder
  function describe(node) {
    if (node.type === "dir") {
      const r = readme(node);
      if (r) return [r.el.dataset.desc, [r.el.dataset.year, r.el.dataset.status].filter(Boolean).join(" · ")].filter(Boolean);
      const n = visible(node).length;
      return [`File folder, ${n} item${n === 1 ? "" : "s"}`];
    }
    if (isPicture(node)) {
      const cap = node.el.querySelector("figcaption");
      return [cap ? cap.textContent : "Picture", "JPEG image"];
    }
    return [node.name.endsWith(".md") ? "Markdown document" : "Text document"];
  }

  /* --- Routes: the address follows the window in front ---------------------- */

  const SHORT = { "about.txt": "about", "contact.txt": "contact" };

  function routeOf(parts) {
    if (parts.length === 1 && SHORT[parts[0]]) return `/${SHORT[parts[0]]}`;
    return `/${parts.join("/")}`;
  }

  function partsOfRoute(hash) {
    const route = decodeURIComponent(hash.replace(/^#/, "")).replace(/\/+$/, "");
    if (!route.startsWith("/") || route === "/") return null;
    const parts = route.slice(1).split("/");
    if (parts.length === 1) {
      const long = Object.keys(SHORT).find((k) => SHORT[k] === parts[0]);
      if (long) return [long];
    }
    return parts;
  }

  function setRoute(route) {
    const next = route ? `#${route}` : location.pathname + location.search;
    if ((location.hash || "") === (route ? `#${route}` : "")) return;
    history.replaceState(null, "", next);
  }

  /* --- Windows ------------------------------------------------------------- */

  const wins = new Map(); // key -> window
  let order = []; // back to front
  let cascade = 0;

  // The room for windows: the screen, above the taskbar
  const deskWidth = () => layer.clientWidth;
  const deskHeight = () => layer.clientHeight;

  function setGeo(w, g) {
    w.geo = g;
    w.el.style.setProperty("--x", `${Math.round(g.x)}px`);
    w.el.style.setProperty("--y", `${Math.round(g.y)}px`);
    w.el.style.setProperty("--w", `${Math.round(g.w)}px`);
    w.el.style.setProperty("--h", g.h ? `${Math.round(g.h)}px` : "auto");
  }

  // Some of a window can hang off the sides, but its title bar stays reachable
  function clampGeo(g) {
    const vw = deskWidth();
    const vh = deskHeight();
    const w = Math.min(g.w, vw);
    const h = g.h ? Math.min(g.h, vh) : g.h;
    return {
      w,
      h,
      x: Math.min(Math.max(g.x, 90 - w), vw - 90),
      y: Math.min(Math.max(g.y, 0), vh - 30),
    };
  }

  // A new window opens near the middle, each a step down and right of the last
  function place(w, width, height) {
    const vw = deskWidth();
    const vh = deskHeight();
    const gw = Math.min(width, vw - 24);
    const gh = height ? Math.min(height, vh - 24) : 0;
    const realH = gh || w.el.offsetHeight || 200;
    const step = cascade * 26 - 52;
    cascade = (cascade + 1) % 5;
    setGeo(
      w,
      clampGeo({
        w: gw,
        h: gh,
        x: Math.max(8, (vw - gw) / 2 + step),
        y: Math.max(8, Math.min((vh - realH) / 2 + step, vh - realH - 8)),
      })
    );
  }

  function createWindow(key, opts) {
    const el = make("section", `win ${opts.cls || ""}`.trim());
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", opts.title);
    el.tabIndex = -1;

    const bar = make("header", "titlebar");
    const title = make("span", "titlebar__title", opts.title);
    const btns = make("span", "titlebar__btns");
    bar.append(icon(opts.icon, "titlebar__icon"), title, btns);

    const w = { key, el, title, opts, min: false, max: false, geo: null };

    const wbtn = (kind, label, fn) => {
      const b = make("button", `wbtn wbtn--${kind}`);
      b.type = "button";
      b.setAttribute("aria-label", label);
      b.append(make("span"));
      b.firstChild.setAttribute("aria-hidden", "true");
      b.addEventListener("click", fn);
      btns.append(b);
      return b;
    };
    if (!opts.dialog) {
      wbtn("min", "Minimize", () => minimize(w));
      w.maxBtn = wbtn("max", "Maximize", () => setMax(w, !w.max));
    }
    wbtn("close", "Close", () => close(w));

    w.body = make("div", "win__body");
    el.append(bar, w.body);
    if (opts.status) {
      w.status = make("footer", "win__status");
      el.append(w.status);
    }
    if (!opts.dialog) el.append(make("span", "win__grip"));

    // Its button on the taskbar
    w.task = make("button", "task");
    w.task.type = "button";
    w.taskLabel = make("span", "task__label", opts.title);
    w.task.append(icon(opts.icon, "task__icon"), w.taskLabel);
    w.task.addEventListener("click", () => (active === w && !w.min ? minimize(w) : focus(w)));
    tasks.append(w.task);

    el.addEventListener("pointerdown", () => focus(w), true);
    bar.addEventListener("dblclick", (e) => {
      if (!e.target.closest("button") && !opts.dialog) setMax(w, !w.max);
    });
    dragFrom(w, bar);
    if (!opts.dialog) resizeFrom(w, el.querySelector(".win__grip"));

    // Esc closes a dialog, like Cancel
    if (opts.dialog) {
      el.addEventListener("keydown", (e) => {
        if (e.key === "Escape") close(w);
      });
    }

    layer.append(el);
    wins.set(key, w);
    order.push(w);
    if (opts.fill) opts.fill(w);
    place(w, opts.width, opts.height);
    focus(w);
    if (!opts.noFocusMove) el.focus({ preventScroll: true });
    return w;
  }

  function setTitle(w, text) {
    w.title.textContent = text;
    w.taskLabel.textContent = text;
    w.el.setAttribute("aria-label", text);
  }

  // Swaps a window's key when it shows something else (a folder window
  // moving into a subfolder)
  function rekey(w, key) {
    wins.delete(w.key);
    w.key = key;
    wins.set(key, w);
  }

  let active = null;

  function focus(w) {
    if (w.min) {
      w.min = false;
      w.el.classList.remove("is-min");
      w.el.inert = false;
    }
    order = order.filter((x) => x !== w).concat(w);
    order.forEach((x, i) => (x.el.style.zIndex = String(i + 1)));
    active = w;
    syncActive();
  }

  // The front window that's showing, if any, takes the title bar colour,
  // the pressed taskbar button and the address
  function syncActive() {
    if (active && (active.min || !wins.has(active.key))) active = null;
    if (!active) active = [...order].reverse().find((x) => !x.min) || null;
    order.forEach((x) => {
      x.el.classList.toggle("is-active", x === active);
      x.task.setAttribute("aria-pressed", String(x === active));
    });
    setRoute(active && active.route);
  }

  function minimize(w) {
    const r = w.el.getBoundingClientRect();
    const t = w.task.getBoundingClientRect();
    w.el.style.setProperty("--to-x", `${t.left + t.width / 2 - (r.left + r.width / 2)}px`);
    w.el.style.setProperty("--to-y", `${t.top + t.height / 2 - (r.top + r.height / 2)}px`);
    w.min = true;
    w.el.classList.add("is-min");
    w.el.inert = true;
    if (active === w) active = null;
    syncActive();
  }

  function setMax(w, on) {
    w.max = on;
    w.el.classList.toggle("is-max", on);
    if (w.maxBtn) {
      w.maxBtn.setAttribute("aria-label", on ? "Restore" : "Maximize");
      w.maxBtn.classList.toggle("is-on", on);
    }
  }

  function close(w) {
    if (!wins.has(w.key)) return;
    if (w.opts.onClose) w.opts.onClose(w);
    wins.delete(w.key);
    order = order.filter((x) => x !== w);
    w.el.remove();
    w.task.remove();
    if (active === w) active = null;
    syncActive();
    if (active) active.el.focus({ preventScroll: true });
  }

  function closeAll() {
    [...wins.values()].forEach(close);
  }

  // Follows the pointer from pointerdown to pointerup
  function track(event, el, onMove, onEnd) {
    event.preventDefault();
    el.setPointerCapture(event.pointerId);
    root.classList.add("is-dragging");
    const move = (e) => onMove(e.clientX - event.clientX, e.clientY - event.clientY);
    const end = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      root.classList.remove("is-dragging");
      if (onEnd) onEnd();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  function dragFrom(w, bar) {
    bar.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || narrow.matches || w.max || event.target.closest("button")) return;
      const start = { ...w.geo, w: w.el.offsetWidth };
      track(event, bar, (dx, dy) => {
        if (Math.hypot(dx, dy) < 3) return; // a click, not a drag
        setGeo(w, clampGeo({ ...start, x: start.x + dx, y: start.y + dy }));
      });
    });
  }

  function resizeFrom(w, grip) {
    grip.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || narrow.matches || w.max) return;
      const { x, y } = w.geo;
      const start = { w: w.el.offsetWidth, h: w.el.offsetHeight };
      track(event, grip, (dx, dy) => {
        const width = Math.min(Math.max(start.w + dx, 260), deskWidth() - x);
        const height = Math.min(Math.max(start.h + dy, 170), deskHeight() - y);
        setGeo(w, { x, y, w: width, h: height });
      });
    });
  }

  window.addEventListener("resize", () => wins.forEach((w) => w.geo && setGeo(w, clampGeo(w.geo))));

  /* --- Apps ------------------------------------------------------------------ */

  function open(node) {
    if (!node) return null;
    if (node.type === "dir") return openFolder(partsOf(node));
    if (isPicture(node)) return openPicture(node);
    return openNotepad(node);
  }

  function openParts(parts) {
    const node = find(parts);
    if (!node) return false;
    open(node);
    return true;
  }

  /* Folder: the files inside as icons, with Back and Up, and a side panel
     that says what the folder (or the picked file) is */
  function openFolder(parts) {
    const key = `path:${parts.join("/")}`;
    if (wins.has(key)) return focus(wins.get(key));

    let here = parts;
    const back = [];
    const tools = make("div", "toolbar");
    const backBtn = btn("", () => back.length && show(back.pop(), false), "tbtn");
    backBtn.append(make("span", "tbtn__arrow", "←"), document.createTextNode(" Back"));
    const upBtn = btn("", () => here.length && show(here.slice(0, -1), true), "tbtn");
    upBtn.append(make("span", "tbtn__arrow", "↑"), document.createTextNode(" Up"));
    const address = make("div", "address");
    const addressText = make("span", "address__text");
    address.append(icon("folder"), addressText);
    const addressWrap = make("label", "address-bar");
    addressWrap.append(make("span", "address-bar__label", "Address"), address);
    tools.append(backBtn, upBtn, addressWrap);

    const pane = make("div", "folder");
    const side = make("aside", "folder__side");
    const sideIcon = icon("folder", "folder__icon");
    const sideName = make("h2", "folder__name");
    const sideInfo = make("div", "folder__info");
    side.append(sideIcon, sideName, sideInfo);
    const list = make("ul", "files");
    list.setAttribute("aria-label", "Files");
    pane.append(side, list);

    const w = createWindow(key, {
      title: parts[parts.length - 1] || "My Documents",
      icon: "folder",
      width: 640,
      height: 420,
      status: true,
      cls: "win--folder",
      fill: (win) => win.body.append(tools, pane),
    });

    function info(lines) {
      sideInfo.replaceChildren(...lines.map((line, i) => make("p", i ? "folder__meta" : null, line)));
    }

    function show(next, remember) {
      const dir = find(next);
      if (!dir || dir.type !== "dir") return;
      const nextKey = `path:${next.join("/")}`;
      if (wins.has(nextKey) && wins.get(nextKey) !== w) return focus(wins.get(nextKey));
      if (remember) back.push(here);
      here = next;
      rekey(w, nextKey);
      const name = here[here.length - 1] || "My Documents";
      setTitle(w, name);
      addressText.textContent = [DRIVE, ...here].join("\\");
      backBtn.disabled = !back.length;
      upBtn.disabled = !here.length;
      sideName.textContent = name;
      const intro = here.length === 1 && here[0] === "projects" ? ["Things I've built. Open a folder to see what's inside."] : describe(dir);
      info(intro);

      const items = visible(dir).sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1));
      list.replaceChildren(
        ...items.map((node) => {
          const li = make("li");
          const b = make("button", "file");
          b.type = "button";
          let art;
          if (isPicture(node)) {
            art = make("span", "file__thumb");
            const img = node.el.querySelector("img").cloneNode();
            img.alt = "";
            img.removeAttribute("width");
            img.removeAttribute("height");
            art.append(img);
          } else art = icon(iconName(node), "file__icon");
          b.append(art, make("span", "file__label", node.name));
          b.addEventListener("focus", () => {
            info(describe(node));
            w.status.textContent = describe(node).join(" · ");
          });
          onOpen(b, () => (node.type === "dir" ? show(partsOf(node), true) : open(node)));
          li.append(b);
          return li;
        })
      );
      w.status.textContent = `${items.length} object${items.length === 1 ? "" : "s"}`;
      w.route = routeOf(here);
      if (active === w) setRoute(w.route);
    }

    // Clicking the empty part of the folder drops the selection
    list.addEventListener("click", (e) => {
      if (e.target === list) {
        list.focus();
        show(here, false);
      }
    });
    list.tabIndex = -1;

    show(parts, false);
    return w;
  }

  /* Notepad: text files and READMEs */
  function openNotepad(node) {
    const parts = partsOf(node);
    const key = `path:${parts.join("/")}`;
    if (wins.has(key)) return focus(wins.get(key));
    const md = node.name.endsWith(".md");
    const w = createWindow(key, {
      title: `${node.name} - Notepad`,
      icon: "doc",
      width: 660,
      height: 480,
      cls: "win--notepad",
      fill: (win) => {
        const paper = make("div", "paper");
        paper.tabIndex = 0;
        const doc = make("article", `doc${md ? " md" : ""}`);
        doc.append(...[...node.el.children].map((c) => c.cloneNode(true)));
        doc.querySelectorAll('a[href^="http"]').forEach((a) => {
          a.target = "_blank";
          a.rel = "noopener";
        });
        // A project's README points to its pictures
        const folders = visible(node.parent).filter((n) => n.type === "dir");
        if (md && folders.length) {
          const more = make("p", "doc__more");
          more.append(make("span", null, "Pictures: "));
          folders.forEach((dir) => more.append(btn(`${dir.name}/`, () => open(dir), "link")));
          doc.append(more);
        }
        paper.append(doc);
        win.body.append(paper);
      },
    });
    w.route = routeOf(parts);
    syncActive();
    return w;
  }

  /* Picture viewer: one window, with the other pictures of the folder a
     click (or an arrow key) away */
  function openPicture(node) {
    const key = "viewer";
    const existing = wins.get(key);
    if (existing) {
      existing.showPicture(node);
      return focus(existing);
    }
    const tools = make("div", "toolbar");
    const prev = btn("", null, "tbtn");
    prev.append(make("span", "tbtn__arrow", "◄"), document.createTextNode(" Previous"));
    const next = btn("", null, "tbtn");
    next.append(document.createTextNode("Next "), make("span", "tbtn__arrow", "►"));
    const count = make("span", "toolbar__note");
    tools.append(prev, next, count);
    const stage = make("div", "viewer");
    const img = make("img");
    stage.append(img);

    let current = node;
    const w = createWindow(key, {
      title: "Picture Viewer",
      icon: "picture",
      width: 760,
      height: 560,
      status: true,
      cls: "win--viewer",
      fill: (win) => win.body.append(tools, stage),
    });

    const siblings = () => visible(current.parent).filter(isPicture);
    function showPicture(n) {
      current = n;
      const src = n.el.querySelector("img");
      img.src = src.currentSrc || src.src;
      img.alt = src.alt;
      const all = siblings();
      const i = all.indexOf(n);
      count.textContent = `${i + 1} of ${all.length}`;
      prev.disabled = next.disabled = all.length < 2;
      setTitle(w, `${n.name} - Picture Viewer`);
      w.status.textContent = describe(n)[0];
      w.route = routeOf(partsOf(n));
      if (active === w) setRoute(w.route);
    }
    const step = (by) => {
      const all = siblings();
      showPicture(all[(all.indexOf(current) + by + all.length) % all.length]);
    };
    prev.addEventListener("click", () => step(-1));
    next.addEventListener("click", () => step(1));
    w.el.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    });
    w.showPicture = showPicture;
    showPicture(node);
    return w;
  }

  /* Welcome: the first thing you see, with the way in */
  function openWelcome() {
    if (wins.has("welcome")) return focus(wins.get("welcome"));
    const motd = find([".motd"]);
    return createWindow("welcome", {
      title: "Welcome",
      icon: "pc",
      width: 600,
      dialog: true,
      cls: "win--welcome",
      fill: (w) => {
        const main = make("div", "welcome");
        const text = make("div", "welcome__text");
        text.append(...[...motd.el.children].map((c) => c.cloneNode(true)));
        const side = make("div", "welcome__buttons");
        side.append(
          btn("About me", () => openParts(["about.txt"])),
          btn("My projects", () => openParts(["projects"])),
          btn("Contact", () => openParts(["contact.txt"])),
          make("hr"),
          btn("Close", () => close(w))
        );
        main.append(text, side);
        const tip = make("p", "welcome__tip");
        tip.append(icon("help"), make("span", null, "Did you know? Double-click the icons on the desktop to open them (one tap on a phone), drag them anywhere, and right-click the desktop to change the background."));
        w.body.append(main, tip);
      },
    });
  }

  /* --- Wallpaper: a pattern, or a picture of your own --------------------- */

  const WALL_KEY = "ms-wallpaper"; // which one
  const WALL_IMG_KEY = "ms-wallpaper-img"; // your picture, as a data URL
  const WALL_MODE_KEY = "ms-wallpaper-mode"; // center, tile or stretch

  const tile = (w, h, body) => ({
    w,
    h,
    url: `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>${body}</svg>`)}")`,
  });

  // A sky of stars: three layers of different sizes over each other, so
  // the pattern never seems to repeat
  const starField = (size, count, seed) => {
    let n = seed;
    const rand = () => ((n = (n * 16807) % 2147483647) / 2147483647);
    let out = "";
    for (let i = 0; i < count; i++) {
      const r = 0.5 + rand() * rand() * 1.6;
      out += `<circle cx='${(rand() * size).toFixed(1)}' cy='${(rand() * size).toFixed(1)}' r='${r.toFixed(2)}' fill='rgba(255,255,255,${(0.3 + r / 3).toFixed(2)})'/>`;
    }
    return tile(size, size, out);
  };

  // Patterns are drawn in see-through white and black, so the desktop
  // colour shows through them
  const WALLPAPERS = [
    ["none", "(None)"],
    ["bricks", "Bricks", tile(48, 24, "<path d='M0 .5H48M0 12.5H48M12.5 1V12M36.5 13V24' fill='none' stroke='rgba(0,0,0,.3)'/><path d='M0 1.5H48M0 13.5H48' stroke='rgba(255,255,255,.12)'/>")],
    ["tiles", "Tiles", tile(32, 32, "<rect width='16' height='16' fill='rgba(255,255,255,.09)'/><rect x='16' y='16' width='16' height='16' fill='rgba(255,255,255,.09)'/>")],
    ["waves", "Waves", tile(48, 18, "<path d='M0 9C8 3 16 3 24 9S40 15 48 9' fill='none' stroke='rgba(255,255,255,.18)' stroke-width='2'/>")],
    ["stars", "Stars", [starField(331, 22, 7), starField(213, 9, 41), starField(157, 5, 99)]],
    ["circuit", "Circuit", tile(56, 56, "<path d='M0 14H20V36H56M28 0V8H44V28M8 56V44H24' fill='none' stroke='rgba(255,255,255,.14)' stroke-width='2'/><g fill='rgba(255,255,255,.24)'><circle cx='20' cy='14' r='3'/><circle cx='44' cy='28' r='3'/><circle cx='24' cy='44' r='3'/></g>")],
    ["diamonds", "Diamonds", tile(32, 32, "<path d='M16 2L30 16L16 30L2 16Z' fill='none' stroke='rgba(255,255,255,.14)' stroke-width='1.5'/>")],
    ["dots", "Polka dots", tile(24, 24, "<circle cx='6' cy='6' r='2.5' fill='rgba(255,255,255,.15)'/><circle cx='18' cy='18' r='2.5' fill='rgba(255,255,255,.15)'/>")],
  ];

  function loadWall() {
    try {
      return {
        id: localStorage.getItem(WALL_KEY) || "none",
        img: localStorage.getItem(WALL_IMG_KEY) || "",
        mode: localStorage.getItem(WALL_MODE_KEY) || "stretch",
      };
    } catch (e) {
      return { id: "none", img: "", mode: "stretch" };
    }
  }

  // Paints a wallpaper onto the screen, or (scaled down) onto the preview
  function paintWall(el, wall, scale = 1) {
    const s = el.style;
    const pattern = WALLPAPERS.find((p) => p[0] === wall.id && p[2]);
    if (wall.id === "custom" && wall.img) {
      s.backgroundImage = `url("${wall.img}")`;
      s.backgroundRepeat = wall.mode === "tile" ? "repeat" : "no-repeat";
      s.backgroundPosition = wall.mode === "tile" ? "0 0" : "center";
      // (the preview has no real pixels to match, so a centred picture just shows smaller)
      s.backgroundSize = wall.mode === "stretch" ? "cover" : scale === 1 ? "auto" : "40%";
    } else if (pattern) {
      const tiles = [].concat(pattern[2]);
      s.backgroundImage = tiles.map((t) => t.url).join(", ");
      s.backgroundRepeat = "repeat";
      s.backgroundPosition = "0 0";
      s.backgroundSize = tiles.map((t) => `${t.w * scale}px ${t.h * scale}px`).join(", ");
    } else {
      s.backgroundImage = "none";
    }
  }

  let wall = loadWall();
  paintWall(screen, wall);

  // Your own picture: made smaller and saved as a JPEG, so it fits in the
  // browser's storage
  function readPicture(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const k = Math.min(1, 1920 / img.width, 1200 / img.height);
          const canvas = make("canvas");
          canvas.width = Math.round(img.width * k);
          canvas.height = Math.round(img.height * k);
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* Display Properties: wallpaper, desktop colour and the CRT look */
  function openDisplay(tab = "background") {
    if (wins.has("display")) return focus(wins.get("display"));
    const saved = { color: root.style.getPropertyValue("--desk") || COLORS[0][1], crt: root.classList.contains("crt"), wall: { ...wall } };
    const pick = { ...saved, wall: { ...saved.wall } };
    const Saver = window.Saver;
    pick.saver = Saver ? Saver.settings : null;
    let stopPreview = () => {};

    function apply(p) {
      root.style.setProperty("--desk", p.color);
      root.classList.toggle("crt", p.crt);
      paintWall(screen, p.wall);
    }

    // Returns false if your picture was too big to keep for next time
    function save(p) {
      apply(p);
      Object.assign(saved, p, { wall: { ...p.wall } });
      wall = { ...p.wall };
      if (Saver && p.saver) Saver.save(p.saver);
      try {
        localStorage.setItem(DESK_KEY, p.color);
        localStorage.setItem(CRT_KEY, p.crt ? "on" : "off");
        localStorage.setItem(WALL_KEY, p.wall.id);
        localStorage.setItem(WALL_MODE_KEY, p.wall.mode);
        if (p.wall.img) localStorage.setItem(WALL_IMG_KEY, p.wall.img);
        else localStorage.removeItem(WALL_IMG_KEY);
      } catch (e) {
        return false; // storage full or blocked: it lasts until you leave
      }
      return true;
    }

    return createWindow("display", {
      title: "Display Properties",
      icon: "paint",
      width: 440,
      dialog: true,
      cls: "win--display",
      onClose: () => {
        apply(saved); // closing without OK or Apply undoes
        stopPreview();
      },
      fill: (w) => {
        /* Tabs along the top */
        const tabs = make("div", "tabs");
        tabs.setAttribute("role", "tablist");
        const panels = {};
        const tabButtons = {};
        const showTab = (name) => {
          Object.keys(panels).forEach((k) => {
            panels[k].hidden = k !== name;
            tabButtons[k].setAttribute("aria-selected", String(k === name));
            tabButtons[k].tabIndex = k === name ? 0 : -1;
          });
          // The little screensaver only runs while its tab is showing
          if (name === "saver") startPreview();
          else stopPreview();
        };
        [
          ["background", "Background"],
          ["saver", "Screen Saver"],
          ["effects", "Effects"],
        ].filter(([name]) => name !== "saver" || Saver).forEach(([name, label]) => {
          const t = btn(label, () => showTab(name), "tab");
          t.setAttribute("role", "tab");
          tabButtons[name] = t;
          panels[name] = make("div", "tab-panel");
          panels[name].setAttribute("role", "tabpanel");
          tabs.append(t);
        });

        /* Background: preview, wallpaper, colour */
        const preview = make("div", "preview");
        const previewScreen = make("div", "preview__screen");
        previewScreen.append(make("span", "preview__win"));
        preview.append(previewScreen, make("span", "preview__stand"));
        preview.setAttribute("aria-hidden", "true");
        const repaint = () => {
          previewScreen.style.backgroundColor = pick.color;
          paintWall(previewScreen, pick.wall, 0.4); // patterns smaller, but still visible
        };

        const wallGroup = make("fieldset", "group wall");
        wallGroup.append(make("legend", null, "Wallpaper"));
        const list = make("select", "listbox");
        list.size = 7;
        list.setAttribute("aria-label", "Wallpaper");
        const fillList = () => {
          list.replaceChildren(
            ...WALLPAPERS.map(([id, name]) => new Option(name, id)),
            ...(pick.wall.img ? [new Option("Your picture", "custom")] : [])
          );
          list.value = pick.wall.id === "custom" && !pick.wall.img ? "none" : pick.wall.id;
        };
        fillList();

        const fileInput = make("input");
        fileInput.type = "file";
        fileInput.accept = "image/*";
        fileInput.hidden = true;
        const note = make("p", "wall__note");
        const browse = btn("Browse...", () => fileInput.click());
        const modeLabel = make("label", "wall__mode");
        const mode = make("select", "dropdown");
        [
          ["stretch", "Stretch"],
          ["center", "Center"],
          ["tile", "Tile"],
        ].forEach(([v, t]) => mode.append(new Option(t, v)));
        mode.value = pick.wall.mode;
        modeLabel.append(make("span", null, "Display:"), mode);
        const syncMode = () => (mode.disabled = pick.wall.id !== "custom");
        syncMode();

        list.addEventListener("change", () => {
          pick.wall.id = list.value;
          syncMode();
          repaint();
        });
        mode.addEventListener("change", () => {
          pick.wall.mode = mode.value;
          repaint();
        });
        fileInput.addEventListener("change", () => {
          const file = fileInput.files && fileInput.files[0];
          if (!file) return;
          note.textContent = "Loading your picture...";
          readPicture(file).then(
            (img) => {
              pick.wall = { id: "custom", img, mode: pick.wall.mode };
              fillList();
              syncMode();
              repaint();
              note.textContent = "";
            },
            () => (note.textContent = "That file isn't a picture this browser can read.")
          );
          fileInput.value = "";
        });
        const wallSide = make("div", "wall__side");
        wallSide.append(browse, modeLabel);
        const wallRow = make("div", "wall__row");
        wallRow.append(list, wallSide);
        wallGroup.append(wallRow, note, fileInput);

        const colors = make("fieldset", "group");
        colors.append(make("legend", null, "Colour"));
        const swatches = make("div", "swatches");
        COLORS.forEach(([name, value]) => {
          const label = make("label", "swatch");
          const radio = make("input");
          radio.type = "radio";
          radio.name = "desk-color";
          radio.value = value;
          radio.checked = value.toLowerCase() === pick.color.toLowerCase();
          radio.addEventListener("change", () => {
            pick.color = value;
            repaint();
          });
          const chip = make("span", "swatch__chip");
          chip.style.background = value;
          label.append(radio, chip, make("span", null, name));
          swatches.append(label);
        });
        colors.append(swatches);
        panels.background.append(preview, wallGroup, colors);

        /* Screen Saver: which one, how long to wait, and a preview */
        const saverScreen = make("div", "preview__screen");
        const startPreview = () => {
          stopPreview();
          if (!Saver || panels.saver.hidden) return;
          const c = make("canvas", "preview__saver");
          saverScreen.replaceChildren(c);
          requestAnimationFrame(() => {
            if (!c.isConnected) return;
            const halt = Saver.preview(c, pick.saver);
            stopPreview = () => {
              halt();
              stopPreview = () => {};
            };
          });
        };
        if (Saver) {
          const sPreview = make("div", "preview");
          sPreview.append(saverScreen, make("span", "preview__stand"));
          sPreview.setAttribute("aria-hidden", "true");

          const group = make("fieldset", "group");
          group.append(make("legend", null, "Screen saver"));
          const opts = make("div", "saver-opts");

          const which = make("select", "dropdown");
          which.setAttribute("aria-label", "Screen saver");
          Saver.effects.forEach(([id, name]) => which.append(new Option(name, id)));
          which.value = pick.saver.id;
          const try_ = btn("Preview", () => Saver.start(pick.saver));

          const wait = make("select", "dropdown");
          wait.setAttribute("aria-label", "Wait");
          [1, 2, 5, 10, 15].forEach((m) => wait.append(new Option(`${m} minute${m === 1 ? "" : "s"}`, String(m))));
          wait.append(new Option("Never", "0"));
          wait.value = String(pick.saver.wait);

          const textLabel = make("span", null, "Text:");
          const text = make("input", "text-field saver-opts__wide");
          text.type = "text";
          text.maxLength = 80;
          text.value = pick.saver.text;
          text.setAttribute("aria-label", "Marquee text");
          const syncText = () => (textLabel.hidden = text.hidden = which.value !== "marquee");
          syncText();

          which.addEventListener("change", () => {
            pick.saver.id = which.value;
            syncText();
            startPreview();
          });
          wait.addEventListener("change", () => (pick.saver.wait = Number(wait.value)));
          text.addEventListener("change", () => {
            pick.saver.text = text.value;
            startPreview();
          });

          opts.append(make("span", null, "Show:"), which, try_, make("span", null, "Wait:"), wait, make("span"), textLabel, text);
          group.append(opts);
          panels.saver.append(sPreview, group);
        }

        /* Effects: the old monitor look */
        const effects = make("fieldset", "group");
        effects.append(make("legend", null, "Visual effects"));
        const crtLabel = make("label", "check");
        const crt = make("input");
        crt.type = "checkbox";
        crt.checked = pick.crt;
        crt.addEventListener("change", () => (pick.crt = crt.checked));
        crtLabel.append(crt, make("span", null, "Old monitor: scanlines and darker corners"));
        effects.append(crtLabel);
        panels.effects.append(effects);

        const row = make("div", "dialog__buttons");
        const keep = () => {
          if (save(pick)) return true;
          note.textContent = "Your picture is too big to remember for next time; it stays until you leave.";
          showTab("background");
          return false;
        };
        row.append(
          btn("OK", () => keep() && close(w), "btn btn--default"),
          btn("Cancel", () => close(w)),
          btn("Apply", keep)
        );
        w.body.append(tabs, ...Object.values(panels), row);
        showTab(tab);
        requestAnimationFrame(repaint);
      },
    });
  }

  /* Web Browser: links clicked inside the windows open here. Some sites
     (GitHub, LinkedIn, npm...) refuse to be shown inside another page;
     for those it says so and offers a real tab instead. */
  const NO_FRAMES = ["github.com", "linkedin.com", "npmjs.com", "google.com", "youtube.com", "x.com", "twitter.com", "facebook.com", "instagram.com"];

  const hostOf = (url) => new URL(url).hostname.replace(/^www\./, "");
  const refusesFrames = (url) => NO_FRAMES.some((d) => hostOf(url) === d || hostOf(url).endsWith(`.${d}`));

  // Something typed in the address bar, as a web address (or null)
  function webAddress(text) {
    let t = String(text || "").trim();
    if (!t) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = `https://${t}`;
    try {
      const u = new URL(t);
      return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.href : null;
    } catch (e) {
      return null;
    }
  }

  // Every outside link in the files, for the home page
  function favourites() {
    const seen = new Map();
    document.querySelectorAll('#fs a[href^="http"]').forEach((a) => {
      if (!seen.has(a.href)) seen.set(a.href, a.textContent.trim());
    });
    return [...seen].map(([href, text]) => ({ href, text: text === "code on github" || text === "npm" || text === "docs" ? `${hostOf(href)}${new URL(href).pathname.replace(/\/$/, "")}` : text }));
  }

  function openBrowser(url) {
    const existing = wins.get("browser");
    if (existing) {
      focus(existing);
      if (url) existing.go(url);
      return existing;
    }

    const tools = make("div", "toolbar");
    const tool = (arrow, label, fn) => {
      const b = btn("", fn, "tbtn");
      b.append(make("span", "tbtn__arrow", arrow), document.createTextNode(` ${label}`));
      tools.append(b);
      return b;
    };
    const back = tool("←", "Back", () => at > 0 && show(hist[--at]));
    const fwd = tool("→", "Forward", () => at < hist.length - 1 && show(hist[++at]));
    tool("↻", "Refresh", () => show(hist[at]));
    tool("⌂", "Home", () => go("home"));
    const realTab = btn("Open in new tab ↗", () => hist[at] !== "home" && window.open(hist[at], "_blank", "noopener"), "tbtn tbtn--end");
    tools.append(realTab);

    const bar = make("form", "address-bar address-bar--web");
    const input = make("input", "address address__input");
    input.type = "text";
    input.inputMode = "url";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("aria-label", "Web address");
    const label = make("span", "address-bar__label", "Address");
    bar.append(label, input, btn("Go", null, "btn btn--go"));
    bar.lastChild.type = "submit";

    const page = make("div", "web");
    const w = createWindow("browser", {
      title: "Web Browser",
      icon: "globe",
      width: 860,
      height: 580,
      status: true,
      cls: "win--browser",
      fill: (win) => win.body.append(tools, bar, page),
    });

    let hist = [];
    let at = -1;

    function homePage() {
      const el = make("div", "web__home");
      const h = make("h2", null, "Favourites");
      const list = make("ul", "web__links");
      favourites().forEach(({ href, text }) => {
        const li = make("li");
        const a = make("a");
        a.href = href;
        a.append(icon("globe"), make("span", null, text));
        li.append(a);
        list.append(li);
      });
      el.append(h, make("p", "web__intro", "Places worth a look. Or type an address above."), list);
      return el;
    }

    function refusedPage(url, reason) {
      const el = make("div", "web__refused");
      const host = hostOf(url);
      const open = btn(`Open ${host} in a new tab`, () => window.open(url, "_blank", "noopener"), "btn btn--default");
      el.append(
        make("span", "error__icon", "!"),
        make("h2", null, `${host} can't be shown inside this window`),
        make("p", null, reason || `${host} doesn't let other websites show its pages in a frame, so it has to open in a tab of its own.`),
        open,
        make("p", "web__url", url)
      );
      return el;
    }

    let showing = null; // the page being opened, so a slow one can't land late

    function show(entry) {
      showing = {};
      page.replaceChildren();
      page.scrollTop = 0;
      const isHome = entry === "home";
      input.value = isHome ? "" : entry;
      back.disabled = at <= 0;
      fwd.disabled = at >= hist.length - 1;
      realTab.disabled = isHome;
      if (isHome) {
        page.append(homePage());
        setTitle(w, "Home - Web Browser");
        w.status.textContent = "Done";
        return;
      }
      const host = hostOf(entry);
      setTitle(w, `${host} - Web Browser`);

      // GitHub, npm and LinkedIn: a page built here (js/sites.js)
      const view = window.Sites && window.Sites.view(entry);
      if (view) {
        const ticket = showing;
        setTitle(w, `${view.title} - Web Browser`);
        page.append(make("p", "web__loading", `Opening ${host}...`));
        w.status.textContent = `Opening ${host}...`;
        view.load().then(
          (el) => {
            if (ticket !== showing) return;
            page.replaceChildren(el);
            w.status.textContent = "Done";
          },
          (err) => {
            if (ticket !== showing) return;
            page.replaceChildren(refusedPage(entry, err.message));
            w.status.textContent = `${host} couldn't be shown`;
          }
        );
        return;
      }

      if (refusesFrames(entry)) {
        page.append(refusedPage(entry));
        w.status.textContent = `${host} won't open in a frame`;
        return;
      }
      const frame = make("iframe", "web__frame");
      frame.title = `Web page: ${host}`;
      frame.src = entry;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox");
      w.status.textContent = `Opening ${host}...`;
      frame.addEventListener("load", () => {
        w.status.textContent = "Done. If the page stays blank, the site won't open in a frame: use Open in new tab.";
      });
      page.append(frame);
    }

    function go(entry) {
      hist = hist.slice(0, at + 1);
      hist.push(entry);
      at = hist.length - 1;
      show(entry);
    }

    // #links in a README jump within the page, not the desktop's address
    page.addEventListener("click", (e) => {
      const a = e.target.closest("a[href^=\"#\"]");
      if (!a) return;
      e.preventDefault();
      const id = decodeURIComponent(a.getAttribute("href").slice(1));
      const to = page.querySelector(`[id="user-content-${CSS.escape(id)}"], [id="${CSS.escape(id)}"]`);
      if (to) to.scrollIntoView({ block: "start" });
    });

    bar.addEventListener("submit", (e) => {
      e.preventDefault();
      const next = webAddress(input.value);
      if (next) go(next);
      else w.status.textContent = "That doesn't look like a web address.";
    });

    w.go = go;
    go(url || "home");
    return w;
  }

  // Outside links in any window open in the browser (Ctrl or Cmd-click, or
  // a middle click, still opens a real tab)
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || !a.closest(".win") || e.defaultPrevented) return;
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (!/^https?:$/.test(a.protocol) || a.origin === location.origin) return;
    e.preventDefault();
    openBrowser(a.href);
  });

  // A click inside a web page doesn't reach this page, so bring its window
  // forward when the page takes the focus
  window.addEventListener("blur", () =>
    setTimeout(() => {
      const f = document.activeElement;
      const win = f && f.tagName === "IFRAME" && f.closest(".win");
      const w = win && [...wins.values()].find((x) => x.el === win);
      if (w && active !== w) focus(w);
    })
  );

  /* Help */
  function openHelp() {
    if (wins.has("help")) return focus(wins.get("help"));
    const help = find([".help"]);
    return createWindow("help", {
      title: "Help",
      icon: "help",
      width: 520,
      height: 440,
      cls: "win--notepad",
      fill: (w) => {
        const paper = make("div", "paper paper--help");
        paper.tabIndex = 0;
        const doc = make("article", "doc");
        doc.append(...[...help.el.children].map((c) => c.cloneNode(true)));
        paper.append(doc);
        w.body.append(paper);
      },
    });
  }

  /* Shut down, and starting up */
  function openShutdown() {
    if (wins.has("shutdown")) return focus(wins.get("shutdown"));
    return createWindow("shutdown", {
      title: "Shut Down",
      icon: "power",
      width: 340,
      dialog: true,
      cls: "win--shutdown",
      fill: (w) => {
        const row = make("div", "shutdown");
        const group = make("div", "shutdown__options");
        group.append(make("p", null, "What do you want the computer to do?"));
        const choices = [
          ["off", "Shut down"],
          ["restart", "Restart"],
        ].map(([value, text], i) => {
          const label = make("label", "check");
          const radio = make("input");
          radio.type = "radio";
          radio.name = "shutdown";
          radio.value = value;
          radio.checked = i === 0;
          label.append(radio, make("span", null, text));
          group.append(label);
          return radio;
        });
        row.append(icon("power", "shutdown__icon"), group);
        const buttons = make("div", "dialog__buttons");
        buttons.append(
          btn("OK", () => {
            const restart = choices[1].checked;
            close(w);
            restart ? restartComputer() : shutDown();
          }, "btn btn--default"),
          btn("Cancel", () => close(w))
        );
        w.body.append(row, buttons);
      },
    });
  }

  function overlay(cls) {
    const el = make("div", cls);
    el.setAttribute("role", "status");
    el.tabIndex = -1;
    screen.append(el);
    root.classList.add("is-overlay");
    return el;
  }

  function shutDown() {
    closeAll();
    const el = overlay("off-screen");
    el.append(make("p", null, "It's now safe to turn off your computer."), make("p", "off-screen__hint", "Click or press a key to start it again."));
    setTimeout(() => {
      el.focus();
      const wake = () => {
        el.remove();
        restartComputer();
      };
      el.addEventListener("click", wake, { once: true });
      el.addEventListener("keydown", wake, { once: true });
    }, 600);
  }

  // The start-up screen: a few lines of text and a bar, then the desktop
  function boot() {
    return new Promise((resolve) => {
      if (reduceMotion.matches) return resolve();
      const el = overlay("boot");
      el.setAttribute("aria-label", "Starting up");
      const lines = make("pre", "boot__log");
      const logo = make("p", "boot__logo");
      logo.append(make("span", null, "shafick"), make("b", null, "OS"));
      const meter = make("div", "boot__bar");
      const fill = make("span");
      meter.append(fill);
      el.append(lines, logo, meter, make("p", "boot__hint", "Press any key to skip"));
      const log = ["Shafick BIOS v4.20  (C) 1998", "Memory test: 65536K OK", "Detecting drives... C: My Documents", "Starting shafickOS..."];
      let i = 0;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearInterval(timer);
        el.classList.add("is-done");
        setTimeout(() => {
          el.remove();
          root.classList.remove("is-overlay");
          resolve();
        }, 300);
      };
      const timer = setInterval(() => {
        if (i < log.length) lines.textContent += `${log[i]}\n`;
        i++;
        fill.style.width = `${Math.min(100, (i / (log.length + 3)) * 100)}%`;
        if (i > log.length + 3) finish();
      }, 260);
      window.addEventListener("keydown", finish, { once: true });
      el.addEventListener("pointerdown", finish, { once: true });
    });
  }

  function restartComputer() {
    closeAll();
    cascade = 0;
    boot().then(() => {
      root.classList.remove("is-overlay");
      openWelcome();
    });
  }

  const APPS = {
    welcome: openWelcome,
    display: openDisplay,
    help: openHelp,
    shutdown: openShutdown,
    saver: () => window.Saver && window.Saver.start(),
    browser: () => openBrowser(),
  };

  /* --- Desktop icons and the Start menu --------------------------------------- */

  function launch(el) {
    if (el.dataset.app) APPS[el.dataset.app]();
    else openParts(el.dataset.open.split("/"));
  }

  const startButton = $("start");
  const startMenu = $("start-menu");

  function setStartMenu(isOpen) {
    startMenu.hidden = !isOpen;
    startButton.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) startMenu.querySelector("button").focus({ preventScroll: true });
  }

  /* Desktop icons: double-click (or tap) to open, drag to move. They snap
     to a grid, and stay where you put them next time. */
  const ICON_KEY = "ms-icons";
  const CELL_W = 86;
  const CELL_H = 82;
  const PAD = 8;
  const desktop = $("desktop");
  const deskIcons = [...desktop.querySelectorAll(".icon")];
  const iconId = (el) => el.dataset.open || el.dataset.app;
  const cellKey = (p) => `${p.c},${p.r}`;
  let iconPos = {};
  try {
    iconPos = JSON.parse(localStorage.getItem(ICON_KEY)) || {};
  } catch (e) {
    /* nothing saved, or storage blocked: the usual column down the left */
  }

  const gridSize = () => ({
    cols: Math.max(1, Math.floor((desktop.clientWidth - PAD) / CELL_W)),
    rows: Math.max(1, Math.floor((desktop.clientHeight - PAD) / CELL_H)),
  });

  // The first free cell, going down each column from the left
  function nextFree(taken, cols, rows) {
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) if (!taken.has(`${c},${r}`)) return { c, r };
    return { c: 0, r: 0 };
  }

  // The free cell closest to where an icon was dropped
  function nearestFree(at, taken, cols, rows) {
    let best = null;
    let bestD = Infinity;
    for (let c = 0; c < cols; c++)
      for (let r = 0; r < rows; r++) {
        const d = (c - at.c) ** 2 + (r - at.r) ** 2;
        if (!taken.has(`${c},${r}`) && d < bestD) [best, bestD] = [{ c, r }, d];
      }
    return best || at;
  }

  function setCell(el, p) {
    el.cell = p;
    const li = el.parentElement;
    li.style.left = `${PAD + p.c * CELL_W}px`;
    li.style.top = `${PAD + p.r * CELL_H}px`;
  }

  // Every icon in its cell: where you left it if that still fits the
  // screen, otherwise the next free cell
  function layoutIcons() {
    const { cols, rows } = gridSize();
    const taken = new Set();
    const placed = deskIcons.filter((el) => {
      const p = iconPos[iconId(el)];
      if (!p || p.c >= cols || p.r >= rows || taken.has(cellKey(p))) return false;
      taken.add(cellKey(p));
      setCell(el, p);
      return true;
    });
    deskIcons
      .filter((el) => !placed.includes(el))
      .forEach((el) => {
        const p = nextFree(taken, cols, rows);
        taken.add(cellKey(p));
        setCell(el, p);
      });
  }

  function saveIcons() {
    try {
      if (Object.keys(iconPos).length) localStorage.setItem(ICON_KEY, JSON.stringify(iconPos));
      else localStorage.removeItem(ICON_KEY);
    } catch (e) {
      /* storage blocked: they stay put until you leave */
    }
  }

  function arrangeIcons() {
    iconPos = {};
    saveIcons();
    layoutIcons();
  }

  deskIcons.forEach((el) => {
    onOpen(el, () => {
      if (!el.dragged) launch(el);
    });

    el.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const li = el.parentElement;
      const from = { x: event.clientX, y: event.clientY, left: li.offsetLeft, top: li.offsetTop };
      let moving = false;
      el.dragged = false;
      el.setPointerCapture(event.pointerId);

      const move = (e) => {
        const dx = e.clientX - from.x;
        const dy = e.clientY - from.y;
        if (!moving) {
          if (Math.hypot(dx, dy) < 6) return; // a click, not a drag (yet)
          moving = true;
          el.dragged = true;
          el.focus({ preventScroll: true });
          li.classList.add("is-moving");
          root.classList.add("is-dragging");
        }
        const maxX = desktop.clientWidth - li.offsetWidth;
        const maxY = desktop.clientHeight - li.offsetHeight;
        li.style.left = `${Math.min(Math.max(from.left + dx, 0), maxX)}px`;
        li.style.top = `${Math.min(Math.max(from.top + dy, 0), maxY)}px`;
      };

      const end = () => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", end);
        el.removeEventListener("pointercancel", end);
        if (!moving) return;
        li.classList.remove("is-moving");
        root.classList.remove("is-dragging");
        const { cols, rows } = gridSize();
        const at = {
          c: Math.min(Math.max(Math.round((li.offsetLeft - PAD) / CELL_W), 0), cols - 1),
          r: Math.min(Math.max(Math.round((li.offsetTop - PAD) / CELL_H), 0), rows - 1),
        };
        const taken = new Set(deskIcons.filter((x) => x !== el).map((x) => cellKey(x.cell)));
        setCell(el, nearestFree(at, taken, cols, rows));
        // Remember them all, so the others don't shuffle round it later
        deskIcons.forEach((x) => (iconPos[iconId(x)] = x.cell));
        saveIcons();
        setTimeout(() => (el.dragged = false)); // the click after a drop doesn't open it
      };

      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", end);
      el.addEventListener("pointercancel", end);
    });
  });

  layoutIcons();
  let relayout = 0;
  window.addEventListener("resize", () => {
    cancelAnimationFrame(relayout);
    relayout = requestAnimationFrame(layoutIcons);
  });

  /* Right-click menu on the desktop (a long press on a phone) */
  let menu = null;

  function closeMenu() {
    if (menu) menu.remove();
    menu = null;
  }

  function showMenu(x, y, items) {
    closeMenu();
    menu = make("ul", "context-menu");
    menu.setAttribute("role", "menu");
    items.forEach((item) => {
      if (item === "-") return menu.append(make("li", "context-menu__rule"));
      const li = make("li");
      li.setAttribute("role", "none");
      const b = btn(item[0], () => {
        closeMenu();
        item[1]();
      }, "context-menu__item");
      b.setAttribute("role", "menuitem");
      if (item[2]) b.classList.add("is-default");
      li.append(b);
      menu.append(li);
    });
    screen.append(menu);
    const r = screen.getBoundingClientRect();
    const left = Math.min(x - r.left, screen.clientWidth - menu.offsetWidth - 2);
    const top = Math.min(y - r.top, screen.clientHeight - menu.offsetHeight - 2);
    menu.style.left = `${Math.max(left, 0)}px`;
    menu.style.top = `${Math.max(top, 0)}px`;
    menu.querySelector("button").focus({ preventScroll: true });

    menu.addEventListener("keydown", (e) => {
      const all = [...menu.querySelectorAll("button")];
      const i = all.indexOf(document.activeElement);
      if (e.key === "Escape") closeMenu();
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length].focus({ preventScroll: true });
      }
    });
  }

  desktop.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    setStartMenu(false);
    // From the keyboard (the menu key, or Shift+F10) there's no pointer:
    // open it by whatever has the focus
    let { clientX: x, clientY: y } = e;
    if (!x && !y) {
      const r = (e.target.closest(".icon") || desktop).getBoundingClientRect();
      [x, y] = [r.left + 20, r.top + 20];
    }
    const picked = e.target.closest(".icon");
    if (picked) {
      picked.focus({ preventScroll: true });
      showMenu(x, y, [["Open", () => launch(picked), true], "-", ["Arrange Icons", arrangeIcons]]);
    } else {
      showMenu(x, y, [
        ["Arrange Icons", arrangeIcons],
        ["Refresh", () => (layoutIcons(), syncActive())],
        "-",
        ["Change Background...", () => openDisplay("background")],
        ["Properties", () => openDisplay()],
      ]);
    }
  });

  document.addEventListener("pointerdown", (e) => {
    if (menu && !menu.contains(e.target)) closeMenu();
  });
  window.addEventListener("blur", closeMenu);

  startButton.addEventListener("click", () => setStartMenu(startMenu.hidden));

  startMenu.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      setStartMenu(false);
      launch(b);
    })
  );

  // Any click outside, or Esc, folds the menu away
  document.addEventListener("pointerdown", (event) => {
    if (!startMenu.hidden && !event.target.closest("#start, #start-menu")) setStartMenu(false);
  });

  startMenu.addEventListener("keydown", (event) => {
    const items = [...startMenu.querySelectorAll("button")];
    const i = items.indexOf(document.activeElement);
    if (event.key === "Escape") {
      setStartMenu(false);
      startButton.focus({ preventScroll: true });
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const by = event.key === "ArrowDown" ? 1 : -1;
      items[(i + by + items.length) % items.length].focus({ preventScroll: true });
    }
  });

  /* --- Clock ------------------------------------------------------------------ */

  const clock = $("clock");
  function tick() {
    clock.textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  tick();
  setInterval(tick, 15000);

  /* --- Start -------------------------------------------------------------- */

  window.addEventListener("hashchange", () => {
    const parts = partsOfRoute(location.hash);
    if (parts) openParts(parts);
  });

  // Every visit starts like a restart: the start-up screen, then the
  // desktop. The page has been black since the first paint (see the
  // <head>), so the desktop never shows before it.
  const linked = partsOfRoute(location.hash);
  boot().then(() => {
    root.classList.remove("is-overlay");
    // A shared link opens straight to that window; otherwise, Welcome
    // (unless something was opened while it started up)
    if (!(linked && openParts(linked)) && !wins.size) openWelcome();
  });
})();
