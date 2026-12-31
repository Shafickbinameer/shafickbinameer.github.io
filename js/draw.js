// Lines that draw as they scroll into view. Adds .is-drawn to .line-b,
// .line-r, the projects panel and modal pictures when they come into view,
// once each. window.drawIn(container, scroller) does the same for content
// added later, such as the project modal, watching that scroller instead of
// the page.
(() => {
  const SELECTOR = ".line-b, .line-r, .panel, .pd-gallery figure";

  const watch = (els, scroller) => {
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-drawn"));
      return null;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("is-drawn");
          io.unobserve(e.target);
        }
      },
      { root: scroller || null, rootMargin: "0px 0px -6% 0px" }
    );
    els.forEach((el) => io.observe(el));
    return io;
  };

  // Page: everything except the hidden project write-ups (they are copied
  // into the modal) and the modal itself (handled when it opens).
  const pageEls = [...document.querySelectorAll(SELECTOR)].filter(
    (el) => !el.closest(".proj-detail, .proj-modal")
  );
  watch(pageEls);

  window.drawIn = (container, scroller) =>
    watch([...container.querySelectorAll(SELECTOR)], scroller);
})();
