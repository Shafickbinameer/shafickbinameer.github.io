// Projects: clicking a row opens the project in a modal; while the cursor is
// over a row, a picture of the project follows it.
(() => {
  const list = document.querySelector(".proj-list");
  if (!list) return;
  const rows = [...list.querySelectorAll(".proj")];

  // ---- Modal ----------------------------------------------------------------
  // A native <dialog>: showModal() keeps focus inside and makes the page
  // inert; on close the browser returns focus to the row that opened it.
  const root = document.documentElement;
  const modal = document.getElementById("proj-modal");
  const modalNum = modal?.querySelector(".proj-modal-num");
  const modalTitle = modal?.querySelector(".proj-modal-title");
  const modalBody = modal?.querySelector(".proj-modal-body");
  const modalHead = modal?.querySelector(".proj-modal-head");
  const CLOSE_TIME = 220; // matches the modal-out animation
  let drawWatcher = null;

  const openModal = (item) => {
    if (!modal) return;
    const btn = item.querySelector(".proj-row");
    modalNum.textContent = btn.querySelector(".proj-num").textContent;
    modalTitle.innerHTML = btn.querySelector(".proj-title").innerHTML;
    modalBody.innerHTML = item.querySelector(".proj-detail-inner").innerHTML;
    modal.classList.remove("is-closing");
    modal.showModal();
    modalBody.scrollTop = 0;
    // Lines draw in as the write-up scrolls: watch the fresh copy inside
    // the modal's own scroller. The header line draws straight away.
    drawWatcher?.disconnect();
    drawWatcher = window.drawIn?.(modalBody, modalBody) ?? null;
    modalHead.classList.remove("is-drawn");
    requestAnimationFrame(() => requestAnimationFrame(() => modalHead.classList.add("is-drawn")));
    root.classList.add("modal-open");
    hidePreview();
  };

  const closeModal = () => {
    if (!modal?.open || modal.classList.contains("is-closing")) return;
    modal.classList.add("is-closing");
    setTimeout(() => {
      modal.close();
      modal.classList.remove("is-closing");
    }, CLOSE_TIME);
  };

  list.addEventListener("click", (e) => {
    const btn = e.target.closest(".proj-row");
    if (btn) openModal(btn.closest(".proj"));
  });

  if (modal) {
    modal.querySelector(".proj-modal-close").addEventListener("click", closeModal);
    // A click outside the box lands on the dialog itself.
    modal.addEventListener("click", (e) => e.target === modal && closeModal());
    // Escape: play the closing fade instead of vanishing at once.
    modal.addEventListener("cancel", (e) => {
      e.preventDefault();
      closeModal();
    });
    modal.addEventListener("close", () => {
      root.classList.remove("modal-open");
      modalHead.classList.remove("is-drawn");
      drawWatcher?.disconnect();
    });
  }

  // ---- Hover picture --------------------------------------------------------
  const preview = document.querySelector(".proj-preview");
  const img = preview?.querySelector("img");
  const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!preview || !img || !canHover || reduced) return;

  // Warm the cache so the first hover shows the picture straight away.
  list.addEventListener(
    "pointerenter",
    () => rows.forEach((r) => (new Image().src = r.querySelector(".proj-row").dataset.preview)),
    { once: true }
  );

  let x = 0, y = 0, tx = 0, ty = 0;
  let running = false;
  let placed = false;

  // Ease the frame towards the cursor and tilt it with the speed of travel.
  const tick = () => {
    const dx = tx - x;
    x += dx * 0.16;
    y += (ty - y) * 0.16;
    const tilt = Math.max(-7, Math.min(7, dx * 0.04));
    preview.style.setProperty("--x", `${x - preview.offsetWidth / 2}px`);
    preview.style.setProperty("--y", `${y - preview.offsetHeight / 2}px`);
    preview.style.setProperty("--tilt", `${tilt}deg`);
    if (Math.abs(tx - x) > 0.3 || Math.abs(ty - y) > 0.3 || preview.classList.contains("is-on")) {
      requestAnimationFrame(tick);
    } else {
      running = false;
    }
  };

  const run = () => {
    if (running) return;
    running = true;
    requestAnimationFrame(tick);
  };

  function hidePreview() {
    preview?.classList.remove("is-on");
  }

  list.addEventListener("pointermove", (e) => {
    tx = e.clientX;
    ty = e.clientY;
    if (!placed) {
      // First move: start at the cursor rather than sliding in from afar.
      x = tx;
      y = ty;
      placed = true;
    }
    const btn = e.target.closest(".proj-row");
    if (btn) {
      const src = btn.dataset.preview;
      if (img.getAttribute("src") !== src) img.src = src;
      preview.classList.add("is-on");
    } else {
      hidePreview();
    }
    run();
  });

  list.addEventListener("pointerleave", () => {
    hidePreview();
    placed = false;
  });
})();
