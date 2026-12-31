// Loading screen: the letters of "Shafick.dev" fade in one by one in the
// centre, each replacing the last, then spread out into the word, and the
// word flies into the header's top-left corner to become the logo.
// Adds "is-ready" to <html> and fires "loader:done" on document at the end.
// Plays once per visit: the head script skips it (class "skip-intro") once
// sessionStorage says it has been seen.
(() => {
  const root = document.documentElement;
  const loader = document.getElementById("loader");
  const letters = document.getElementById("loader-letters");
  const target = document.querySelector("#brand .ink-text");

  const ready = () => {
    root.classList.add("is-ready");
    loader?.remove();
    try {
      sessionStorage.setItem("intro-seen", "1");
    } catch (e) {}
    document.dispatchEvent(new CustomEvent("loader:done"));
  };

  if (root.classList.contains("skip-intro") || !loader || !letters || !target) {
    ready();
    return;
  }

  const POP_GAP = 240; // ms between one letter and the next
  const POP_TIME = 300; // ms for a letter to fade in
  const FADE_OUT = 180; // ms for the previous letter to fade out
  const HOLD = 320; // ms the last letter sits before the spread
  const SPREAD_TIME = 1100; // ms for the spread
  const REST = 450; // ms the full word rests before flying
  const FLY_TIME = 1000; // ms for the flight to the header

  // Always start the intro from the top of the page.
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.scrollTo(0, 0);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Split into one grain-filled span per character.
  const text = letters.textContent;
  letters.textContent = "";
  const chars = [...text].map((c) => {
    const span = document.createElement("span");
    span.className = "ch ink-text";
    span.textContent = c;
    letters.appendChild(span);
    return span;
  });
  letters.classList.add("is-split");

  const fontReady = Promise.race([document.fonts.ready, wait(1500)]);

  // Stack, then spread. Resolves when the whole word is showing.
  const playIntro = () => {
    // How far each letter must travel to sit on the word's centre.
    const box = letters.getBoundingClientRect();
    const centre = box.left + box.width / 2;
    const offsets = chars.map((c) => {
      const r = c.getBoundingClientRect();
      return centre - (r.left + r.width / 2);
    });
    const last = chars.length - 1;
    const stacked = (i) => `translate(${offsets[i]}px, 0)`;

    const pops = chars.map((c, i) => {
      c.style.zIndex = String(i + 1);
      c.style.position = "relative";
      return c.animate(
        [
          { opacity: 0, transform: stacked(i) },
          { opacity: 1, transform: stacked(i) },
        ],
        { duration: POP_TIME, delay: i * POP_GAP, easing: "ease-in", fill: "both" }
      );
    });

    // Only the newest letter shows: each one fades out as the next fades in.
    const hides = chars.slice(0, last).map((c, i) =>
      c.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: FADE_OUT,
        easing: "ease-out",
        delay: (i + 1) * POP_GAP,
        fill: "forwards",
      })
    );

    // The hidden letters come back as they slide out from under the last one.
    const spreads = chars.map((c, i) =>
      c.animate(
        [
          { opacity: i === last ? 1 : 0, transform: stacked(i) },
          { opacity: i === last ? 1 : 0, offset: 0.15 },
          { opacity: 1, offset: 0.45 },
          { opacity: 1, transform: "translate(0, 0)" },
        ],
        {
          duration: SPREAD_TIME,
          delay: last * POP_GAP + POP_TIME + HOLD,
          easing: "cubic-bezier(.16,1,.3,1)",
          // "forwards" only: a backwards fill would cover the pops while they play.
          fill: "forwards",
        }
      )
    );

    return Promise.all(spreads.map((a) => a.finished)).then(() => {
      letters.classList.add("is-done");
      pops.concat(hides, spreads).forEach((a) => a.cancel());
    });
  };

  // Move and shrink the big word onto the header's wordmark, glyph on glyph.
  const fly = () => {
    const word = letters.parentElement;
    const srcSize = parseFloat(getComputedStyle(word).fontSize);
    const dstSize = parseFloat(getComputedStyle(target).fontSize);

    // Top-left of the first glyph's content box (inside .ink-text padding).
    const contentCorner = (el, size) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + 0.08 * size, y: r.top + 0.05 * size };
    };
    const from = contentCorner(chars[0], srcSize);
    const to = contentCorner(target, dstSize);

    const w = word.getBoundingClientRect();
    word.style.transformOrigin = `${from.x - w.left}px ${from.y - w.top}px`;

    return word.animate(
      [
        { transform: "translate(0, 0) scale(1)" },
        { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(${dstSize / srcSize})` },
      ],
      { duration: FLY_TIME, easing: "cubic-bezier(.65,0,.35,1)", fill: "forwards" }
    ).finished;
  };

  fontReady.then(async () => {
    if (reduced) {
      letters.classList.add("is-done");
      await letters.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: "ease-out" }).finished;
      await wait(700);
      await loader.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: "forwards" }).finished;
      ready();
      return;
    }

    await playIntro();
    await wait(REST);
    await fly();
    // The word now sits exactly on the header logo: show the logo, then fade
    // the white loader away to reveal the line grid behind it.
    root.classList.add("is-ready");
    await loader.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: "ease-out", fill: "forwards" })
      .finished;
    ready();
  });
})();
