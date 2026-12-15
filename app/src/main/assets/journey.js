(function (root, factory) {
  if (typeof module === "object")
    module.exports = factory(require("./core.js"), require("./footprint.js"));
  else root.TrainingJourney = factory(root.TrainCore, root.RijiFootprint);
})(this, function (C, footprint) {
  "use strict";
  const esc = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&apos;",
        })[c],
    );
  const number = (value) =>
    value.toLocaleString("zh-CN", { maximumFractionDigits: 1 });
  const entries = footprint.entries;
  let artPromise;
  function loadExportArt() {
    if (window.RIJI_JOURNEY_ART)
      return Promise.resolve(window.RIJI_JOURNEY_ART);
    if (!artPromise)
      artPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "journey/art.js";
        script.onload = () => resolve(window.RIJI_JOURNEY_ART);
        script.onerror = () => {
          artPromise = null;
          script.remove();
          reject(Error("请重新尝试保存长卷。"));
        };
        document.head.appendChild(script);
      });
    return artPromise;
  }
  const chapterSize = 24;
  function chapter(all, index) {
    const count = Math.ceil(all.length / chapterSize);
    const current = Math.max(0, Math.min(count - 1, index));
    const records = all.slice(
      current * chapterSize,
      (current + 1) * chapterSize,
    );
    let x = 65;
    const points = records.map((entry, i) => {
      if (i) x += 108 + Math.min(72, entry.breakDays * 3);
      return { x, y: Math.round(146 + Math.sin(i * 0.78) * 20 - i * 0.45) };
    });
    return {
      records,
      points,
      width: Math.max(720, x + 100),
      index: current,
      count,
    };
  }
  function landscape(model, art) {
    const route = model.points
      .map((point, i) => {
        if (!i) return `M${point.x} ${point.y}`;
        const previous = model.points[i - 1],
          middle = (point.x + previous.x) / 2;
        return `C${middle} ${previous.y},${middle} ${point.y},${point.x} ${point.y}`;
      })
      .join(" ");
    // Each image stays 720 x 240. Mirrored pairs join continuously without enlarging the scenery.
    return `<svg class="journey-art" xmlns="http://www.w3.org/2000/svg" width="${model.width}" height="240" viewBox="0 0 ${model.width} 240" aria-hidden="true"><defs><image id="journey-mountain" width="720" height="240" href="${art}"/><pattern id="journey-scenery" width="1440" height="240" patternUnits="userSpaceOnUse" x="-380"><use href="#journey-mountain"/><use href="#journey-mountain" transform="translate(1440 0) scale(-1 1)"/></pattern><linearGradient id="journey-veil" x2="0" y2="1"><stop stop-color="#13231e" stop-opacity=".15"/><stop offset="1" stop-color="#10251f" stop-opacity=".6"/></linearGradient></defs><rect width="100%" height="240" fill="url(#journey-scenery)"/><rect width="100%" height="240" fill="url(#journey-veil)"/><path d="${route}" fill="none" stroke="#12241c" stroke-width="7" opacity=".7"/><path d="${route}" fill="none" stroke="#ebdfb1" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  function exportSVG(model, art) {
    const first = model.records[0],
      last = model.records.at(-1);
    if (!first || !art?.startsWith("data:image/png;base64,"))
      throw Error("长卷还没有可导出的内容");
    const nodes = model.records
      .map((entry, i) => {
        const p = model.points[i];
        const label = entry.milestone || entry.session.title;
        const short =
          [...label].slice(0, 10).join("") +
          ([...label].length > 10 ? "…" : "");
        return `<g><title>${esc(entry.session.title)}</title><circle cx="${p.x}" cy="${p.y}" r="5" fill="#f0e3b4" stroke="#274335" stroke-width="2"/><text x="${p.x}" y="${p.y - 17}" text-anchor="middle" fill="#fff" font-size="10">${entry.session.date.slice(5)}</text><text x="${p.x}" y="${p.y + 27}" text-anchor="middle" fill="#fff" font-size="10">${esc(short)}</text></g>`;
      })
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${model.width}" height="410" viewBox="0 0 ${model.width} 410"><rect width="100%" height="100%" fill="#28272c"/><g font-family="sans-serif"><text x="24" y="36" fill="#ebebf5" font-size="20">日跻 · 我的训练长卷</text><text x="24" y="62" fill="#b2b9ad" font-size="11">第 ${model.index + 1} 卷 · ${first.session.date} — ${last.session.date} · ${model.records.length} 次训练</text><g transform="translate(0 85)">${landscape(model, art)}${nodes}</g><text x="24" y="358" fill="#d4d8bc" font-size="14">如月之恒，如日之升</text><text x="24" y="384" fill="#a9b2a3" font-size="10">第 ${first.ordinal} — ${last.ordinal} 次训练 · 山景不代表体能评分</text></g></svg>`;
  }
  function mount(root, { state, selectedId, onSelect, onSession, onExport }) {
    const all = entries(state);
    if (!all.length) {
      root.innerHTML = `<section class="journey-empty"><div class="journey-empty-scenery"></div><h2>第一步，从一次训练开始</h2><p>完成并保存一次训练，就会在山径上留下一个节点。</p><p class="hint">如月之恒，如日之升</p></section>`;
      return () => {};
    }
    const found = all.findIndex((entry) => entry.session.id === selectedId);
    let selected = found < 0 ? all.length - 1 : found;
    let model, visible, scrollTarget;
    const q = (selector) => root.querySelector(selector);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    function draw() {
      model = chapter(all, Math.floor(selected / chapterSize));
      // Center even the first and last marker on any handset. Export geometry stays unchanged.
      const viewportWidth = Math.max(1, root.clientWidth - 2);
      const offset = viewportWidth / 2 - model.points[0].x;
      visible = {
        ...model,
        points: model.points.map((p) => ({ ...p, x: p.x + offset })),
        width: viewportWidth + model.points.at(-1).x - model.points[0].x,
      };
      scrollTarget = null;
      root.innerHTML = `<div class="journey-intro"><p>每一次认真，都留在这里。</p><small>已走过 ${all.length} 次训练</small></div><label class="journey-chapters"><span>翻阅长卷</span><select aria-label="选择长卷">${Array.from(
        { length: model.count },
        (_, index) => {
          const first = all[index * chapterSize],
            last = all[Math.min(all.length - 1, (index + 1) * chapterSize - 1)];
          return `<option value="${index}" ${index === model.index ? "selected" : ""}>第 ${index + 1} 卷 · ${first.session.date} — ${last.session.date}</option>`;
        },
      ).join(
        "",
      )}</select></label><section class="journey-frame" aria-label="训练山径"><div class="journey-viewport" tabindex="0" aria-label="横向滑动回看训练，左右方向键选择节点"><div class="journey-scene" style="width:${visible.width}px">${landscape(visible, "journey/mountain-dawn.png")}${model.records.map((entry, i) => `<button type="button" class="journey-node" data-journey-index="${entry.ordinal - 1}" style="left:${visible.points[i].x}px;top:${visible.points[i].y}px" aria-label="${esc(`${entry.session.date}，第 ${entry.ordinal} 次，${entry.session.title}`)}"><span class="journey-node-date">${entry.session.date.slice(5).replace("-", ".")}</span><i></i><span class="journey-node-label">${esc(entry.milestone || `第 ${entry.ordinal} 次训练`)}</span></button>`).join("")}</div></div><div class="journey-controls"><button type="button" data-journey="previous" aria-label="上一条训练">←</button><span class="journey-position"></span><button type="button" data-journey="next" aria-label="下一条训练">→</button><button type="button" data-journey="latest">最新</button></div></section><div class="journey-scrubber"><input type="range" min="${model.index * chapterSize}" max="${model.index * chapterSize + model.records.length - 1}" step="1" aria-label="长卷训练位置"></div><section class="journey-detail" aria-live="polite"></section><button type="button" data-journey="export" class="secondary wide">保存本卷图片</button><p class="journey-footnote">每卷最多 24 次训练 · 山景不代表体能评分</p>`;
      update(false);
    }
    function update(animate = true, scrollToNode = true) {
      const entry = all[selected],
        w = entry.session;
      const local = selected - model.index * chapterSize;
      root.querySelectorAll(".journey-node").forEach((node) => {
        const current = Number(node.dataset.journeyIndex) === selected;
        node.setAttribute("aria-current", String(current));
        node.tabIndex = current ? 0 : -1;
      });
      q(".journey-position").textContent = `${selected + 1} / ${all.length}`;
      q('[data-journey="previous"]').disabled = selected === 0;
      q('[data-journey="next"]').disabled = selected === all.length - 1;
      const slider = q('input[type="range"]');
      slider.value = selected;
      slider.disabled = model.records.length === 1;
      slider.setAttribute(
        "aria-valuetext",
        `第 ${selected + 1} 次训练，${w.date}`,
      );
      q(".journey-detail").innerHTML =
        `<div class="between"><small>${w.date}</small>${entry.milestone ? `<span class="tag green">${esc(entry.milestone)}</span>` : ""}</div><h2>${esc(w.title)}</h2><div class="journey-metrics"><span><strong>${Math.floor(entry.stats.duration / 60)}</strong> 分钟</span><span><strong>${entry.stats.sets}</strong> 组</span><span>${entry.stats.volume ? `<strong>${number(entry.stats.volume)}</strong> kg` : entry.stats.seconds ? `<strong>${number(entry.stats.seconds)}</strong> 秒` : `<strong>${number(entry.stats.reps)}</strong> 次`}</span></div>${entry.breakDays >= 14 ? `<p class="journey-reunion">中间的 ${entry.breakDays} 天留给了生活。此前的每一步，都还在。</p>` : ""}${entry.achievement ? `<p class="journey-achievement">${esc(entry.achievement)}${entry.weightRecord ? " · 当时的重量新纪录" : ""}</p>` : ""}<ul>${w.exercises.map((e) => `<li>${esc(e.name)}<span>${e.sets.filter((s) => s.done && C.validSet(e, s)).length} 组</span></li>`).join("")}</ul>${w.notes ? `<blockquote>${esc(w.notes)}</blockquote>` : ""}<button type="button" data-journey="detail" class="text-btn">查看完整训练 →</button>`;
      const viewport = q(".journey-viewport");
      if (scrollToNode) {
        const target = visible.points[local].x - viewport.clientWidth / 2;
        const smooth = animate && !reduced.matches;
        scrollTarget =
          smooth && Math.abs(target - viewport.scrollLeft) > 1 ? target : null;
        viewport.scrollTo({
          left: target,
          behavior: smooth ? "smooth" : "instant",
        });
      }
      onSelect(w.id);
    }
    function select(index, animate = true) {
      selected = Math.max(0, Math.min(all.length - 1, index));
      if (Math.floor(selected / chapterSize) !== model.index) draw();
      else update(animate);
    }
    function click(event) {
      const node = event.target.closest("[data-journey-index]");
      if (node) return select(Number(node.dataset.journeyIndex));
      const action = event.target.closest("[data-journey]")?.dataset.journey;
      if (action === "previous") select(selected - 1);
      else if (action === "next") select(selected + 1);
      else if (action === "latest") select(all.length - 1);
      else if (action === "detail") onSession(all[selected].session.id);
      else if (action === "export") {
        const current = model;
        const button = q('[data-journey="export"]');
        button.disabled = true;
        loadExportArt()
          .then((art) => {
            if (root.isConnected && current === model)
              onExport(exportSVG(current, art));
          })
          .catch(() => {
            button.textContent = "长卷加载失败，点此重试";
          })
          .finally(() => {
            button.disabled = false;
          });
      }
    }
    function change(event) {
      if (event.target.matches(".journey-chapters select"))
        select(Number(event.target.value) * chapterSize);
    }
    function input(event) {
      if (event.target.matches('input[type="range"]'))
        select(Number(event.target.value), false);
    }
    function keydown(event) {
      if (!event.target.closest(".journey-viewport")) return;
      const index = {
        ArrowLeft: selected - 1,
        ArrowRight: selected + 1,
        Home: 0,
        End: all.length - 1,
      }[event.key];
      if (index === undefined) return;
      event.preventDefault();
      select(index);
      q('.journey-node[aria-current="true"]').focus({ preventScroll: true });
    }
    let drag;
    function scroll(event) {
      const viewport = event.target;
      if (!viewport.matches(".journey-viewport")) return;
      if (scrollTarget !== null) {
        if (Math.abs(viewport.scrollLeft - scrollTarget) < 1)
          scrollTarget = null;
        return;
      }
      const center = viewport.scrollLeft + viewport.clientWidth / 2;
      const index = visible.points.reduce(
        (near, p, i) =>
          Math.abs(p.x - center) < Math.abs(visible.points[near].x - center)
            ? i
            : near,
        0,
      );
      const next = model.index * chapterSize + index;
      if (next !== selected) {
        selected = next;
        update(false, false);
      }
    }
    function userScroll() {
      scrollTarget = null;
    }
    function pointerdown(event) {
      userScroll();
      if (
        event.pointerType !== "mouse" ||
        event.button !== 0 ||
        event.target.closest("button")
      )
        return;
      const viewport = event.target.closest(".journey-viewport");
      if (!viewport) return;
      drag = { x: event.clientX, left: viewport.scrollLeft, viewport };
      viewport.setPointerCapture(event.pointerId);
    }
    function pointermove(event) {
      if (drag) drag.viewport.scrollLeft = drag.left + drag.x - event.clientX;
    }
    const release = () => {
      drag = null;
    };
    const handlers = {
      click,
      change,
      input,
      keydown,
      pointerdown,
      wheel: userScroll,
      pointermove,
      pointerup: release,
      pointercancel: release,
      lostpointercapture: release,
    };
    for (const [type, handler] of Object.entries(handlers))
      root.addEventListener(type, handler);
    root.addEventListener("scroll", scroll, true);
    draw();
    let observedWidth = root.clientWidth;
    const observer = new ResizeObserver(() => {
      if (root.isConnected && root.clientWidth !== observedWidth) {
        observedWidth = root.clientWidth;
        draw();
      }
    });
    observer.observe(root);
    return () => {
      observer.disconnect();
      root.removeEventListener("scroll", scroll, true);
      for (const [type, handler] of Object.entries(handlers))
        root.removeEventListener(type, handler);
    };
  }
  return { entries, chapter, exportSVG, mount, loadArt: loadExportArt };
});
