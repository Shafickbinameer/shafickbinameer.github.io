/*
 * Pages for the Web Browser window (js/desk.js) from sites that won't be
 * shown inside another page.
 *
 * GitHub and npm refuse to appear in a frame, but they do let any website
 * read their public data. So for a GitHub profile or repository, and an
 * npm package or user, the browser builds the page itself from that data.
 * LinkedIn lets other sites do neither, so its page for me is made from
 * the files on this computer (about.txt and contact.txt).
 *
 * Sites.view(url) gives { title, load() } for a page it can build, where
 * load() resolves to the page; or null, and the browser does what it did.
 */
(() => {
  "use strict";

  /* --- Helpers ---------------------------------------------------------- */

  function make(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function link(href, text, cls) {
    const a = make("a", cls, text);
    a.href = href;
    return a;
  }

  const num = (n) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
  const bytes = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} kB`);
  const monthYear = (d) => new Date(d).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const day = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

  function ago(d) {
    const s = (Date.now() - new Date(d)) / 1000;
    const steps = [
      [60, "second"],
      [60, "minute"],
      [24, "hour"],
      [30, "day"],
      [12, "month"],
      [Infinity, "year"],
    ];
    let v = s;
    for (const [size, unit] of steps) {
      if (v < size) {
        const n = Math.max(1, Math.floor(v));
        return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
      }
      v /= size;
    }
    return "";
  }

  // `backticks` in a description become code, the rest stays text
  function richText(el, text) {
    String(text || "")
      .split(/`([^`]+)`/)
      .forEach((part, i) => el.append(i % 2 ? make("code", null, part) : part));
    return el;
  }

  // A row of little facts: [label, value] pairs, skipping empty ones
  function facts(pairs, cls = "site__facts") {
    const dl = make("dl", cls);
    pairs
      .filter(([, v]) => v != null && v !== "")
      .forEach(([k, v]) => {
        const box = make("div");
        const dd = make("dd");
        dd.append(v);
        box.append(make("dt", null, k), dd);
        dl.append(box);
      });
    return dl;
  }

  function chips(words) {
    const ul = make("ul", "site__chips");
    words.forEach((w) => ul.append(make("li", null, w)));
    return ul;
  }

  // The strip along the top: where this page came from, and the real thing
  function sourceBar(text, url, label) {
    const bar = make("div", "site__source");
    const open = make("button", "btn", `${label} ↗`);
    open.type = "button";
    open.addEventListener("click", () => window.open(url, "_blank", "noopener"));
    bar.append(make("span", null, text), open);
    return bar;
  }

  function section(title, ...content) {
    const s = make("section", "site__section");
    s.append(make("h2", null, title), ...content);
    return s;
  }

  /* --- Fetching, with a memory for this visit ------------------------------ */

  class SiteError extends Error {}

  async function get(url, { accept, as = "json", site = "The site" } = {}) {
    const key = `ms-web:${as}:${url}`;
    try {
      const hit = sessionStorage.getItem(key);
      if (hit) return JSON.parse(hit);
    } catch (e) {
      /* nothing remembered */
    }
    let res;
    try {
      res = await fetch(url, { headers: accept ? { Accept: accept } : {} });
    } catch (e) {
      throw new SiteError(`${site} couldn't be reached. Are you online?`);
    }
    if (!res.ok) {
      if ((res.status === 403 || res.status === 429) && res.headers.get("x-ratelimit-remaining") === "0") {
        const reset = new Date(Number(res.headers.get("x-ratelimit-reset")) * 1000);
        throw new SiteError(`GitHub answers 60 requests an hour from each visitor, and they're used up until ${reset.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`);
      }
      if (res.status === 404) throw new SiteError(`${site} says there's nothing at this address.`);
      throw new SiteError(`${site} answered with an error (${res.status}).`);
    }
    const data = as === "text" ? await res.text() : await res.json();
    try {
      sessionStorage.setItem(key, JSON.stringify(data));
    } catch (e) {
      /* too big to remember: fetched again next time */
    }
    return data;
  }

  /* --- A README from GitHub, made safe to show ----------------------------- */

  const KEEP = new Set("a abbr b blockquote br code dd del details div dl dt em h1 h2 h3 h4 h5 h6 hr i img kbd li mark ol p pre q s samp small span strong sub summary sup table tbody td tfoot th thead tr tt u ul article figure figcaption".split(" "));
  const DROP = new Set("script style iframe frame object embed form input button textarea select svg math link meta template noscript source audio video canvas".split(" "));
  const ATTRS = new Set(["alt", "title", "width", "height", "align", "colspan", "rowspan", "start", "open", "dir"]);

  function absolute(value, base, schemes) {
    try {
      const u = new URL(value, base);
      return schemes.includes(u.protocol) ? u.href : null;
    } catch (e) {
      return null;
    }
  }

  // Rebuilds the README element by element, keeping only plain document
  // tags and attributes: no scripts, styles, forms or event handlers
  function cleanReadme(html, repoUrl, branch) {
    const blob = `${repoUrl}/blob/${branch}/`;
    const raw = `${repoUrl}/raw/${branch}/`;
    const doc = new DOMParser().parseFromString(html, "text/html");
    const out = make("div", "web__md");

    const walk = (from, to) => {
      from.childNodes.forEach((n) => {
        if (n.nodeType === Node.TEXT_NODE) return to.append(n.textContent);
        if (n.nodeType !== Node.ELEMENT_NODE) return;
        const tag = n.tagName.toLowerCase();
        if (DROP.has(tag)) return;
        // The little link icon by each heading: keep its name, for #links
        if (tag === "a" && n.classList.contains("anchor")) {
          if (n.id && to !== out && !to.id) to.id = n.id;
          return;
        }
        if (!KEEP.has(tag)) return walk(n, to);
        const el = document.createElement(tag);
        [...n.attributes].forEach(({ name, value }) => {
          if (name === "href") {
            const href = value.startsWith("#") ? value : absolute(value, blob, ["http:", "https:", "mailto:"]);
            if (href) el.setAttribute("href", href);
          } else if (name === "src" && tag === "img") {
            const src = absolute(value, raw, ["https:"]);
            if (src) el.setAttribute("src", src);
          } else if (name === "id" && value.startsWith("user-content-")) {
            el.id = value;
          } else if (ATTRS.has(name)) {
            el.setAttribute(name, value);
          }
        });
        if (tag === "img") {
          el.loading = "lazy";
          el.referrerPolicy = "no-referrer";
        }
        to.append(el);
        walk(n, el);
      });
    };

    walk(doc.body, out);
    return out;
  }

  /* --- GitHub ------------------------------------------------------------- */

  const GH = "https://api.github.com";
  const GH_HTML = "application/vnd.github.html+json";
  const NOT_USERS = new Set("about apps blog collections contact customer-stories enterprise explore features issues login logout marketplace new notifications orgs pricing pulls search settings signup sponsors topics trending".split(" "));

  // A dot in the colour GitHub gives each language
  const LANG_COLOURS = { JavaScript: "#f1e05a", TypeScript: "#3178c6", CSS: "#563d7c", HTML: "#e34c26", PHP: "#4f5d95", Dart: "#00b4ab", Vue: "#41b883", Python: "#3572a5", Shell: "#89e051", SCSS: "#c6538c", Java: "#b07219", Go: "#00add8", Rust: "#dea584" };

  function langDot(lang) {
    const s = make("span", "site__lang");
    const dot = make("span", "site__dot");
    dot.style.background = LANG_COLOURS[lang] || "#8a8a8a";
    s.append(dot, lang);
    return s;
  }

  const ghSource = (url) => sourceBar("Built from GitHub's public data: GitHub won't show its own pages inside another site.", url, "Open on github.com");

  async function githubUser(login) {
    const [user, repos] = await Promise.all([
      get(`${GH}/users/${login}`, { site: "GitHub" }),
      get(`${GH}/users/${login}/repos?per_page=100&sort=pushed`, { site: "GitHub" }),
    ]);
    const el = make("article", "site site--gh");
    el.append(ghSource(user.html_url));

    const head = make("header", "site__head");
    const avatar = make("img", "site__avatar");
    avatar.src = user.avatar_url;
    avatar.alt = "";
    avatar.referrerPolicy = "no-referrer";
    const who = make("div", "site__who");
    who.append(make("h1", null, (user.name || user.login).trim()), make("p", "site__handle", user.login));
    if (user.bio) who.append(make("p", "site__bio", user.bio.trim()));
    who.append(
      facts([
        ["Followers", num(user.followers)],
        ["Following", num(user.following)],
        ["Repositories", num(user.public_repos)],
        ["Works at", user.company],
        ["Lives in", user.location],
        ["Joined", monthYear(user.created_at)],
      ])
    );
    if (user.blog) who.append(link(absolute(user.blog, "https://x.invalid/", ["http:", "https:"]) || user.blog, user.blog, "site__web"));
    head.append(avatar, who);
    el.append(head);

    const list = make("ul", "site__list");
    repos.forEach((r) => {
      const li = make("li");
      const title = make("p", "site__item-title");
      title.append(link(r.html_url, r.name));
      if (r.fork) title.append(make("span", "site__badge", "Fork"));
      if (r.archived) title.append(make("span", "site__badge", "Archived"));
      li.append(title);
      if (r.description) li.append(richText(make("p", "site__desc"), r.description));
      const meta = make("p", "site__meta");
      if (r.language) meta.append(langDot(r.language));
      meta.append(make("span", null, `★ ${num(r.stargazers_count)}`), make("span", null, `Forks ${num(r.forks_count)}`), make("span", null, `Updated ${ago(r.pushed_at)}`));
      li.append(meta);
      list.append(li);
    });
    el.append(section(`Repositories (${repos.length})`, repos.length ? list : make("p", "site__empty", "No public repositories yet.")));
    return el;
  }

  async function githubRepo(owner, name) {
    const base = `${GH}/repos/${owner}/${name}`;
    const repo = await get(base, { site: "GitHub" });
    const [langs, readme] = await Promise.all([
      get(`${base}/languages`, { site: "GitHub" }).catch(() => ({})),
      get(`${base}/readme`, { accept: GH_HTML, as: "text", site: "GitHub" }).catch((e) => (e.message.includes("nothing at this address") ? "" : Promise.reject(e))),
    ]);

    const el = make("article", "site site--gh");
    el.append(ghSource(repo.html_url));

    const head = make("header", "site__head site__head--repo");
    const who = make("div", "site__who");
    const h1 = make("h1");
    h1.append(link(repo.owner.html_url, repo.owner.login, "site__owner"), " / ", make("strong", null, repo.name));
    who.append(h1);
    if (repo.description) who.append(richText(make("p", "site__bio"), repo.description));
    if (repo.homepage) who.append(link(repo.homepage, repo.homepage.replace(/^https?:\/\//, "").replace(/\/$/, ""), "site__web"));
    if (repo.topics && repo.topics.length) who.append(chips(repo.topics));
    who.append(
      facts([
        ["Stars", num(repo.stargazers_count)],
        ["Forks", num(repo.forks_count)],
        ["Watching", num(repo.subscribers_count || repo.watchers_count)],
        ["Open issues", num(repo.open_issues_count)],
        ["Licence", repo.license && repo.license.spdx_id !== "NOASSERTION" ? repo.license.spdx_id : null],
        ["Branch", repo.default_branch],
        ["Updated", ago(repo.pushed_at)],
      ])
    );
    head.append(who);
    el.append(head);

    // Languages: a bar split by how much of each, then the key
    const total = Object.values(langs).reduce((a, b) => a + b, 0);
    if (total) {
      const bar = make("div", "site__langbar");
      const key = make("p", "site__meta");
      Object.entries(langs).forEach(([lang, size]) => {
        const pct = (size / total) * 100;
        if (pct < 0.1) return;
        const part = make("span");
        part.style.width = `${pct}%`;
        part.style.background = LANG_COLOURS[lang] || "#8a8a8a";
        part.title = `${lang} ${pct.toFixed(1)}%`;
        bar.append(part);
        const k = langDot(lang);
        k.append(make("span", "site__pct", ` ${pct.toFixed(1)}%`));
        key.append(k);
      });
      el.append(section("Languages", bar, key));
    }

    el.append(section("README.md", readme ? cleanReadme(readme, repo.html_url, repo.default_branch) : make("p", "site__empty", "This repository has no README.")));
    return el;
  }

  function githubView(url) {
    const parts = url.pathname.split("/").filter(Boolean);
    if (!parts.length || NOT_USERS.has(parts[0].toLowerCase())) return null;
    if (parts.length === 1) return { title: `${parts[0]} (GitHub)`, load: () => githubUser(parts[0]) };
    return { title: `${parts[0]}/${parts[1]} (GitHub)`, load: () => githubRepo(parts[0], parts[1]) };
  }

  /* --- npm ---------------------------------------------------------------- */

  const npmSource = (url) => sourceBar("Built from npm's public registry: npm won't show its own pages inside another site.", url, "Open on npmjs.com");
  const npmPage = (name) => `https://www.npmjs.com/package/${name}`;

  // "git+https://github.com/a/b.git" -> "https://github.com/a/b"
  function repoUrl(repository) {
    const raw = typeof repository === "string" ? repository : repository && repository.url;
    if (!raw) return null;
    const m = raw.match(/github\.com[/:]([^/]+)\/([^/#]+?)(?:\.git)?(?:#.*)?$/);
    if (m) return `https://github.com/${m[1]}/${m[2]}`;
    return absolute(raw.replace(/^git\+/, ""), "https://x.invalid/", ["http:", "https:"]);
  }

  async function npmPackage(name) {
    const enc = name.replace("/", "%2F");
    const [pkg, downloads] = await Promise.all([
      get(`https://registry.npmjs.org/${enc}`, { site: "npm" }),
      get(`https://api.npmjs.org/downloads/point/last-week/${name}`, { site: "npm" }).catch(() => null),
    ]);
    const latest = pkg["dist-tags"] && pkg["dist-tags"].latest;
    const v = (latest && pkg.versions[latest]) || {};
    const repo = repoUrl(pkg.repository || v.repository);
    const gh = repo && repo.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)$/);

    const el = make("article", "site site--npm");
    el.append(npmSource(npmPage(name)));

    const head = make("header", "site__head site__head--repo");
    const who = make("div", "site__who");
    const h1 = make("h1", null, pkg.name);
    h1.append(make("span", "site__badge", latest ? `v${latest}` : "unpublished"));
    who.append(h1);
    if (pkg.description) who.append(make("p", "site__bio", pkg.description));

    const install = make("div", "site__install");
    const cmd = make("code", null, `npm i ${pkg.name}`);
    const copy = make("button", "btn", "Copy");
    copy.type = "button";
    copy.addEventListener("click", () => {
      navigator.clipboard.writeText(cmd.textContent).then(
        () => (copy.textContent = "Copied"),
        () => (copy.textContent = "Select it")
      );
      setTimeout(() => (copy.textContent = "Copy"), 1600);
    });
    install.append(make("span", "site__prompt", "C:\\>"), cmd, copy);
    who.append(install);

    who.append(
      facts([
        ["Weekly downloads", downloads ? num(downloads.downloads) : null],
        ["Version", latest],
        ["Licence", pkg.license || v.license],
        ["Unpacked size", v.dist && v.dist.unpackedSize ? bytes(v.dist.unpackedSize) : null],
        ["Dependencies", String(Object.keys(v.dependencies || {}).length)],
        ["Versions", String(Object.keys(pkg.versions || {}).length)],
        ["Last publish", pkg.time && latest ? ago(pkg.time[latest]) : null],
      ])
    );

    const links = make("p", "site__links");
    if (pkg.homepage) links.append(link(pkg.homepage, "Homepage"));
    if (repo) links.append(link(repo, "Repository"));
    const bugs = pkg.bugs && (pkg.bugs.url || pkg.bugs);
    if (typeof bugs === "string" && /^https?:/.test(bugs)) links.append(link(bugs, "Issues"));
    if (links.childNodes.length) who.append(links);
    if (pkg.keywords && pkg.keywords.length) who.append(chips(pkg.keywords));
    head.append(who);
    el.append(head);

    // The newest versions, with when each went out
    if (pkg.time) {
      const rows = Object.keys(pkg.versions || {})
        .filter((ver) => pkg.time[ver])
        .sort((a, b) => new Date(pkg.time[b]) - new Date(pkg.time[a]))
        .slice(0, 6);
      const table = make("table", "site__table");
      rows.forEach((ver) => {
        const tr = make("tr");
        tr.append(make("td", null, ver), make("td", null, day(pkg.time[ver])));
        table.append(tr);
      });
      if (rows.length) el.append(section("Recent versions", table));
    }

    // The README: as GitHub formats it when the code lives there, or as
    // plain text from the registry
    let readme = null;
    if (gh) {
      readme = await get(`${GH}/repos/${gh[1]}/${gh[2]}/readme`, { accept: GH_HTML, as: "text", site: "GitHub" })
        .then((html) => cleanReadme(html, repo, "HEAD"))
        .catch(() => null);
    }
    if (!readme && pkg.readme) {
      readme = make("pre", "site__plain", pkg.readme);
    }
    el.append(section("Readme", readme || make("p", "site__empty", "This package has no README.")));
    return el;
  }

  async function npmUser(user) {
    const found = await get(`https://registry.npmjs.org/-/v1/search?text=maintainer:${encodeURIComponent(user)}&size=100`, { site: "npm" });
    const mine = found.objects.filter(({ package: p }) => (p.maintainers || []).some((m) => m.username === user) || (p.publisher && p.publisher.username === user));

    const el = make("article", "site site--npm");
    el.append(npmSource(`https://www.npmjs.com/~${user}`));
    const head = make("header", "site__head");
    const avatar = make("span", "site__avatar site__avatar--letter", user[0].toUpperCase());
    const who = make("div", "site__who");
    who.append(make("h1", null, user), make("p", "site__handle", `~${user} on npm`), facts([["Packages", String(mine.length)]]));
    head.append(avatar, who);
    el.append(head);

    const list = make("ul", "site__list");
    mine.forEach(({ package: p }) => {
      const li = make("li");
      const title = make("p", "site__item-title");
      title.append(link(npmPage(p.name), p.name), make("span", "site__badge", `v${p.version}`));
      li.append(title);
      if (p.description) li.append(make("p", "site__desc", p.description));
      li.append(make("p", "site__meta", `Published ${ago(p.date)}`));
      list.append(li);
    });
    el.append(section("Packages", mine.length ? list : make("p", "site__empty", "No packages found.")));
    return el;
  }

  function npmView(url) {
    const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    if (parts[0] === "package" && parts[1]) {
      const name = parts[1].startsWith("@") && parts[2] ? `${parts[1]}/${parts[2]}` : parts[1];
      return { title: `${name} (npm)`, load: () => npmPackage(name) };
    }
    if (parts.length === 1 && parts[0].startsWith("~") && parts[0].length > 1) {
      const user = parts[0].slice(1);
      return { title: `~${user} (npm)`, load: () => npmUser(user) };
    }
    return null;
  }

  /* --- LinkedIn: my profile, from the files on this computer ---------------- */

  const file = (path) => document.querySelector(`#fs [data-path="${path}"]`);

  function fileFacts(path) {
    const out = {};
    const f = file(path);
    if (f) f.querySelectorAll("dt").forEach((dt) => (out[dt.textContent.trim()] = dt.nextElementSibling));
    return out;
  }

  // The LinkedIn address in contact.txt: only that profile is mine to show
  function myLinkedIn() {
    const a = file("contact.txt") && file("contact.txt").querySelector('a[href*="linkedin.com/in/"]');
    return a && new URL(a.href).pathname.split("/").filter(Boolean)[1];
  }

  async function linkedinMe(url) {
    const about = file("about.txt");
    const motd = file(".motd");
    const info = fileFacts("about.txt");
    const contact = fileFacts("contact.txt");
    const nameEl = motd && motd.querySelector(":scope > p b"); // the line under the heading
    const name = (nameEl && nameEl.textContent.trim()) || "Mohammed Shafick";
    const words = (dd) => (dd ? dd.textContent.split(",").map((w) => w.trim()).filter(Boolean) : []);

    const el = make("article", "site site--in");
    el.append(sourceBar("LinkedIn won't let other sites show or read its pages, so this is my profile as it's kept on this computer.", url, "Open on linkedin.com"));

    const card = make("header", "site__card");
    const initials = name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join("");
    const who = make("div", "site__who");
    who.append(make("h1", null, name), make("p", "site__bio", info.currently ? info.currently.textContent.trim() : "Software developer"));
    card.append(make("span", "site__banner"), make("span", "site__avatar site__avatar--letter", initials), who);
    el.append(card);

    if (about) {
      const paras = [...about.querySelectorAll(":scope > p")].map((p) => make("p", null, p.textContent));
      el.append(section("About", ...paras));
    }

    const skills = [...words(info.languages), ...words(info.frameworks), ...words(info.tools)];
    if (skills.length) el.append(section("Skills", chips(skills)));

    // Projects: the folders in projects, each with the first lines of its README
    const projects = make("ul", "site__list");
    document.querySelectorAll('#fs [data-path^="projects/"][data-path$="/README.md"]').forEach((f) => {
      const folder = f.dataset.path.split("/")[1];
      const li = make("li");
      const title = make("p", "site__item-title");
      const open = make("button", "link", (f.querySelector("h1") || {}).textContent || folder);
      open.type = "button";
      open.addEventListener("click", () => (location.hash = `#/projects/${folder}`));
      title.append(open);
      if (f.dataset.year) title.append(make("span", "site__badge", f.dataset.year));
      li.append(title);
      if (f.dataset.desc) li.append(make("p", "site__desc", f.dataset.desc));
      projects.append(li);
    });
    if (projects.childNodes.length) el.append(section("Projects", projects));

    const reach = make("ul", "site__list site__list--tight");
    Object.entries(contact).forEach(([k, dd]) => {
      const a = dd.querySelector("a");
      const li = make("li");
      li.append(make("span", "site__key", k), a ? link(a.href, a.textContent) : dd.textContent);
      reach.append(li);
    });
    if (reach.childNodes.length) el.append(section("Contact", reach));
    return el;
  }

  function linkedinView(url) {
    const parts = url.pathname.split("/").filter(Boolean);
    const mine = myLinkedIn();
    if (parts[0] !== "in" || !parts[1] || !mine || parts[1].toLowerCase() !== mine.toLowerCase()) return null;
    return { title: `${parts[1]} (LinkedIn)`, load: () => linkedinMe(url.href) };
  }

  /* --- Which page for which address ---------------------------------------- */

  const SITES = {
    "github.com": githubView,
    "npmjs.com": npmView,
    "linkedin.com": linkedinView,
  };

  window.Sites = {
    view(address) {
      let url;
      try {
        url = new URL(address);
      } catch (e) {
        return null;
      }
      const host = url.hostname.replace(/^www\./, "");
      return SITES[host] ? SITES[host](url) : null;
    },
  };
})();
