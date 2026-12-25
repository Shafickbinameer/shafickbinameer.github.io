/*
 * Shell: the whole site is this terminal.
 *
 * The files you can ls / cat / open are the [data-path] elements inside
 * #fs in index.html; edit them there. To add a command, add an entry to
 * `commands` below: desc shows it in help, fill makes clicking it in help
 * put it on the prompt instead of running it, options feeds Tab completion.
 * A command prints with out() / err() / block(); the shell then types what
 * it printed onto the screen behind the cursor.
 *
 * Links like /#/about or /#/projects/report-studio run the matching command
 * when the page opens, so every view can be shared.
 *
 * Any key or click while something is typing finishes it at once.
 */
(function () {
  "use strict";

  const PROFILE = {
    name: "Mohammed Shafick A",
    role: "Software developer at BlueWhyte",
    email: "shafickbinameer@gmail.com",
    languages: "PHP, JavaScript, Dart",
    frameworks: "React, Vue.js, Next.js, NestJS, Express, Laravel",
    tools: "Git, VS Code, Postman, Docker",
    social: [
      { name: "github", label: "github.com/Shafickbinameer", href: "https://github.com/Shafickbinameer" },
      { name: "linkedin", label: "linkedin.com/in/mohammed-shafick", href: "https://www.linkedin.com/in/mohammed-shafick" },
      { name: "npm", label: "npmjs.com/~shafick", href: "https://www.npmjs.com/~shafick" },
    ],
  };

  const USER = "visitor";
  const HOST = "shafick";
  const HOME = `/home/${USER}`;
  const THEMES = ["default", "amber", "green", "paper"];
  const THEME_KEY = "ms-term-theme";
  const HISTORY_KEY = "ms-term-history";
  const LOGIN_KEY = "ms-term-last-login";
  const BOOT_KEY = "ms-term-booted";
  const ROUTES = { "/about": "about", "/projects": "projects", "/contact": "contact" };

  // How fast output types: letters per second, and the shortest and longest
  // any one block may take (long files stream faster so you never wait long)
  const SPEED = { cps: 260, min: 120, max: 1500 };
  const SPEED_MOTD = { cps: 140, min: 500, max: 2400 };
  const SPEED_BOOT = { cps: 110, min: 120, max: 600 };

  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const term = $("term");
  const screen = $("screen");
  const log = $("log");
  const form = $("form");
  const input = $("cmd");
  const ps1 = $("ps1");
  const before = $("before");
  const caret = $("caret");
  const after = $("after");
  const titleEl = $("title");
  const desktop = $("desktop");
  const desktopMsg = $("desktop-msg");
  const dockIcon = $("dock-term");
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const startedAt = Date.now();

  /* --- Filesystem --------------------------------------------------------- */

  const makeDir = (name) => ({ type: "dir", name, children: new Map() });
  const fsRoot = makeDir("");

  document.querySelectorAll("#fs [data-path]").forEach((el) => {
    const parts = el.dataset.path.split("/");
    let node = fsRoot;
    parts.slice(0, -1).forEach((part) => {
      if (!node.children.has(part)) node.children.set(part, makeDir(part));
      node = node.children.get(part);
    });
    const name = parts[parts.length - 1];
    const kind = /\.(jpe?g|png|gif|webp)$/i.test(name) ? "image" : /\.md$/i.test(name) ? "md" : "text";
    node.children.set(name, { type: "file", name, el, kind });
  });

  (function linkParents(node, parent) {
    node.parent = parent || node;
    if (node.children) node.children.forEach((child) => linkParents(child, node));
  })(fsRoot);

  // Where you are, as folder names below home: [] is ~
  let cwd = [];

  // "~/projects", "../about.txt", "/home/visitor/x", "projects/" -> { parts, node }
  function resolve(path = "") {
    let parts;
    let rest;
    if (path === "" || path.startsWith("~")) {
      parts = [];
      rest = path.slice(1);
    } else if (path.startsWith("/")) {
      parts = [];
      rest = path === HOME || path.startsWith(HOME + "/") ? path.slice(HOME.length) : path;
    } else {
      parts = cwd.slice();
      rest = path;
    }
    rest.split("/").forEach((seg) => {
      if (!seg || seg === ".") return;
      if (seg === "..") parts.pop();
      else parts.push(seg);
    });

    let node = fsRoot;
    for (const part of parts) {
      node = node && node.type === "dir" ? node.children.get(part) : null;
      if (!node) break;
    }
    return { parts, node: node || null };
  }

  const show = (parts) => (parts.length ? `~/${parts.join("/")}` : "~");

  // A path to type from here: relative when it's below where you are
  function rel(parts) {
    if (parts.length >= cwd.length && cwd.every((p, i) => parts[i] === p)) {
      return parts.slice(cwd.length).join("/") || ".";
    }
    return show(parts);
  }

  const visible = (dir, all) =>
    [...dir.children.values()]
      .filter((c) => all || !c.name.startsWith("."))
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1));

  /* --- Output ------------------------------------------------------------- */

  function make(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  const span = (text, cls) => make("span", cls, text);

  // A command you can click: it types itself onto the prompt and runs
  function cmd(label, run = label, cls) {
    const b = make("button", cls ? `cmd ${cls}` : "cmd", label);
    b.type = "button";
    b.dataset.run = run;
    return b;
  }

  // Puts text on the prompt instead of running it (for commands that need a name)
  function fill(label, text) {
    const b = make("button", "cmd", label);
    b.type = "button";
    b.dataset.fill = text;
    return b;
  }

  function link(text, href) {
    const a = make("a", null, text);
    a.href = href;
    if (/^https?:/.test(href)) {
      a.target = "_blank";
      a.rel = "noopener";
    }
    return a;
  }

  function out(...parts) {
    const row = make("div", "out");
    row.append(...parts);
    log.append(row);
    return row;
  }

  function err(...parts) {
    out(...parts).classList.add("err");
    return false;
  }

  function block(el) {
    log.append(el);
    return el;
  }

  // A file, folder or picture as a clickable name, doing the obvious thing
  function entry(node, parts, label = node.name) {
    const path = rel(parts);
    if (node.type === "dir") return cmd(`${label}/`, `cd ${path} && ls`, "dir");
    if (node.kind === "image") return cmd(label, `open ${path}`, "img");
    return cmd(label, `cat ${path}`, "file");
  }

  function promptNodes() {
    const frag = document.createDocumentFragment();
    frag.append(span(`${USER}@${HOST}`, "ps1__user"), ":", span(show(cwd), "ps1__path"), "$ ");
    return frag;
  }

  function renderPrompt() {
    ps1.replaceChildren(promptNodes());
    titleEl.textContent = `${USER}@${HOST}: ${show(cwd)}`;
  }

  function echoLine(text) {
    const row = make("div", "cmdline");
    const p = span(null, "ps1");
    p.append(promptNodes());
    row.append(p, text);
    log.append(row);
    return row;
  }

  /* --- Typing: animation engine ------------------------------------------- */

  // One thing types at a time. Everything that types runs as a task; a key
  // press or click while one runs sets `skipping`, which makes every wait
  // and every typing loop finish straight away.
  let busy = false;
  let skipping = false;
  let waiters = [];
  let chain = Promise.resolve();
  let lastLine = null;

  const cursor = make("span", "tcursor");
  cursor.setAttribute("aria-hidden", "true");

  function wait(ms) {
    if (skipping) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        waiters = waiters.filter((w) => w !== done);
        resolve();
      }, ms);
      waiters.push(done);
    });
  }

  const nextFrame = () => (skipping ? Promise.resolve() : new Promise((r) => requestAnimationFrame(() => r())));

  function skip() {
    if (!busy) return;
    skipping = true;
    waiters.splice(0).forEach((w) => w());
  }

  function schedule(job) {
    if (busy) skip();
    chain = chain.then(() => task(job));
    return chain;
  }

  async function task(job) {
    busy = true;
    skipping = reduceMotion.matches;
    term.classList.add("is-busy");
    log.setAttribute("aria-busy", "true");
    try {
      await job();
    } catch (e) {
      console.error(e);
    }
    busy = false;
    skipping = false;
    cursor.remove();
    term.classList.remove("is-busy", "is-typing");
    log.setAttribute("aria-busy", "false");
    renderPrompt();
    syncInput();
    settle(lastLine);
    if (finePointer && windowOpen()) input.focus({ preventScroll: true });
  }

  const preserves = (el) => el && /pre/.test(getComputedStyle(el).whiteSpace);

  // Shows a node and every hidden element around it
  function unhide(node) {
    let el = node.nodeType === 3 ? node.parentElement : node;
    while (el && el.hasAttribute("data-pending")) {
      el.removeAttribute("data-pending");
      el = el.parentElement;
    }
  }

  const nodesAfter = (mark) => {
    if (!mark || mark.parentNode !== log) return [...log.childNodes];
    const list = [];
    for (let n = mark.nextSibling; n; n = n.nextSibling) list.push(n);
    return list;
  };

  // Types out nodes already in the log: every letter appears in order behind
  // the block cursor; pictures and empty elements appear when it gets to them.
  async function reveal(nodes, { cps, min, max } = SPEED) {
    const items = [];
    const collect = (node) => {
      if (node.nodeType === 3) {
        if (!node.data || (!node.data.trim() && !preserves(node.parentElement))) return;
        items.push({ text: node, full: node.data });
      } else if (node.nodeType === 1 && node !== cursor) {
        if (!node.childNodes.length || node.tagName === "IMG") items.push({ el: node });
        else node.childNodes.forEach(collect);
      }
    };
    nodes.forEach(collect);

    const finish = () => {
      items.forEach((it) => it.text && (it.text.data = it.full));
      nodes.forEach((n) => {
        if (n.nodeType !== 1) return;
        n.removeAttribute("data-pending");
        n.querySelectorAll("[data-pending]").forEach((e) => e.removeAttribute("data-pending"));
      });
      cursor.remove();
    };

    const total = items.reduce((sum, it) => sum + (it.text ? it.full.length : 6), 0);
    if (skipping || !total) return finish();

    items.forEach((it) => it.text && (it.text.data = ""));
    nodes.forEach((n) => {
      if (n.nodeType !== 1) return;
      n.setAttribute("data-pending", "");
      n.querySelectorAll("*").forEach((e) => e.setAttribute("data-pending", ""));
    });

    const ms = Math.min(max, Math.max(min, (total / cps) * 1000));
    const perFrame = Math.max(1, Math.ceil(total / (ms / 16.7)));
    let i = 0;
    let at = 0;
    let frame = 0;

    while (i < items.length && !skipping) {
      let budget = perFrame;
      while (budget > 0 && i < items.length) {
        const it = items[i];
        if (it.el) {
          unhide(it.el);
          it.el.after(cursor);
          budget -= 6;
          i++;
          continue;
        }
        unhide(it.text);
        const take = Math.min(budget, it.full.length - at);
        at += take;
        budget -= take;
        it.text.data = it.full.slice(0, at);
        it.text.after(cursor);
        if (at >= it.full.length) {
          i++;
          at = 0;
        }
      }
      // Clicks only while it visibly types, not while a long file streams
      if (window.Sound && perFrame <= 4 && frame % 2 === 0) window.Sound.key("key");
      frame++;
      follow();
      await nextFrame();
    }
    finish();
  }

  // Prints with out()/block() inside fn, then types what was printed
  async function say(fn, speed = SPEED) {
    const mark = log.lastChild;
    fn();
    await reveal(nodesAfter(mark), speed);
  }

  // Types text into an element letter by letter, like someone at the keyboard
  async function typeInto(el, text, delay = 85) {
    const node = document.createTextNode("");
    el.append(node);
    for (const ch of text) {
      if (skipping) break;
      node.data += ch;
      node.after(cursor);
      follow();
      if (window.Sound) window.Sound.key(ch === " " ? "space" : "key");
      await wait(delay * (0.6 + Math.random() * 0.8));
    }
    node.data = text;
    cursor.remove();
  }

  // A clicked command types itself onto the prompt, then Enter
  async function typeCommand(text) {
    term.classList.remove("is-busy");
    term.classList.add("is-typing");
    input.value = "";
    syncInput();
    screen.scrollTop = screen.scrollHeight;
    const delay = Math.min(70, 1100 / Math.max(1, text.length));
    for (const ch of text) {
      if (skipping) break;
      input.value += ch;
      syncInput();
      if (window.Sound) window.Sound.key(ch === " " ? "space" : "key");
      await wait(delay * (0.6 + Math.random() * 0.8));
    }
    input.value = text;
    syncInput();
    await wait(150);
    if (window.Sound) window.Sound.key("enter");
    input.value = "";
    syncInput();
    term.classList.remove("is-typing");
    term.classList.add("is-busy");
  }

  /* --- Scrolling ---------------------------------------------------------- */

  const topIn = (el) => el.getBoundingClientRect().top - screen.getBoundingClientRect().top + screen.scrollTop;

  // While typing: keep the cursor in view, but never scroll the command
  // that started it off the top
  function follow() {
    if (!cursor.isConnected) return;
    const s = screen.getBoundingClientRect();
    const want = screen.scrollTop + (cursor.getBoundingClientRect().bottom - s.bottom) + 24;
    const cap = lastLine && lastLine.isConnected ? topIn(lastLine) - 12 : Infinity;
    const target = Math.min(want, cap);
    if (target > screen.scrollTop) screen.scrollTop = target;
  }

  // When done: long output keeps its command at the top; short output keeps
  // the prompt in view at the bottom
  function settle(line) {
    if (line && line.isConnected) {
      const lineTop = topIn(line);
      const formBottom = topIn(form) + form.offsetHeight;
      if (formBottom - lineTop > screen.clientHeight - 24) {
        screen.scrollTop = lineTop - 12;
        return;
      }
    }
    screen.scrollTop = screen.scrollHeight;
  }

  /* --- Routes: /#/about and friends --------------------------------------- */

  let route = "";
  let replaceRoute = true;

  function routeCommand(hash) {
    const r = decodeURIComponent(hash.replace(/^#/, "")).replace(/\/$/, "");
    if (ROUTES[r]) return ROUTES[r];
    const m = r.match(/^\/projects\/([\w.-]+)$/);
    if (m && resolve(`~/projects/${m[1]}`).node) return `open ~/projects/${m[1]}`;
    return null;
  }

  function setRoute(r) {
    if (r !== route) {
      const url = r ? `#${r}` : location.pathname + location.search;
      if (replaceRoute) history.replaceState(null, "", url);
      else history.pushState(null, "", url);
    }
    route = r;
    document.querySelectorAll(".statusbar [data-route]").forEach((b) => {
      if (b.dataset.route === r) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
  }

  /* --- Showing files ------------------------------------------------------ */

  function showFile(node, parts) {
    const doc = make("div", node.kind === "md" ? "doc md" : "doc");
    node.el.childNodes.forEach((child) => doc.append(child.cloneNode(true)));
    doc.querySelectorAll("a[href^='http']").forEach((a) => {
      a.target = "_blank";
      a.rel = "noopener";
    });
    block(doc);

    // A README points at the pictures in the folders next to it
    if (node.kind === "md") {
      const dirParts = parts.slice(0, -1);
      node.parent.children.forEach((child) => {
        if (child.type !== "dir") return;
        const pics = visible(child).filter((c) => c.kind === "image");
        if (!pics.length) return;
        out(span(`pictures in ${child.name}/, click one to open it:`, "dim")).style.marginTop = "14px";
        const row = make("div", "ls");
        pics.forEach((pic) => row.append(entry(pic, [...dirParts, child.name, pic.name])));
        block(row);
      });
      if (parts[0] === "projects" && parts.length === 3) setRoute(`/projects/${parts[1]}`);
    }

    // So the address bar always matches what's on screen
    const page = { "about.txt": "/about", "contact.txt": "/contact" }[parts.join("/")];
    if (page) setRoute(page);
  }

  function showPicture(node) {
    const fig = node.el.cloneNode(true);
    fig.removeAttribute("data-path");
    fig.className = "shot";
    const img = fig.querySelector("img");
    img.loading = "eager";
    const a = link("", img.getAttribute("src"));
    a.setAttribute("aria-label", `${node.name}, full size`);
    img.replaceWith(a);
    a.append(img);
    block(fig);
  }

  /* --- Commands ----------------------------------------------------------- */

  function splitFlags(args) {
    const flags = new Set();
    const rest = [];
    args.forEach((a) => {
      if (/^-[a-z]+$/i.test(a)) [...a.slice(1)].forEach((f) => flags.add(f));
      else rest.push(a);
    });
    return { flags, rest };
  }

  const readOnly = (name) => ({
    hidden: true,
    run: () => err(`${name}: Read-only file system. You can look, but not touch.`),
  });

  const commands = {
    about: {
      desc: "who I am",
      run() {
        commands.cat.run(["~/about.txt"]);
      },
    },

    projects: {
      desc: "what I've built",
      run() {
        const projects = resolve("~/projects").node;
        const table = make("div", "table table--4");
        visible(projects).forEach((dir) => {
          const readme = dir.children.get("README.md");
          const data = readme ? readme.el.dataset : {};
          table.append(
            span(data.year || "", "dim"),
            cmd(dir.name, `open ~/projects/${dir.name}`, "dir"),
            span(data.status || "", data.status === "public" ? "ok" : "dim"),
            span(data.desc || "")
          );
        });
        block(table);
        out(span("Click a name to open it, or look around with ", "dim"), cmd("cd ~/projects && ls"), span(".", "dim"));
        setRoute("/projects");
      },
    },

    contact: {
      desc: "how to reach me",
      run() {
        commands.cat.run(["~/contact.txt"]);
      },
    },

    ls: {
      desc: "list files",
      usage: "ls [-l] [-a] [folder]",
      run(args) {
        const { flags, rest } = splitFlags(args);
        const targets = rest.length ? rest : ["."];
        let ok = true;
        targets.forEach((target, i) => {
          const { parts, node } = resolve(target);
          if (!node) {
            ok = err(`ls: cannot access '${target}': No such file or directory`);
            return;
          }
          if (targets.length > 1) out(span(`${target}:`, "dim")).style.marginTop = i ? "10px" : "";
          const items =
            node.type === "dir"
              ? visible(node, flags.has("a")).map((c) => ({ node: c, parts: [...parts, c.name] }))
              : [{ node, parts }];
          if (node.type === "dir" && flags.has("a")) {
            items.unshift(
              { node, parts, label: "." },
              { node: node.parent, parts: parts.slice(0, -1), label: ".." }
            );
          }
          if (flags.has("l")) {
            const table = make("div", "table table--3");
            items.forEach((it) => {
              table.append(
                span(it.node.type === "dir" ? "drwxr-xr-x" : "-rw-r--r--", "dim"),
                span(HOST, "dim"),
                entry(it.node, it.parts, it.label)
              );
            });
            block(table);
          } else {
            const row = make("div", "ls");
            items.forEach((it) => row.append(entry(it.node, it.parts, it.label)));
            block(row);
          }
        });
        return ok;
      },
    },

    cd: {
      desc: "change folder",
      usage: "cd [folder]",
      fill: "cd ",
      run([target = "~"]) {
        const { parts, node } = resolve(target);
        if (!node) return err(`bash: cd: ${target}: No such file or directory`);
        if (node.type !== "dir") return err(`bash: cd: ${target}: Not a directory`);
        cwd = parts;
      },
    },

    cat: {
      desc: "print a file",
      usage: "cat <file>",
      fill: "cat ",
      run(args) {
        if (!args.length) {
          if (window.Toys && window.Toys.pets) return out("meow. (That's Mochi. For files, try ", cmd("cat about.txt", "cat ~/about.txt"), ".)");
          return err("cat: which file? Try ", cmd("cat about.txt", "cat ~/about.txt"));
        }
        let ok = true;
        args.forEach((target) => {
          const { parts, node } = resolve(target);
          if (!node) ok = err(`cat: ${target}: No such file or directory`);
          else if (node.type === "dir") ok = err(`cat: ${target}: Is a directory. Try `, cmd(`ls ${target}`));
          else if (node.kind === "image") ok = err(`cat: ${target}: that's a picture, not text. Try `, cmd(`open ${target}`));
          else showFile(node, parts);
        });
        return ok;
      },
    },

    open: {
      desc: "open a project, picture or link",
      usage: "open <project | picture | github | linkedin | npm>",
      fill: "open ",
      run(args) {
        if (!args.length) return err("open: what? Try ", cmd("open report-studio", "open ~/projects/report-studio"));
        let ok = true;
        args.forEach((target) => {
          const social = PROFILE.social.find((s) => s.name === target.toLowerCase());
          if (social) {
            out(span(`opening ${social.label} in a new tab...`, "dim"));
            window.open(social.href, "_blank", "noopener");
            return;
          }
          let { parts, node } = resolve(target);
          // "open report-studio" works from anywhere
          if (!node && resolve(`~/projects/${target}`).node) ({ parts, node } = resolve(`~/projects/${target}`));
          if (!node) {
            ok = err(`open: ${target}: No such file or directory`);
          } else if (node.type === "dir") {
            const readme = node.children.get("README.md");
            if (readme) showFile(readme, [...parts, "README.md"]);
            else commands.ls.run([target]);
          } else if (node.kind === "image") {
            showPicture(node);
          } else {
            showFile(node, parts);
          }
        });
        return ok;
      },
    },

    tree: {
      desc: "every file at once",
      usage: "tree [folder]",
      run([target = "."]) {
        const { parts, node } = resolve(target);
        if (!node || node.type !== "dir") return err(`tree: ${target}: not a folder`);
        let dirs = 0;
        let files = 0;
        out(span(target === "." ? show(cwd) : target, "dir"));
        (function walk(dir, dirParts, prefix) {
          const kids = visible(dir);
          kids.forEach((kid, i) => {
            const last = i === kids.length - 1;
            const kidParts = [...dirParts, kid.name];
            out(span(prefix + (last ? "`-- " : "|-- "), "dim"), entry(kid, kidParts));
            if (kid.type === "dir") {
              dirs++;
              walk(kid, kidParts, prefix + (last ? "    " : "|   "));
            } else {
              files++;
            }
          });
        })(node, parts, "");
        out(span(`\n${dirs} directories, ${files} files`, "dim"));
      },
    },

    pwd: {
      desc: "where you are",
      run() {
        out(HOME + (cwd.length ? `/${cwd.join("/")}` : ""));
      },
    },

    whoami: {
      desc: "who you are",
      run() {
        out(USER);
        out(span("You're a guest here. The person you're looking for: ", "dim"), cmd("about"));
      },
    },

    neofetch: {
      desc: "system info, sort of",
      run() {
        const box = make("div", "fetch");
        const logo = make("pre", null, String.raw` __  __  ____
|  \/  |/ ___|
| |\/| |\___ \
| |  | | ___) |
|_|  |_||____/`);
        logo.setAttribute("aria-hidden", "true");

        const info = make("div");
        const head = make("div");
        head.append(span(`${USER}@${HOST}`, "ps1__user"));
        const rule = make("div", "dim", "-".repeat(`${USER}@${HOST}`.length));
        const dl = make("dl");
        const mins = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
        [
          ["name", PROFILE.name],
          ["role", PROFILE.role],
          ["languages", PROFILE.languages],
          ["frameworks", PROFILE.frameworks],
          ["tools", PROFILE.tools],
          ["shell", "bash, more or less, in your browser"],
          ["uptime", `${mins} min${mins === 1 ? "" : "s"} since you got here`],
          ["theme", root.dataset.theme || "default"],
          ["resolution", `${window.innerWidth}x${window.innerHeight}`],
        ].forEach(([k, v]) => dl.append(make("dt", null, k), make("dd", null, v)));
        const swatches = make("div", "swatches");
        ["fg", "red", "yellow", "green", "cyan", "blue", "magenta", "dim"].forEach((c) => {
          const i = make("i");
          i.style.background = `var(--${c})`;
          swatches.append(i);
        });
        dl.style.margin = "0";
        info.append(head, rule, dl, swatches);
        box.append(logo, info);
        block(box);
      },
    },

    email: {
      desc: "my email address",
      run() {
        const row = out(link(PROFILE.email, `mailto:${PROFILE.email}`));
        if (navigator.clipboard) {
          navigator.clipboard.writeText(PROFILE.email).then(
            () => row.append(span("  (copied to your clipboard)", "dim")),
            () => {}
          );
        }
      },
    },

    social: {
      desc: "where else to find me",
      run() {
        const table = make("div", "table");
        PROFILE.social.forEach((s) => table.append(span(s.name, "dim"), link(s.label, s.href)));
        block(table);
      },
    },

    history: {
      desc: "commands you've typed",
      run() {
        if (!hist.length) return out(span("Nothing yet.", "dim"));
        const table = make("div", "table");
        hist.forEach((h, i) => table.append(span(String(i + 1).padStart(4), "dim"), cmd(h, h, "file")));
        block(table);
      },
    },

    clear: {
      desc: "clear the screen (Ctrl+L)",
      run() {
        log.replaceChildren();
      },
    },

    theme: {
      desc: "change colours",
      usage: "theme [default | amber | green | paper]",
      options: () => THEMES,
      run([name]) {
        const current = root.dataset.theme || "default";
        if (!name) {
          const row = make("div", "ls");
          THEMES.forEach((t) => row.append(cmd(t === current ? `${t}*` : t, `theme ${t}`)));
          out(span("Pick one (the * is the one you have):", "dim"));
          block(row);
          return;
        }
        if (!THEMES.includes(name)) return err(`theme: no theme called '${name}'. Try `, cmd("theme"));
        if (name === "default") delete root.dataset.theme;
        else root.dataset.theme = name;
        try {
          localStorage.setItem(THEME_KEY, name);
        } catch (e) {
          /* storage blocked: lasts until you leave */
        }
        syncThemeColor();
        out(`Theme is now ${name}.`);
      },
    },

    sound: {
      desc: "typing sounds on or off",
      usage: "sound [on | off]",
      options: () => ["on", "off"],
      run([choice]) {
        if (!window.Sound) return err("sound: this browser can't play sounds.");
        if (choice && choice !== "on" && choice !== "off") return err("sound: use ", cmd("sound on"), " or ", cmd("sound off"));
        if (choice) window.Sound.set(choice === "on");
        else window.Sound.toggle();
        out(`Typing sounds are ${window.Sound.enabled ? "on" : "off"}.`);
      },
    },

    pets: {
      desc: "Bao the panda and Mochi the cat",
      usage: "pets [panda | cat] [on | off]",
      options: () => ["panda", "cat"],
      run([who, choice]) {
        const P = window.Toys && window.Toys.pets;
        if (!P) return err("pets: they wandered off.");
        const card = (pet, first) => {
          const head = out(span(`${pet.name} the ${pet.title}`, "hl"), span(`  ${pet.mood}`, "dim"));
          if (!first) head.style.marginTop = "12px";
          const table = make("div", "table");
          pet.traits.forEach(([name, value]) => table.append(span(name, "dim"), span(value)));
          block(table);
          out(cmd(`pet ${pet.kind}`), "  ", cmd(`feed ${pet.kind}`), "  ", cmd(`pets ${pet.kind} ${pet.enabled ? "off" : "on"}`));
          return true;
        };
        if (!who) {
          P.list().forEach((pet, i) => card(pet, i === 0));
          out(span("Drag them to pick them up, throw them, or click one to pat it.", "dim")).style.marginTop = "12px";
          out(span("Tip your phone, or shove the window hard, and they slide. See ", "dim"), cmd("tilt"), span(".", "dim"));
          return true;
        }
        const found = P.find(who.toLowerCase());
        if (!found) return err(`pets: no pet called '${who}'. There's `, cmd("pets panda"), " and ", cmd("pets cat"));
        if (!choice) return card(P.list().find((p) => p.kind === found.kind), true);
        if (choice !== "on" && choice !== "off") {
          return err("pets: use ", cmd(`pets ${found.kind} on`), " or ", cmd(`pets ${found.kind} off`));
        }
        P.set(found.kind, choice === "on");
        if (choice === "on") out(`${found.name} is out. Look up.`);
        else out(`${found.name} went to bed. `, cmd(`pets ${found.kind} on`), " brings it back.");
        return true;
      },
    },

    pet: {
      desc: "pat a pet",
      usage: "pet [panda | cat]",
      options: () => ["panda", "cat"],
      run([who]) {
        const P = window.Toys && window.Toys.pets;
        if (!P) return err("pet: there's nobody here.");
        const found = who && P.find(who.toLowerCase());
        if (who && !found) return err(`pet: no pet called '${who}'. Try `, cmd("pets"));
        const patted = (found ? [found.kind] : P.kinds).filter((kind) => P.pat(kind));
        if (!patted.length) return err("pet: nobody to pat right now (put away, or mid-air). Try ", cmd("pets"));
        out("♥");
        return true;
      },
    },

    feed: {
      desc: "give the pets a snack",
      usage: "feed [panda | cat]",
      options: () => ["panda", "cat"],
      run([who]) {
        const P = window.Toys && window.Toys.pets;
        if (!P) return err("feed: there's nobody here.");
        const found = who && P.find(who.toLowerCase());
        if (who && !found) return err(`feed: no pet called '${who}'. Try `, cmd("pets"));
        const fed = (found ? [found.kind] : P.kinds).filter((kind) => P.feed(kind));
        if (!fed.length) return err("feed: nobody can eat right now (put away, or mid-air). Try ", cmd("pets"));
        fed.forEach((kind) =>
          out(kind === "panda" ? "Bao gets a stalk of bamboo. Crunch." : "Mochi gets a fish. Gone in seconds.")
        );
        return true;
      },
    },

    panda: { hidden: true, run: ([choice]) => commands.pets.run(["panda", choice]) },

    tilt: {
      desc: "tip your phone and the pets slide",
      run() {
        const P = window.Toys && window.Toys.pets;
        if (!P || !P.tilt) return err("tilt: the pets aren't here.");
        // The angle right now, kept up to date for a while
        const live = () => {
          const { slides } = P.tilt.reading();
          const row = out("");
          const show = () => {
            const r = P.tilt.reading();
            const side = r.degrees > 0 ? "right side down" : "left side down";
            const text = Math.abs(r.degrees) < 2 ? "Tilt is on. Level right now: tip it sideways." : `Tilt is on: ${Math.abs(r.degrees)}° ${side}.`;
            row.replaceChildren(document.createTextNode(text)); // fresh text: the typing animation keeps hold of the old
          };
          show();
          const timer = setInterval(show, 200);
          setTimeout(() => clearInterval(timer), 20000);
          out(span(`Bao slides once it's tipped past ${slides.panda}°, Mochi past ${slides.cat}°.`, "dim"));
          return true;
        };
        const state = P.tilt.state();
        if (state === "on") return live();
        if (state === "ask") {
          // iPhones ask first, and only straight after a tap: try now (Enter
          // counts), and leave a button in case it was too late
          const allow = make("button", "cmd", "allow tilt");
          allow.type = "button";
          const row = out("Your phone needs your OK first: ", allow);
          const ask = () =>
            P.tilt.ask().then((ok) => {
              if (!ok) return;
              row.remove();
              live();
            });
          allow.addEventListener("click", ask);
          ask();
          return true;
        }
        if (window.matchMedia("(pointer: coarse)").matches) {
          out("No readings from this phone's tilt sensor yet. Reload the page and tip it again.");
          out(span("If it stays like this, this browser isn't sharing the sensor with web pages.", "dim"));
          return true;
        }
        out("This screen can't feel tilt, but you can shove the window: drag it fast and stop dead, and the pets keep going.");
        out(span("On a phone or tablet, tip it and they slide to the low side.", "dim"));
        return true;
      },
    },

    screensaver: {
      desc: "start the screensaver now",
      run() {
        if (!window.Toys) return err("screensaver: not available.");
        out(span("Press any key or move the mouse to come back.", "dim"));
        window.Toys.saver.start();
      },
    },

    date: {
      desc: "today's date",
      run() {
        out(new Date().toString());
      },
    },

    echo: {
      desc: "say something back",
      run(args) {
        out(args.join(" "));
      },
    },

    man: {
      desc: "how to use a command",
      usage: "man <command>",
      fill: "man ",
      options: () => Object.keys(commands).filter((n) => !commands[n].hidden),
      run([name]) {
        if (!name) return err("What manual page do you want? Try ", cmd("man ls"));
        const c = commands[name.toLowerCase()];
        if (!c || c.hidden) return err(`No manual entry for ${name}`);
        out(span("NAME", "hl"));
        out(`    ${name} - ${c.desc}`);
        out(span("USAGE", "hl"));
        out(`    ${c.usage || name}`);
      },
    },

    help: {
      desc: "this list",
      run() {
        const table = make("div", "table");
        Object.entries(commands)
          .filter(([, c]) => !c.hidden)
          .forEach(([name, c]) => table.append(c.fill ? fill(name, c.fill) : cmd(name), span(c.desc, "dim")));
        block(table);
        out(span("Click a command or type it. Tab completes names, ↑ ↓ bring back earlier commands. Any key skips the typing.", "dim")).style.marginTop = "10px";
      },
    },

    exit: {
      desc: "log out (and straight back in)",
      run() {
        out("logout");
        return (async () => {
          await wait(700);
          log.replaceChildren();
          cwd = [];
          renderPrompt();
          setRoute("");
          await boot({ full: false });
        })();
      },
    },

    sudo: {
      hidden: true,
      run: () => err(`${USER} is not in the sudoers file. This incident will be reported.`),
    },

    ll: { hidden: true, run: (args) => commands.ls.run(["-l", ...args]) },
    la: { hidden: true, run: (args) => commands.ls.run(["-a", ...args]) },
  };

  ["rm", "mv", "cp", "touch", "mkdir", "rmdir", "chmod", "vim", "vi", "nano", "emacs"].forEach(
    (name) => (commands[name] = readOnly(name))
  );

  /* --- Running a line ----------------------------------------------------- */

  function tokens(text) {
    return (text.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((t) => t.replace(/^(["'])(.*)\1$/, "$2"));
  }

  // Runs one command. Returns false if it failed, or a promise if it
  // carries on after printing (like exit).
  function runOne(text) {
    const [name, ...args] = tokens(text);
    if (!name) return true;
    const command = commands[name.toLowerCase()];
    if (command) return command.run(args);

    // A project name on its own opens it
    if (!name.includes("/") && resolve(`~/projects/${name}`).node) return commands.open.run([name]);

    const { node } = resolve(name);
    if (node) {
      const hint = node.type === "dir" ? `cd ${name}` : node.kind === "image" ? `open ${name}` : `cat ${name}`;
      return err(`bash: ${name}: Permission denied. Did you mean `, cmd(hint), "?");
    }
    return err(`bash: ${name}: command not found. Type `, cmd("help"), " to see what you can do.");
  }

  async function execute(text, { typed = false } = {}) {
    if (typed) await typeCommand(text);
    const line = echoLine(text);
    lastLine = line;
    // "a && b" stops at the first failure; "a ; b" runs both
    for (const group of text.split(/\s*;\s*/)) {
      for (const part of group.split(/\s*&&\s*/)) {
        const mark = log.lastChild;
        let result = runOne(part);
        await reveal(nodesAfter(mark));
        if (result && typeof result.then === "function") result = await result;
        // The desktop pets react to commands (see pets.js)
        const [ran = ""] = tokens(part);
        window.dispatchEvent(new CustomEvent("shell:command", { detail: { name: ran.toLowerCase(), ok: result !== false } }));
        if (result === false) break;
      }
    }
    replaceRoute = false;
    renderPrompt();
  }

  /* --- Boot and welcome --------------------------------------------------- */

  // First visit of a session: a short boot log and a login. After that
  // (and after exit) just the login and welcome.
  async function boot({ full }) {
    lastLine = null;
    if (full) {
      await say(() => out(span("shafick-os 2.0 ", "hl"), span("tty1   (press any key to skip)", "dim")), SPEED_BOOT);
      for (const step of ["Mounted ~/projects", "Loaded fonts", "Started keyboard sounds", "Reached target portfolio"]) {
        await wait(110 + Math.random() * 200);
        await say(() => out(span("[  ", "dim"), span("OK", "ok"), span("  ] ", "dim"), step), SPEED_BOOT);
      }
      await wait(120);
      const bar = out("");
      for (let k = 0; k <= 24; k++) {
        if (skipping) break;
        bar.textContent = `[${"#".repeat(k)}${".".repeat(24 - k)}] ${Math.round((k / 24) * 100)}%`;
        bar.append(cursor);
        follow();
        await wait(28);
      }
      bar.textContent = `[${"#".repeat(24)}] 100%`;
      await wait(300);
      out("").style.minHeight = "1em";
    }

    const login = out(span(`${HOST} login: `, "dim"));
    await typeInto(login, USER);
    await wait(180);
    if (full) {
      out(span("Password: ", "dim")).append(cursor);
      await wait(550);
      cursor.remove();
    }
    await motd();
  }

  async function motd() {
    let last = null;
    try {
      last = localStorage.getItem(LOGIN_KEY);
      localStorage.setItem(LOGIN_KEY, new Date().toString().slice(0, 24));
    } catch (e) {
      /* storage blocked */
    }

    await say(() => {
      out(span(last ? `Last login: ${last}` : "First login. Welcome.", "dim"));
      const box = make("div", "motd");
      box.style.marginTop = "12px";
      resolve("~/.motd").node.el.childNodes.forEach((child) => box.append(child.cloneNode(true)));
      block(box);
      const hint = out(
        span("Type ", "dim"),
        cmd("help"),
        span(" to see what you can do, or start with ", "dim"),
        cmd("about"),
        "  ",
        cmd("projects"),
        "  ",
        cmd("contact")
      );
      hint.classList.add("hint");
      hint.style.marginTop = "14px";
    }, SPEED_MOTD);
  }

  /* --- History ------------------------------------------------------------ */

  let hist = [];
  try {
    hist = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch (e) {
    hist = [];
  }
  let histIndex = hist.length;

  function remember(text) {
    if (text && text !== hist[hist.length - 1]) hist.push(text);
    hist = hist.slice(-100);
    histIndex = hist.length;
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(hist));
    } catch (e) {
      /* storage blocked: history lasts until you leave */
    }
  }

  /* --- Tab completion ----------------------------------------------------- */

  function pathOptions(word) {
    const cut = word.lastIndexOf("/") + 1;
    const dirPart = word.slice(0, cut);
    const { node } = resolve(dirPart || ".");
    if (!node || node.type !== "dir") return [];
    const wantHidden = word.slice(cut).startsWith(".");
    return visible(node, wantHidden).map((c) => ({
      full: dirPart + c.name + (c.type === "dir" ? "/" : ""),
      label: c.name + (c.type === "dir" ? "/" : ""),
      end: c.type === "dir" ? "" : " ",
    }));
  }

  function complete() {
    const words = input.value.split(" ");
    const word = words[words.length - 1];
    let options;
    if (words.length === 1) {
      options = Object.keys(commands)
        .filter((n) => !commands[n].hidden)
        .map((n) => ({ full: n, label: n, end: " " }));
    } else {
      const c = commands[words[0].toLowerCase()];
      options = c && c.options ? c.options().map((o) => ({ full: o, label: o, end: " " })) : pathOptions(word);
    }

    const matches = options.filter((o) => o.full.startsWith(word));
    if (!matches.length) return;

    const replaceWord = (text) => {
      words[words.length - 1] = text;
      input.value = words.join(" ");
      syncInput();
    };

    if (matches.length === 1) return replaceWord(matches[0].full + matches[0].end);

    let prefix = matches[0].full;
    matches.forEach((m) => {
      while (!m.full.startsWith(prefix)) prefix = prefix.slice(0, -1);
    });
    if (prefix.length > word.length) return replaceWord(prefix);

    // Nothing more to add: show the choices, like pressing Tab twice in bash
    const line = echoLine(input.value);
    const row = make("div", "ls");
    matches.forEach((m) => row.append(span(m.label)));
    block(row);
    settle(line);
  }

  /* --- The prompt line ---------------------------------------------------- */

  // Draws what you typed, with the block cursor where the real caret is
  function syncInput() {
    const value = input.value;
    const focused = document.activeElement === input;
    const at = focused && input.selectionStart != null ? input.selectionStart : value.length;
    before.textContent = value.slice(0, at);
    caret.textContent = value[at] || "\u00a0";
    after.textContent = value.slice(at + 1);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (busy) return;
    const text = input.value;
    input.value = "";
    syncInput();
    remember(text.trim());
    schedule(() => execute(text));
  });

  input.addEventListener("keydown", (event) => {
    if (busy) return;
    if (window.Sound && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (event.key === "Enter") window.Sound.key("enter");
      else if (event.key === "Backspace" || event.key === "Delete") window.Sound.key("back");
      else if (event.key === " ") window.Sound.key("space");
      else if (event.key.length === 1) window.Sound.key("key");
    }

    if (event.key === "Tab") {
      event.preventDefault();
      complete();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!hist.length) return;
      histIndex = Math.max(0, histIndex - 1);
      input.value = hist[histIndex];
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      histIndex = Math.min(hist.length, histIndex + 1);
      input.value = hist[histIndex] || "";
    } else if (event.key === "Escape") {
      input.value = "";
    } else if (event.ctrlKey && event.key.toLowerCase() === "l") {
      event.preventDefault();
      log.replaceChildren();
    } else if (event.ctrlKey && event.key.toLowerCase() === "u") {
      event.preventDefault();
      input.value = input.value.slice(input.selectionStart);
      input.setSelectionRange(0, 0);
    } else if (event.ctrlKey && event.key.toLowerCase() === "c" && input.selectionStart === input.selectionEnd) {
      event.preventDefault();
      settle(echoLine(input.value + "^C"));
      input.value = "";
    }
    requestAnimationFrame(syncInput);
  });

  ["input", "select", "click", "keyup"].forEach((type) => input.addEventListener(type, syncInput));
  input.addEventListener("input", () => (screen.scrollTop = screen.scrollHeight));
  input.addEventListener("focus", () => {
    term.classList.add("is-focused");
    syncInput();
  });
  input.addEventListener("blur", () => term.classList.remove("is-focused"));

  // While something types, any key finishes it (browser shortcuts still work)
  window.addEventListener(
    "keydown",
    (event) => {
      if (!busy || !windowOpen()) return;
      if (["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(event.key)) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() !== "c") return;
      skip();
      event.preventDefault();
      event.stopPropagation();
    },
    true
  );

  // Otherwise typing anywhere goes to the prompt
  window.addEventListener("keydown", (event) => {
    if (busy || !windowOpen() || event.target === input) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.key.length === 1 && event.key !== " ") input.focus({ preventScroll: true });
  });

  // A click on the screen while typing finishes it
  screen.addEventListener("pointerdown", skip);

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-run], [data-fill]");
    if (button) {
      event.preventDefault();
      if (button.dataset.fill != null) {
        skip();
        input.value = button.dataset.fill;
        if (!busy) input.focus({ preventScroll: true });
        input.setSelectionRange(input.value.length, input.value.length);
        syncInput();
        screen.scrollTop = screen.scrollHeight;
        return;
      }
      const text = button.dataset.run;
      remember(text);
      schedule(() => execute(text, { typed: true }));
      return;
    }
    if (event.target.closest("a, button, input")) return;
    if (!busy && event.target.closest(".screen") && !String(window.getSelection())) input.focus({ preventScroll: true });
  });

  window.addEventListener("popstate", () => {
    const c = routeCommand(location.hash);
    if (!c) return;
    replaceRoute = true;
    schedule(() => execute(c, { typed: true }));
  });

  /* --- Window buttons: close, minimize, maximize -------------------------- */

  // The terminal is a centred window on the desktop. Green zooms it to fill
  // the screen and asks the browser for full screen too; green again (or
  // Esc, leaving full screen) puts it back.
  const maxButton = document.querySelector('[data-window="maximize"]');
  const canFullscreen = document.fullscreenEnabled && root.requestFullscreen;

  function windowOpen() {
    return !term.classList.contains("is-minimized") && !term.classList.contains("is-closed");
  }

  function message(...lines) {
    desktopMsg.replaceChildren(...lines);
  }

  function hideTerminal(state) {
    skip();
    // How far the window's bottom edge is from the dock icon, so it
    // shrinks into the icon rather than into thin air
    const win = term.getBoundingClientRect();
    const icon = dockIcon.getBoundingClientRect();
    term.style.setProperty("--to-dock", `${icon.top + icon.height / 2 - win.bottom}px`);
    term.classList.add(state);
    term.inert = true;
    desktop.inert = false;
    desktop.classList.add("show-dock");
    input.blur();
    setTimeout(() => dockIcon.focus({ preventScroll: true }), 420);
  }

  function minimize() {
    hideTerminal("is-minimized");
    message(make("p", null, "Terminal minimized."), make("p", "dim", "Click it in the dock to bring it back."));
  }

  // Browsers only let a page close a tab that the page opened itself, so
  // when this tab stays open the desktop says so and offers a fresh one.
  function close() {
    hideTerminal("is-closed");
    dockIcon.dataset.running = "false";
    message(make("p", null, "[Process completed]"));
    setMaximized(false);
    setTimeout(() => {
      window.close();
      setTimeout(() => {
        desktopMsg.append(
          make(
            "p",
            "dim",
            "Your browser only lets a site close tabs it opened itself, so this one stays. Close it with Ctrl+W (Cmd+W on a Mac), or open a fresh terminal from the dock."
          )
        );
      }, 200);
    }, 300);
  }

  function restore() {
    if (windowOpen()) return;
    const wasClosed = term.classList.contains("is-closed");
    term.classList.remove("is-minimized", "is-closed");
    term.inert = false;
    desktop.inert = true;
    desktop.classList.remove("show-dock");
    dockIcon.dataset.running = "true";
    message();
    if (wasClosed) {
      // A new window starts a new session, back in the middle at its normal size
      resetGeo();
      log.replaceChildren();
      cwd = [];
      renderPrompt();
      setRoute("");
      schedule(() => boot({ full: false }));
    } else if (finePointer && !busy) {
      input.focus({ preventScroll: true });
    }
  }

  function setMaximized(on) {
    term.classList.toggle("is-max", on);
    maxButton.setAttribute("aria-pressed", String(on));
    maxButton.setAttribute("aria-label", on ? "Restore terminal size" : "Maximize terminal");
    maxButton.querySelector("span").textContent = on ? "−" : "+";
    // Full screen is a bonus: if the browser says no, the window still fills the page
    if (on && canFullscreen && !document.fullscreenElement) root.requestFullscreen().catch(() => {});
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  const toggleMaximized = () => setMaximized(!term.classList.contains("is-max"));

  // Leaving full screen with Esc also puts the window back
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && term.classList.contains("is-max")) setMaximized(false);
  });

  const ACTIONS = { close, minimize, maximize: toggleMaximized };
  document.querySelectorAll("[data-window]").forEach((b) =>
    b.addEventListener("click", () => ACTIONS[b.dataset.window]())
  );

  // Double-clicking the title bar zooms, like a desktop app
  $("titlebar").addEventListener("dblclick", (event) => {
    if (!event.target.closest("button")) toggleMaximized();
  });

  dockIcon.addEventListener("click", restore);

  /* --- Moving and resizing the window ------------------------------------- */

  // Drag the title bar to move the window; drag an edge or corner to resize
  // it. Where you leave it is remembered. Not on phones, where the window
  // fills the screen anyway.
  const GEO_KEY = "ms-term-window";
  const MIN_W = 380;
  const MIN_H = 260;
  const KEEP_VISIBLE = 120; // px of the window that always stays on screen
  const narrow = window.matchMedia("(max-width: 560px)");
  const titlebar = $("titlebar");
  let geo = null; // { x, y, w, h } once moved or resized

  ["n", "s", "e", "w", "ne", "nw", "se", "sw"].forEach((dir) => {
    const handle = make("div", `resize resize--${dir}`);
    handle.dataset.resize = dir;
    handle.setAttribute("aria-hidden", "true");
    term.append(handle);
  });

  function clampGeo(g) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(Math.max(g.w, MIN_W), vw);
    const h = Math.min(Math.max(g.h, MIN_H), vh);
    return {
      w,
      h,
      // Some of it can hang off the sides, but the title bar stays reachable
      x: Math.min(Math.max(g.x, KEEP_VISIBLE - w), vw - KEEP_VISIBLE),
      y: Math.min(Math.max(g.y, 0), vh - 40),
    };
  }

  function applyGeo() {
    const free = Boolean(geo) && !narrow.matches;
    term.classList.toggle("is-free", free);
    if (!free) return;
    term.style.setProperty("--x", `${geo.x}px`);
    term.style.setProperty("--y", `${geo.y}px`);
    term.style.setProperty("--w", `${geo.w}px`);
    term.style.setProperty("--h", `${geo.h}px`);
  }

  function resetGeo() {
    geo = null;
    applyGeo();
    try {
      localStorage.removeItem(GEO_KEY);
    } catch (e) {
      /* nothing saved */
    }
  }

  function saveGeo() {
    try {
      localStorage.setItem(GEO_KEY, JSON.stringify(geo));
    } catch (e) {
      /* storage blocked: lasts until you leave */
    }
  }

  // Follows the pointer from pointerdown to pointerup
  function track(event, el, onMove) {
    event.preventDefault();
    el.setPointerCapture(event.pointerId);
    root.classList.add("is-dragging");
    const before = JSON.stringify(geo);
    const move = (e) => onMove(e.clientX - event.clientX, e.clientY - event.clientY, e);
    const end = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      root.classList.remove("is-dragging");
      if (JSON.stringify(geo) !== before) saveGeo();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  titlebar.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || narrow.matches || event.target.closest("button")) return;
    let start = null; // set once the pointer has really moved
    track(event, titlebar, (dx, dy, e) => {
      if (!start) {
        if (Math.hypot(dx, dy) < 4) return; // a click or double-click, not a drag
        const r = term.getBoundingClientRect();
        if (term.classList.contains("is-max")) {
          // Dragging a zoomed window: it goes back to its normal size, with
          // the same spot of the title bar under the pointer
          const w = geo ? geo.w : Math.min(920, window.innerWidth - 56);
          const h = geo ? geo.h : Math.min(600, window.innerHeight - 56);
          setMaximized(false);
          start = { x: event.clientX - w * ((event.clientX - r.left) / r.width), y: 0, w, h };
        } else {
          start = { x: r.left, y: r.top, w: r.width, h: r.height };
        }
      }
      geo = clampGeo({ ...start, x: start.x + dx, y: start.y + dy });
      applyGeo();
    });
  });

  term.addEventListener("pointerdown", (event) => {
    const handle = event.target.closest("[data-resize]");
    if (!handle || event.button !== 0 || narrow.matches) return;
    const dir = handle.dataset.resize;
    const r = term.getBoundingClientRect();
    const start = { x: r.left, y: r.top, w: r.width, h: r.height };
    geo = { ...start };
    applyGeo();
    track(event, handle, (dx, dy) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let { x, y, w, h } = start;
      if (dir.includes("e")) w = Math.min(start.w + dx, vw - x);
      if (dir.includes("s")) h = Math.min(start.h + dy, vh - y);
      if (dir.includes("w")) {
        x = Math.max(0, Math.min(start.x + dx, start.x + start.w - MIN_W));
        w = start.x + start.w - x;
      }
      if (dir.includes("n")) {
        y = Math.max(0, Math.min(start.y + dy, start.y + start.h - MIN_H));
        h = start.y + start.h - y;
      }
      geo = { x, y, w: Math.max(w, MIN_W), h: Math.max(h, MIN_H) };
      applyGeo();
    });
  });

  // Keep it on screen when the browser window changes size
  window.addEventListener("resize", () => {
    if (!geo) return;
    geo = clampGeo(geo);
    applyGeo();
  });
  narrow.addEventListener("change", applyGeo);

  try {
    const saved = JSON.parse(localStorage.getItem(GEO_KEY));
    if (saved && [saved.x, saved.y, saved.w, saved.h].every(Number.isFinite)) geo = clampGeo(saved);
  } catch (e) {
    geo = null;
  }
  applyGeo();

  /* --- Theme colour and clock --------------------------------------------- */

  function syncThemeColor() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(root).getPropertyValue("--bg").trim();
  }

  const clock = $("clock");
  function tick() {
    clock.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  }

  /* --- Start -------------------------------------------------------------- */

  if (!THEMES.includes(root.dataset.theme || "default")) delete root.dataset.theme;
  syncThemeColor();
  tick();
  setInterval(tick, 15000);

  let firstBoot = true;
  try {
    firstBoot = !sessionStorage.getItem(BOOT_KEY);
    sessionStorage.setItem(BOOT_KEY, "1");
  } catch (e) {
    /* storage blocked: boot every time */
  }

  renderPrompt();
  form.hidden = false;
  syncInput();

  schedule(() => boot({ full: firstBoot }));
  const first = routeCommand(location.hash);
  if (first) schedule(() => execute(first, { typed: true }));
  chain.then(() => (replaceRoute = false));

  window.Shell = {
    run: (text, opts) => schedule(() => execute(text, opts)),
    skip,
    get busy() {
      return busy;
    },
  };
})();
