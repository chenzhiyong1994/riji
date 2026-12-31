(function () {
  "use strict";
  const C = window.TrainCore;
  const programs = window.TRAINING_TEMPLATES;
  let templateFilters = { level: "全部", goal: "全部", equipment: "全部" };
  const builtin = [...new Map(window.MOVEMENTS.map((e) => [e.id, e])).values()];
  const gearOptions = [
    "全部",
    "杠铃",
    "哑铃",
    "器械",
    "绳索",
    "史密斯机",
    "壶铃",
    "弹力带",
    "吊环",
    "负重",
    "自重",
    "其他",
  ];
  const $ = (s) => document.querySelector(s);
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const formatter = new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 2,
  });
  const num = (n) => formatter.format(n || 0);
  const paths = {
    plus: "M12 5v14M5 12h14",
    check: "m5 12 4 4L19 6",
    chevron: "m9 5 7 7-7 7",
    down: "m5 9 7 7 7-7",
    back: "m15 5-7 7 7 7",
    close: "m6 6 12 12M6 18 18 6",
    play: "M8 5v14l11-7z",
    pause: "M7 5h3v14H7zM14 5h3v14h-3z",
    search: "M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
    dumbbell: "M5 5v14M2 8v8M19 5v14M22 8v8M5 10h14M5 14h14",
    calendar: "M4 5h16v16H4zM8 2v6M16 2v6M4 10h16M8 14h2M14 14h2M8 17h2",
    chart: "M4 3v18h17M8 16v-5M13 16V7M18 16V4",
    book: "M3 4h7l2 2 2-2h7v16h-7l-2 2-2-2H3zM12 6v16",
    person: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-3a8 8 0 0 1 16 0v3",
    clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2",
    star: "m12 3 3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1z",
    download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
    upload: "M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5",
    moon: "M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12",
    sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1",
    shield: "m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6zM8 12l3 3 5-6",
    edit: "m15 3 6 6-12 12H3v-6zM13 5l6 6",
    trash: "M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7M14 10v7",
    more: "M5 12h.9M11.5 12h.9M18 12h.9",
    sliders:
      "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
    history: "M3 4v6h6M3.5 10a9 9 0 1 1 1.2 7M12 7v5l3 2",
    swap: "M3 8h17l-4-4M21 16H4l4 4",
    arrow: "M4 12h16m-6-6 6 6-6 6",
    scale: "M3 5h18v16H3zM7 9a6 6 0 0 1 10 0M12 7v4",
    note: "M4 3h16v18H4zM8 8h8M8 12h8M8 16h5",
    target:
      "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 10v4M10 12h4",
  };
  const icon = (name, cls = "") =>
    `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || paths.dumbbell}"/></svg>`;
  const btn = (a, label, cls = "primary", extra = "") =>
    `<button type="button" class="${cls}" data-action="${a}" ${extra}>${label}</button>`;
  const ib = (a, name, label, extra = "") =>
    btn(a, icon(name), "icon-btn", `aria-label="${esc(label)}" ${extra}`);
  const native = () => !!window.NativeStore;
  let data = C.initialState(),
    storageBroken = false,
    rawStored = "";
  try {
    rawStored = native()
      ? NativeStore.load()
      : localStorage.getItem("jilian-state") || "";
    if (rawStored) data = C.restore(rawStored);
  } catch (e) {
    storageBroken = true;
  }
  let tab = "training",
    selectedDay = C.dateKey(),
    category = "胸",
    search = "",
    equipment = "全部",
    libraryScope = "",
    limit = 45,
    modal = null,
    planDraft = null,
    toastHandle;
  let review = "",
    minimized = false,
    workoutScroll = 0,
    returnFocus,
    previousTheme;
  const scheme = matchMedia("(prefers-color-scheme: light)");
  const training = RijiTraining({
    get minimized() {
      return minimized;
    },
    get data() {
      return data;
    },
    get modal() {
      return modal;
    },
    get day() {
      return selectedDay;
    },
    set day(v) {
      selectedDay = v;
    },
    get review() {
      return review;
    },
    set review(v) {
      review = v;
    },
    editPlan(p) {
      planDraft = p;
      openModal("planEdit");
    },
    startPlan: beginPlan,
    programs,
    esc,
    ib,
    btn,
    icon,
    thumb,
    num,
    top,
    weekStrip,
    movement: (id) => movement(id),
    historyCard,
    duration,
    field,
    selectField,
    openModal,
    closeModal,
    persist,
    render,
    toast,
    mutate,
    showShare,
    $,
    empty,
    safe,
  });
  function showShare(period) {
    window.RijiPosters.open({
      state: data,
      period,
      preferences: data.settings.posterPrefs,
      onPreferences: (prefs) =>
        safe(() =>
          mutate((s) => {
            s.settings.posterPrefs = prefs;
          }),
        ),
      onClose: () => {},
    });
  }
  function updateTheme() {
    const light =
      data.settings.theme === "system"
        ? (window.NativeStore?.systemLight?.() ?? scheme.matches)
        : data.settings.theme === "light";
    document.body.classList.toggle("light", light);
    const tint = $('meta[name="theme-color"]');
    if (tint && light !== previousTheme)
      tint.content = getComputedStyle(document.body)
        .getPropertyValue("--bg")
        .trim();
    if (native() && light !== previousTheme) NativeStore.setTheme(light);
    previousTheme = light;
  }
  window.systemThemeChanged = updateTheme;
  scheme.addEventListener?.("change", updateTheme);
  const option = (id, text, value) =>
    `<label class="switch-line"><span>${text}</span><input id="${id}" type="checkbox" ${value ? "checked" : ""}></label>`;
  function readRestSettings(s) {
    s.settings.haptic = $("#haptic").checked;
    s.settings.sound = $("#sound").checked;
    s.settings.notify = !!$("#notify")?.checked;
  }
  let disposeFootprint;
  const scripts = new Map();
  function loadLocal(path) {
    if (!scripts.has(path))
      scripts.set(
        path,
        new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.onload = resolve;
          script.onerror = () => {
            scripts.delete(path);
            reject(Error("本地资源未能载入，请重试"));
          };
          script.src = path;
          document.head.appendChild(script);
        }),
      );
    return scripts.get(path);
  }
  let retired = [];
  function needsLegacy(state) {
    if (retired.length) return false;
    const known = new Set(
      [...builtin, ...state.customExercises].map((e) => e.id),
    );
    return (
      state.favorites.some((id) => !known.has(id)) ||
      state.substituteGroups.some((group) =>
        group.some((id) => !known.has(id)),
      ) ||
      state.plans.some((p) => p.exerciseIds.some((id) => !known.has(id))) ||
      [state.active, ...state.sessions].some((w) =>
        w?.exercises.some(
          (e) =>
            !known.has(e.exerciseId) ||
            (e.originalExerciseId && !known.has(e.originalExerciseId)),
        ),
      )
    );
  }
  async function resolveLegacy() {
    await loadLocal("legacy-catalog.js");
    retired = window.LEGACY_MOVEMENTS;
    catalogData = null;
  }
  let catalogData, catalogCache;
  function catalogView() {
    if (
      !catalogData ||
      [
        "sessions",
        "customExercises",
        "plans",
        "favorites",
        "substituteGroups",
      ].some((key) => catalogData[key] !== data[key]) ||
      catalogData.active?.exercises.length !== data.active?.exercises.length
    ) {
      catalogData = data;
      catalogCache = C.exerciseCatalog(data, builtin, retired);
      catalogCache.byId = new Map(catalogCache.all.map((e) => [e.id, e]));
    }
    return catalogCache;
  }
  const catalog = () => catalogView().all;
  const movement = (id) => catalogView().byId.get(id);
  // Reuse the plank visual without changing the legacy ID or recording mode.
  const animationFor = (e) =>
    window.EXERCISE_ANIMATIONS?.[
      e?.id === "plan-king" ? "plank_recorder" : e?.id
    ];
  const customMovement = (id) => data.customExercises.find((e) => e.id === id);
  const categoryOptions = () => [
    "全部",
    ...new Set(builtin.map((e) => e.category)),
    "自定义",
    ...(data.customExercises.some((e) => e.archived) ? ["已删除"] : []),
    ...(catalogView().legacy.length ? ["已用旧动作"] : []),
  ];
  function persist(next) {
    if (storageBroken)
      throw Error("本地数据读取失败，请先导出原始文件，避免覆盖");
    const serialized = C.serialize(next);
    if (native()) {
      if (!NativeStore.save(serialized))
        throw Error("保存失败，请检查设备存储空间");
    } else localStorage.setItem("jilian-state", serialized);
    const before = data;
    data = next;
    if (before.active?.id !== next.active?.id) {
      minimized = false;
      workoutScroll = 0;
      if (next.active) {
        review = "";
        for (const page of trail) page.review = "";
      }
      training.resetView();
    }
    if (
      window.NativeStore?.scheduleRest &&
      (before.timer?.endsAt !== next.timer?.endsAt ||
        before.timer?.paused !== next.timer?.paused ||
        before.settings.notify !== next.settings.notify)
    ) {
      try {
        NativeStore.scheduleRest(
          next.settings.notify && !next.timer?.paused
            ? next.timer?.endsAt || 0
            : 0,
        );
      } catch {
        toast("系统提醒不可用，仍可在应用内计时");
      }
    }
  }
  function mutate(fn) {
    const next = C.draft(data);
    fn(next);
    persist(next);
  }
  function toast(message) {
    $("#toast").textContent = message;
    $("#toast").classList.add("show");
    clearTimeout(toastHandle);
    toastHandle = setTimeout(() => $("#toast").classList.remove("show"), 3300);
  }
  function safe(fn) {
    try {
      return fn();
    } catch (e) {
      toast(e.message || "操作未完成");
      return null;
    }
  }
  function duration(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }
  const setMetric = training.metric;
  function thumb(e, detail = false) {
    const motion = animationFor(e);
    if (motion) {
      if (!detail)
        return `<img class="thumb${motion.source === "OwnGym" ? " gym-thumb" : ""}" src="${esc(motion.thumb)}" alt="${esc(e.name)}" loading="lazy">`;
      const playing =
        !modal.paused &&
        motion.review !== "flagged" &&
        !document.hidden &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      modal.paused = !playing;
      const label = playing ? "暂停动画" : "播放动画";
      return `<div class="motion-player${motion.source === "OwnGym" ? " gym-player" : ""}"><img class="detail-image motion-image" srcset="${esc(motion.poster)}" src="${esc(playing ? motion.animation : motion.poster)}" alt="${esc(e.name)}动作动画">${btn("toggleMotion", icon(playing ? "pause" : "play"), "motion-toggle", `aria-label="${label}" title="${label}" aria-pressed="${playing}"`)}</div>`;
    }
    return detail
      ? `<div class="media-empty">${icon("dumbbell")}<strong>暂无动作图片</strong><span>可以正常添加动作并记录训练</span></div>`
      : `<div class="thumb thumb-placeholder">${icon("dumbbell")}</div>`;
  }
  function setMotionPlaying(playing) {
    if (modal?.type !== "detail") return;
    const motion = animationFor(movement(modal.id)),
      image = $(".motion-image");
    if (!motion || !image) return;
    window.RijiMotion?.play(playing);
    modal.paused = !playing;
    image.src = playing ? motion.animation : motion.poster;
    const button = $('[data-action="toggleMotion"]');
    const label = playing ? "暂停动画" : "播放动画";
    button.innerHTML = icon(playing ? "pause" : "play");
    button.setAttribute("aria-label", label);
    button.setAttribute("title", label);
    button.setAttribute("aria-pressed", String(playing));
  }
  function exerciseGuide(e) {
    const guide =
      window.EXERCISE_GUIDANCE?.[
        e.id === "plan-king" ? "plank_recorder" : e.id
      ];
    if (!guide || customMovement(e.id)) return "";
    const mistakes = guide.mistakes
      .map((text) => {
        const split = text.indexOf("：");
        return split < 0
          ? `<li>${esc(text)}</li>`
          : `<li><strong>${esc(text.slice(0, split))}</strong><p>${esc(text.slice(split + 1))}</p></li>`;
      })
      .join("");
    return `<section class="exercise-guide" aria-label="动作要点与误区"><div class="guide-focus"><h3>发力重点</h3><p>${esc(guide.focus)}</p></div><div class="guide-block"><h3>动作要点</h3><ol>${guide.steps.map((text) => `<li>${esc(text)}</li>`).join("")}</ol></div><div class="guide-block guide-mistakes"><h3>常见误区</h3><ul>${mistakes}</ul></div><p class="hint guide-reminder">先用可控负重练习；若出现关节疼痛，停止动作，不勉强完成。</p></section>`;
  }
  function top(title, sub, buttons = "") {
    return `<header class="topbar"><div><div class="eyebrow">${sub}</div><h1>${title}</h1></div><div class="actions">${buttons}</div></header>`;
  }
  function empty(title, description, which = "dumbbell") {
    return `<div class="empty">${icon(which)}<h3>${title}</h3><p>${description}</p></div>`;
  }
  function nav() {
    return `<nav class="bottom-nav" aria-label="主要导航">${[
      ["training", "dumbbell", "训练"],
      ["movements", "book", "动作"],
      ["history", "calendar", "足迹"],
      ["me", "person", "我的"],
    ]
      .map(([id, i, t]) =>
        btn(
          "tab",
          icon(i) +
            `<span>${id === "training" && data.active && tab !== "training" ? "训练中" : t}</span>`,
          "nav-item " + (tab === id ? "active" : ""),
          `data-tab="${id}" aria-label="${id === "training" && data.active && tab !== "training" ? "返回进行中的训练" : t}" ${tab === id ? 'aria-current="page"' : ""}`,
        ),
      )
      .join("")}</nav>`;
  }
  function render() {
    disposeFootprint?.();
    disposeFootprint = null;
    updateTheme();
    $("#app").innerHTML =
      `<main class="page ${data.timer ? "with-timer" : ""}">${{ training: trainingPage, movements: movementsPage, history: historyPage, me: mePage }[tab]()}</main>${nav()}<div id="rest-slot"></div>`;
    if (tab === "history") disposeFootprint = RijiFootprint.mount($("main"));
    if (tab === "training") training.bind();
    renderTimer();
    if (storageBroken && !modal) openModal("storageError");
  }
  function weekStrip() {
    const base = new Date(selectedDay + "T12:00:00"),
      monday = new Date(base);
    monday.setDate(base.getDate() - ((base.getDay() + 6) % 7));
    return `<div class="week">${Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(d.getDate() + i);
      const key = C.dateKey(d),
        has = data.sessions.some((w) => w.date === key);
      return btn(
        "day",
        `<span>${["一", "二", "三", "四", "五", "六", "日"][i]}</span><strong>${d.getDate()}</strong><span class="dot ${has ? "trained" : ""}">${has ? icon("check") : ""}</span>`,
        "day " + (key === selectedDay ? "selected" : ""),
        `data-date="${key}" aria-label="${key}${has ? "，已训练" : ""}" aria-pressed="${key === selectedDay}"${key === C.dateKey() ? ' aria-current="date"' : ""}`,
      );
    }).join("")}</div>`;
  }
  function targetSummary(t, e) {
    return t
      ? `${t.sets} 组 × ${e?.mode === "time" ? t.seconds + " 秒" : t.reps + (t.high ? "–" + t.high : "") + " 次"}${t.weight != null ? (t.perSide ? " · 单边 " : " · ") + C.displayWeight(t, t.weight) + " kg" : ""} · ${t.restSeconds ? "休息 " + t.restSeconds + " 秒" : "不计时"}`
      : "沿用上次记录";
  }
  function templateResults() {
    const matches = programs.filter((p) =>
      Object.entries(templateFilters).every(
        ([key, value]) => value === "全部" || p[key] === value,
      ),
    );
    return (
      `<p class="hint" role="status">${matches.length} 个模板</p>` +
      (matches.length
        ? matches
            .map((p) =>
              btn(
                "program",
                `<div class="program-meta"><span class="tag green">${esc(p.level)}</span><span>${esc(p.goal)} · ${esc(p.equipment)}</span></div><div class="program-title"><h3>${esc(p.name)}</h3><span aria-hidden="true">${p.sessions[0].exerciseIds
                  .slice(0, 3)
                  .map((id) => thumb(movement(id)))
                  .join(
                    "",
                  )}</span></div><div class="program-meta"><span>${esc(p.frequency)} · ${esc(p.duration)}</span><span>${p.sessions.length} 份计划 ${icon("chevron")}</span></div>`,
                "program-card",
                `data-id="${p.id}"`,
              ),
            )
            .join("")
        : empty("没有符合条件的模板", "试试其他经验、目标或器械组合") +
          btn("resetTemplateFilters", "重置筛选", "secondary wide"))
    );
  }
  function planTargetEditor(id) {
    const e = movement(id),
      t = planDraft.targets?.[id];
    if (!t)
      return btn(
        "setPlanTarget",
        "设置固定目标",
        "text-btn",
        `data-id="${esc(id)}"`,
      );
    const metric = e?.mode === "time" ? "seconds" : "reps";
    return `<div class="plan-target-fields">${[
      ["sets", "组数", 1, 20],
      [
        metric,
        metric === "seconds" ? "秒数" : "次数",
        1,
        metric === "seconds" ? 86400 : 1000,
      ],
      ["restSeconds", "休息秒数", 0, 3600, "不计时"],
      ...(e?.mode === "weight"
        ? [
            [
              "weight",
              t.perSide ? "单边 kg" : "总重 kg",
              0,
              C.displayWeight(t, 100000),
              "沿用上次",
            ],
          ]
        : []),
      ...(metric === "reps" ? [["high", "最高次数", 1, 1000, "可选"]] : []),
    ]
      .map(
        ([key, label, min, max, placeholder]) =>
          `<label class="sheet-field"><span>${label}</span><input type="number" inputmode="${key === "weight" ? "decimal" : "numeric"}" min="${min}" max="${max}" step="${key === "weight" ? "any" : 1}" value="${key === "restSeconds" && !t[key] ? "" : key === "weight" && t.weight != null ? C.displayWeight(t, t.weight) : (t[key] ?? "")}" ${placeholder ? `placeholder="${placeholder}"` : "required"} data-plan-id="${esc(id)}" data-target="${key}" aria-label="${esc(e?.name)} ${label}"></label>`,
      )
      .join(
        "",
      )}</div>${e?.mode === "weight" ? training.weightSwitch(t, "togglePlanWeight", `data-id="${esc(id)}"`) : ""}${btn("clearPlanTarget", "沿用上次记录", "text-btn", `data-id="${esc(id)}"`)}`;
  }
  function groupState() {
    const editingPlan =
      modal?.type === "planEdit" || modal?.parent?.type === "planEdit";
    return editingPlan && planDraft.substituteGroups ? planDraft : data;
  }
  function substituteSettings(e) {
    if (!e || e.archived) return "";
    const names = C.substitutesFor(groupState(), e.id)
      .map((id) => movement(id)?.name)
      .filter(Boolean);
    return btn(
      "manageSubstitutes",
      icon("swap") +
        "替补动作" +
        `<span class="grow">${names.length ? esc(names.join("、")) : "设置"}</span>` +
        icon("chevron"),
      "substitute-settings",
      `data-id="${esc(e.id)}"`,
    );
  }
  function planExercises() {
    const ids = planDraft.exerciseIds;
    if (!ids.length) return empty("还没有动作", "选择动作后即可保存计划");
    return ids
      .map((id, index) => {
        const e = movement(id),
          name = esc(e?.name || "未找到动作"),
          target = planDraft.targets?.[id],
          open = planDraft.openId === id;
        return `<div class="plan-exercise">
        ${btn(
          "togglePlanTarget",
          `<span aria-hidden="true">${thumb(e)}</span><span class="grow"><strong>${name}</strong><small>${targetSummary(target, e)}</small></span>${icon("chevron")}`,
          "plan-toggle",
          `data-id="${esc(id)}" aria-expanded="${open}"`,
        )}
        ${
          open
            ? `<div class="plan-options">
          ${substituteSettings(e)}
          ${planTargetEditor(id)}
          ${index ? btn("planUp", "上移", "text-btn", `data-index="${index}" aria-label="上移${name}"`) : ""}
          ${btn("planRemove", "移除动作", "text-btn", `data-index="${index}" aria-label="移除${name}"`)}
        </div>`
            : ""
        }
      </div>`;
      })
      .join("");
  }
  function refreshPlan(index) {
    $("#plan-exercises").innerHTML = planExercises();
    $("#plan-count").textContent = planDraft.exerciseIds.length;
    const row = document.querySelectorAll(".plan-exercise")[index];
    if (!row) return $('[data-action="planPicker"]').focus();
    row.querySelector(".plan-toggle").focus({ preventScroll: true });
    row.scrollIntoView({ block: "nearest" });
  }
  const trainingPage = training.page;
  function searchField(id, value, label, placeholder = "搜索动作") {
    return `<div class="search">${icon("search")}<input id="${id}" type="search" enterkeyhint="search" placeholder="${placeholder}" value="${esc(value)}" aria-label="${label}">${ib("clearSearch", "close", "清空搜索", value ? "" : "hidden")}</div>`;
  }
  function scopes(active, action) {
    return `<div class="scopes" role="group" aria-label="动作范围">${[
      "",
      "最近",
      "常用",
      "收藏",
    ]
      .map((s) =>
        btn(
          action,
          s || "全部",
          "scope",
          `data-value="${s}" aria-pressed="${s === active}"`,
        ),
      )
      .join("")}</div>`;
  }
  function movementsPage() {
    const custom = data.customExercises.filter((e) => !e.archived).length;
    const gear = equipment === "全部" ? "器械筛选" : equipment;
    return (
      top(
        "动作",
        `<span class="library-summary">${builtin.length} 个内置动作${custom ? " · 自定义 " + custom : ""}</span>`,
        btn(
          "customExercise",
          icon("plus") + " 自定义动作",
          "secondary custom-create",
        ),
      ) +
      `<div class="library-tools">
        <div class="library-search">${searchField("movement-search", search, "搜索动作")}
        ${btn("gearMenu", icon("sliders") + gear, "gear-button" + (equipment !== "全部" ? " filtered" : ""), `aria-haspopup="dialog" aria-label="筛选器械，当前${equipment}"`)}</div>
        ${scopes(libraryScope, "libraryScope")}
      </div>
      <div class="catalog-layout"><aside class="categories" aria-label="训练部位">${categoryOptions()
        .map((x) =>
          btn(
            "category",
            x,
            "cat " + (category === x ? "active" : ""),
            `data-value="${x}" aria-pressed="${category === x}"`,
          ),
        )
        .join(
          "",
        )}</aside><section class="movement-list" id="movement-results">${movementResults()}</section></div>`
    );
  }
  function refreshLibrary() {
    limit = 45;
    const side = $(".categories");
    for (const item of side.querySelectorAll(".cat")) {
      const active = item.dataset.value === category;
      item.classList.toggle("active", active);
      item.setAttribute("aria-pressed", String(active));
    }
    const item = side.querySelector(".active");
    if (item) {
      const y = item.offsetTop - side.scrollTop;
      if (y < 0 || y + item.offsetHeight > side.clientHeight)
        side.scrollTop =
          item.offsetTop - (side.clientHeight - item.offsetHeight) / 2;
    }
    $("#movement-results").innerHTML = movementResults();
    const top =
      $(".catalog-layout").getBoundingClientRect().top -
      $(".library-tools").offsetHeight;
    if (top < 0) window.scrollBy(0, top);
  }
  function matchesEquipment(e, gear) {
    return (
      gear === "全部" ||
      e.equipment === gear ||
      (gear === "负重" && e.name.includes("负重")) ||
      (gear === "史密斯机" && e.name.includes("史密斯"))
    );
  }
  function categoryForGear(cat, gear) {
    // Keep the current body part only when the selected gear is available there.
    if (gear === "全部" || !builtin.some((e) => e.category === cat)) return cat;
    return catalogView().library.some(
      (e) => e.category === cat && matchesEquipment(e, gear),
    )
      ? cat
      : "全部";
  }
  function filteredCatalog(
    cat = category,
    q = search,
    eq = equipment,
    scope = libraryScope,
  ) {
    const source =
      cat === "已删除"
        ? data.customExercises.filter((e) => e.archived)
        : cat === "已用旧动作"
          ? catalogView().legacy
          : scope === "收藏"
            ? [...catalogView().library, ...catalogView().legacy]
            : catalogView().library;
    return RijiLibrary.rank(
      source.filter(
        (e) =>
          (cat === "全部" ||
            cat === "已用旧动作" ||
            cat === "已删除" ||
            (cat === "自定义" ? !!customMovement(e.id) : e.category === cat)) &&
          matchesEquipment(e, eq) &&
          RijiLibrary.matches(e, q),
      ),
      data,
      scope,
      q,
    );
  }
  function moveLabel(e, tag = "") {
    const saved = data.favorites.includes(e.id);
    return `<div class="grow"><div class="move-name">${esc(e.name)}</div><div class="move-meta">${saved ? '<span class="saved-star" aria-label="已收藏">' + icon("star") + "</span>" : ""}${esc(e.equipment)} · ${esc(e.category)}${tag ? `<span class="substitute-label">${tag}</span>` : ""}</div></div>`;
  }
  function noMatches(scope, picker = false) {
    const hasFilter = picker
      ? modal.query ||
        (modal.gear || "全部") !== "全部" ||
        modal.category !== "全部"
      : search || equipment !== "全部" || category !== "全部";
    const reset = btn("resetSearch", "查看全部动作", "text-btn wide");
    if (scope === "收藏" && !data.favorites.length)
      return empty("暂无收藏", "点动作详情里的星标收藏", "star") + reset;
    if ((scope === "常用" || scope === "最近") && !data.sessions.length)
      return (
        empty("暂无训练记录", "完成训练后，这里会列出练过的动作", "clock") +
        reset
      );
    return (
      empty("没有找到动作", "试试其他关键词或筛选条件", "search") +
      (scope || hasFilter ? reset : "") +
      (picker ? "" : btn("customExercise", "新建自定义动作", "secondary wide"))
    );
  }
  function movementResults() {
    const entries = filteredCatalog();
    const animated = entries.filter((e) => animationFor(e)).length;
    return (
      `<div class="filter-counter" role="status" aria-label="${entries.length} 个动作，${animated} 个有动画演示">${entries.length} 个动作</div>` +
      entries
        .slice(0, limit)
        .map(
          (e) =>
            `<div class="move-row"><button data-action="detail" data-id="${esc(e.id)}" class="row grow">${thumb(e)}${moveLabel(e)}</button><button class="mini-plus" data-action="quickAdd" data-id="${esc(e.id)}" aria-label="添加${esc(e.name)}">${icon("plus")}</button></div>`,
        )
        .join("") +
      (entries.length ? "" : noMatches(libraryScope)) +
      (entries.length > limit
        ? btn(
            "loadMore",
            `加载更多（${limit}/${entries.length}）`,
            "text-btn wide",
          )
        : "")
    );
  }
  function savedExercise(e) {
    const rows = e.sets.map((s, i) => {
      const group =
        s.type === "warmup"
          ? "热身"
          : s.type === "drop"
            ? "递减"
            : i + 1 + " 组";
      const kg = e.perSide
        ? `单边 ${C.displayWeight(e, s.weight)} kg<small>（总重 ${s.weight} kg）</small>`
        : s.weight + " kg";
      const amount =
        e.mode === "time"
          ? s.seconds + " 秒" + (s.reps ? " × " + s.reps + " 次" : "")
          : e.mode === "reps"
            ? s.reps + " 次"
            : kg + " × " + s.reps + " 次";
      return `<div class="saved-line"><span>${group}</span><span>${amount}</span>${s.effort ? "<small>" + esc(s.effort) + "</small>" : ""}</div>`;
    });
    return `<section class="saved-exercise">
      <div class="row">${thumb(movement(e.exerciseId))}<h3 class="grow">${esc(e.name)}</h3><small>${e.sets.length} 组</small></div>
      ${training.substituteLabel(e)}
      ${e.note ? `<p class="memo">${esc(e.note)}</p>` : ""}
      <div class="saved-set">${rows.join("")}</div></section>`;
  }
  function exerciseHistory(w, id) {
    const sets = w.exercises
      .filter((e) => e.exerciseId === id)
      .flatMap((e) =>
        e.sets
          .filter((s) => s.done && C.validSet(e, s))
          .map((s) => {
            const unit = e.perSide ? "单边 " : "";
            const load =
              e.mode === "weight"
                ? unit + C.displayWeight(e, s.weight) + " kg × "
                : "";
            const value =
              e.mode === "time"
                ? s.seconds + " 秒" + (s.reps ? " × " + s.reps + " 次" : "")
                : load + s.reps + " 次";
            return (
              (s.type === "warmup"
                ? "热身 "
                : s.type === "drop"
                  ? "递减 "
                  : "") + value
            );
          }),
      );
    return btn(
      "session",
      `<span class="grow"><strong>${w.date}</strong> · ${sets.length} 组<small>${sets.slice(0, 5).join("　")}${sets.length > 5 ? " …" : ""}</small></span>${icon("chevron")}`,
      "exercise-history",
      `data-id="${esc(w.id)}"`,
    );
  }
  function historyCard(w) {
    const stats = C.workoutStats(w);
    return `<button class="history-item" data-action="session" data-id="${esc(w.id)}"><div class="history-date"><strong>${w.date.slice(8)}</strong><small>${w.date.slice(5, 7)} 月</small></div><div class="grow"><h3>${esc(w.title)}</h3><p>${w.exercises.length} 个动作 · ${stats.sets} 组 · ${training.amountLabel(w)}</p><p style="margin-top:4px">${esc(
      w.exercises
        .map((e) => e.name)
        .slice(0, 3)
        .join(" / "),
    )}</p></div>${icon("chevron")}</button>`;
  }
  function historyPage() {
    return RijiFootprint.render(data, {
      session: (id) => openModal("session", { id }),
      share: showShare,
      body: () => openModal("body"),
      stats: () => openModal("stats"),
    });
  }
  function setting(a, i, label, value = "") {
    return `<button class="setting-row" data-action="${a}">${icon(i)}<label>${label}</label><small>${value}</small>${icon("chevron", "chevron")}</button>`;
  }
  function mePage() {
    const stats = data.sessions.map(C.workoutStats),
      volume = stats.reduce((n, s) => n + s.volume, 0),
      sets = stats.reduce((n, s) => n + s.sets, 0),
      days = new Set(data.sessions.map((x) => x.date)).size;
    return (
      top(
        "我的",
        data.settings.lastBackup
          ? "上次备份 · " + esc(data.settings.lastBackup)
          : "记录仅保存在本机",
      ) +
      `<div class="record-grid">
        <div class="record"><strong>${num(days)}<small> 天</small></strong><span>累计训练</span></div>
        <div class="record"><strong>${num(sets)}<small> 组</small></strong><span>完成组数</span></div>
        <div class="record"><strong>${num(volume)}<small> kg</small></strong><span>训练容量</span></div>
      </div>
      <div class="settings-group">
        ${setting("stats", "chart", "训练统计", stats.length ? stats.length + " 次训练" : "")}
        ${setting("body", "scale", "身体数据", data.bodyLogs.length ? data.bodyLogs.length + " 次测量" : "")}
        ${setting("showFavorites", "star", "我的收藏", data.favorites.length + " 个动作")}
        ${setting("allPlans", "book", "我的计划", data.plans.length + " 个")}
      </div>
      <div class="settings-group">
        ${setting("timerSettings", "clock", "组间休息", data.settings.restSeconds ? data.settings.restSeconds + " 秒" : "不计时")}
        ${setting("weekGoal", "target", "每周目标", data.settings.weekGoal + " 天")}
        ${setting("theme", data.settings.theme === "dark" ? "moon" : "sun", "外观", { dark: "深色", light: "浅色", system: "跟随系统" }[data.settings.theme])}
        ${setting("preferences", "sliders", "偏好与备份")}
      </div>
      <div class="settings-group">
        ${setting("export", "download", "导出备份", "JSON")}
        ${setting("import", "upload", "导入备份")}
        ${setting("about", "shield", "关于与数据", "2.3.0")}
      </div>`
    );
  }
  const renderTimer = training.renderTimer;
  // Only user-initiated back navigation should reopen the parent sheet.
  // Saving a change must never revive an old confirmation or a deleted entry.
  const subpages = {
    managePlans: ["plan", "planEdit"],
    plan: ["planEdit"],
    planEdit: ["picker", "confirm"],
    templates: ["program"],
    programAdded: ["planEdit"],
    exerciseMenu: ["picker"],
    workoutIndex: ["picker"],
    detail: ["customExercise", "confirm", "picker"],
    picker: ["picker"],
    customExercise: ["confirm"],
    historyPicker: ["session", "copyPrompt"],
    session: ["editSession", "confirm", "copyPrompt"],
    preferences: ["importConfirm"],
  };
  function openModal(type, more = {}) {
    if (!modal) returnFocus = document.activeElement;
    const parent = subpages[modal?.type]?.includes(type) ? modal : null;
    if (parent) {
      parent.scroll =
        $(".body-scroll, .detail-scroll, #picker-results")?.scrollTop ||
        $(".sheet")?.scrollTop ||
        0;
      if (parent.type === "exerciseMenu") {
        parent.draft = {
          note: $("#ex-note").value,
          rest: $("#ex-rest").value,
          pair: $("#ex-pair").value,
        };
      }
    }
    modal = { type, parent, ...more };
    renderModal();
  }
  function backModal() {
    if (!modal?.parent) return closeModal();
    modal = modal.parent;
    renderModal();
    const sheet =
      $(".body-scroll, .detail-scroll, #picker-results") || $(".sheet");
    if (sheet && modal?.scroll) sheet.scrollTop = modal.scroll;
  }
  function closeModal() {
    if (
      modal?.returnTo &&
      ["customExercise", "bodyEdit", "confirm"].includes(modal.type)
    ) {
      modal = modal.returnTo;
      renderModal();
      return;
    }
    window.RijiMotion?.dispose();
    modal = null;
    $("#overlay").innerHTML = "";
    $("#app").inert = false;
    returnFocus?.focus?.({ preventScroll: true });
    returnFocus = null;
  }
  function modalFrame(title, content, footer = "", type = "") {
    const detail = type === "detail";
    const bodyPage =
      type === "body" ||
      type === "bodyEdit" ||
      type === "planEdit" ||
      type === "session";
    const body = detail
      ? `<div class="detail-scroll" tabindex="0" aria-label="动作介绍内容"><div class="detail-content">${content}</div></div><div class="detail-footer">${footer}</div>`
      : bodyPage
        ? `<div class="body-scroll">${content}</div><div class="body-footer">${footer}</div>`
        : content + footer;
    return `<div class="sheet-backdrop" data-action="backdrop"><section class="sheet${type === "picker" ? " picker-sheet" : ""}${detail ? " detail-sheet" : bodyPage ? " body-sheet" : ""}" role="dialog" data-sheet="${type}" aria-modal="true" aria-label="${esc(title)}"><div class="between sheet-header"><h2 class="sheet-title">${esc(title)}</h2>${ib("close", "close", "关闭")}</div>${body}</section></div>`;
  }
  const bodyNum = (value) =>
    new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 }).format(value);
  function bodyChart(trend, metric) {
    const values = trend.entries;
    if (!values.length)
      return `<div class="body-chart-empty">${icon("chart")}<p>${modal.bodyDays && modal.bodyDays !== "all" ? "此范围内" : ""}还没有${metric.label}记录</p></div>`;
    const min = Math.min(...values.map((entry) => entry.value));
    const max = Math.max(...values.map((entry) => entry.value));
    const padding = Math.max((max - min) * 0.15, 0.5);
    const low = Math.max(0, min - padding),
      high = max + padding;
    const firstDay = Date.parse(values[0].date + "T00:00:00Z");
    const span = Date.parse(values.at(-1).date + "T00:00:00Z") - firstDay;
    const points = values.map((entry) => ({
      ...entry,
      x: span
        ? 46 + ((Date.parse(entry.date + "T00:00:00Z") - firstDay) / span) * 260
        : 176,
      y: 132 - ((entry.value - low) / (high - low)) * 108,
    }));
    return `<svg class="body-chart" viewBox="0 0 320 170" role="img" aria-label="${metric.label}变化趋势，${values.length} 次测量，最新 ${bodyNum(trend.latest.value)} ${metric.unit}">
      ${[high, (high + low) / 2, low].map((value, index) => `<path d="M46 ${24 + index * 54}H306" class="body-chart-grid"/><text x="0" y="${28 + index * 54}" class="body-chart-label">${bodyNum(value)}</text>`).join("")}
      <polyline points="${points.map((point) => `${point.x},${point.y}`).join(" ")}" class="body-chart-line"/>
      ${points.length <= 90 ? points.map((point) => `<circle cx="${point.x}" cy="${point.y}" r="3.5" class="body-chart-dot"><title>${point.date} · ${bodyNum(point.value)} ${metric.unit}</title></circle>`).join("") : ""}
      <text x="46" y="160" class="body-chart-label">${values[0].date.slice(5).replace("-", "/")}</text>${span ? `<text x="306" y="160" text-anchor="end" class="body-chart-label">${values.at(-1).date.slice(5).replace("-", "/")}</text>` : ""}
    </svg>`;
  }
  function bodyContent() {
    const key = modal.bodyMetric || "weight",
      metric = C.bodyMetrics[key];
    const trend = C.bodyTrend(data, key, modal.bodyDays || "all");
    const changeUnit = key === "bodyFat" ? "个百分点" : metric.unit;
    const change =
      trend.change === null
        ? "再记录一次，就能查看变化"
        : `较范围内首条 ${trend.change > 0 ? "+" : ""}${bodyNum(trend.change)} ${changeUnit}`;
    const logs = data.bodyLogs
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date));
    const count = modal.bodyLimit || 30;
    return `<div class="body-metrics" aria-label="选择身体指标">${Object.entries(
      C.bodyMetrics,
    )
      .map(([name, info]) => {
        const latest = C.bodyTrend(data, name).latest;
        return btn(
          "bodyMetric",
          `<span>${info.label}</span><strong>${latest ? bodyNum(latest.value) : "—"}<small>${info.unit}</small></strong>${latest ? `<small>${latest.date}</small>` : ""}`,
          "body-metric",
          `data-metric="${name}" aria-pressed="${name === key}"`,
        );
      })
      .join("")}</div>
      <section class="body-trend" aria-label="${metric.label}趋势"><div class="between body-trend-header"><h3>${metric.label}变化</h3><div class="body-ranges" aria-label="查看范围">${[
        [30, "30 天"],
        [90, "90 天"],
        ["all", "全部"],
      ]
        .map(([days, label]) =>
          btn(
            "bodyRange",
            label,
            "body-range",
            `data-days="${days}" aria-pressed="${(modal.bodyDays || "all") === days}"`,
          ),
        )
        .join("")}</div></div>
      ${trend.latest ? `<div class="body-latest"><strong id="body-latest-value">${bodyNum(trend.latest.value)} ${metric.unit}</strong><span>${trend.latest.date} · 最近测量</span></div><p id="body-change" class="body-change">${change}</p>` : ""}
      ${bodyChart(trend, metric)}</section>
      ${logs.length ? `<div class="between body-history-heading"><h3>历史记录</h3><small>${logs.length} 条</small></div>` : ""}
      <div class="body-history">${
        logs.length
          ? logs
              .slice(0, count)
              .map(
                (record) =>
                  `<article class="body-log"><div class="between"><h4>${record.date}</h4><div class="row">${ib("editBody", "edit", `编辑${record.date}身体记录`, `data-id="${esc(record.id)}"`)}${ib("deleteBody", "trash", `删除${record.date}身体记录`, `data-id="${esc(record.id)}"`)}</div></div><div class="body-log-values">${Object.entries(
                    C.bodyMetrics,
                  )
                    .filter(([name]) => record[name] > 0)
                    .map(
                      ([name, info]) =>
                        `<span>${info.label}<strong>${bodyNum(record[name])} ${info.unit}</strong></span>`,
                    )
                    .join("")}</div></article>`,
              )
              .join("")
          : ""
      }</div>
      ${logs.length > count ? btn("moreBody", `查看更多（还有 ${logs.length - count} 条）`, "secondary wide") : ""}`;
  }
  function field(label, id, value = "", type = "text", extra = "") {
    return `<label class="sheet-field"><span>${label}</span><input id="${id}" type="${type}" value="${esc(value)}" ${extra}></label>`;
  }
  function selectField(label, id, options, value, extra = "") {
    return `<label class="sheet-field"><span>${label}</span><select aria-label="${esc(label)}" id="${id}" ${extra}>${options
      .map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        return `<option value="${esc(v)}" ${value === v ? "selected" : ""}>${esc(l)}</option>`;
      })
      .join("")}</select></label>`;
  }
  function renderModal() {
    if (!modal) {
      closeModal();
      return;
    }
    let title = "",
      content = "",
      footer = "";
    const m = modal;
    const special = training.modalView(m);
    if (special) [title, content, footer] = special;
    else if (m.type === "preferences") {
      title = "偏好与备份";
      content =
        selectField(
          "外观",
          "theme-choice",
          [
            ["dark", "深色"],
            ["light", "浅色"],
            ["system", "跟随系统"],
          ],
          data.settings.theme,
        ) +
        option("fast-start", "跳过欢迎页", data.settings.fastStart) +
        option("reminder", "30 天未备份时提醒", data.settings.backupReminder) +
        `<p class="hint">上次备份 · ${data.settings.lastBackup || "暂无"}</p>${btn("restorePrevious", "查看导入前的副本", "secondary wide")}`;
      footer = btn("savePrefs", "保存", "primary wide start");
    } else if (m.type === "templates") {
      title = "训练模板";
      content = `<div class="template-filters">${[
        ["level", "训练经验"],
        ["goal", "训练目标"],
        ["equipment", "场地器械"],
      ]
        .map(([key, label]) =>
          selectField(
            label,
            "template-" + key,
            ["全部", ...new Set(programs.map((p) => p[key]))],
            templateFilters[key],
            `data-template-filter="${key}"`,
          ),
        )
        .join("")}</div><div id="template-results">${templateResults()}</div>`;
    } else if (m.type === "program") {
      const p = programs.find((p) => p.id === m.id);
      if (!p) return closeModal();
      title = p.name;
      content = `${btn("templates", "← 返回模板库", "text-btn")}<div class="program-intro"><span class="tag green">${p.level} · ${p.goal}</span><p>${esc(p.description)}</p><small>${p.equipment} · ${p.frequency} · ${p.duration}</small><h3>一周怎么练</h3><p>${esc(p.schedule)}</p><details><summary>训练与调整建议</summary><p class="plan-notes hint">${esc(p.guidance)}</p></details></div>${p.sessions.map((session, i) => `<section class="program-session"><div class="between"><h3>${String(i + 1).padStart(2, "0")} / ${esc(session.name)}</h3><small>${session.exerciseIds.length} 个动作</small></div>${session.notes ? `<p class="hint">${esc(session.notes)}</p>` : ""}${session.exerciseIds.map((id) => `<div class="move-row">${thumb(movement(id))}<div class="grow"><h3>${esc(movement(id)?.name)}</h3><small>${targetSummary(session.targets[id], movement(id))}</small></div></div>`).join("")}</section>`).join("")}<p class="hint">添加后，每份计划都能单独调整。</p>`;
      footer = `<div class="program-footer">${btn("addProgram", `添加到我的计划（${p.sessions.length} 份）`, "primary wide", `data-id="${p.id}"`)}</div>`;
    } else if (m.type === "programAdded") {
      title = "已添加到我的计划";
      content = `${m.ids.map((id, i) => (!data.active ? btn("startPlan", "开始 " + esc(m.names[i]), "primary wide start", `data-id="${esc(id)}"`) : "") + btn("editPlan", `编辑 ${esc(m.names[i])} ${icon("chevron")}`, "secondary wide added-plan", `data-id="${esc(id)}"`)).join("")}`;
    } else if (m.type === "newWorkout") {
      title = "新建训练";
      content =
        field("训练名称", "new-title", "自由训练", "text", 'maxlength="100"') +
        field("训练日期", "new-date", selectedDay, "date") +
        '<p class="hint">训练中自动保存</p>';
      footer = btn("startWorkout", "开始记录", "primary wide start");
    } else if (m.type === "gearMenu") {
      title = "筛选器械";
      content = `<div class="gear-options">${gearOptions
        .map((x) =>
          btn(
            "equipment",
            x === "全部" ? "全部器械" : x,
            "gear-option",
            `data-value="${x}" aria-pressed="${x === equipment}"`,
          ),
        )
        .join("")}</div>`;
    } else if (m.type === "picker") {
      const swapping = m.target === "swap";
      const managing = m.target === "substitutes";
      title = swapping
        ? "替补动作"
        : managing
          ? "设置替补动作"
          : m.target === "plan"
            ? "选择计划动作"
            : "添加动作";
      const all = (options, name) => [["全部", name], ...options.slice(1)];
      const base = movement(m.baseId);
      const adding =
        swapping &&
        data.active.exercises
          .find((x) => x.id === m.swapId)
          ?.sets.every((s) => s.done);
      const intro = swapping
        ? adding
          ? "已完成的组保留，切换动作继续练。"
          : `替换「${esc(movement(m.currentId)?.name)}」的未完成组，已练的组保留。`
        : managing
          ? `与「${esc(base?.name)}」互为替补，所有训练共用。`
          : "";
      content =
        (intro ? `<p class="substitute-info">${intro}</p>` : "") +
        searchField("picker-search", m.query || "", "筛选动作") +
        `<div class="pick-filters">${selectField("训练部位", "picker-category", all(categoryOptions(), "全部部位"), m.category || "胸")}${selectField("器械", "pick-gear", all(gearOptions, "全部器械"), m.gear || "全部")}</div>
        ${scopes(m.scope || "", "pickerScope")}
        <div class="picker" id="picker-results">${pickerResults()}</div>`;
      const secondary = swapping
        ? base && !base.archived
          ? btn(
              "manageSubstitutes",
              "管理替补",
              "secondary",
              `data-id="${esc(m.baseId)}"`,
            )
          : ""
        : btn(
            "customFromPicker",
            icon("plus") + "自定义",
            "secondary",
            'aria-label="新建自定义动作"',
          );
      footer = `<div class="picked-list" role="group" aria-label="已选动作，按加入顺序排列"></div>
        <div class="sheet-actions">${secondary}${btn("confirmPicker", "", "primary", 'id="confirm-picker"')}</div>`;
    } else if (m.type === "detail") {
      const e = movement(m.id);
      if (!e) return closeModal();
      title = e.name;
      const records = data.sessions
          .slice()
          .sort(C.newestFirst)
          .filter((w) => w.exercises.some((x) => x.exerciseId === e.id)),
        best = Math.max(
          0,
          ...records.flatMap((w) =>
            w.exercises
              .filter((x) => x.exerciseId === e.id)
              .flatMap((x) =>
                x.sets
                  .filter(
                    (s) => s.done && s.type !== "warmup" && C.validSet(x, s),
                  )
                  .map((s) =>
                    e.mode === "time"
                      ? s.seconds
                      : e.mode === "reps"
                        ? s.reps
                        : s.weight,
                  ),
              ),
          ),
        );
      content =
        `<div class="detail-overview"><div class="detail-tags">${[
          ...new Set([e.category, e.equipment, ...e.parts]),
        ]
          .slice(0, 6)
          .map(
            (p, i) =>
              `<span class="tag${i === 0 ? " green" : ""}">${esc(p)}</span>`,
          )
          .join("")}</div>` +
        (animationFor(e)?.review === "flagged"
          ? `<p class="motion-warning">${esc(animationFor(e).warning || "动作姿势或器械位置待复核，请先查看文字要点。")}已暂停自动播放。</p>`
          : "") +
        thumb(e, true) +
        (animationFor(e)
          ? '<p class="hint media-credit"><strong>动画仅作示意，可能存在变形。</strong>请对照动作要点，不要模仿异常关节角度或器械位置。</p>'
          : `<p class="hint">${customMovement(e.id) ? "这是你的自定义动作。" : builtin.some((x) => x.id === e.id) ? "轻量版仅为部分常用动作配图。" : "此动作用于保留你的旧训练和计划。"}</p>`) +
        `</div>` +
        substituteSettings(e) +
        exerciseGuide(e) +
        (e.notes
          ? `<div class="exercise-notes"><h3>动作说明</h3><p>${esc(e.notes)}</p></div>`
          : "") +
        `<section class="detail-records" aria-label="训练记录"><h3>训练记录</h3><div class="record-grid"><div class="record"><strong>${records.length}</strong><span>记录次数</span></div><div class="record"><strong>${num(best)}<small> ${e.mode === "time" ? "秒" : e.mode === "reps" ? "次" : "kg"}</small></strong><span>${e.mode === "time" ? "单组最长时间" : e.mode === "reps" ? "单组最多次数" : "历史最高总重"}</span></div></div>` +
        (records.length
          ? `<div class="detail-history"><h3>最近记录</h3>${records
              .slice(0, 3)
              .map((w) => exerciseHistory(w, e.id))
              .join("")}</div>`
          : "") +
        `</section>`;
      const saved = data.favorites.includes(e.id);
      footer = `<div class="sheet-actions">${btn("favorite", icon("star") + (saved ? "已收藏" : "收藏"), "secondary", `data-id="${esc(e.id)}" aria-pressed="${saved}"`)}${btn("quickAdd", "加入训练", "primary", `data-id="${esc(e.id)}"`)}</div>`;
      if (customMovement(e.id))
        footer += `<div class="sheet-actions custom-management">${btn("editCustom", "编辑动作", "text-btn", `data-id="${esc(e.id)}"`)}${e.archived ? btn("restoreCustom", "恢复到动作库", "text-btn", `data-id="${esc(e.id)}"`) : btn("deleteCustom", "删除动作", "danger-btn", `data-id="${esc(e.id)}"`)}</div>`;
    } else if (m.type === "plan") {
      const p = data.plans.find((x) => x.id === m.id);
      if (!p) return closeModal();
      title = p.name;
      content = p.exerciseIds
        .map((id) => {
          const e = movement(id);
          return e
            ? `<div class="move-row">${thumb(e)}<div class="grow"><h3>${esc(e.name)}</h3><small>${targetSummary(p.targets?.[id], e)}</small></div></div>`
            : "";
        })
        .join("");
      content += training.planButtons(p);
      footer = `<div class="sheet-actions">${btn("editPlan", "编辑计划", "secondary", `data-id="${esc(p.id)}"`)}${data.active ? btn("resumeWorkout", "返回训练", "primary") : btn("startPlan", "用计划开始", "primary", `data-id="${esc(p.id)}"`)}</div>`;
    } else if (m.type === "planEdit") {
      title = planDraft.isNew ? "新建计划" : "编辑计划";
      content = `<div class="plan-editor">
        ${field("计划名称", "plan-name", planDraft.name, "text", 'maxlength="100" placeholder="例如：上肢力量"')}
        <div class="between plan-heading"><h3>训练动作 <small id="plan-count">${planDraft.exerciseIds.length}</small></h3>${btn("planPicker", icon("plus") + " 选择动作", "text-btn")}</div>
        <div id="plan-exercises">${planExercises()}</div>
      </div>`;
      footer = `<div class="sheet-actions plan-actions">${!planDraft.isNew ? btn("deletePlan", "删除", "danger-btn") : ""}${btn("savePlan", "保存计划", "primary wide")}</div>`;
    } else if (m.type === "customExercise") {
      const e = m.id ? customMovement(m.id) : null;
      if (m.id && !e) return closeModal();
      const used = e && C.customExerciseInUse(data, e.id);
      title = e ? "编辑自定义动作" : "自定义动作";
      content =
        field(
          "动作名称",
          "custom-name",
          e?.name || "",
          "text",
          'maxlength="60" placeholder="例如：我的绳索划船"',
        ) +
        selectField(
          "训练部位",
          "custom-category",
          [
            ...new Set([
              ...builtin.map((e) => e.category),
              "全身",
              "其他",
              ...(e ? [e.category] : []),
            ]),
          ],
          e?.category || "胸",
        ) +
        selectField(
          "器械",
          "custom-equipment",
          [...new Set([...gearOptions.slice(1), ...(e ? [e.equipment] : [])])],
          e?.equipment || "自重",
        ) +
        selectField(
          "记录方式",
          "custom-mode",
          [
            ["weight", "重量 + 次数"],
            ["reps", "次数"],
            ["time", "时间（秒）"],
          ],
          e?.mode || "weight",
          used ? "disabled" : "",
        ) +
        (used
          ? '<p class="hint">已有训练记录，记录方式保持不变。其他信息可继续编辑。</p>'
          : "") +
        `<label class="sheet-field"><span>动作说明（可选）</span><textarea id="custom-notes" maxlength="2000" rows="3" placeholder="例如器械档位、动作要点或自己的习惯">${esc(e?.notes || "")}</textarea></label><p class="hint">自定义动作随备份导出。</p>`;
      footer = btn("saveCustom", "保存动作", "primary wide start");
    } else if (m.type === "confirm") {
      title = m.title;
      content = `<p class="muted">${esc(m.message)}</p>`;
      footer = `<div class="sheet-actions">${btn("close", "取消", "secondary")}${btn(m.confirmAction, m.confirmLabel || "确认", "primary", m.id ? `data-id="${esc(m.id)}"` : "")}</div>`;
    } else if (m.type === "historyPicker") {
      title = data.active ? "从历史追加动作" : "从历史开练";
      content =
        searchField(
          "history-search",
          m.query || "",
          "搜索历史训练",
          "搜索动作、部位、计划或日期",
        ) +
        `<div class="repeat-filters">
        ${btn("historyRecent", "最近训练", "scope", `aria-pressed="${!m.lastWeek}"`)}
        ${btn("historyWeek", "上周今天", "scope", `aria-pressed="${!!m.lastWeek}"`)}
        ${btn("historyCalendar", icon("calendar") + "日历", "scope")}
        </div>
        <div id="repeat-list" class="fp body-scroll">${RijiFootprint.repeatList(data, m)}</div>`;
    } else if (m.type === "copyPrompt") {
      const today = data.active.date === C.dateKey();
      title = today ? "追加到今天的训练？" : "还有一场训练进行中";
      content = today
        ? `<p class="copy-prompt">将「${esc(m.name)}」的 ${m.count} 个动作加到「${esc(data.active.title)}」末尾。保留已记录的组和正在计时的休息。</p>`
        : `<p class="copy-prompt">${data.active.date} 的「${esc(data.active.title)}」还没结束。请先返回处理，再复制到今天。</p>`;
      footer = `<div class="sheet-actions">${btn("close", "取消", "secondary")}${today ? btn("appendHistory", "确认追加") : btn("resumeWorkout", "返回训练")}</div>`;
    } else if (m.type === "session") {
      const w = data.sessions.find((w) => w.id === m.id);
      if (!w) return closeModal();
      title = w.title;
      content =
        `<p class="record-date">${w.date} · 已完成</p>${setMetric(w)}` +
        w.exercises.map(savedExercise).join("") +
        (w.notes ? `<p class="memo">${esc(w.notes)}</p>` : "");
      const editing = data.active?.resumeOf === w.id;
      const id = `data-id="${esc(w.id)}"`;
      content += `${w.feeling ? '<p class="memo">感受 · ' + esc(w.feeling) + "</p>" : ""}${w.photo ? '<img class="memory" alt="纪念照片" src="' + w.photo + '">' : ""}`;
      if (editing) {
        content += '<p class="hint">加练中，当前显示上次保存的记录。</p>';
        footer = btn("resumeWorkout", "返回训练", "primary wide");
      } else {
        content += `<div class="quick-grid">${btn("editSession", "编辑记录", "secondary", id)}${btn("sharePeriod", "分享日签", "secondary", `data-id="${w.date}"`)}</div>`;
        content += btn("deleteSession", "删除记录", "danger-btn wide", id);
        const copy = btn("repeatSession", "复制到今天", "secondary", id);
        const resume = data.active
          ? btn("resumeWorkout", "返回训练", "primary")
          : btn("continueSession", icon("play") + " 继续训练", "primary", id);
        footer = `<div class="sheet-actions">${copy}${resume}</div>`;
      }
    } else if (m.type === "stats") {
      title = "训练统计";
      content = statsContent();
    } else if (m.type === "body") {
      title = "身体数据";
      content = bodyContent();
      footer = btn(
        "newBody",
        icon("plus") + "记录身体数据",
        "primary wide body-save",
      );
    } else if (m.type === "bodyEdit") {
      const record = m.id
        ? data.bodyLogs.find((entry) => entry.id === m.id)
        : null;
      if (m.id && !record) return closeModal();
      title = m.id ? "编辑身体记录" : "记录身体数据";
      content =
        field("记录日期", "body-date", record?.date || C.dateKey(), "date") +
        `<div class="body-fields">${["height", "weight", "bodyFat", "waist"]
          .map((key) => {
            const metric = C.bodyMetrics[key];
            return field(
              `${metric.label}（${metric.unit}）`,
              `body-${key}`,
              record?.[key] || "",
              "number",
              `min="0.01" max="${metric.max}" step="any" inputmode="decimal" placeholder="未测量"`,
            );
          })
          .join(
            "",
          )}</div><p class="hint">${m.id ? "清空即删除当天该项，请至少保留一项。" : "至少填一项。同日自动合并，留空保留原值。"}</p>`;
      footer = btn("saveBody", "保存记录", "primary wide body-save");
    } else if (m.type === "timerSettings") {
      title = "组间休息";
      content = `<div class="rest-choices" role="group" aria-label="自动休息时长">
        ${[0, 30, 60, 90, 120, 180].map((s) => btn("setRest", s ? s + " 秒" : "不计时", "chip", `data-seconds="${s}"`)).join("")}
        </div>
        ${field("自定义时长（秒）", "rest-seconds", data.settings.restSeconds || "", "number", 'inputmode="numeric" min="0" max="3600" step="1" placeholder="不计时"')}
        <p class="hint">不计时会暂停所有自动倒计时，保留计划设置。</p>
        ${option("haptic", "轻触反馈", data.settings.haptic !== false)}
        ${option("sound", "前台休息提示音", data.settings.sound)}
        ${window.NativeStore?.scheduleRest ? option("notify", "允许锁屏休息提醒", data.settings.notify) : ""}`;
      footer = `<div class="sheet-actions rest-actions">${btn("startRest", "立即计时", "secondary")}${btn("saveRest", "保存设置", "primary")}</div>`;
    } else if (m.type === "weekGoal") {
      title = "每周训练目标";
      content = selectField(
        "计划每周训练多少天",
        "week-goal",
        [1, 2, 3, 4, 5, 6, 7].map((x) => [String(x), x + " 天"]),
        String(data.settings.weekGoal),
      );
      footer = btn("saveGoal", "保存目标", "primary wide start");
    } else if (m.type === "importConfirm") {
      title = "导入备份";
      content = `<p>备份包含 <strong>${m.data.sessions.length}</strong> 次训练、<strong>${m.data.plans.length}</strong> 个计划和 <strong>${m.data.bodyLogs.length}</strong> 条身体记录。</p><p class="hint">确认后会替换本机数据，并保留替换前的一份本机副本。锁屏提醒需重新开启。</p>`;
      footer = `<div class="sheet-actions">${btn("close", "取消", "secondary")}${btn("applyImport", "确认替换", "primary")}</div>`;
    } else if (m.type === "storageError") {
      title = "本地数据读取失败";
      content =
        "<p>当前数据暂时无法读取，已停止写入以保护原文件。可以重新读取，或导入之前保存的日跻备份。</p>";
      footer = `<div class="sheet-actions">${rawStored ? btn("exportRaw", "导出原始数据", "secondary") : btn("retryLoad", "重试", "secondary")}${btn("import", "导入备份", "primary")}</div>`;
    } else if (m.type === "about") {
      title = "关于日跻";
      content = `<div class="row about-brand"><div class="brand-icon"><img src="brand-mark.svg" alt="" width="44" height="44"></div><div><h2>日跻 2.3.0</h2><small>力量训练记录</small></div></div><p>如月之恒，如日之升</p><p class="hint">——《诗经·小雅·天保》</p><hr class="divider"><h3>本机存储</h3><p class="hint">无需账号，数据不会上传。卸载前请导出 JSON 备份，否则本机记录将一并删除。</p><h3>动作演示</h3><p class="hint">${builtin.filter((e) => animationFor(e)).length} 个离线动画，部分由 AI 生成。高亮仅示意参与肌群，请结合动作要点查看。</p>`;
    }
    window.RijiMotion?.dispose();
    $("#overlay").innerHTML = modalFrame(title, content, footer, m.type);
    $("#app").inert = true;
    const sheet = $(".sheet");
    if (m.type === "timerSettings") syncRestChoice();
    if (m.type === "picker") {
      updatePickerSelection();
      $("#picker-results").scrollTop = m.scrollTop || 0;
    }
    sheet.tabIndex = -1;
    sheet.focus({ preventScroll: true });
    if (m.type === "detail") {
      RijiLibrary.detail(sheet, movement(m.id), data, esc);
      if (animationFor(movement(m.id)))
        window.RijiMotion?.attach(
          sheet,
          animationFor(movement(m.id)),
          !m.paused,
        );
    }
  }
  function updatePickerSelection(scrollEnd = true) {
    const { selected = [], target } = modal;
    const tray = $(".picked-list");
    const offset = tray.scrollLeft;
    tray.innerHTML = selected
      .map((id, i) => {
        const name = esc(movement(id)?.name || id);
        return btn(
          "unpick",
          `<b>${i + 1}</b><span>${name}</span>${icon("close")}`,
          "picked-item",
          `data-index="${i}" aria-label="移除第${i + 1}项，${name}"`,
        );
      })
      .join("");
    tray.hidden = !selected.length;
    if (target === "swap" && selected.length) {
      const [id] = selected;
      tray.innerHTML = `<span class="swap-choice">${esc(movement(id)?.name)}</span>`;
      if (
        id !== modal.baseId &&
        !C.substitutesFor(data, id).length &&
        movement(modal.baseId) &&
        !movement(modal.baseId).archived
      )
        tray.insertAdjacentHTML(
          "beforeend",
          '<label class="remember-swap"><input type="checkbox" id="remember-swap" checked>记为互相替补</label>',
        );
    }
    tray.scrollLeft = scrollEnd ? tray.scrollWidth : offset;
    const confirm = $("#confirm-picker");
    const canClear =
      target === "substitutes" &&
      C.substitutesFor(groupState(), modal.baseId).length;
    confirm.disabled = !selected.length && !canClear;
    confirm.textContent =
      target === "substitutes"
        ? canClear && !selected.length
          ? "清空替补组"
          : `确认选择（${selected.length}）`
        : target === "swap"
          ? selected[0] === modal.baseId
            ? "换回原动作"
            : "确认替补"
          : (target === "plan" ? "确认选择" : "添加已选") +
            `（${selected.length}）`;
    for (const row of document.querySelectorAll(
      "#picker-results [data-action=pick]",
    )) {
      const at = selected.indexOf(row.dataset.id);
      row.setAttribute("aria-pressed", String(at >= 0));
      row.querySelector(".check-circle").textContent =
        at < 0 ? "" : target === "swap" ? "✓" : at + 1;
    }
  }
  function refreshPicker() {
    modal.limit = 60;
    const list = $("#picker-results");
    list.innerHTML = pickerResults();
    list.scrollTop = 0;
  }
  function pickerResults() {
    const m = modal;
    let entries = filteredCatalog(
      m.category || "胸",
      m.query || "",
      m.gear || "全部",
      m.scope || "",
    );
    const tags = new Map();
    if (m.baseId) {
      const swapping = m.target === "swap";
      const state = groupState();
      const group = C.substitutesFor(state, m.baseId);
      const skip = swapping ? m.currentId : m.baseId;
      const pinned =
        swapping && m.baseId !== m.currentId ? [m.baseId, ...group] : group;
      const initial =
        !m.query &&
        !m.scope &&
        (!m.gear || m.gear === "全部") &&
        m.category === movement(skip)?.category;
      entries = entries.filter((e) => e.id !== skip && !e.archived);
      if (initial) {
        const first = pinned
          .map(movement)
          .filter(
            (e) => e && e.id !== skip && (!e.archived || e.id === m.baseId),
          );
        entries = [...first, ...entries.filter((e) => !pinned.includes(e.id))];
      }
      for (const id of group) tags.set(id, "同组替补");
      if (swapping) tags.set(m.baseId, "原动作");
      else
        for (const other of state.substituteGroups)
          if (!other.includes(m.baseId))
            for (const id of other) tags.set(id, "选中将移入本组");
    }
    return (
      entries
        .slice(0, m.limit || 60)
        .map((e) => {
          const at = (m.selected || []).indexOf(e.id);
          return `<button class="move-row" data-action="pick" data-id="${esc(e.id)}" aria-pressed="${at >= 0}">${thumb(e)}${moveLabel(e, tags.get(e.id))}<span class="check-circle" aria-hidden="true">${at < 0 ? "" : m.target === "swap" ? "✓" : at + 1}</span></button>`;
        })
        .join("") +
      (entries.length > (m.limit || 60)
        ? btn("pickerMore", "加载更多", "text-btn wide")
        : "") +
      (entries.length ? "" : noMatches(m.scope, true))
    );
  }
  function statsContent() {
    const now = new Date(),
      monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const weekStart = C.dateKey(monday),
      today = C.dateKey(now);
    const days = new Set(),
      byDay = new Map(),
      parts = new Map(),
      pr = new Map();
    for (const w of data.sessions) {
      if (w.date >= weekStart && w.date <= today) days.add(w.date);
      let result = byDay.get(w.date);
      if (!result) byDay.set(w.date, (result = { volume: 0, sets: 0 }));
      for (const e of w.exercises) {
        let part = parts.get(e.category);
        if (!part) parts.set(e.category, (part = { volume: 0, sets: 0 }));
        const key = e.exerciseId + "/" + e.mode;
        for (const s of e.sets) {
          if (!s.done || !C.validSet(e, s)) continue;
          const kg = e.mode === "weight" ? s.weight * s.reps : 0;
          result.sets++;
          result.volume += kg;
          part.sets++;
          part.volume += kg;
          if (s.type === "warmup") continue;
          const weight = e.mode === "weight" && s.weight > 0;
          const unit = weight ? "kg" : e.mode === "time" ? "秒" : "次";
          const value = weight
            ? s.weight
            : e.mode === "time"
              ? s.seconds
              : s.reps;
          const last = pr.get(key);
          if (
            !last ||
            (weight && last.unit !== "kg") ||
            (unit === last.unit &&
              (value > last.value ||
                (weight && value === last.value && s.reps > last.reps)))
          ) {
            pr.set(key, { name: e.name, value, unit, reps: s.reps });
          }
        }
      }
    }
    const count = days.size;
    const weeks = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - 6 + i);
      return {
        label: "日一二三四五六"[d.getDay()],
        volume: 0,
        sets: 0,
        ...byDay.get(C.dateKey(d)),
      };
    });
    const key = weeks.some((d) => d.volume > 0) ? "volume" : "sets",
      unit = key === "volume" ? "kg" : "组";
    const max = Math.max(1, ...weeks.map((x) => x[key]));
    const useVolume = [...parts.values()].every((p) => p.volume > 0);
    const partData = [...parts].map(([name, p]) => [
      name,
      useVolume ? p.volume : p.sets,
    ]);
    const total = partData.reduce((a, [, v]) => a + v, 0);
    return `<div class="card"><div class="between"><h3>本周训练</h3><span class="tag green">${count} / ${data.settings.weekGoal} 天</span></div><div class="part-bar" style="margin-top:14px"><span style="width:${Math.min(100, (count / Math.max(1, data.settings.weekGoal)) * 100)}%"></span></div></div><div class="card"><div class="between"><h3>近 7 天${key === "volume" ? "训练容量" : "完成组数"}</h3><small>${unit}</small></div><div class="bars">${weeks.map((d) => `<div class="bar"><div class="bar-column" style="height:${Math.max(3, (d[key] / max) * 85)}px" title="${num(d[key])} ${unit}"></div><small>${d.label}</small></div>`).join("")}</div><p class="hint">合计 ${num(weeks.reduce((n, d) => n + d[key], 0))} ${unit}</p></div><div class="section"><h3>部位${useVolume ? "容量" : "组数"}分布</h3></div>${
      partData
        .sort((a, b) => b[1] - a[1])
        .map(
          ([p, v]) =>
            `<div class="between"><span>${esc(p)}</span><small>${num(v)} ${useVolume ? "kg" : "组"}</small></div><div class="part-bar"><span style="width:${total ? (v / total) * 100 : 0}%"></span></div>`,
        )
        .join("") || empty("还没有训练数据", "完成训练后查看分布", "chart")
    }<div class="section"><h3>动作个人纪录 · PR</h3></div>${
      [...pr.values()]
        .sort((a, b) => a.unit.localeCompare(b.unit) || b.value - a.value)
        .slice(0, 30)
        .map(
          (p) =>
            `<div class="setting-row"><span class="grow">${esc(p.name)}</span><strong class="accent">${num(p.value)} ${p.unit}</strong>${p.unit === "kg" ? "<small>× " + p.reps + "</small>" : ""}</div>`,
        )
        .join("") ||
      '<p class="hint">保存训练后，自动记录每个动作的最佳单组表现。</p>'
    }`;
  }

  function ensureActive() {
    if (!data.active)
      persist(C.startWorkout(data, { date: selectedDay }, catalog()));
  }
  // Keep return positions in memory. A cold start always opens the live workout.
  const trail = [];
  function visit(next) {
    if (next === tab) return;
    if (tab === "training" && data.active && !minimized && $(".running"))
      workoutScroll = window.scrollY;
    const previous = trail.findIndex((page) => page.tab === tab);
    if (previous !== -1) trail.splice(previous, 1);
    trail.push({ tab, y: window.scrollY, review });
    tab = next;
    review = "";
  }
  function returnPage() {
    const page = trail.pop();
    tab = page?.tab || "training";
    review = page?.review || "";
    render();
    window.scrollTo(0, page?.y || 0);
  }
  function minimizeWorkout() {
    if (!data.active || minimized || tab !== "training") return;
    workoutScroll = window.scrollY;
    minimized = true;
    render();
    window.scrollTo(0, 0);
  }
  function resumeWorkout() {
    if (!data.active) return;
    const y = minimized || tab !== "training" ? workoutScroll : window.scrollY;
    visit("training");
    minimized = false;
    selectedDay = data.active.date;
    closeModal();
    render();
    window.scrollTo(0, y);
  }
  function beginPlan(id) {
    const plan = data.plans.find((p) => p.id === id);
    if (!plan) throw Error("计划不存在");
    persist(C.startPlan(data, plan, catalog(), selectedDay));
    visit("training");
    closeModal();
    render();
    window.scrollTo(0, 0);
  }
  function updateHistoryScope(lastWeek) {
    modal.lastWeek = !!lastWeek;
    modal.limit = 24;
    $('[data-action="historyRecent"]').setAttribute(
      "aria-pressed",
      String(!lastWeek),
    );
    $('[data-action="historyWeek"]').setAttribute(
      "aria-pressed",
      String(!!lastWeek),
    );
    const list = $("#repeat-list");
    list.innerHTML = RijiFootprint.repeatList(data, modal);
    list.scrollTop = 0;
  }
  function requestCopy(el) {
    const { id, sourceDay: day } = el.dataset;
    const source = { id, day };
    if (!data.active) return startCopy(source);
    const rows = data.sessions.filter((w) =>
      id !== undefined ? w.id === id : w.date === day,
    );
    if (!rows.length) throw Error("没有找到对应的训练记录");
    openModal("copyPrompt", {
      source,
      name: day ? day + " 全天训练" : rows[0].title,
      count: rows.reduce((n, w) => n + w.exercises.length, 0),
    });
  }
  function startCopy(source) {
    const offset = data.active?.exercises.length || 0;
    const next = C.repeatWorkout(data, source);
    persist(next);
    minimized = false;
    selectedDay = next.active.date;
    visit("training");
    closeModal();
    render();
    if (offset) training.jump(next.active.exercises[offset].id);
    else window.scrollTo(0, 0);
  }
  function exportText(text) {
    if (native()) NativeStore.exportBackup(text);
    else {
      const url = URL.createObjectURL(
        new Blob([text], { type: "application/json" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "日跻备份-" + C.dateKey() + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
  function syncRestChoice() {
    const input = $("#rest-seconds");
    const seconds = input.validity.valid ? Number(input.value) : NaN;
    for (const button of document.querySelectorAll(".rest-choices button")) {
      const selected = Number(button.dataset.seconds) === seconds;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
    $('[data-action="startRest"]').disabled = !seconds;
  }
  function saveRestSettings(startNow) {
    const input = $("#rest-seconds");
    if (!input.validity.valid) throw Error("休息时间请输入 0–3600 秒的整数");
    const value = Number(input.value);
    mutate((s) => {
      readRestSettings(s);
      s.settings.restSeconds = value;
      if (!value) s.timer = null;
      else if (startNow)
        s.timer = { endsAt: Date.now() + value * 1000, duration: value };
    });
    closeModal();
    render();
  }
  function validateName(value) {
    const name = String(value || "").trim();
    if (!name || name.length > 100) throw Error("请填写 1–100 字的名称");
    return name;
  }
  const handlers = {
    minimizeWorkout,
    resumeWorkout,
    continueSession(el) {
      persist(C.continueSession(data, el.dataset.id));
      visit("training");
      selectedDay = data.active.date;
      closeModal();
      render();
      window.scrollTo(0, 0);
    },
    toggleMotion() {
      setMotionPlaying(!!modal?.paused);
    },
    tab(el) {
      if (el.dataset.tab === "training" && tab !== "training" && data.active)
        return resumeWorkout();
      visit(el.dataset.tab);
      review = "";
      closeModal();
      render();
      window.scrollTo(0, 0);
    },
    day(el) {
      selectedDay = el.dataset.date;
      render();
    },
    newWorkout() {
      if (data.active) return resumeWorkout();
      openModal("newWorkout");
    },
    startWorkout() {
      const title = validateName($("#new-title").value),
        date = $("#new-date").value;
      if (!C.validDate(date)) throw Error("请选择有效日期");
      persist(C.startWorkout(data, { title, date }, catalog()));
      selectedDay = date;
      visit("training");
      openModal("picker", {
        selected: [],
        category: "全部",
        target: "workout",
      });
      render();
    },
    addMovements() {
      openModal("picker", {
        selected: [],
        category: "全部",
        target: "workout",
      });
    },
    manageSubstitutes(el) {
      const baseId = el.dataset.id;
      openModal("picker", {
        target: "substitutes",
        baseId,
        category: movement(baseId)?.category || "全部",
        selected: C.substitutesFor(groupState(), baseId),
      });
    },
    close() {
      if (
        ["picker", "copyPrompt"].includes(modal?.type) ||
        modal?.parent?.type === "historyPicker"
      )
        backModal();
      else closeModal();
    },
    backdrop(el, event) {
      if (event.target === el) handlers.close();
    },
    libraryScope(el) {
      libraryScope = el.dataset.value;
      category = "全部";
      for (const button of el.parentElement.children)
        button.setAttribute("aria-pressed", String(button === el));
      refreshLibrary();
    },
    pickerScope(el) {
      modal.scope = el.dataset.value;
      modal.category = "全部";
      $("#picker-category").value = "全部";
      for (const button of el.parentElement.children)
        button.setAttribute("aria-pressed", String(button === el));
      refreshPicker();
    },
    category(el) {
      category = el.dataset.value;
      refreshLibrary();
    },
    gearMenu() {
      openModal("gearMenu");
    },
    equipment(el) {
      equipment = el.dataset.value;
      category = categoryForGear(category, equipment);
      closeModal();
      const button = $(".gear-button");
      button.innerHTML =
        icon("sliders") + (equipment === "全部" ? "器械筛选" : equipment);
      button.classList.toggle("filtered", equipment !== "全部");
      button.setAttribute("aria-label", "筛选器械，当前" + equipment);
      refreshLibrary();
    },
    clearSearch(el) {
      const input = el.closest(".search, .fp-search").querySelector("input");
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus({ preventScroll: true });
    },
    resetSearch() {
      if (modal?.type === "picker") {
        Object.assign(modal, {
          scope: "",
          category: "全部",
          gear: "全部",
          query: "",
          limit: 60,
          scrollTop: 0,
        });
        return renderModal();
      }
      libraryScope = "";
      search = "";
      category = equipment = "全部";
      limit = 45;
      render();
      window.scrollTo(0, 0);
    },
    loadMore() {
      limit += 60;
      $("#movement-results").innerHTML = movementResults();
    },
    detail(el) {
      const id = el.dataset.id;
      if (!window.EXERCISE_GUIDANCE && !customMovement(id)) {
        loadLocal("exercise-guidance.js")
          .then(() => {
            if (el.isConnected && !modal) openModal("detail", { id });
          })
          .catch((e) => toast(e.message));
      } else openModal("detail", { id });
    },
    quickAdd(el) {
      ensureActive();
      persist(C.addExercise(data, el.dataset.id, catalog()));
      closeModal();
      visit("training");
      minimized = false;
      render();
      training.jump(data.active.exercises.at(-1).id);
      toast("已加入训练");
    },
    pick(el) {
      const id = el.dataset.id,
        selected = modal.selected || (modal.selected = []),
        idx = selected.indexOf(id);
      if (modal.target === "swap") selected.splice(0, selected.length, id);
      else if (idx < 0) selected.push(id);
      else selected.splice(idx, 1);
      updatePickerSelection(idx < 0);
    },
    unpick(el) {
      const at = Number(el.dataset.index);
      const keyboard = el.matches(":focus-visible");
      modal.selected.splice(at, 1);
      updatePickerSelection(false);
      const items = $(".picked-list").children;
      if (keyboard)
        (items[at] || items[at - 1] || $("#picker-search")).focus({
          preventScroll: true,
        });
    },
    pickerMore() {
      modal.limit = (modal.limit || 60) + 60;
      $("#picker-results").innerHTML = pickerResults();
    },
    confirmPicker() {
      const selected = modal.selected || [];
      if (modal.target === "substitutes") {
        const next = C.setSubstitutes(groupState(), modal.baseId, selected);
        if (modal.parent?.type === "planEdit")
          planDraft.substituteGroups = next.substituteGroups;
        else {
          persist(next);
          render();
        }
        if (modal.parent?.target === "swap") {
          modal.parent.selected = [];
          modal.parent.scroll = 0;
        }
        backModal();
        return;
      }
      if (!selected.length) throw Error("请至少选择一个动作");
      if (modal.target === "swap")
        return training.replace(
          modal.swapId,
          selected[0],
          $("#remember-swap")?.checked,
        );
      if (modal.target === "plan") {
        planDraft.exerciseIds = [...selected];
        if (modal.parent?.type === "planEdit") backModal();
        else openModal("planEdit");
        return;
      }
      let next = data;
      const offset = data.active.exercises.length;
      const previous = C.previousByExercise(data.sessions, data.active.date);
      for (const id of selected)
        next = C.addExercise(next, id, catalog(), previous);
      persist(next);
      closeModal();
      render();
      if (offset) training.jump(data.active.exercises[offset].id);
    },
    addSet(el) {
      mutate((s) => {
        const e = s.active.exercises.find((x) => x.id === el.dataset.id),
          last = e.sets[e.sets.length - 1];
        if (e.sets.length >= 200) throw Error("每个动作最多 200 组");
        e.sets.push(
          last ? { ...last, id: C.uid(), done: false } : C.initialSet(e.mode),
        );
      });
      render();
    },
    exerciseMenu(el) {
      openModal("exerciseMenu", { id: el.dataset.id });
    },
    discard() {
      const continuing = data.active.resumeOf !== undefined;
      openModal("confirm", {
        title: continuing ? "放弃加练？" : "放弃本次训练？",
        message: continuing
          ? "这次加练的改动将丢失，保留上次保存的记录。"
          : "将删除本次训练，历史记录不受影响。",
        confirmAction: "confirmDiscard",
        confirmLabel: continuing ? "放弃加练" : "放弃训练",
      });
    },
    confirmDiscard() {
      mutate((s) => {
        s.active = null;
        s.timer = null;
      });
      closeModal();
      render();
    },
    newPlan() {
      planDraft = { id: C.uid(), name: "", exerciseIds: [], isNew: true };
      openModal("planEdit");
    },
    templates() {
      openModal("templates");
    },
    program(el) {
      openModal("program", { id: el.dataset.id });
    },
    resetTemplateFilters() {
      templateFilters = { level: "全部", goal: "全部", equipment: "全部" };
      renderModal();
    },
    addProgram(el) {
      const p = programs.find((p) => p.id === el.dataset.id),
        count = data.plans.length;
      persist(C.addProgram(data, p, catalog()));
      if (data.active)
        training.added(
          data.active.id,
          data.plans.slice(count).map((p) => p.id),
        );
      visit("training");
      render();
      openModal("programAdded", {
        ids: data.plans.slice(count).map((p) => p.id),
        names: p.sessions.map((p) => p.name),
      });
    },
    togglePlanTarget(el) {
      const id = el.dataset.id;
      planDraft.openId = planDraft.openId === id ? null : id;
      refreshPlan(planDraft.exerciseIds.indexOf(id));
    },
    setPlanTarget(el) {
      planDraft.targets ||= {};
      const timed = movement(el.dataset.id)?.mode === "time";
      planDraft.targets[el.dataset.id] = {
        sets: 3,
        reps: timed ? 0 : 10,
        seconds: timed ? 30 : 0,
        restSeconds: data.settings.restSeconds,
      };
      refreshPlan(planDraft.exerciseIds.indexOf(el.dataset.id));
    },
    togglePlanWeight(el) {
      const id = el.dataset.id;
      const t = planDraft.targets[id];
      t.perSide = !t.perSide;
      refreshPlan(planDraft.exerciseIds.indexOf(id));
      $(".plan-options .weight-mode").focus({ preventScroll: true });
    },
    clearPlanTarget(el) {
      delete planDraft.targets[el.dataset.id];
      refreshPlan(planDraft.exerciseIds.indexOf(el.dataset.id));
    },
    plan(el) {
      openModal("plan", { id: el.dataset.id });
    },
    startPlan(el) {
      beginPlan(el.dataset.id);
    },
    editPlan(el) {
      const p = data.plans.find((p) => p.id === el.dataset.id);
      if (!p) throw Error("计划不存在");
      planDraft = { ...C.clone(p), isNew: false };
      openModal("planEdit");
    },
    planPicker() {
      planDraft.name = $("#plan-name").value;
      openModal("picker", {
        target: "plan",
        selected: [...planDraft.exerciseIds],
        category: "胸",
      });
    },
    planRemove(el) {
      const i = Number(el.dataset.index);
      planDraft.exerciseIds.splice(i, 1);
      planDraft.openId = null;
      refreshPlan(Math.min(i, planDraft.exerciseIds.length - 1));
    },
    planUp(el) {
      const i = Number(el.dataset.index);
      [planDraft.exerciseIds[i - 1], planDraft.exerciseIds[i]] = [
        planDraft.exerciseIds[i],
        planDraft.exerciseIds[i - 1],
      ];
      refreshPlan(i - 1);
    },
    savePlan() {
      const name = validateName($("#plan-name").value);
      if (!planDraft.exerciseIds.length) throw Error("请至少添加一个动作");
      persist(
        C.savePlan(
          { ...data, substituteGroups: groupState().substituteGroups },
          {
            ...planDraft,
            name,
            exerciseIds: planDraft.exerciseIds,
            targets: Object.fromEntries(
              Object.entries(planDraft.targets || {}).filter(([id]) =>
                planDraft.exerciseIds.includes(id),
              ),
            ),
          },
        ),
      );
      closeModal();
      render();
      toast("计划已保存");
    },
    deletePlan() {
      openModal("confirm", {
        title: "删除计划",
        message: "只删除计划，不影响训练历史。",
        confirmAction: "confirmDeletePlan",
        id: planDraft.id,
        confirmLabel: "删除计划",
      });
    },
    confirmDeletePlan(el) {
      mutate((s) => {
        s.plans = s.plans.filter((p) => p.id !== el.dataset.id);
      });
      closeModal();
      render();
    },
    customExercise() {
      openModal("customExercise");
    },
    customFromPicker() {
      modal.scrollTop = $("#picker-results").scrollTop;
      openModal("customExercise", { returnTo: C.clone(modal) });
    },
    editCustom(el) {
      openModal("customExercise", { id: el.dataset.id });
    },
    saveCustom() {
      const editId = modal.id,
        returnTo = modal.returnTo;
      persist(
        C.saveCustomExercise(
          data,
          {
            ...(editId ? { id: editId } : {}),
            name: $("#custom-name").value,
            category: $("#custom-category").value,
            equipment: $("#custom-equipment").value,
            mode: $("#custom-mode").value,
            notes: $("#custom-notes").value,
          },
          builtin,
        ),
      );
      const id = editId || data.customExercises.at(-1).id;
      modal = null;
      closeModal();
      if (returnTo) {
        returnTo.selected =
          returnTo.target === "swap"
            ? [id]
            : [...new Set([...(returnTo.selected || []), id])];
        returnTo.category = "自定义";
        returnTo.query = "";
        returnTo.scope = "";
        returnTo.gear = "全部";
        returnTo.scrollTop = 0;
        openModal("picker", returnTo);
      } else {
        libraryScope = "";
        category = "自定义";
        search = "";
        equipment = "全部";
        visit("movements");
        render();
      }
      toast("自定义动作已保存");
    },
    deleteCustom(el) {
      openModal("confirm", {
        title: "删除自定义动作",
        message:
          "从动作库和收藏中移除，已有训练、计划和历史记录保留。可在“已删除”分类中恢复。",
        confirmAction: "confirmDeleteCustom",
        confirmLabel: "删除动作",
        id: el.dataset.id,
      });
    },
    confirmDeleteCustom(el) {
      persist(C.archiveCustomExercise(data, el.dataset.id));
      closeModal();
      render();
      toast("已从动作库移除，训练记录已保留");
    },
    restoreCustom(el) {
      persist(C.archiveCustomExercise(data, el.dataset.id, false));
      category = "自定义";
      search = "";
      equipment = "全部";
      libraryScope = "";
      renderModal();
      if (tab === "movements") render();
      toast("动作已恢复");
    },
    favorite(el) {
      const id = el.dataset.id;
      mutate((s) => {
        s.favorites = s.favorites.includes(id)
          ? s.favorites.filter((x) => x !== id)
          : [...s.favorites, id];
      });
      const saved = data.favorites.includes(id);
      el.setAttribute("aria-pressed", String(saved));
      el.innerHTML = icon("star") + (saved ? "已收藏" : "收藏");
      if (tab === "movements") {
        $("#movement-results").innerHTML = movementResults();
        returnFocus =
          [
            ...document.querySelectorAll(
              '#movement-results [data-action="detail"]',
            ),
          ].find((button) => button.dataset.id === id) ||
          $('.scopes [aria-pressed="true"]');
      }
    },
    showFavorites() {
      libraryScope = "收藏";
      visit("movements");
      category = "全部";
      search = "";
      equipment = "全部";
      limit = 45;
      render();
      window.scrollTo(0, 0);
    },
    allPlans() {
      if (data.active) return openModal("managePlans");
      visit("training");
      render();
      window.scrollTo(0, 0);
    },
    session(el) {
      openModal("session", { id: el.dataset.id });
    },
    historyPicker() {
      openModal("historyPicker");
    },
    historyRecent() {
      updateHistoryScope(false);
    },
    historyWeek() {
      updateHistoryScope(true);
    },
    moreHistory() {
      modal.limit = (modal.limit || 24) + 24;
      $("#repeat-list").innerHTML = RijiFootprint.repeatList(data, modal);
    },
    historyCalendar() {
      closeModal();
      RijiFootprint.showCalendar();
      visit("history");
      render();
      window.scrollTo(0, 0);
    },
    copyHistory: requestCopy,
    repeatSession: requestCopy,
    appendHistory() {
      if (modal?.type === "copyPrompt")
        startCopy({ ...modal.source, append: true });
    },
    deleteSession(el) {
      openModal("confirm", {
        title: "删除训练记录",
        message: "这次训练及其统计将被删除，其他记录不受影响。",
        confirmAction: "confirmDeleteSession",
        id: el.dataset.id,
        confirmLabel: "删除记录",
      });
    },
    confirmDeleteSession(el) {
      if (el.dataset.id === data.active?.resumeOf) throw Error("请先结束加练");
      mutate((s) => {
        s.sessions = s.sessions.filter((w) => w.id !== el.dataset.id);
      });
      closeModal();
      render();
      toast("记录已删除");
    },
    stats() {
      openModal("stats");
    },
    theme() {
      mutate((s) => {
        s.settings.theme = s.settings.theme === "dark" ? "light" : "dark";
      });
      render();
    },
    timerSettings() {
      openModal("timerSettings");
    },
    setRest(el) {
      $("#rest-seconds").value = Number(el.dataset.seconds) || "";
      syncRestChoice();
    },
    saveRest() {
      saveRestSettings(false);
    },
    startRest() {
      saveRestSettings(true);
    },
    weekGoal() {
      openModal("weekGoal");
    },
    saveGoal() {
      const value = Number($("#week-goal").value);
      mutate((s) => {
        s.settings.weekGoal = value;
      });
      closeModal();
      render();
    },
    body() {
      openModal("body");
    },
    newBody() {
      openModal("bodyEdit", { returnTo: { ...modal } });
    },
    editBody(el) {
      openModal("bodyEdit", { id: el.dataset.id, returnTo: { ...modal } });
    },
    bodyMetric(el) {
      modal.bodyMetric = el.dataset.metric;
      renderModal();
      $(`[data-action="bodyMetric"][data-metric="${modal.bodyMetric}"]`).focus({
        preventScroll: true,
      });
    },
    bodyRange(el) {
      modal.bodyDays =
        el.dataset.days === "all" ? "all" : Number(el.dataset.days);
      renderModal();
      $(`[data-action="bodyRange"][data-days="${modal.bodyDays}"]`).focus({
        preventScroll: true,
      });
    },
    moreBody() {
      const position = $(".body-scroll").scrollTop;
      modal.bodyLimit = (modal.bodyLimit || 30) + 30;
      renderModal();
      $(".body-scroll").scrollTop = position;
    },
    saveBody() {
      const input = { id: modal.id, date: $("#body-date").value };
      for (const key of Object.keys(C.bodyMetrics))
        input[key] = $(`#body-${key}`).value;
      persist(C.saveBodyLog(data, input));
      modal = modal.returnTo || { type: "body" };
      if (!C.bodyTrend(data, modal.bodyMetric || "weight").latest)
        modal.bodyMetric =
          Object.keys(C.bodyMetrics).find((key) => Number(input[key]) > 0) ||
          "weight";
      renderModal();
      toast("身体数据已保存");
    },
    deleteBody(el) {
      openModal("confirm", {
        title: "删除身体记录",
        message: "删除这一条身体数据。",
        confirmAction: "confirmDeleteBody",
        id: el.dataset.id,
        confirmLabel: "删除记录",
        returnTo: { ...modal },
      });
    },
    confirmDeleteBody(el) {
      mutate((s) => {
        s.bodyLogs = s.bodyLogs.filter((x) => x.id !== el.dataset.id);
      });
      openModal("body");
    },
    export() {
      exportText(C.exportBackup(data));
    },
    preferences() {
      openModal("preferences");
    },
    savePrefs() {
      mutate((s) => {
        s.settings.theme = $("#theme-choice").value;
        s.settings.fastStart = $("#fast-start").checked;
        s.settings.backupReminder = $("#reminder").checked;
      });
      closeModal();
      render();
    },
    restorePrevious() {
      const raw = native()
        ? NativeStore.previous()
        : localStorage.getItem("riji-before-import");
      if (!raw) throw Error("还没有可恢复的副本");
      openModal("importConfirm", { data: C.restore(raw) });
    },
    retryLoad() {
      location.reload();
    },
    exportRaw() {
      if (!rawStored) throw Error("读取失败，暂无可导出的数据");
      if (native() && NativeStore.exportRaw)
        return NativeStore.exportRaw(rawStored);
      exportText(rawStored);
    },
    import() {
      if (native()) NativeStore.importBackup();
      else $("#import-file").click();
    },
    applyImport() {
      if (needsLegacy(modal.data)) {
        const m = modal;
        resolveLegacy()
          .then(() => {
            if (modal === m) safe(handlers.applyImport);
          })
          .catch((e) => toast(e.message));
        return;
      }
      const next = modal.data,
        wasBroken = storageBroken;
      delete next.settings.notify;
      delete next.settings.lastBackup;
      C.serialize(next);
      let previous;
      if (native()) {
        if (!NativeStore.snapshot?.())
          throw Error("无法保存恢复副本，未替换当前数据");
      } else {
        previous = localStorage.getItem("riji-before-import");
        const old = localStorage.getItem("jilian-state");
        if (old) localStorage.setItem("riji-before-import", old);
      }
      storageBroken = false;
      try {
        persist(next);
      } catch (e) {
        storageBroken = wasBroken;
        if (!native()) {
          if (previous === null) localStorage.removeItem("riji-before-import");
          else localStorage.setItem("riji-before-import", previous);
        }
        throw e;
      }
      review = "";
      trail.length = 0;
      minimized = false;
      training.resetView();
      closeModal();
      render();
      toast("备份已恢复");
    },
    about() {
      openModal("about");
    },
  };
  Object.assign(handlers, training.actions);
  document.addEventListener("keydown", (ev) => {
    const el = ev.target;
    if (ev.key === "Tab" && modal && !$(".rp-studio")) {
      const focusable = [
        ...document.querySelectorAll(
          ".sheet button:not(:disabled),.sheet input:not(:disabled),.sheet textarea,.sheet select,.sheet [tabindex='0']",
        ),
      ].filter((x) => x.offsetWidth && x.offsetHeight);
      const edge = ev.shiftKey ? focusable[0] : focusable.at(-1);
      if (edge && (el === edge || el === $(".sheet"))) {
        ev.preventDefault();
        (ev.shiftKey ? focusable.at(-1) : focusable[0]).focus();
      }
    }
    if (ev.key !== "Enter" || !el.dataset.field) return;
    ev.preventDefault();
    const row = el.closest(".set-row");
    if (el.dataset.field === "weight")
      row.querySelector("[data-field=reps]").focus();
    else {
      el.blur();
      const button = row.querySelector(".check:not(.done)");
      if (button) button.click();
    }
  });
  document.addEventListener("click", (event) => {
    const el = event.target.closest("[data-action]");
    if (!el || el.disabled) return;
    const action = handlers[el.dataset.action];
    if (action) safe(() => action(el, event));
  });
  document.addEventListener("input", (event) => {
    const el = event.target;
    if (el.id === "rest-seconds") return syncRestChoice();
    if (el.id === "movement-search") {
      search = el.value;
      el.nextElementSibling.hidden = !search;
      if (search) category = "全部";
      refreshLibrary();
    } else if (el.id === "picker-search") {
      modal.query = el.value;
      el.nextElementSibling.hidden = !modal.query;
      if (el.value) {
        modal.category = "全部";
        $("#picker-category").value = "全部";
      }
      refreshPicker();
    } else if (el.id === "history-search") {
      el.nextElementSibling.hidden = !el.value;
      modal.query = el.value;
      updateHistoryScope(modal.lastWeek);
    } else if (el.id === "plan-name") {
      planDraft.name = el.value;
    } else if (el.dataset.target) {
      const { planId, target } = el.dataset,
        goal = planDraft.targets[planId];
      if (el.value === "" && ["weight", "high"].includes(target))
        delete goal[target];
      else if (target === "weight")
        goal.weight = C.totalWeight(goal, el.valueAsNumber);
      else goal[target] = Number(el.value);
      el.closest(".plan-exercise").querySelector("small").textContent =
        targetSummary(goal, movement(planId));
    }
  });
  document.addEventListener("change", (event) => {
    const el = event.target;
    if (el.dataset.templateFilter) {
      templateFilters[el.dataset.templateFilter] = el.value;
      $("#template-results").innerHTML = templateResults();
    } else if (el.id === "session-photo") {
      training.photo(el.files[0]);
    } else if (el.dataset.field) {
      safe(() => training.updateNumber(el));
    } else if (el.id === "pick-gear") {
      modal.gear = el.value;
      modal.category = categoryForGear(modal.category || "胸", modal.gear);
      $("#picker-category").value = modal.category;
      refreshPicker();
    } else if (el.id === "picker-category") {
      modal.category = el.value;
      refreshPicker();
    } else if (el.id === "import-file") {
      const file = el.files[0];
      if (file) {
        if (file.size > 16 * 1024 * 1024) toast("备份文件超过 16 MB");
        else
          file
            .text()
            .then(window.receiveImport)
            .catch(() => toast("无法读取文件"));
      }
      el.value = "";
    }
  });
  window.nativeMessage = toast;
  window.backupSaved = () =>
    safe(() => {
      mutate((s) => (s.settings.lastBackup = C.dateKey()));
      if (tab === "me") render();
    });
  window.pauseExerciseAnimation = () => setMotionPlaying(false);
  window.receiveImport = (text) =>
    safe(() => {
      const imported = C.importBackup(text);
      openModal("importConfirm", { data: imported });
    });
  let welcomeTimer;
  function dismissWelcome() {
    const welcome = $("#welcome");
    if (!welcome) return false;
    clearTimeout(welcomeTimer);
    welcome.remove();
    document.body.classList.remove("welcoming");
    $("#app").inert = !!modal;
    $("#overlay").inert = false;
    return true;
  }
  $("#welcome").addEventListener("click", dismissWelcome);
  function back() {
    if (window.RijiPosters?.close?.()) return true;
    if (dismissWelcome()) return true;
    if (modal) {
      backModal();
      return true;
    }
    if (document.activeElement?.dataset.field) document.activeElement.blur();
    if (review) {
      handlers.dismissSummary();
      return true;
    }
    if (tab === "history" && RijiFootprint.back()) {
      render();
      window.scrollTo(0, 0);
      return true;
    }
    if (tab === "training" && data.active && !minimized) {
      minimizeWorkout();
      return true;
    }
    if (trail.length || tab !== "training") {
      returnPage();
      return true;
    }
    return false;
  }
  window.handleBack = () => safe(back) !== false;
  // Android dispatches its own system gesture. Other hosts have no back stack
  // for these in-document views. Leave horizontal controls and text alone.
  if (!(native() && /Android/i.test(navigator.userAgent))) {
    let edge;
    document.addEventListener(
      "touchstart",
      (event) => {
        edge = null;
        if (
          event.touches.length !== 1 ||
          event.target.closest(
            "input,textarea,select,canvas,.exercise-head .thumb,.fp-dial,.fp-long,.swap-strip,.chips,.jump-list,.picked-list,.rp-styles,.rp-sizes",
          )
        )
          return;
        const { clientX: x, clientY: y } = event.touches[0];
        if (x <= 20 || x >= innerWidth - 20)
          edge = { x, y, direction: x <= 20 ? 1 : -1 };
      },
      { passive: true },
    );
    document.addEventListener("touchcancel", () => {
      edge = null;
    });
    document.addEventListener(
      "touchend",
      (event) => {
        const from = edge;
        edge = null;
        if (!from || event.touches.length || !event.target.isConnected) return;
        const { clientX: x, clientY: y } = event.changedTouches[0];
        const dx = (x - from.x) * from.direction;
        if (dx >= 72 && dx > 2 * Math.abs(y - from.y)) window.handleBack();
      },
      { passive: true },
    );
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") window.handleBack();
  });
  let today = C.dateKey();
  function refreshDay() {
    const date = C.dateKey();
    if (
      date === today ||
      (data.active && !minimized) ||
      review ||
      modal ||
      $(".rp-studio")
    )
      return;
    const follow = selectedDay === today;
    today = date;
    if (follow) selectedDay = date;
    if ((follow && tab === "training") || tab === "history") render();
  }
  setInterval(() => {
    if (!document.hidden) refreshDay();
    const clock = $("#active-duration");
    if (clock && data.active)
      clock.textContent = duration(C.workoutStats(data.active).duration);
    training.timerTick();
  }, 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      setMotionPlaying(false);
      dismissWelcome();
    }
    if (!document.hidden) {
      refreshDay();
      updateTheme();
      renderTimer();
    }
  });
  if (needsLegacy(data))
    resolveLegacy()
      .then(render)
      .catch((e) => {
        render();
        toast(e.message);
      });
  else render();
  welcomeTimer = setTimeout(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dismissWelcome();
    } else {
      $("#welcome")?.classList.add("leaving");
      welcomeTimer = setTimeout(dismissWelcome, 180);
    }
  }, 1200);
  if (data.settings.fastStart) dismissWelcome();
})();
