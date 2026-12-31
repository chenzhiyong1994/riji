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
    lastSound = 0;
  const folded = new Set();
  const restFor = (e) =>
    api.data.settings.restSeconds
      ? (e.restSeconds ?? api.data.settings.restSeconds)
      : 0;
  function prior(e) {
    const date = current().date;
    if (historyRef !== api.data.sessions || historyDate !== date) {
      historyRef = api.data.sessions;
      historyDate = date;
      const savedId = current().resumeOf;
      previous = C.previousByExercise(
        savedId ? historyRef.filter((w) => w.id !== savedId) : historyRef,
        date,
      );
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
      done.length
        ? `完成 ${done.length} 次 · 上次 ${done[0].date.slice(5)}`
        : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  function gymSuggestions() {
    const templates = ["starter-gym", "push-pull-legs"].map((id) =>
      api.programs.find((p) => p.id === id),
    );
    return `<div class="plan-suggestions">${templates
      .map((p) =>
        btn(
          "program",
          `${thumb(movement(p.sessions[0].exerciseIds[0]))}
        <div class="grow"><h3>${esc(p.name)}</h3><small>${esc(p.frequency)} · ${esc(p.duration)}</small></div>${icon("chevron")}`,
          "plan-preview",
          idAttr(p.id),
        ),
      )
      .join("")}</div>`;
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
        .join("") ||
      (!all &&
      !api.data.active &&
      !api.data.plans.length &&
      !api.data.sessions.length
        ? gymSuggestions()
        : '<p class="hint">还没有训练计划</p>')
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
          `${esc(movement(id)?.name)} 连续两次达标 · 调整目标 ${icon("chevron")}`,
          "target-tip",
          idAttr(plan.id),
        )
      : "";
  }
  const sunrise = '<img class="sun-etch" src="dawn.svg" alt="">';
  const goal = (n, max) =>
    `<svg viewBox="0 0 30 30" aria-hidden="true" class="goal-ring"><circle cx="15" cy="15" r="12" opacity=".24"/><circle cx="15" cy="15" r="12" pathLength="100" stroke-dasharray="${Math.min(100, (n / max) * 100)} 100"/></svg>`;
  function ongoing(w) {
    const stats = C.workoutStats(w);
    return `<section class="today-card ongoing">
      ${sunrise}
      <div class="hero-content">
        <div class="cap">${w.resumeOf ? "加练中" : "训练中"} · ${w.date} <span id="active-duration">${duration(stats.duration)}</span></div>
        <h2>${esc(w.title)}</h2>
        <p>${w.exercises.length} 个动作 · ${stats.sets} / ${count(w)} 组</p>
        ${btn("resumeWorkout", icon("play") + " 继续训练", "primary wide")}
      </div>
    </section>`;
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
    const weekCount = week(day);
    const completed = records
      .map(
        (w) =>
          `<div class="home-record">${historyCard(w)}${
            data.active
              ? ""
              : today
                ? btn(
                    "continueSession",
                    icon("play") + " 继续训练",
                    "primary wide",
                    idAttr(w.id),
                  )
                : btn(
                    "copyHistory",
                    "复制到今天开练",
                    "secondary wide",
                    idAttr(w.id),
                  )
          }</div>`,
      )
      .join("");
    const heading = top(
      "训练",
      prettyDate(day) +
        " · 周" +
        "日一二三四五六"[new Date(day + "T12:00:00").getDay()],
      ib("timerSettings", "clock", "休息计时器") +
        (data.active ? "" : ib("newWorkout", "plus", "新建训练")),
    );
    const hero =
      data.active && !records.length
        ? ""
        : records.length
          ? `<div class="home-complete"><div class="between"><h2>${today ? "今日" : prettyDate(day)}已完成</h2>${btn("sharePeriod", "分享日签 " + icon("arrow"), "text-btn", idAttr(day))}</div>${completed}${!data.active && !today ? RijiFootprint.copyDay(day, records.length) : ""}</div>`
          : `<div class="today-card">${sunrise}<div class="hero-content"><div class="cap">${first ? (today ? "自由训练" : "补记训练") : plan ? (plan.group ? esc(plan.group) : today ? "今日计划" : "计划") : last ? prettyDate(last.date) + " · 上次训练" : "补记训练"}</div>
        <h2>${first ? (today ? "今天练什么？" : "记录一次训练") : esc(plan?.name || last?.title || "记录一次训练")}</h2>
        <p>${plan ? plan.exerciseIds.length + " 个动作" + (specific ? " · " + total + " 组" : " · 沿用上次记录") : last ? last.exercises.length + " 个动作 · " + C.workoutStats(last).sets + " 组" : "从一个动作开始"}</p>
        ${plan ? btn("startSuggested", icon("play") + " 开始训练", "primary wide", idAttr(plan.id)) : last ? btn("repeatSession", icon("play") + " 今天照练", "primary wide", idAttr(last.id)) : btn("freeStart", icon("play") + " 选择动作", "primary wide")}
        </div></div>`;
    return (
      heading +
      `<div class="week-panel"><div class="between"><strong>${today ? "本周训练" : "所在周训练"}</strong>${btn("weekGoal", `${goal(weekCount, data.settings.weekGoal)}<span>${weekCount} / ${data.settings.weekGoal} 天</span>${icon("chevron")}`, "goal-link", 'aria-label="每周训练目标，已训练 ' + weekCount + " 天，目标 " + data.settings.weekGoal + ' 天"')}</div>${weekStrip()}</div>${data.active ? ongoing(data.active) : ""}${hero}
      ${progressHint(plan, day)}
      ${data.active ? "" : `<div class="quick-grid">${first ? btn("templates", icon("book") + " 训练模板", "secondary") : btn("freeStart", icon("plus") + " 自由训练", "secondary")}${data.sessions.length ? btn("historyPicker", icon("history") + " 从历史开练", "secondary") : btn("newWorkout", icon("calendar") + " 指定日期", "secondary")}</div>`}
      ${data.settings.backupReminder && data.sessions.length && (!data.settings.lastBackup || Date.parse(C.dateKey()) - Date.parse(data.settings.lastBackup) > 30 * 86400000) ? btn("export", "近期未备份 · 导出本机记录 " + icon("arrow"), "text-btn wide") : ""}
      ${today && !data.active ? RijiFootprint.homeHistory(data, plan ? null : last?.id) : ""}
      <div class="between section plan-heading-row"><h2>${first && !data.plans.length && !data.active ? "健身房模板" : "我的计划"}</h2><div class="row">${data.plans.length ? btn("managePlans", "管理", "text-btn") : ""}${btn("newPlan", icon("plus") + "新建计划", "text-btn")}</div></div>${planList()}
      ${first && !data.active ? "" : btn("templates", icon("book") + " 训练模板 " + icon("chevron"), "template-link")}`
    );
  }
  const setText = (e, s) =>
    !s
      ? "—"
      : e.mode === "time"
        ? s.seconds + "秒"
        : e.mode === "reps"
          ? s.reps + "次"
          : C.displayWeight(e, s.weight) + "×" + s.reps;
  function weightSwitch(item, action, attrs) {
    const label = item.perSide ? "单边" : "总重";
    const help = item.perSide ? "按两侧合计，切换为总重" : "切换为单边重量";
    return btn(
      action,
      label + " kg",
      "weight-mode",
      attrs +
        ` aria-label="${label} kg，${help}" title="${help}" aria-pressed="${!!item.perSide}"`,
    );
  }
  const fieldValue = (e, s, key) =>
    key === "weight" ? C.displayWeight(e, s.weight) : s[key];
  function setRow(e, s, i, prev) {
    const attr = `data-e="${esc(e.id)}" data-s="${esc(s.id)}"`;
    const priorText = setText(e, prev);
    const value =
      e.mode === "weight"
        ? (e.perSide ? "单边 " : "总重 ") +
          priorText.replace("×", " kg，") +
          " 次"
        : priorText +
          (prev?.reps && e.mode === "time" ? "，" + prev.reps + " 次" : "");
    const history = prev
      ? btn(
          "usePrevious",
          esc(priorText).replace("×", "<span>×</span>"),
          "previous",
          attr +
            ` aria-label="第${i + 1}组，填入上次的${esc(value)}" title="填入上次记录"`,
        )
      : '<span class="previous">—</span>';
    const input = (key, label) =>
      `<input type="number" min="0" max="${key === "weight" ? C.displayWeight(e, 100000) : 100000}" step="${key === "weight" ? "any" : "1"}" inputmode="${key === "weight" ? "decimal" : "numeric"}" enterkeyhint="${key === "weight" ? "next" : "done"}" ${attr} data-field="${key}" value="${fieldValue(e, s, key)}" aria-label="${esc(e.name)} 第${i + 1}组${label}">`;
    return `<div class="set-row ${s.done ? "done" : ""} ${s.done && !C.validSet(e, s) ? "invalid" : ""}">
    ${btn("removeSet", s.type === "warmup" ? "热身" : s.type === "drop" ? "递减" : i + 1, "set-type " + (s.type === "normal" ? "" : "special"), attr + ' aria-label="第 ' + (i + 1) + ' 组操作与删除"')}
    ${history}${e.mode === "time" ? input("seconds", "秒数") : e.mode === "reps" ? '<span class="reps-only">自重</span>' : input("weight", e.perSide ? "单边重量" : "重量")}${input("reps", "次数")}
    ${btn("toggleSet", icon("check"), "check " + (s.done ? "done" : ""), attr + ' aria-label="' + (s.done ? "取消" : "完成") + "第" + (i + 1) + '组" aria-pressed="' + s.done + '"')}
    ${s.effort ? '<small class="set-effort">' + esc(s.effort) + "</small>" : ""}${e.mode === "time" && !s.done ? btn("holdSet", icon("clock") + " 开始计时", "text-btn timed-set", attr) : ""}</div>`;
  }
  const foldButton = (id, collapsed) =>
    btn(
      "expandExercise",
      icon("down"),
      "icon-btn fold-toggle",
      idAttr(id) +
        ' aria-label="' +
        (collapsed ? "展开" : "收起") +
        '" aria-expanded="' +
        !collapsed +
        '"',
    );
  const foldSummary = (e) =>
    `<div class="cap">✓ 完成 ${e.sets.length} 组 · ${amountLabel({ exercises: [e], startedAt: Date.now() })}</div>`;
  function alternatives(e) {
    const original = C.slotId(e);
    const list = [original, ...C.substitutesFor(api.data, original)]
      .filter((id) => id !== e.exerciseId)
      .map(movement)
      .filter((item) => item && (!item.archived || item.id === original));
    if (!list.length) return "";
    return `<div class="swap-strip" role="group" aria-label="切换替补动作">${list
      .map((item) => {
        const back = item.id === original;
        const label = (back ? "换回" : "换成") + item.name;
        return btn(
          "switchExercise",
          (back ? icon("history") : icon("swap")) + esc(item.name),
          "swap-option",
          idAttr(e.id) +
            ` data-target="${esc(item.id)}" aria-label="${esc(label)}"`,
        );
      })
      .join("")}</div>`;
  }
  function exerciseCard(e) {
    const target = currentPlan()?.targets?.[C.slotId(e)],
      done = e.sets.filter((t) => t.done && C.validSet(e, t)).length,
      finished = e.sets.length && done === e.sets.length,
      collapsed = finished && folded.has(e.id),
      rest = restFor(e);
    const plan =
      target && (e.mode === "time" ? target.seconds : target.reps)
        ? ` · ${e.swapSlot || e.originalExerciseId ? "原计划 " : ""}${target.sets} 组 × ${e.mode === "time" ? target.seconds + " 秒" : target.reps + (target.high ? "–" + target.high : "") + " 次"}`
        : "";
    return `<article class="exercise-card ${collapsed ? "folded" : ""}" data-card="${esc(e.id)}">
      <div class="row exercise-head">${thumb(movement(e.exerciseId))}
        <button class="grow" data-action="detail" ${idAttr(e.exerciseId)}><h3>${esc(e.name)}</h3>${substituteLabel(e)}<small>${e.pair ? "超级组 · " : ""}${esc(e.category)}${plan} · ${rest ? rest + " 秒休息" : "不计时"}</small></button>
        ${btn("quickSwap", "替补", "text-btn quick-swap", idAttr(e.id) + ` aria-label="替补动作，${esc(e.name)}"`)}
        ${finished ? foldButton(e.id, collapsed) : ""}${ib("exerciseMenu", "more", "动作选项", idAttr(e.id))}</div>
      ${collapsed ? foldSummary(e) : ""}
      <div class="exercise-body" ${collapsed ? "hidden" : ""}>${exerciseBody(e)}</div></article>`;
  }
  function substituteLabel(e) {
    if (!e.originalExerciseId) return "";
    const original = movement(e.originalExerciseId);
    return `<small class="substitute-label">替代「${esc(original?.name || e.originalExerciseId)}」</small>`;
  }
  function exerciseBody(e) {
    const priorEx = prior(e);
    return `${alternatives(e)}${e.note ? '<p class="memo">' + esc(e.note) + "</p>" : ""}
      <div class="set-row labels"><span>组</span><span>上次</span>${e.mode === "weight" ? weightSwitch(e, "toggleWeightMode", idAttr(e.id)) : `<span>${e.mode === "time" ? "秒" : "方式"}</span>`}<span>${e.mode === "time" ? "可选次数" : "次数"}</span><span>完成</span></div>
      ${e.sets.map((s, k) => setRow(e, s, k, priorEx?.sets[k])).join("")}
      ${btn("addSet", icon("plus") + " 添加一组", "add-set", idAttr(e.id))}`;
  }
  function progress() {
    const w = current(),
      total = count(w),
      s = C.workoutStats(w);
    const amount = amountLabel(w);
    return `<div class="run-stats"><span>${s.sets} / ${total} 组</span>${amount ? `<span>${amount}</span>` : ""}</div><progress max="${total || 1}" value="${s.sets}" aria-label="训练进度"></progress>`;
  }
  function jumpList() {
    const w = current();
    const next = nextGroup()?.ex.id;
    return `<div class="jump-list">${w.exercises
      .map((e) => {
        const done = e.sets.filter((t) => t.done && C.validSet(e, t)).length;
        return btn(
          "jumpExercise",
          `${thumb(movement(e.exerciseId))}<span class="grow">${esc(e.name)}</span><small>${done} / ${e.sets.length} 组</small>${icon(done === e.sets.length ? "check" : "chevron")}`,
          "jump-row",
          idAttr(e.id) + (e.id === next ? ' aria-current="step"' : ""),
        );
      })
      .join("")}</div>`;
  }
  let recentPlans;
  function added(workout, ids) {
    recentPlans = { workout, ids };
  }
  function activePage() {
    const w = current();
    const clock = duration(C.workoutStats(w).duration);
    return `<div class="running"><header class="live-head">
      <div class="live-title">${ib("minimizeWorkout", "down", "收起训练，返回首页")}<button class="work-meta" data-action="editActive" aria-label="编辑训练，${esc(w.title)}，${w.date}"><h2>${w.resumeOf ? '<span class="resume-tag">加练</span>' : ""}${esc(w.title)}</h2>${w.date !== C.dateKey() ? `<small>${w.date}</small>` : ""}</button>
      ${btn("finish", "完成", "text-btn", 'aria-label="完成训练"')}</div>
      <div class="live-info">
        ${btn("timerSettings", icon("clock") + `<span id="active-duration">${clock}</span>`, "live-duration", 'aria-label="休息计时器"')}
        <div id="running-summary">${progress()}</div>
        ${btn(w.exercises.length ? "workoutIndex" : "addMovements", w.exercises.length ? w.exercises.length + " 个动作" + icon("down") : "添加动作", "workout-index")}
      </div>
      </header>
      ${C.workoutStats(w).duration > 4 * 3600 ? btn("editActive", "已超过 4 小时，点此检查训练时长", "text-btn wide") : ""}
      ${w.exercises.map(exerciseCard).join("") || api.empty("添加第一个动作", "从常用动作或收藏里选择")}
      <div class="quick-grid workout-add">
        ${btn("addMovements", icon("plus") + " 添加动作", "secondary")}
        ${api.data.sessions.length && w.date === C.dateKey() ? btn("historyPicker", icon("history") + " 从历史追加动作", "secondary") : ""}
      </div>
      <div class="live-options">${btn("saveAsPlan", "存为计划", "text-btn")}${btn("templates", "浏览模板", "text-btn")}${btn("discard", w.resumeOf ? "放弃加练" : "放弃训练", "danger-btn")}</div>${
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
          `<p>${esc(e.name)} · ${esc(setText(e, a))} → ${esc(setText(e, b))}${e.mode === "weight" ? (e.perSide ? "（单边 kg × 次）" : "（kg × 次）") : ""}</p>`,
        );
    }
    return lines.length
      ? `<details class="change-list"><summary>与上次对比 · 最佳单组</summary>${lines.join("")}</details>`
      : "";
  }
  function finishPage(w) {
    const days = week(w.date);
    const changes = window.RijiFootprint?.highlights(api.data, w.id) || [];
    const plan = api.data.plans.find((p) => p.id === w.planId);
    return `<section class="finish-page"><div class="finish-art"><img src="brand-mark.svg" alt="" width="60" height="60"></div>
      <div class="cap">${w.date} · 已保存</div><h1>训练完成</h1><h3>${esc(w.title)}</h3>${metric(w)}
      ${changes.length ? `<div class="change-list"><h3>这次的变化</h3>${changes.map((s) => "<p>" + esc(s) + "</p>").join("")}</div>` : ""}
      ${compareLast(w)}
      <div class="between"><strong>${w.date === C.dateKey() ? "本周" : "所在周"}进度</strong><span class="goal-value">${goal(days, api.data.settings.weekGoal)}${days} / ${api.data.settings.weekGoal} 天</span></div>
      ${plan ? `<p class="hint">完成计划中的 ${C.completedPlanExercises(plan, w)} / ${plan.exerciseIds.length} 个动作</p>` : ""}
      <div class="section between"><h3>训练感受</h3>${btn("editSession", icon("edit") + " 编辑记录与照片", "text-btn", idAttr(w.id))}</div>
      <div class="feelings">${["轻松", "适中", "吃力", "很累"].map((f) => btn("feeling", f, "chip " + (w.feeling === f ? "active" : ""), 'data-value="' + f + '" aria-pressed="' + (w.feeling === f) + '"')).join("")}</div>
      <div class="quick-grid finish-actions">${btn("continueSession", icon("play") + " 继续训练", "secondary", idAttr(w.id))}${btn("dismissSummary", "返回首页", "primary")}</div>
      <div class="quick-grid">${btn("saveAsPlan", plan ? "同步到计划" : "保存为计划", "text-btn", idAttr(w.id))}${btn("sharePeriod", icon("arrow") + " 分享日签", "text-btn", idAttr(w.date))}</div></section>`;
  }
  function page() {
    if (current()) return api.minimized ? home() : activePage();
    const w = session(api.review);
    return w ? finishPage(w) : home();
  }
  function feedback(sound = false) {
    const s = api.data.settings;
    if (window.NativeStore?.feedback)
      NativeStore.feedback(s.haptic !== false, !!(sound && s.sound));
    else if (s.haptic !== false) navigator.vibrate?.(sound ? [50, 70, 50] : 18);
  }
  // Follow the last checked exercise (or its superset partner) before
  // falling back to the first unfinished exercise in workout order.
  function nextGroup() {
    const list = current()?.exercises;
    if (!list) return;
    const from = api.data.timer?.setId;
    const last = from
      ? list.find((e) => e.sets.some((s) => s.id === from))
      : null;
    const pending = (e) => e?.sets.some((s) => !s.done);
    const slot =
      last?.swapSlot && !pending(last)
        ? list.find((e) => e.swapSlot === last.swapSlot && pending(e)) || last
        : last;
    const pair = slot?.pair ? exercise(current(), slot.pair) : null;
    const ex = pending(pair) ? pair : pending(slot) ? slot : list.find(pending);
    if (!ex) return;
    const i = ex.sets.findIndex((s) => !s.done);
    return { ex, i, set: ex.sets[i] };
  }
  function showNextGroup() {
    const link = $(".rest-next");
    if (!link) return;
    const next = $(".running") && nextGroup();
    link.hidden = !next;
    if (!next) return;
    const { ex, i, set } = next;
    const kind =
      set.type === "warmup" ? "热身" : set.type === "drop" ? "递减" : "";
    const amount =
      ex.mode === "weight" && set.weight
        ? `${ex.perSide ? "单边 " : ""}${C.displayWeight(ex, set.weight)} kg × ${set.reps} 次`
        : ex.mode === "time"
          ? set.seconds + " 秒"
          : set.reps + " 次";
    link.querySelector("span").textContent = "下一组 · " + ex.name;
    link.querySelector("strong").textContent =
      `第 ${i + 1} 组 ${kind} · ${amount}`;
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
    if (!slot.firstElementChild) {
      slot.innerHTML = `<aside class="rest-bar">
      ${btn("jumpNext", "<span></span><strong></strong>" + icon("chevron"), "rest-next", "hidden")}
      <div class="rest-actions">
      <div class="grow"><small role="status"></small><div class="clock"></div></div>
      ${btn("timerMinus", "−15", "", "aria-label='缩短 15 秒'")}${btn("timerPlus", "+15", "", "aria-label='延长 15 秒'")}${btn("timerPause", "暂停", "")}${btn("timerStop", "跳过", "")}</div></aside>`;
      showNextGroup();
    }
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
  function openSwap(rowId) {
    const e = exercise(current(), rowId);
    openModal("picker", {
      target: "swap",
      swapId: rowId,
      baseId: C.slotId(e),
      currentId: e.exerciseId,
      category: e.category,
      selected: [],
    });
  }
  function replace(rowId, newId, remember) {
    const original = C.slotId(exercise(current(), rowId));
    let next = C.substituteExercise(api.data, rowId, movement(newId));
    if (remember)
      next = C.setSubstitutes(next, original, [
        ...C.substitutesFor(next, original),
        newId,
      ]);
    persist(next);
    folded.delete(rowId);
    closeModal();
    render();
    jump(rowId);
  }
  function bringIntoView(el, force = false, tools = null) {
    if (!el) return;
    const viewport = window.visualViewport,
      offset = viewport?.offsetTop || 0,
      head = $(".live-head"),
      r = el.getBoundingClientRect(),
      top =
        head && getComputedStyle(head).position === "sticky"
          ? Math.max(offset, head.getBoundingClientRect().bottom)
          : offset,
      limit = Math.min(
        offset + (viewport?.height || innerHeight),
        $(".rest-bar")?.getBoundingClientRect().top ||
          $(".bottom-nav")?.getBoundingClientRect().top ||
          innerHeight,
      );
    let floor = limit,
      end = r.bottom;
    if (tools) {
      // Reserve the space above the keyboard, timer or navigation. Keep the
      // next set visible, and the bottom actions too when they fit.
      tools.style.bottom = innerHeight - limit + 6 + "px";
      floor = tools.getBoundingClientRect().top;
      const actions = $(".live-options").getBoundingClientRect();
      end =
        actions.bottom - r.top + 20 <= floor - top
          ? actions.bottom
          : (el.nextElementSibling?.getBoundingClientRect().bottom ?? r.bottom);
    }
    if (force || r.top < top) window.scrollBy(0, r.top - top - 10);
    else if (end > floor)
      window.scrollBy(0, Math.min(end - floor + 10, r.top - top - 10));
  }
  function toggleFold(button) {
    const { id } = button.dataset;
    const card = button.closest(".exercise-card");
    const hide = !folded.has(id);
    if (hide) {
      folded.add(id);
      card
        .querySelector(".exercise-head")
        .insertAdjacentHTML("afterend", foldSummary(exercise(current(), id)));
    } else {
      folded.delete(id);
      card.querySelector(":scope > .cap")?.remove();
    }
    card.classList.toggle("folded", hide);
    card.querySelector(".exercise-body").hidden = hide;
    button.setAttribute("aria-expanded", String(!hide));
    button.setAttribute("aria-label", hide ? "展开" : "收起");
  }
  function jump(id) {
    const card = [...document.querySelectorAll(".exercise-card")].find(
      (el) => el.dataset.card === id,
    );
    if (card?.classList.contains("folded"))
      toggleFold(card.querySelector("[data-action=expandExercise]"));
    bringIntoView(card, true);
    card?.querySelector("[data-action=detail]")?.focus({ preventScroll: true });
  }
  function markNext() {
    const group = nextGroup();
    const card =
      group &&
      [...document.querySelectorAll(".exercise-card")].find(
        (c) => c.dataset.card === group.ex.id,
      );
    const next = card?.querySelector(".set-row:not(.labels):not(.done)");
    showNextGroup();
    document
      .querySelectorAll(".set-row.current")
      .forEach((row) => row.classList.remove("current"));
    next?.classList.add("current");
    return next;
  }
  function syncStats() {
    if ($("#running-summary")) $("#running-summary").innerHTML = progress();
  }
  function syncCompletion(card, ex) {
    const completed = ex.sets.every((t) => t.done && C.validSet(ex, t));
    const button = card.querySelector("[data-action=expandExercise]");
    if (completed !== !!button) {
      if (completed)
        card
          .querySelector("[data-action=exerciseMenu]")
          .insertAdjacentHTML("beforebegin", foldButton(ex.id, false));
      else button.remove();
    }
    return completed;
  }
  const canSyncTo = (set, sourceId, field) =>
    set.id !== sourceId && (field !== "seconds" || !set.done);
  // An undo belongs to this visible cell. A new edit or redraw invalidates it.
  let previousUndo;
  function clearPrevious() {
    if (!previousUndo) return;
    const { button, label, contents, timeout } = previousUndo;
    clearTimeout(timeout);
    button.classList.remove("revert");
    button.replaceChildren(...contents);
    button.setAttribute("aria-label", label);
    button.title = "填入上次记录";
    previousUndo = null;
  }
  function usePrevious(button) {
    const { e, s } = button.dataset;
    const ex = exercise(current(), e);
    const index = ex.sets.findIndex((t) => t.id === s);
    const original = ex.sets[index];
    const undo = previousUndo?.button === button;
    const source = undo ? previousUndo.original : prior(ex)?.sets[index];
    clearPrevious();
    if (!source) return;
    const { weight, reps, seconds } = source;
    const same =
      original.weight === weight &&
      original.reps === reps &&
      original.seconds === seconds;
    if (!same) {
      // The state already contains total kg. Only the refreshed input converts it.
      persist(C.updateSet(api.data, e, s, { weight, reps, seconds }));
      const updated = exercise(current(), e);
      for (const input of button.closest(".set-row").querySelectorAll("input"))
        refreshNumber(input, updated, updated.sets[index]);
      syncCompletion(button.closest(".exercise-card"), updated);
      syncStats();
      showNextGroup();
      feedback();
    }
    if (undo) return;
    previousUndo = {
      button,
      original,
      contents: [...button.childNodes],
      label: button.getAttribute("aria-label"),
      timeout: setTimeout(clearPrevious, same ? 1200 : 5000),
    };
    button.classList.add("revert");
    button.textContent = same ? "相同" : "撤销";
    button.title = same ? "与上次相同" : "撤销填入";
    button.setAttribute(
      "aria-label",
      "第" + (index + 1) + "组，" + button.title,
    );
  }
  function refreshNumber(el, ex, set) {
    el.value = fieldValue(ex, set, el.dataset.field);
    el.closest(".set-row").classList.toggle(
      "invalid",
      set.done && !C.validSet(ex, set),
    );
  }
  function updateNumber(el, sync = "") {
    const { e, s, field } = el.dataset;
    clearPrevious();
    try {
      if (el.value.trim() === "") throw Error("请输入数值，未负重可填 0");
      const ex = exercise(current(), e);
      const entered =
        field === "weight"
          ? C.totalWeight(ex, el.valueAsNumber)
          : el.valueAsNumber;
      // A quick action may have already saved this value before blur.
      if (!sync && ex.sets.find((t) => t.id === s)[field] === entered) return;
      const next = C.updateSet(api.data, e, s, { [field]: entered });
      if (!sync) return persist(next);
      const target = exercise(next.active, e);
      const value = target.sets.find((t) => t.id === s)[field];
      if (
        !value &&
        (field === "seconds" || (field === "reps" && target.mode !== "time"))
      )
        throw Error("请填写大于 0 的" + fieldNames[field]);
      const otherSets = new Map();
      const sourceIndex = target.sets.findIndex((t) => t.id === s);
      for (const [i, set] of target.sets.entries()) {
        if (!canSyncTo(set, s, field)) continue;
        if (
          (sync === "up" && i > sourceIndex) ||
          (sync === "down" && i < sourceIndex)
        )
          continue;
        set[field] = value;
        otherSets.set(set.id, set);
      }
      // One atomic write for the edited cell and all its destinations.
      persist(next);
      const card = el.closest(".exercise-card");
      for (const input of card.querySelectorAll(
        '[data-field="' + field + '"]',
      )) {
        const set = otherSets.get(input.dataset.s);
        if (set) refreshNumber(input, target, set);
      }
      return otherSets.size;
    } finally {
      const ex = exercise(current(), e),
        set = ex.sets.find((t) => t.id === s);
      refreshNumber(el, ex, set);
      if (sync) syncNote(el);
      if (set.done || sync) syncCompletion(el.closest(".exercise-card"), ex);
      syncStats();
      showNextGroup();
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
    const seconds = restFor(ex);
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
    const completed = syncCompletion(card, newEx);
    const row = el.closest(".set-row");
    row.outerHTML = setRow(newEx, newEx.sets[idx], idx, prior(ex)?.sets[idx]);
    markNext();
    if (!t.done) {
      feedback();
      if (pair && pair.sets.some((x) => !x.done)) jump(pair.id);
      else if (!completed) {
        const row = [...document.querySelectorAll(".exercise-card")]
          .find((c) => c.dataset.card === e)
          ?.querySelector(".set-row:not(.labels):not(.done)");
        if (row) bringIntoView(row);
      }
    }
  }
  function removeItem(id, setId) {
    const next = C.workoutDraft(api.data),
      e = exercise(next.active, id);
    if (setId) {
      e.sets = e.sets.filter((set) => set.id !== setId);
      if (next.timer?.setId === setId) next.timer = null;
    } else {
      pairOff(next.active, e);
      next.active.exercises = next.active.exercises.filter((x) => x !== e);
      if (e.sets.some((t) => t.id === next.timer?.setId)) next.timer = null;
    }
    persist(next);
    folded.delete(id);
    closeModal();
    render();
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
  function editExercise(e, i) {
    const keys =
      e.mode === "weight"
        ? ["weight", "reps"]
        : e.mode === "time"
          ? ["seconds", "reps"]
          : ["reps"];
    const switcher =
      e.mode === "weight" ? weightSwitch(e, "toggleEditWeight", "") : "";
    const rows = e.sets
      .map((t, j) => {
        const fields = keys
          .map((k) =>
            field(
              k === "weight"
                ? e.perSide
                  ? "单边 kg"
                  : "总重 kg"
                : k === "seconds"
                  ? "秒"
                  : "次数",
              `edit-${i}-${j}-${k}`,
              fieldValue(e, t, k),
              "number",
              `min="0" max="${k === "weight" ? C.displayWeight(e, 100000) : 100000}" step="${k === "weight" ? "any" : "1"}" data-edit="${i},${j},${k}"`,
            ),
          )
          .join("");
        return `<div class="edit-reps"><span>${j + 1} 组</span>${fields}</div>`;
      })
      .join("");
    return `<section data-edit-exercise="${i}"><div class="between"><h3>${esc(e.name)}</h3>${switcher}</div>${rows}</section>`;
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
        : `<label class="sheet-field"><span>纪念照片 · 本地压缩保存，包含在备份中</span><input type="file" id="session-photo" accept="image/png,image/jpeg"></label>
       <div id="memory-photo">${w.photo ? '<img alt="纪念照片" src="' + w.photo + '">' + btn("clearMemory", "移除照片", "text-btn") : ""}</div>
       ${w.exercises.map(editExercise).join("")}`)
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
  function readEditedExercise(section, e) {
    const toggle = section.querySelector(".weight-mode");
    if (toggle) e.perSide = toggle.getAttribute("aria-pressed") === "true";
    for (const el of section.querySelectorAll("[data-edit]")) {
      const [, j, k] = el.dataset.edit.split(",");
      if (!el.validity.valid || !Number.isFinite(el.valueAsNumber))
        throw Error("请检查重量、次数和秒数");
      e.sets[j][k] =
        k === "weight" ? C.totalWeight(e, el.valueAsNumber) : el.valueAsNumber;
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
      if (api.modal.photo) w.photo = api.modal.photo;
      else delete w.photo;
      for (const section of document.querySelectorAll("[data-edit-exercise]"))
        readEditedExercise(section, w.exercises[section.dataset.editExercise]);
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
  function planFrom(w) {
    const existing = w.endedAt && api.data.plans.find((p) => p.id === w.planId);
    const planIdFor = (e) =>
      existing && existing.exerciseIds.includes(C.slotId(e))
        ? C.slotId(e)
        : e.exerciseId;
    const plan = {
      ...(existing ? C.clone(existing) : {}),
      id: existing?.id || C.uid(),
      isNew: !existing,
      name: w.title.slice(0, 100),
      exerciseIds: [...new Set(w.exercises.map(planIdFor))],
      targets: {},
    };
    for (const e of w.exercises) {
      const id = planIdFor(e);
      if (id !== e.exerciseId || (e.swapSlot && existing?.targets?.[id])) {
        if (existing.targets?.[id])
          plan.targets[id] = C.clone(existing.targets[id]);
        continue;
      }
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
          ...(e.mode === "weight" && e.perSide !== undefined
            ? { perSide: e.perSide }
            : {}),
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
      case "workoutIndex":
        return [
          "本次动作",
          jumpList(),
          btn("indexAdd", icon("plus") + " 添加动作", "secondary wide start"),
        ];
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
        ${field("动作备注", "ex-note", m.draft?.note ?? e.note ?? "", "text", 'maxlength="500" placeholder="记录器械档位、握距等"')}
        ${selectField("超级组 · 交替训练", "ex-pair", [["", "不组合"], ...w.exercises.filter((x) => x.id !== e.id).map((x) => [x.id, x.name])], m.draft?.pair ?? e.pair ?? "")}
        ${field("组间休息（秒）", "ex-rest", m.draft?.rest ?? (restFor(e) || ""), "number", 'step="1" min="0" max="3600" inputmode="numeric" placeholder="不计时"' + (api.data.settings.restSeconds ? "" : " disabled"))}
        ${api.data.settings.restSeconds ? "" : '<p class="hint">点训练页的时钟开启计时。</p>'}
        <details class="help"><summary>录入技巧</summary><p>点组号改组别或用力程度，点上次的数值直接填入。${e.mode === "weight" ? "点重量表头切换总重和单边。" : ""}拖动缩略图可排序。</p></details>`,
          save("saveExercise", "保存设置") +
            `<div class="quick-grid">${btn("swap", icon("swap") + " 替补动作", "secondary")}${btn("removeExercise", "移除动作", "danger-btn", idAttr(e.id))}</div>`,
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
                  "重量应用到后续组",
                  "secondary wide start",
                  e.sets.at(-1) === s ? "disabled" : "",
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
        e.sets.slice(idx + 1).forEach((t) => (t.weight = s.weight));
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
    return `<p class="hint">${planInfo(p)}</p><div class="plan-tools">${btn("pinPlan", p.pinned ? "取消置顶" : "置顶", "text-btn")}${btn("upPlan", "上移", "text-btn")}${btn("copyPlan", "复制", "text-btn")}${btn("archivePlan", p.archived ? "恢复" : "归档", "text-btn")}</div>`;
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
      markNext();
    },
    toggleEditWeight(el) {
      const section = el.closest("[data-edit-exercise]");
      const i = section.dataset.editExercise;
      const e = C.clone(session(api.modal.id).exercises[i]);
      readEditedExercise(section, e);
      e.perSide = !e.perSide;
      section.outerHTML = editExercise(e, i);
      $(`[data-edit-exercise="${i}"] .weight-mode`).focus({
        preventScroll: true,
      });
    },
    toggleWeightMode(el) {
      const next = C.workoutDraft(api.data);
      const e = exercise(next.active, el.dataset.id);
      if (e.mode !== "weight") return;
      e.perSide = !e.perSide;
      persist(next);
      const card = el.closest(".exercise-card");
      card.querySelector(".exercise-body").innerHTML = exerciseBody(e);
      markNext();
      card.querySelector(".weight-mode").focus({ preventScroll: true });
    },
    syncField: syncColumn,
    syncDirection: syncColumn,
    usePrevious,
    jumpNext() {
      const row = markNext();
      if (!row) return;
      bringIntoView(row, true);
      row.querySelector(".set-type").focus({ preventScroll: true });
    },
    nextInput(el) {
      el.closest(".set-row").querySelector("[data-field=reps]").focus();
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
    expandExercise: toggleFold,
    workoutIndex() {
      openModal("workoutIndex");
    },
    indexAdd() {
      openModal("picker", {
        category: "全部",
        selected: [],
        target: "workout",
      });
    },
    jumpExercise(el) {
      closeModal();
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
      openSwap(api.modal.id);
    },
    quickSwap(el) {
      openSwap(el.dataset.id);
    },
    switchExercise(el) {
      replace(el.dataset.id, el.dataset.target, false);
    },
    saveExercise() {
      mutate((s) => {
        const e = exercise(s.active, api.modal.id);
        e.note = $("#ex-note").value.trim();
        const rest = $("#ex-rest");
        if (!rest.validity.valid) throw Error("请输入 0 至 3600 之间的整数");
        if (!rest.disabled) {
          const value = Number(rest.value);
          if (value !== s.settings.restSeconds || e.restSeconds !== undefined)
            e.restSeconds = value;
          if (!value && e.sets.some((t) => t.id === s.timer?.setId))
            s.timer = null;
        }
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
        message: `${s.sets} 组 · ${amountLabel(current())}${count(current()) > s.sets ? "。未勾选的组不保存" : ""}${current().resumeOf ? "。将更新原记录" : ""}`,
        confirmAction: "confirmFinish",
        confirmLabel: "保存训练",
      });
    },
    confirmFinish() {
      const w = current();
      persist(C.finishWorkout(api.data));
      api.review = w.resumeOf ?? w.id;
      api.day = w.date;
      closeModal();
      render();
      window.scrollTo(0, 0);
      feedback();
    },
  };
  const fieldNames = { weight: "重量", reps: "次数", seconds: "秒数" };
  const syncLabel = (field) =>
    "同步" +
    fieldNames[field] +
    (field === "seconds" ? "至未完成组" : "至全部组");
  function controlInput(el) {
    const bar = el.closest(".set-controls");
    return bar.parentElement.querySelector(
      '[data-field="' + bar.dataset.key + '"]',
    );
  }
  function syncColumn(el) {
    const input = controlInput(el);
    const count = updateNumber(input, el.dataset.direction || "all");
    el.closest(".set-controls").querySelector(".sync-note").textContent =
      "已同步 " + count + " 组";
  }
  function syncNote(input) {
    const note = input.closest(".set-row").querySelector(".sync-note");
    if (!note) return;
    const e = exercise(current(), input.dataset.e);
    note.textContent =
      input.dataset.field === "weight" &&
      e.perSide &&
      input.value &&
      input.validity.valid
        ? "总重 " + C.totalWeight(e, input.valueAsNumber) + " kg"
        : note.dataset.source;
  }
  // Replace on the first digit without creating a native selection toolbar.
  // A second tap or deliberate caret movement switches to ordinary editing.
  let replaceOnType, dismissInput;
  const editor =
    'input[type="number"],input[type="text"],input[type="search"],textarea';
  // Keep the tap target still until click. A scroll cancels the pointer and
  // a new press starts fresh, even if the keyboard is still sliding away.
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      dismissInput = null;
      if (e.target === replaceOnType) replaceOnType = null;
      const input = document.activeElement;
      if (
        !input?.matches(editor) ||
        e.target.matches(editor) ||
        e.target.closest("label")?.control?.matches(editor)
      )
        return;
      e.preventDefault();
      const tool = e.target
        .closest("button")
        ?.closest(".set-controls,[data-action=clearSearch]");
      if (tool?.parentElement.contains(input)) return;
      e.stopPropagation();
      dismissInput = input;
    },
    true,
  );
  document.addEventListener(
    "pointercancel",
    () => {
      dismissInput = null;
    },
    true,
  );
  document.addEventListener(
    "click",
    (e) => {
      if (!dismissInput) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      dismissInput.blur();
      dismissInput = null;
    },
    true,
  );
  document.addEventListener("contextmenu", (e) => {
    if (e.target.matches(".set-row input")) e.preventDefault();
  });
  document.addEventListener("keydown", (e) => {
    dismissInput = null;
    if (e.target === replaceOnType && /^(Arrow|Home|End)/.test(e.key))
      replaceOnType = null;
  });
  document.addEventListener("beforeinput", (e) => {
    if (e.target !== replaceOnType) return;
    replaceOnType = null;
    if (e.inputType === "insertText" && /^[0-9.]+$/.test(e.data))
      e.target.value = "";
  });
  document.addEventListener("input", (e) => {
    if (!e.target.dataset.field) return;
    replaceOnType = null;
    syncNote(e.target);
  });
  function revealInputRow() {
    const input = document.activeElement;
    if (!input?.dataset.field) return;
    requestAnimationFrame(() => {
      if (document.activeElement !== input) return;
      const row = input.closest(".set-row");
      bringIntoView(row, false, row.querySelector(".set-controls"));
    });
  }
  // Soft keyboards can finish resizing the viewport well after focus.
  (window.visualViewport || window).addEventListener("resize", revealInputRow);
  document.addEventListener("focusin", (e) => {
    const input = e.target;
    const { field, e: id, s } = input.dataset;
    if (!field) return;
    $(".set-controls[inert]")?.remove();
    replaceOnType = input;
    revealInputRow();
    const row = input.closest(".set-row");
    row.querySelector(".set-controls")?.remove();
    const sets = exercise(current(), id).sets;
    const canSync = sets.some((t) => canSyncTo(t, s, field));
    if (!canSync && field !== "weight") return;
    // At either end the only possible direction already means "all".
    const middle =
      field !== "seconds" && sets[0].id !== s && sets.at(-1).id !== s;
    const directions = middle
      ? [
          ["up", "向上"],
          ["down", "向下"],
        ]
          .map(([dir, name]) =>
            btn(
              "syncDirection",
              name + "同步",
              "text-btn",
              `data-direction="${dir}" aria-label="${name}同步${fieldNames[field]}"`,
            ),
          )
          .join("")
      : "";
    const action = canSync
      ? btn(
          "syncField",
          middle ? "同步全部" : syncLabel(field),
          "text-btn",
          `aria-label="${syncLabel(field)}"`,
        )
      : btn("nextInput", "下一项", "text-btn");
    const index = sets.findIndex((t) => t.id === s) + 1;
    row.insertAdjacentHTML(
      "beforeend",
      `<div class="set-controls" data-key="${field}"><span class="sync-note" role="status" data-source="第 ${index} 组 · ${fieldNames[field]}"></span>${directions}${action}</div>`,
    );
    syncNote(input);
  });
  document.addEventListener("focusout", (e) => {
    if (e.target === replaceOnType) replaceOnType = null;
    const row = e.target.closest(".set-row");
    if (!row || row.contains(e.relatedTarget)) return;
    const bar = row.querySelector(".set-controls");
    if (!bar) return;
    if (
      !bar.animate ||
      e.target !== dismissInput ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return bar.remove();
    bar.inert = true;
    bar.animate(
      { opacity: [1, 0] },
      { duration: 140, easing: "ease-out", fill: "forwards" },
    ).onfinish = () => bar.remove();
  });
  function bind() {
    clearPrevious();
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
    resetView() {
      folded.clear();
      historyRef = null;
    },
    jump,
    replace,
    substituteLabel,
    updateNumber,
    planButtons,
    weightSwitch,
  };
};
