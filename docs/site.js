(() => {
  const tabs = Array.from(document.querySelectorAll("[data-screen]"));
  const panel = document.querySelector("#app-preview");
  const image = document.querySelector("#preview-image");
  const screenLink = document.querySelector("#screen-link");
  const posters = Array.from(
    document.querySelectorAll('[data-gallery="prints"]'),
  );
  const viewer = document.querySelector("#viewer");
  let group, activeIndex, startX;

  function select(tab) {
    for (const item of tabs) {
      const active = item === tab;
      item.setAttribute("aria-selected", String(active));
      item.tabIndex = active ? 0 : -1;
    }
    screenLink.href = tab.href;
    image.alt = tab.dataset.alt;
    image.src = tab.href;
    panel.setAttribute("aria-labelledby", tab.id);
  }

  const tablist = document.querySelector(".screen-choices");
  const compact = matchMedia("(max-width: 730px)");
  function syncOrientation() {
    tablist.setAttribute(
      "aria-orientation",
      compact.matches ? "horizontal" : "vertical",
    );
  }
  tablist.setAttribute("role", "tablist");
  syncOrientation();
  if (compact.addEventListener)
    compact.addEventListener("change", syncOrientation);
  panel.setAttribute("role", "tabpanel");
  tabs.forEach((tab, i) => {
    tab.removeAttribute("aria-current");
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panel.id);
    tab.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      select(tab);
    });
    tab.addEventListener("keydown", (event) => {
      if (event.key === " ") {
        event.preventDefault();
        select(tab);
        return;
      }
      const end = tabs.length - 1;
      const next = {
        ArrowDown: (i + 1) % tabs.length,
        ArrowRight: (i + 1) % tabs.length,
        ArrowUp: (i + end) % tabs.length,
        ArrowLeft: (i + end) % tabs.length,
        Home: 0,
        End: end,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(tabs[next]);
      tabs[next].focus();
    });
  });
  select(tabs[0]);

  if (!viewer.showModal) return;
  const zoomed = viewer.querySelector("img");
  const caption = viewer.querySelector("[aria-live]");
  function show(index) {
    activeIndex = (index + group.length) % group.length;
    const item = group[activeIndex];
    zoomed.src = item.href;
    zoomed.alt =
      group === tabs ? item.dataset.alt : item.querySelector("img").alt;
    const label =
      group === tabs
        ? item.querySelector(".label").textContent
        : item.querySelector(".legend b").textContent;
    caption.textContent = activeIndex + 1 + " / " + group.length + "　" + label;
  }
  for (const link of [screenLink, ...posters]) {
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      group = link === screenLink ? tabs : posters;
      show(group.findIndex((item) => item.href === link.href));
      viewer.showModal();
    });
  }
  viewer
    .querySelector("[data-close]")
    .addEventListener("click", () => viewer.close());
  viewer.addEventListener("click", (event) => {
    if (event.target === viewer) viewer.close();
  });
  viewer
    .querySelectorAll("[data-step]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        show(activeIndex + Number(button.dataset.step)),
      ),
    );
  viewer.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      show(activeIndex + (event.key === "ArrowRight" ? 1 : -1));
    }
  });
  zoomed.addEventListener(
    "touchstart",
    (event) => {
      startX = event.touches.length === 1 ? event.touches[0].clientX : null;
    },
    { passive: true },
  );
  zoomed.addEventListener("touchend", (event) => {
    if (startX == null) return;
    const dx = event.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) show(activeIndex + (dx < 0 ? 1 : -1));
    startX = null;
  });
})();
