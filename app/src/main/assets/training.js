// Home, the live training surface and the saved-session review share one set of metrics.
window.RijiTraining = function (api) {
  "use strict";
  const C = TrainCore;
  const {
    esc,
    ib,
    btn,
    icon,
    thumb,
    num,
    top,
    weekStrip,
    movement,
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
    refresh,
    $,
  } = api;
  const idAttr = (id) => `data-id="${esc(id)}"`;
  const current = () => api.data.active;
  const currentPlan = () =>
    api.data.plans.find((p) => p.id === current()?.planId);
  const count = (w) => w.exercises.reduce((n, e) => n + e.sets.length, 0);
  const prettyDate = (key) => key.slice(5).replace("-", " 月 ") + " 日";
  const session = (id) => api.data.sessions.find((w) => w.id === id);
  let historyRef,
    historyDate,
    previous,
    expanded = new Set(),
    pendingUndo,
    undoHandle,
    lastSound = 0;
  function prior(e) {
    const date = current().date;
    if (historyRef !== api.data.sessions || historyDate !== date) {
      historyRef = api.data.sessions;
      historyDate = date;
      previous = C.previousByExercise(historyRef, date);
    }
    return previous.get(e.exerciseId + "/" + e.mode);
  }
  function amounts(w) {
    const s = C.workoutStats(w);
    const lines = [];
    if (s.volume > 0) lines.push([num(s.volume), "kg", "训练容量"]);
    if (s.seconds > 0) lines.push([num(s.seconds), "秒", "累计计时"]);
    const free = w.exercises.reduce(
      (a, e) =>
        a +
        e.sets.reduce(
          (n, t) =>
            n +
            (t.done && e.mode !== "time" && (e.mode === "reps" || !t.weight)
              ? t.reps
              : 0),
          0,
        ),
      0,
    );
    if (free) lines.push([num(free), "次", "计次 / 自重"]);
    return lines;
  }
  function metric(w) {
    const s = C.workoutStats(w);
    const cols = [
      ...amounts(w),
      [s.sets, "组", "已完成"],
      s.duration < 60
        ? [s.duration, "秒", "训练时长"]
        : [Math.floor(s.duration / 60), "分钟", "训练时长"],
    ];
    return `<div class="summary sum-v2">${cols.map(([v, u, t]) => `<div class="metric"><strong>${v}<i>${u}</i></strong><label>${t}</label></div>`).join("")}</div>`;
  }
  const amountLabel = (w) =>
    amounts(w)
      .map(([v, u]) => v + " " + u)
      .join(" · ");
  function week(date = C.dateKey()) {
    const mon = new Date(date + "T12:00:00");
    mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
    const start = C.dateKey(mon);
    mon.setDate(mon.getDate() + 6);
    const end = C.dateKey(mon);
    return new Set(
      api.data.sessions
        .filter((w) => w.date >= start && w.date <= end)
        .map((w) => w.date),
    ).size;
  }
  function visiblePlans() {
    return api.data.plans
      .filter((p) => !p.archived)
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  }
  function nextPlan(date) {
    const plans = visiblePlans(),
      weekday = new Date(date + "T12:00:00").getDay();
    const scheduled = plans.find((p) => p.weekdays?.includes(weekday));
    if (scheduled) return scheduled;
    const previousPlan = api.data.sessions
      .filter((w) => w.planId && w.date <= date)
      .sort(C.newestFirst)
      .find((w) => plans.some((p) => p.id === w.planId));
    const recent = plans.find((p) => p.id === previousPlan?.planId);
    if (plans[0]?.pinned && !recent?.pinned) return plans[0];
    if (!recent?.group) return recent || plans[0];
    const cycle = api.data.plans.filter(
      (p) => p.group === recent.group && !p.archived,
    );
    return cycle[(cycle.indexOf(recent) + 1) % cycle.length];
  }
  function planInfo(p) {
    const done = api.data.sessions
      .filter((w) => w.planId === p.id)
      .sort(C.newestFirst);
    return [
      p.pinned ? "已置顶" : "",
      p.exerciseIds.length + " 个动作",
      p.weekdays?.length
        ? "周" + p.weekdays.map((i) => "日一二三四五六"[i]).join("、")
        : "",
      done.length
        ? `完成 ${done.length} 次 · 上次 ${done[0].date.slice(5)}`
        : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  function planList(all = false) {
    const plans = all
      ? [...visiblePlans(), ...api.data.plans.filter((p) => p.archived)]
      : visiblePlans();
    return (
      plans
        .map((p, i) =>
          btn(
            "plan",
            `<span class="plan-no">${String(i + 1).padStart(2, "0")}</span><div class="grow"><h3>${esc(p.name)}</h3><small>${p.archived ? "已归档 · " : ""}${planInfo(p)}</small></div>${icon("chevron")}`,
            "plan-line",
            idAttr(p.id),
          ),
        )
        .join("") || '<p class="hint">把常练的动作存成计划，下次一键开始。</p>'
    );
  }
  function progressHint(plan, day) {
    if (!plan?.targets) return "";
    const recent = api.data.sessions
      .filter((w) => w.planId === plan.id && w.date <= day)
      .sort(C.newestFirst)
      .slice(0, 2);
    if (recent.length !== 2) return "";
    const id = plan.exerciseIds.find((id) => {
      const t = plan.targets[id];
      return (
        t &&
        recent.every((w) => {
          const e = w.exercises.find((x) => x.exerciseId === id);
          return (
            e?.sets.filter(
              (s) =>
                s.done &&
                s.type === "normal" &&
                (t.seconds
                  ? s.seconds >= t.seconds
                  : s.reps >= (t.high || t.reps)) &&
                (!t.weight || s.weight >= t.weight),
            ).length >= t.sets
          );
        })
      );
    });
    return id
      ? btn(
          "plan",
          `${esc(movement(id)?.name)} 连续两次达到计划目标，查看并调整 ${icon("chevron")}`,
          "target-tip",
          idAttr(plan.id),
        )
      : "";
  }
  function home() {
    const { data, day } = api;
    const records = data.sessions
        .filter((w) => w.date === day)
        .sort(C.newestFirst),
      plan = nextPlan(day),
      last = data.sessions.filter((w) => w.date <= day).sort(C.newestFirst)[0];
    const today = day === C.dateKey(),
      first = !data.sessions.length && !plan;
    const total = plan?.exerciseIds.reduce(
      (n, id) => n + (plan.targets?.[id]?.sets || 0),
      0,
    );
    const specific = plan?.exerciseIds.every((id) => plan.targets?.[id]);
    const heading = top(
      "训练",
      prettyDate(day),
      ib("timerSettings", "clock", "休息计时器") +
        ib("newWorkout", "plus", "新建训练"),
    );
    const hero = records.length
      ? `<div class="home-complete"><div class="between"><h2>${today ? "今日" : prettyDate(day)}已完成</h2>${btn("sharePeriod", "分享日签 " + icon("arrow"), "text-btn", idAttr(day))}</div>${records.map(historyCard).join("")}</div>`
      : `<div class="today-card"><div class="sun-etch" aria-hidden="true"></div><div class="hero-content"><div class="cap">${first ? "从一次训练开始" : plan ? "接下来 · " + (plan.group ? esc(plan.group) : "我的计划") : last ? "最近一次 · " + prettyDate(last.date) : "自由训练"}</div>
        <h2>${first ? "今天，练什么？" : esc(plan?.name || last?.title || "记录一次训练")}</h2>
        <p>${plan ? plan.exerciseIds.length + " 个动作" + (specific ? " · " + total + " 组" : " · 沿用上次记录") : last ? last.exercises.length + " 个动作 · " + C.workoutStats(last).sets + " 组" : "选好第一个动作，就可以记录了。"}</p>
        ${plan ? btn("startSuggested", icon("play") + " 开始训练", "primary wide", idAttr(plan.id)) : last ? btn("repeatSession", icon("play") + " 照这次再练", "primary wide", idAttr(last.id) + ' data-day="' + day + '"') : btn("freeStart", icon("play") + " 自由训练", "primary wide")}
        </div></div>`;
    return (
      heading +
      `<div class="week-panel"><div class="between"><strong>${today ? "本周训练" : "所在周训练"}</strong><span>${week(day)} / ${data.settings.weekGoal} 天</span></div>${weekStrip()}</div>${hero}
      ${progressHint(plan, day)}
      <div class="quick-grid">${first ? btn("templates", icon("book") + " 选择训练模板", "secondary") : btn("freeStart", icon("plus") + " 自由训练", "secondary")}${last && (records.length || plan) ? btn("repeatSession", icon("copy") + " 重复上次", "secondary", idAttr(last.id) + ' data-day="' + day + '"') : btn("newWorkout", icon("calendar") + " 指定日期", "secondary")}</div>
      ${data.settings.backupReminder && data.sessions.length && (!data.settings.lastBackup || Date.parse(C.dateKey()) - Date.parse(data.settings.lastBackup) > 30 * 86400000) ? btn("export", "近期未备份 · 导出本机记录 " + icon("arrow"), "text-btn wide") : ""}
      <div class="between section"><h2>我的计划</h2><div class="row">${data.plans.length ? btn("managePlans", "管理", "text-btn") : ""}${btn("newPlan", icon("plus") + "新建", "text-btn")}</div></div>${planList()}
      ${first ? "" : btn("templates", icon("book") + " 训练模板 · 8 个场景 " + icon("chevron"), "template-link")}
      ${last && !records.length ? '<div class="between section"><h2>最近训练</h2></div>' + historyCard(last) : ""}`
    );
  }
  const setText = (e, s) =>
    !s
      ? "—"
      : e.mode === "time"
        ? s.seconds + "秒"
        : e.mode === "reps"
          ? s.reps + "次"
          : s.weight + "×" + s.reps;
  function setRow(e, s, i, prev) {
    const attr = `data-e="${esc(e.id)}" data-s="${esc(s.id)}"`;
    const input = (key, label) =>
      `<input type="number" min="0" max="100000" step="${key === "weight" ? "any" : "1"}" inputmode="${key === "weight" ? "decimal" : "numeric"}" enterkeyhint="${key === "weight" ? "next" : "done"}" ${attr} data-field="${key}" value="${s[key]}" aria-label="${esc(e.name)} 第${i + 1}组${label}">`;
    return `<div class="set-row ${s.done ? "done" : ""} ${s.done && !C.validSet(e, s) ? "invalid" : ""}">
    ${btn("removeSet", s.type === "warmup" ? "热身" : s.type === "drop" ? "递减" : i + 1, "set-type " + (s.type === "normal" ? "" : "special"), attr + ' aria-label="第 ' + (i + 1) + ' 组操作与删除"')}
    <span class="previous">${esc(setText(e, prev))}</span>${e.mode === "time" ? input("seconds", "秒数") : e.mode === "reps" ? '<span class="reps-only">自重</span>' : input("weight", "重量")}${input("reps", "次数")}
    ${btn("toggleSet", icon("check"), "check " + (s.done ? "done" : ""), attr + ' aria-label="' + (s.done ? "取消" : "完成") + "第" + (i + 1) + '组" aria-pressed="' + s.done + '"')}
    ${s.effort ? '<small class="set-effort">' + esc(s.effort) + "</small>" : ""}${e.mode === "time" && !s.done ? btn("holdSet", icon("clock") + " 开始计时", "text-btn timed-set", attr) : ""}</div>`;
  }
  function exerciseCard(e, i) {
    const priorEx = prior(e),
      target = currentPlan()?.targets?.[e.exerciseId],
      done = e.sets.filter((t) => t.done && C.validSet(e, t)).length,
      finished = e.sets.length && done === e.sets.length,
      collapsed = finished && !expanded.has(e.id);
    const plan = target
      ? ` · ${target.sets} 组 × ${e.mode === "time" ? target.seconds + " 秒" : target.reps + (target.high ? "–" + target.high : "") + " 次"}`
      : "";
    return `<article class="exercise-card ${collapsed ? "folded" : ""}" data-card="${esc(e.id)}">
      <div class="row exercise-head">${thumb(movement(e.exerciseId))}
        <button class="grow" data-action="detail" ${idAttr(e.exerciseId)}><h3>${esc(e.name)}</h3><small>${e.pair ? "超级组 · " : ""}${esc(e.category)}${plan} · ${e.restSeconds ?? api.data.settings.restSeconds} 秒休息</small></button>
        ${finished ? btn("expandExercise", collapsed ? "展开" : "收起", "text-btn", idAttr(e.id)) : ""}${ib("exerciseMenu", "more", "动作选项", idAttr(e.id))}</div>
      ${collapsed ? `<div class="cap">✓ 完成 ${done} 组 · ${amountLabel({ exercises: [e], startedAt: Date.now() })}</div>` : ""}
      <div class="exercise-body" ${collapsed ? "hidden" : ""}>${e.note ? '<p class="memo">' + esc(e.note) + "</p>" : ""}
      <div class="set-row labels"><span>组 ▾</span><span>上次</span><span>${e.mode === "time" ? "秒" : e.mode === "reps" ? "方式" : "重量 kg"}</span><span>${e.mode === "time" ? "可选次数" : "次数"}</span><span>完成</span></div>
      ${e.sets.map((s, k) => setRow(e, s, k, priorEx?.sets[k])).join("")}
      ${e.mode === "weight" ? `<div class="weight-controls" hidden>${[-5, -2.5, 2.5, 5].map((n) => btn("adjustWeight", (n > 0 ? "+" : "") + n, "chip", 'data-delta="' + n + '"')).join("")}${btn("nextInput", "下一项", "text-btn")}</div>` : ""}
      ${btn("addSet", "＋ 添加一组", "add-set", idAttr(e.id))}</div></article>`;
  }
  function progress() {
    const w = current(),
      total = count(w),
      s = C.workoutStats(w);
    return `<div class="between run-stats"><strong>${s.sets} / ${total} 组</strong><span>${amountLabel(w) || "等待第一组"}</span></div><progress max="${total || 1}" value="${s.sets}" aria-label="训练进度"></progress>`;
  }
  function jumpList() {
    const w = current();
    return w.exercises.length > 1
      ? `<div class="jump-list">${w.exercises.map((e, i) => btn("jumpExercise", `${e.sets.length && e.sets.every((t) => t.done && C.validSet(e, t)) ? "✓" : String(i + 1).padStart(2, "0")} ${esc(e.name)}`, "chip", idAttr(e.id))).join("")}</div>`
      : "";
  }
  let recentPlans;
  function added(workout, ids) {
    recentPlans = { workout, ids };
  }
  function activePage() {
    const w = current();
    return `<div class="running"><div class="live-head">
      <div class="between"><button class="work-meta" data-action="editActive"><span class="live-pill"><span id="active-duration">${duration(C.workoutStats(w).duration)}</span> · ${w.date}</span>
      <h2>${esc(w.title)} ${icon("chevron")}</h2></button>${ib("timerSettings", "clock", "休息计时器")}${btn("finish", "完成训练", "primary")}</div>
      <div id="running-summary">${progress()}</div>${jumpList()}</div>
      ${C.workoutStats(w).duration > 4 * 3600 ? btn("editActive", "已超过 4 小时，点此检查训练时长", "text-btn wide") : ""}
      ${w.exercises.map(exerciseCard).join("") || api.empty("添加第一个动作", "从常用动作或收藏里选择")}
      ${btn("addMovements", icon("plus") + " 添加动作", "secondary wide")}
      <label class="sheet-field workout-note"><span>训练备注</span><textarea id="workout-notes" maxlength="5000" placeholder="记录状态、感受和进步…">${esc(w.notes)}</textarea></label>
      <div class="live-options">${btn("saveAsPlan", "存为计划", "text-btn")}${btn("templates", "浏览模板", "text-btn")}${btn("discard", "放弃训练", "danger-btn")}</div>${
        recentPlans?.workout === w.id
          ? `<h3>刚刚加入我的计划</h3>${api.data.plans
              .filter((p) => recentPlans.ids.includes(p.id))
              .map((p) =>
                btn(
                  "plan",
                  esc(p.name) + icon("chevron"),
                  "plan-line",
                  idAttr(p.id),
                ),
              )
              .join("")}`
          : ""
      }</div>`;
  }
  function compareLast(w) {
    const before = C.previousByExercise(
      api.data.sessions.filter((x) => C.newestFirst(w, x) < 0),
      w.date,
    );
    const best = (e) =>
      e?.sets
        .filter((t) => t.done && t.type !== "warmup" && C.validSet(e, t))
        .sort((a, b) =>
          e.mode === "time"
            ? b.seconds - a.seconds
            : e.mode === "weight"
              ? b.weight - a.weight || b.reps - a.reps
              : b.reps - a.reps,
        )[0];
    const lines = [];
    for (const e of w.exercises) {
      const a = best(before.get(e.exerciseId + "/" + e.mode)),
        b = best(e);
      if (a && b)
        lines.push(
          `<p>${esc(e.name)} · ${esc(setText(e, a))} → ${esc(setText(e, b))}${e.mode === "weight" ? "（kg × 次）" : ""}</p>`,
        );
    }
    return lines.length
      ? `<details class="change-list"><summary>与上次对比 · 最佳单组</summary>${lines.join("")}</details>`
      : "";
  }
  function finishPage(w) {
    const changes = window.RijiFootprint?.highlights(api.data, w.id) || [];
    const plan = api.data.plans.find((p) => p.id === w.planId);
    return `<section class="finish-page"><div class="finish-art"><img src="brand-mark.svg" alt="" width="60" height="60"></div>
      <div class="cap">${w.date} · 已保存在本机</div><h1>训练完成</h1><h3>${esc(w.title)}</h3>${metric(w)}
      ${changes.length ? `<div class="change-list"><h3>这次的变化</h3>${changes.map((s) => "<p>" + esc(s) + "</p>").join("")}</div>` : ""}
      ${compareLast(w)}
      <div class="between"><strong>${w.date === C.dateKey() ? "本周" : "训练所在周"}进度</strong><span>${week(w.date)} / ${api.data.settings.weekGoal} 天</span></div>
      ${plan ? `<p class="hint">完成计划中的 ${new Set(plan.exerciseIds.filter((id) => w.exercises.some((e) => e.exerciseId === id))).size} / ${plan.exerciseIds.length} 个动作</p>` : ""}
      <div class="section between"><h3>今天感觉怎么样？</h3>${btn("editSession", "写感受 / 照片", "text-btn", idAttr(w.id))}</div>
      <div class="feelings">${["轻松", "适中", "吃力", "很累"].map((f) => btn("feeling", f, "chip " + (w.feeling === f ? "active" : ""), 'data-value="' + f + '" aria-pressed="' + (w.feeling === f) + '"')).join("")}</div>
      ${btn("sharePeriod", icon("arrow") + " 分享训练日签", "primary wide", idAttr(w.date))}
      <div class="quick-grid">${btn("saveAsPlan", plan ? "同步到计划" : "保存为计划", "secondary", idAttr(w.id))}${btn("dismissSummary", "完成", "secondary")}</div></section>`;
  }
  function page() {
    if (current()) return activePage();
    const w = session(api.review);
    return w ? finishPage(w) : home();
  }
  function feedback(sound = false) {
    const s = api.data.settings;
    if (window.NativeStore?.feedback)
      NativeStore.feedback(s.haptic !== false, !!(sound && s.sound));
    else if (s.haptic !== false) navigator.vibrate?.(sound ? [50, 70, 50] : 18);
  }
  function renderTimer() {
    const slot = $("#rest-slot"),
      timer = api.data.timer;
    if (!slot) return;
    const page = $("main.page");
    if (!timer) {
      slot.replaceChildren();
      page?.classList.remove("with-timer");
      return;
    }
    page?.classList.add("with-timer");
    const left =
      timer.paused ??
      Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000));
    if (!slot.firstElementChild)
      slot.innerHTML = `<aside class="rest-bar">
      <div class="grow"><small role="status"></small><div class="clock"></div></div>
      ${btn("timerMinus", "−15", "", "aria-label='缩短 15 秒'")}${btn("timerPlus", "+15", "", "aria-label='延长 15 秒'")}${btn("timerPause", "暂停", "")}${btn("timerStop", "跳过", "")}</aside>`;
    const label = timer.paused ? "已暂停" : left ? "组间休息" : "休息结束";
    slot.querySelector(".clock").textContent = duration(left);
    if (slot.querySelector("small").textContent !== label) {
      slot.querySelector("small").textContent = label;
      slot.querySelector("[data-action=timerStop]").textContent = left
        ? "跳过"
        : "完成";
      slot.querySelector("[data-action=timerPause]").textContent = timer.paused
        ? "继续"
        : "暂停";
      slot.querySelector("[data-action=timerPause]").disabled = !left;
    }
    if (!left && lastSound !== timer.endsAt) {
      if (!document.hidden && Date.now() - timer.endsAt < 2500) feedback(true);
      lastSound = timer.endsAt;
    }
  }
  function adjust(seconds) {
    const t = { ...api.data.timer };
    const now = Date.now(),
      remain = t.paused ?? Math.max(0, Math.ceil((t.endsAt - now) / 1000));
    const next = Math.min(86400, Math.max(0, remain + seconds));
    if (t.paused) t.paused = next;
    t.endsAt = now + 1000 * next;
    if (!next) delete t.paused;
    persist({ ...api.data, timer: t });
    renderTimer();
  }
  const exercise = (w, id) => w.exercises.find((e) => e.id === id);
  function pairOff(w, e) {
    for (const other of w.exercises) if (other.pair === e.id) delete other.pair;
    delete e.pair;
  }
  function replace(oldId, newId) {
    const next = C.workoutDraft(api.data),
      w = next.active,
      e = exercise(w, oldId);
    const i = w.exercises.indexOf(e);
    if (e.sets.some((s) => s.done))
      throw Error("请先保留已完成组，另加一个新动作");
    pairOff(w, e);
    w.exercises.splice(i, 1);
    const replaced = C.addExercise(next, newId, api.catalog());
    replaced.active.exercises.splice(i, 0, replaced.active.exercises.pop());
    persist(replaced);
    closeModal();
    render();
  }
  function bringIntoView(el, force = false) {
    if (!el) return;
    const r = el.getBoundingClientRect(),
      top = $(".live-head")?.getBoundingClientRect().bottom || 0,
      floor = Math.min(
        window.visualViewport?.height || innerHeight,
        $(".rest-bar")?.getBoundingClientRect().top ||
          $(".bottom-nav")?.getBoundingClientRect().top ||
          innerHeight,
      );
    if (force || r.top < top || r.bottom > floor)
      window.scrollBy(0, r.top - top - 10);
  }
  function jump(id) {
    const card = [...document.querySelectorAll(".exercise-card")].find(
      (el) => el.dataset.card === id,
    );
    if (card?.classList.contains("folded")) {
      expanded.add(id);
      card.outerHTML = exerciseCard(exercise(current(), id));
    }
    const row = [...document.querySelectorAll(".exercise-card")].find(
      (el) => el.dataset.card === id,
    );
    bringIntoView(row, true);
    row?.querySelector("[data-action=detail]")?.focus({ preventScroll: true });
  }
  function markNext() {
    const next = $(".running .set-row:not(.labels):not(.done)");
    document
      .querySelectorAll(".set-row.current")
      .forEach((row) => row.classList.remove("current"));
    next?.classList.add("current");
    return next;
  }
  function syncStats() {
    if ($("#running-summary")) $("#running-summary").innerHTML = progress();
  }
  function updateNumber(el) {
    const { e, s, field } = el.dataset;
    try {
      if (el.value.trim() === "") throw Error("请输入数值，未负重可填 0");
      const next = C.updateSet(api.data, e, s, { [field]: el.value });
      persist(next);
    } finally {
      const ex = exercise(current(), e),
        set = ex.sets.find((t) => t.id === s);
      el.value = set[field];
      el.closest(".set-row").classList.toggle(
        "invalid",
        set.done && !C.validSet(ex, set),
      );
      syncStats();
    }
  }
  function toggleSet(el, measuredSeconds) {
    const { e, s } = el.dataset,
      ex = exercise(current(), e),
      t = ex.sets.find((t) => t.id === s);
    const patch = { done: !t.done };
    if (typeof measuredSeconds === "number") patch.seconds = measuredSeconds;
    const next = C.updateSet(api.data, e, s, patch);
    if (!t.done && !C.validSet(ex, { ...t, ...patch }))
      throw Error("请先填写有效的" + (ex.mode === "time" ? "秒数" : "次数"));
    const seconds = ex.restSeconds ?? api.data.settings.restSeconds;
    const pair = exercise(next.active, ex.pair);
    const skip =
      pair &&
      pair.sets.filter((x) => x.done).length <
        exercise(next.active, e).sets.filter((x) => x.done).length;
    if (!t.done && seconds && !skip)
      next.timer = {
        setId: s,
        duration: seconds,
        endsAt: Date.now() + seconds * 1000,
      };
    else if (next.timer?.setId === s || (!t.done && next.timer?.setId))
      next.timer = null;
    persist(next);
    syncStats();
    renderTimer();
    const card = el.closest(".exercise-card"),
      idx = ex.sets.indexOf(t),
      newEx = exercise(current(), e);
    const completed = newEx.sets.every((x) => x.done && C.validSet(newEx, x));
    if (completed) expanded.delete(e);
    if (completed || card.querySelector("[data-action=expandExercise]")) {
      card.outerHTML = exerciseCard(newEx);
      if ($(".jump-list")) $(".jump-list").outerHTML = jumpList();
    } else {
      const row = el.closest(".set-row");
      row.outerHTML = setRow(newEx, newEx.sets[idx], idx, prior(ex)?.sets[idx]);
    }
    const nextRow = markNext();
    if (!t.done) {
      feedback();
      if (pair && pair.sets.some((x) => !x.done)) jump(pair.id);
      else {
        const row =
          [...document.querySelectorAll(".exercise-card")]
            .find((c) => c.dataset.card === e)
            ?.querySelector(".set-row:not(.labels):not(.done)") || nextRow;
        if (row) bringIntoView(row);
        else if (completed) toast("本次动作已完成，可以结束训练或继续加组");
      }
    }
  }
  function resetUndo() {
    clearTimeout(undoHandle);
    pendingUndo = null;
    $("#undo")?.remove();
  }
  function removeItem(id, setId) {
    const next = C.workoutDraft(api.data),
      e = exercise(next.active, id);
    const at = next.active.exercises.indexOf(e),
      index = e.sets.findIndex((t) => t.id === setId);
    const item = setId
      ? e.sets.splice(index, 1)[0]
      : next.active.exercises.splice(at, 1)[0];
    const pair = item.pair;
    if (!setId) pairOff(next.active, item);
    const timer = next.timer;
    if (
      setId
        ? next.timer?.setId === setId
        : item.sets.some((t) => t.id === next.timer?.setId)
    )
      next.timer = null;
    persist(next);
    closeModal();
    render();
    pendingUndo = {
      workoutId: current().id,
      id,
      item,
      setId,
      index,
      at,
      pair,
      timer: next.timer ? null : timer,
    };
    clearTimeout(undoHandle);
    let box = $("#undo");
    if (!box) {
      box = document.createElement("div");
      box.id = "undo";
      document.body.appendChild(box);
    }
    box.innerHTML = `已删除${setId ? "这一组" : "动作"} ${btn("undoRemove", "撤销", "text-btn")}`;
    undoHandle = setTimeout(() => {
      box.remove();
      pendingUndo = null;
    }, 6000);
  }
  function move(id, to) {
    mutate((s) => {
      const list = s.active.exercises,
        i = list.findIndex((e) => e.id === id);
      if (i >= 0 && to >= 0 && to < list.length)
        list.splice(to, 0, list.splice(i, 1)[0]);
    });
    closeModal();
    render();
    jump(id);
  }
  function sessionFields(w, live) {
    const seconds = C.workoutStats(w).duration;
    return (
      field("名称", "session-name", w.title, "text", 'maxlength="200"') +
      field("日期", "session-day", w.date, "date") +
      field(
        "训练时长（分钟）",
        "session-minutes",
        Math.floor(seconds / 60),
        "number",
        'min="0" step="1" inputmode="numeric"',
      ) +
      (live
        ? ""
        : `<label class="sheet-field"><span>训练感受</span><textarea id="session-notes" maxlength="5000">${esc(w.notes)}</textarea></label>
       <label class="sheet-field"><span>纪念照片 · 本地压缩保存，包含在备份中</span><input type="file" id="session-photo" accept="image/png,image/jpeg"></label>
       <div id="memory-photo">${w.photo ? '<img alt="纪念照片" src="' + w.photo + '">' + btn("clearMemory", "移除照片", "text-btn") : ""}</div>
       ${w.exercises.map((e, i) => `<h3>${esc(e.name)}</h3>${e.sets.map((t, j) => `<div class="edit-reps"><span>${j + 1} 组</span>${(e.mode === "weight" ? ["weight", "reps"] : e.mode === "time" ? ["seconds", "reps"] : ["reps"]).map((k) => field(k === "weight" ? "kg" : k === "seconds" ? "秒" : "次数", "edit-" + i + "-" + j + "-" + k, t[k], "number", `min="0" max="100000" step="${k === "weight" ? "any" : "1"}" data-edit="${i},${j},${k}"`)).join("")}</div>`).join("")}`).join("")}`)
    );
  }
  async function photo(file) {
    if (!file) return;
    const m = api.modal;
    if (m?.type !== "editSession") return;
    const save = $("[data-action=applySession]");
    save.disabled = true;
    try {
      if (
        file.size > 25000000 ||
        !["image/jpeg", "image/png"].includes(file.type)
      )
        throw Error("请选择 25 MB 以内的 JPG 或 PNG");
      const img = new Image();
      img.src = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await img.decode();
      const scale = Math.min(1, 640 / Math.max(img.width, img.height)),
        c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      if (m !== api.modal) return;
      const result = c.toDataURL("image/jpeg", 0.74);
      if (result.length > 200000)
        throw Error("压缩后照片仍然过大，请尝试其他照片");
      m.photo = result;
      $("#memory-photo").innerHTML =
        '<img alt="纪念照片" src="' +
        result +
        '">' +
        btn("clearMemory", "移除照片", "text-btn");
    } catch (err) {
      toast(err.message || "未能读取图片");
    } finally {
      save.disabled = false;
    }
  }
  function applySession() {
    const live = api.modal.type === "editActive";
    const w = C.clone(live ? current() : session(api.modal.id));
    const mins = $("#session-minutes").valueAsNumber;
    if (!Number.isSafeInteger(mins) || mins < 0 || mins > 10000000)
      throw Error("请输入有效时长");
    if (mins !== Number($("#session-minutes").defaultValue)) {
      if (live) w.startedAt = Date.now() - mins * 60000;
      else w.endedAt = w.startedAt + mins * 60000;
    }
    w.title = $("#session-name").value.trim();
    w.date = $("#session-day").value;
    if (!w.title || !C.validDate(w.date)) throw Error("请检查训练名称和日期");
    if (!live) {
      w.notes = $("#session-notes").value;
      if (api.modal.photo) w.photo = api.modal.photo;
      else delete w.photo;
      document.querySelectorAll("[data-edit]").forEach((el) => {
        const [i, j, k] = el.dataset.edit.split(",");
        if (!el.validity.valid || !Number.isFinite(el.valueAsNumber))
          throw Error("请检查重量、次数和秒数");
        w.exercises[i].sets[j][k] = el.valueAsNumber;
      });
      C.validateWorkout(w);
      persist({
        ...api.data,
        sessions: api.data.sessions.map((x) => (x.id === w.id ? w : x)),
      });
      if (api.review === w.id) api.day = w.date;
    } else {
      persist({ ...api.data, active: w });
      api.day = w.date;
    }
    closeModal();
    render();
    toast("已更新训练");
  }
  function groupFields(p) {
    return (
      field(
        "计划分组 · 同组按列表顺序循环",
        "plan-group",
        p.group || "",
        "text",
        'maxlength="100" placeholder="例如：推拉腿"',
      ) +
      `<div class="weekday-edit">${[1, 2, 3, 4, 5, 6, 0].map((i) => `<label><input type="checkbox" value="${i}" ${p.weekdays?.includes(i) ? "checked" : ""} /><span>${"日一二三四五六"[i]}</span></label>`).join("")}</div><p class="hint">可选训练日。当日计划优先，未指定时按最近计划与分组推荐。</p>`
    );
  }
  function planFrom(w) {
    const existing = w.endedAt && api.data.plans.find((p) => p.id === w.planId);
    const plan = {
      ...(existing ? C.clone(existing) : {}),
      id: existing?.id || C.uid(),
      isNew: !existing,
      name: w.title.slice(0, 100),
      exerciseIds: [...new Set(w.exercises.map((e) => e.exerciseId))],
      targets: {},
    };
    for (const e of w.exercises) {
      const sets = e.sets.filter(
          (t) => t.type !== "warmup" && C.validSet(e, t),
        ),
        t = sets[0];
      if (t && sets.length <= 20 && t.reps <= 1000 && t.seconds <= 86400)
        plan.targets[e.exerciseId] = {
          sets: sets.length,
          reps: e.mode === "time" ? 0 : t.reps,
          seconds: e.mode === "time" ? t.seconds : 0,
          restSeconds: e.restSeconds ?? api.data.settings.restSeconds,
          ...(e.mode === "weight" && t.weight ? { weight: t.weight } : {}),
        };
    }
    return plan;
  }

  function modalView(m) {
    const w = current(),
      e = w && exercise(w, m.e || m.id),
      s = e?.sets.find((t) => t.id === m.s);
    const save = (action, label) => btn(action, label, "primary wide start");
    switch (m.type) {
      case "editActive":
        return [
          "本次训练",
          sessionFields(w, true),
          save("applySession", "保存"),
        ];
      case "editSession":
        return [
          "编辑训练",
          sessionFields(session(m.id), false),
          save("applySession", "保存修改"),
        ];
      case "managePlans":
        return [
          "管理计划",
          planList(true),
          btn("newPlan", "新建计划", "primary wide start"),
        ];
      case "exerciseMenu": {
        const i = w.exercises.indexOf(e);
        return [
          e.name,
          `<div class="quick-grid">${btn("moveUp", "上移", "secondary", i ? "" : "disabled")}${btn("moveDown", "下移", "secondary", i === w.exercises.length - 1 ? "disabled" : "")}</div>
        ${field("动作备注", "ex-note", e.note || "", "text", 'maxlength="500" placeholder="记录器械档位、握距等"')}
        ${selectField("超级组 · 两个动作交替完成后休息", "ex-pair", [["", "不组合"], ...w.exercises.filter((x) => x.id !== e.id).map((x) => [x.id, x.name])], e.pair || "")}
        ${field("组间休息（秒）", "ex-rest", e.restSeconds ?? api.data.settings.restSeconds, "number", 'step="1" min="0" max="3600"')}
        <p class="hint">轻触组号可设置热身、递减、用力程度或删除。拖动动作缩略图可排序。</p>`,
          save("saveExercise", "保存设置") +
            `<div class="quick-grid">${btn("swap", "替换动作", "secondary", e.sets.some((t) => t.done) ? "disabled" : "")}${btn("removeExercise", "移除动作", "danger-btn", idAttr(e.id))}</div>`,
        ];
      }
      case "setMenu": {
        const prev = prior(e)?.sets[e.sets.indexOf(s)];
        return [
          e.name + " · 第 " + (e.sets.indexOf(s) + 1) + " 组",
          selectField(
            "组别",
            "group-type",
            [
              ["normal", "普通组"],
              ["warmup", "热身组"],
              ["drop", "递减组"],
            ],
            s.type,
          ) +
            selectField(
              "主观用力程度（可选）",
              "group-effort",
              [
                "",
                "RPE 6",
                "RPE 7",
                "RPE 8",
                "RPE 9",
                "RPE 10",
                "RIR 0",
                "RIR 1",
                "RIR 2",
                "RIR 3",
                "RIR 4+",
              ],
              s.effort || "",
            ) +
            `<div class="quick-grid">${btn("copyPrev", "沿用上一组", "secondary", e.sets.indexOf(s) > 0 ? "" : "disabled")}${btn("copyPast", "复制上次", "secondary", prev ? "" : "disabled")}</div>` +
            (e.mode === "weight"
              ? btn(
                  "copyDown",
                  "重量应用到后续未完成组",
                  "secondary wide start",
                )
              : ""),
          save("saveSetMeta", "保存组别与感受") +
            btn("deleteSet", "删除本组", "danger-btn wide start"),
        ];
      }
      case "hold": {
        const left = Math.max(0, Math.ceil((m.end - Date.now()) / 1000));
        return [
          e.name + " · 动作计时",
          `<div class="hold-clock">${duration(left)}</div><p class="hint">结束后核对实际秒数，确认后完成本组。</p>`,
          save("endHold", "结束计时"),
        ];
      }
      case "holdConfirm":
        return [
          "确认实际时长",
          field(
            "完成秒数",
            "hold-value",
            m.seconds,
            "number",
            "min=1 max=100000 step=1",
          ),
          save("saveHold", "确认完成本组"),
        ];
    }
  }
  function setAction(kind) {
    const m = api.modal;
    mutate((state) => {
      const e = exercise(state.active, m.e),
        s = e.sets.find((t) => t.id === m.s),
        idx = e.sets.indexOf(s);
      if (kind === "save") {
        s.type = $("#group-type").value;
        s.effort = $("#group-effort").value;
      } else if (kind === "down")
        e.sets
          .slice(idx + 1)
          .filter((t) => !t.done)
          .forEach((t) => (t.weight = s.weight));
      else {
        const from = kind === "prev" ? e.sets[idx - 1] : prior(e)?.sets[idx];
        if (from)
          for (const field of ["weight", "reps", "seconds"])
            s[field] = from[field];
      }
    });
    closeModal();
    render();
  }
  function editPlanMeta(op) {
    const id = api.modal.id;
    mutate((s) => {
      const idx = s.plans.findIndex((x) => x.id === id),
        p = s.plans[idx];
      if (op === "pin") p.pinned = !p.pinned;
      if (op === "archive") p.archived = !p.archived;
      if (op === "up" && idx > 0)
        s.plans.splice(idx - 1, 0, ...s.plans.splice(idx, 1));
      if (op === "copy") {
        if (s.plans.length >= 500) throw Error("个人计划已达到上限");
        s.plans.splice(idx + 1, 0, {
          ...C.clone(p),
          id: C.uid(),
          name: p.name.slice(0, 96) + " 副本",
          archived: false,
          pinned: false,
        });
      }
    });
    render();
    openModal("managePlans");
  }
  function planButtons(p) {
    return `<p class="hint">${esc([p.group, planInfo(p)].filter(Boolean).join(" · "))}</p><div class="plan-tools">${btn("pinPlan", p.pinned ? "取消置顶" : "置顶", "text-btn")}${btn("upPlan", "上移", "text-btn")}${btn("copyPlan", "复制", "text-btn")}${btn("archivePlan", p.archived ? "恢复" : "归档", "text-btn")}</div>`;
  }
  function timerTick() {
    if (api.modal?.type === "hold" && $(".hold-clock")) {
      const left = Math.ceil((api.modal.end - Date.now()) / 1000);
      $(".hold-clock").textContent = duration(left);
      if (left <= 0) {
        feedback(true);
        actions.endHold();
      }
    }
    if (api.data.timer) renderTimer();
  }
  const actions = {
    startSuggested(el) {
      api.startPlan(el.dataset.id);
    },
    managePlans() {
      openModal("managePlans");
    },
    pinPlan() {
      editPlanMeta("pin");
    },
    archivePlan() {
      editPlanMeta("archive");
    },
    upPlan() {
      editPlanMeta("up");
    },
    copyPlan() {
      editPlanMeta("copy");
    },
    dismissSummary() {
      api.review = "";
      render();
      window.scrollTo(0, 0);
    },
    feeling(el) {
      const w = session(api.review);
      persist({
        ...api.data,
        sessions: api.data.sessions.map((x) =>
          x !== w
            ? x
            : {
                ...w,
                feeling: w.feeling === el.dataset.value ? "" : el.dataset.value,
              },
        ),
      });
      for (const b of document.querySelectorAll(".feelings button")) {
        const on = b.dataset.value === session(api.review).feeling;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", String(on));
      }
    },
    sharePeriod(el) {
      showShare(el.dataset.id);
    },
    freeStart() {
      persist(C.startWorkout(api.data, { date: api.day }));
      render();
      openModal("picker", {
        category: "全部",
        selected: [],
        target: "workout",
      });
    },
    timerPlus() {
      adjust(15);
    },
    timerMinus() {
      adjust(-15);
    },
    timerPause() {
      const t = { ...api.data.timer };
      if (t.paused) {
        t.endsAt = Date.now() + t.paused * 1000;
        delete t.paused;
      } else t.paused = Math.max(1, Math.ceil((t.endsAt - Date.now()) / 1000));
      persist({ ...api.data, timer: t });
      renderTimer();
    },
    timerStop() {
      persist({ ...api.data, timer: null });
      renderTimer();
    },
    adjustWeight(el) {
      const input = document.activeElement;
      if (input?.dataset.field !== "weight") return;
      input.value = Math.min(
        100000,
        Math.max(0, Number(input.value) + Number(el.dataset.delta)),
      );
      updateNumber(input);
      input.select();
    },
    nextInput() {
      document.activeElement
        ?.closest(".set-row")
        ?.querySelector("[data-field=reps]")
        ?.focus();
    },
    toggleSet,
    removeSet(el) {
      openModal("setMenu", { ...el.dataset });
    },
    deleteSet() {
      removeItem(api.modal.e, api.modal.s);
    },
    removeExercise(el) {
      removeItem(el.dataset.id);
    },
    undoRemove() {
      const u = pendingUndo;
      if (!u || current()?.id !== u.workoutId) throw Error("训练已经结束");
      mutate((s) => {
        const list = u.setId
          ? exercise(s.active, u.id)?.sets
          : s.active.exercises;
        if (!list || list.length >= 200)
          throw Error("无法恢复，动作不存在或数量已达上限");
        if (list.some((x) => x.id === u.item.id)) throw Error("此项已恢复");
        const item = C.clone(u.item);
        list.splice(u.setId ? u.index : u.at, 0, item);
        const partner = u.pair && exercise(s.active, u.pair);
        if (partner && !partner.pair) {
          partner.pair = item.id;
          item.pair = partner.id;
        }
        if (
          !s.timer &&
          u.timer &&
          (u.timer.paused || u.timer.endsAt > Date.now())
        )
          s.timer = u.timer;
      });
      resetUndo();
      render();
    },
    saveSetMeta() {
      setAction("save");
    },
    copyDown() {
      setAction("down");
    },
    copyPrev() {
      setAction("prev");
    },
    copyPast() {
      setAction("past");
    },
    editSession(el) {
      const w = session(el.dataset.id);
      openModal("editSession", { id: w.id, photo: w.photo });
    },
    editActive() {
      openModal("editActive");
    },
    applySession,
    clearMemory() {
      api.modal.photo = "";
      $("#memory-photo").replaceChildren();
      $("#session-photo").value = "";
    },
    expandExercise(el) {
      const id = el.dataset.id;
      if (expanded.has(id)) expanded.delete(id);
      else expanded.add(id);
      el.closest("article").outerHTML = exerciseCard(exercise(current(), id));
    },
    jumpExercise(el) {
      jump(el.dataset.id);
    },
    moveUp() {
      move(
        api.modal.id,
        current().exercises.indexOf(exercise(current(), api.modal.id)) - 1,
      );
    },
    moveDown() {
      move(
        api.modal.id,
        current().exercises.indexOf(exercise(current(), api.modal.id)) + 1,
      );
    },
    swap() {
      openModal("picker", {
        target: "swap",
        swapId: api.modal.id,
        category: exercise(current(), api.modal.id).category,
        selected: [],
      });
    },
    saveExercise() {
      mutate((s) => {
        const e = exercise(s.active, api.modal.id);
        e.note = $("#ex-note").value.trim();
        const rest = $("#ex-rest").valueAsNumber;
        if (!Number.isInteger(rest) || rest < 0 || rest > 3600)
          throw Error("请输入 0 至 3600 之间的整数");
        e.restSeconds = rest;
        pairOff(s.active, e);
        const pair = exercise(s.active, $("#ex-pair").value);
        if (pair) {
          pairOff(s.active, pair);
          pair.pair = e.id;
          e.pair = pair.id;
        }
      });
      closeModal();
      render();
    },
    holdSet(el) {
      const { e, s } = el.dataset,
        seconds = exercise(current(), e).sets.find((t) => t.id === s).seconds;
      if (!seconds) throw Error("请先填写秒数");
      if (api.data.timer) actions.timerStop();
      openModal("hold", {
        e,
        s,
        start: Date.now(),
        end: Date.now() + seconds * 1000,
      });
    },
    endHold() {
      const { e, s, start, end } = api.modal;
      openModal("holdConfirm", {
        e,
        s,
        seconds: Math.max(
          1,
          Math.round((Math.min(end, Date.now()) - start) / 1000),
        ),
      });
    },
    saveHold() {
      const { e, s } = api.modal,
        seconds = $("#hold-value").valueAsNumber;
      if (!(seconds > 0)) throw Error("请输入有效秒数");
      toggleSet(
        [...document.querySelectorAll(".check")].find(
          (el) => el.dataset.e === e && el.dataset.s === s,
        ),
        seconds,
      );
      closeModal();
    },
    saveAsPlan(el) {
      const w = session(el.dataset.id) || current();
      if (!w?.exercises.length) throw Error("请先添加动作");
      api.editPlan(planFrom(w));
    },
    finish() {
      C.validateWorkout(current());
      const s = C.workoutStats(current());
      openModal("confirm", {
        title: "完成本次训练",
        message: `已完成 ${s.sets} 组 · ${amountLabel(current())}。只保存已勾选的组。`,
        confirmAction: "confirmFinish",
        confirmLabel: "保存训练",
      });
    },
    confirmFinish() {
      const w = current();
      persist(C.finishWorkout(api.data));
      api.review = w.id;
      api.day = w.date;
      resetUndo();
      closeModal();
      render();
      window.scrollTo(0, 0);
      feedback();
    },
  };
  document.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".weight-controls")) e.preventDefault();
  });
  document.addEventListener("focusin", (e) => {
    const input = e.target;
    if (input.dataset.field !== "weight") return;
    const bar = input
      .closest(".exercise-card")
      .querySelector(".weight-controls");
    if (!bar) return;
    input.closest(".set-row").after(bar);
    bar.hidden = false;
  });
  document.addEventListener("focusout", (e) => {
    if (e.target.dataset.field === "weight") {
      const bar = e.target
        .closest(".exercise-card")
        ?.querySelector(".weight-controls");
      if (bar) bar.hidden = true;
    }
  });
  function bind() {
    if (!current() || !$(".running")) return;
    const next = markNext();
    if (
      next &&
      !window.scrollY &&
      next.getBoundingClientRect().top > innerHeight &&
      C.workoutStats(current()).sets
    )
      bringIntoView(next);
    let drag;
    for (const handle of document.querySelectorAll(".exercise-head .thumb")) {
      handle.draggable = false;
      handle.onpointerdown = (ev) => {
        drag = { id: handle.closest("article").dataset.card, y: ev.clientY };
        handle.setPointerCapture(ev.pointerId);
      };
      handle.onpointermove = (ev) => {
        if (!drag || Math.abs(ev.clientY - drag.y) < 10) return;
        const target = document
          .elementFromPoint(ev.clientX, ev.clientY)
          ?.closest(".exercise-card");
        $(".drop-zone")?.classList.remove("drop-zone");
        if (target) {
          target.classList.add("drop-zone");
          drag.to = target.dataset.card;
        }
      };
      handle.onpointercancel = () => {
        drag = null;
        $(".drop-zone")?.classList.remove("drop-zone");
      };
      handle.onpointerup = () => {
        const d = drag;
        handle.onpointercancel();
        if (d?.to && d.to !== d.id)
          api.safe(() =>
            move(
              d.id,
              current().exercises.findIndex((e) => e.id === d.to),
            ),
          );
      };
    }
  }
  return {
    added,
    page,
    metric,
    amountLabel,
    renderTimer,
    timerTick,
    actions,
    modalView,
    photo,
    bind,
    resetUndo,
    replace,
    updateNumber,
    groupFields,
    planButtons,
    bringIntoView,
  };
};
