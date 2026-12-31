(function (root, factory) {
  if (typeof module === "object")
    module.exports = factory(require("./core.js"));
  else root.RijiFootprint = factory(root.TrainCore);
})(this, function (C) {
  "use strict";
  const esc = (v) =>
    String(v ?? "").replace(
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
  const numeric = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
  const num = (v) => numeric.format(v);
  const two = (n) => String(n).padStart(2, "0");
  const dateShort = (d) => d.slice(5).replace("-", ".");
  const dayMs = 86400000;
  const dayNumber = (d) => Date.parse(d) / dayMs;
  const dateAt = (n) => new Date(n * dayMs).toISOString().slice(0, 10);
  const otherDay = (d, n) => dateAt(dayNumber(d) + n);
  const monthOf = (d) => d.slice(0, 7);
  const yearOf = (d) => d.slice(0, 4);
  const shiftMonth = (month, delta) => {
    const date = new Date(month + "-01T00:00:00Z");
    date.setUTCMonth(date.getUTCMonth() + delta);
    return monthOf(date.toISOString());
  };
  const span = (period) => {
    const start = period.length === 4 ? period + "-01-01" : period + "-01";
    const lastMonth = period.length === 4 ? period + "-12" : period;
    const last = new Date(lastMonth + "-01T00:00:00Z");
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    return { start, length: 1 + last.getTime() / dayMs - dayNumber(start) };
  };
  const time = (seconds) => {
    if (seconds < 60) return seconds + " 秒";
    const min = Math.floor(seconds / 60);
    return min >= 60
      ? Math.floor(min / 60) +
          " 小时" +
          (min % 60 ? " " + (min % 60) + " 分" : "")
      : min + " 分钟";
  };
  const dataMetric = (s) =>
    s.volume > 0
      ? [num(s.volume), "kg", "训练容量"]
      : s.seconds > 0
        ? [num(s.seconds), "秒", "计时动作"]
        : [num(s.reps), "次", "累计次数"];
  function moon(date) {
    // Approximate synodic cycle sampled at noon in China. Decorative only.
    const turns =
      (Date.parse(date + "T04:00:00Z") - Date.parse("2000-01-06T18:14:00Z")) /
      (dayMs * 29.530588853);
    const phase = turns - Math.floor(turns);
    const label = [
      "新月",
      "娥眉月",
      "上弦月",
      "盈凸月",
      "满月",
      "亏凸月",
      "下弦月",
      "残月",
    ][Math.round(phase * 8) % 8];
    return { phase, label };
  }
  const valid = (e, s) => s.done && C.validSet(e, s);
  const exerciseKey = (e) => JSON.stringify([e.exerciseId, e.mode]);
  // Compare each movement once per session. Multiple sets cannot break a record set earlier in the same workout.
  function performances(w) {
    const result = new Map();
    for (const e of w.exercises) {
      const key = exerciseKey(e);
      for (const s of e.sets) {
        if (
          !valid(e, s) ||
          s.type === "warmup" ||
          (e.mode === "weight" && !s.weight)
        )
          continue;
        let current = result.get(key);
        if (!current) {
          current = { name: e.name, mode: e.mode, best: 0, loads: new Map() };
          result.set(key, current);
        }
        if (e.mode === "weight")
          current.loads.set(
            s.weight,
            Math.max(s.reps, current.loads.get(s.weight) || 0),
          );
        current.best = Math.max(
          current.best,
          e.mode === "time" ? s.seconds : e.mode === "reps" ? s.reps : s.weight,
        );
      }
    }
    return result;
  }
  function checkRecords(w, best) {
    const records = [];
    for (const [key, perf] of performances(w)) {
      const { name, mode, best: value, loads } = perf;
      const previous = best.get(key);
      if (!previous) {
        best.set(key, perf);
        continue;
      }
      if (value > previous.best) {
        const text =
          mode === "weight"
            ? `${num(value)} kg × ${loads.get(value)} 次，重量新纪录`
            : mode === "time"
              ? `${num(value)} 秒，单组时间新纪录`
              : `${num(value)} 次，单组次数新纪录`;
        records.push({
          key,
          kind: mode,
          name,
          value,
          previous: previous.best,
          text: `${name} ${text}`,
        });
        previous.best = value;
      } else if (mode === "weight") {
        const load = [...loads.keys()]
          .sort((a, b) => b - a)
          .find(
            (kg) =>
              previous.loads.has(kg) && loads.get(kg) > previous.loads.get(kg),
          );
        if (load)
          records.push({
            key,
            kind: "atLoad",
            name,
            load,
            previous: previous.loads.get(load),
            value: loads.get(load),
            text: `${name} ${num(load)} kg × ${loads.get(load)} 次，同重量多做 ${loads.get(load) - previous.loads.get(load)} 次`,
          });
      }
      for (const [kg, reps] of loads)
        previous.loads.set(kg, Math.max(reps, previous.loads.get(kg) || 0));
    }
    return records;
  }
  function entries(state) {
    const best = new Map();
    const sessions = state.sessions
      .filter((w) => w.endedAt !== null)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.startedAt - b.startedAt ||
          a.id.localeCompare(b.id),
      );
    return sessions.map((session, i) => {
      const breakDays = i
        ? Math.max(
            0,
            dayNumber(session.date) - dayNumber(sessions[i - 1].date) - 1,
          )
        : 0;
      const records = checkRecords(session, best);
      const firstWeight = records.find((r) => r.kind === "weight");
      const achievement = firstWeight
        ? `${firstWeight.name} · ${num(firstWeight.value)} kg`
        : records[0]?.text || "";
      const ordinal = i + 1;
      const milestone = !i
        ? "从这里出发"
        : breakDays >= 14
          ? "回来，接着走"
          : ordinal % 10 === 0
            ? `已经走过 ${ordinal} 次`
            : achievement
              ? "记住这次突破"
              : "";
      return {
        session,
        ordinal,
        breakDays,
        records,
        milestone,
        achievement,
        weightRecord: !!firstWeight,
        stats: C.workoutStats(session),
      };
    });
  }
  const zero = () => ({
    count: 0,
    sets: 0,
    seconds: 0,
    reps: 0,
    volume: 0,
    duration: 0,
    prCount: 0,
  });
  function accumulate(target, r) {
    target.count++;
    target.prCount += r.records.length;
    for (const key of ["sets", "seconds", "reps", "volume", "duration"])
      target[key] += r.stats[key] || 0;
    target.volume = Math.round(target.volume * 100) / 100;
  }
  function totals(rows) {
    const result = { ...zero(), byDay: {}, milestones: [], safeMilestones: [] };
    const popular = new Map();
    for (const r of rows) {
      const { session: w, ordinal, breakDays, records } = r;
      const day = (result.byDay[w.date] ??= zero());
      accumulate(day, r);
      accumulate(result, r);
      const names = new Set();
      for (const e of w.exercises) {
        if (!e.sets.some((s) => valid(e, s)) || names.has(e.exerciseId))
          continue;
        names.add(e.exerciseId);
        popular.set(e.exerciseId, {
          name: e.name,
          count: (popular.get(e.exerciseId)?.count || 0) + 1,
        });
      }
      const mark = (text) => dateShort(w.date) + " · " + text;
      const both = (text) => {
        result.milestones.push(mark(text));
        result.safeMilestones.push(mark(text));
      };
      if (ordinal === 1) both("第一次训练");
      if (ordinal % 10 === 0) both(`第 ${ordinal} 次训练`);
      if (breakDays >= 14) both(`间隔 ${breakDays} 天，再次训练`);
      if (records.length) {
        result.milestones.push(...records.map((record) => mark(record.text)));
        result.safeMilestones.push(mark(`${records.length} 项个人突破`));
      }
    }
    result.topExercise =
      [...popular.values()].sort((a, b) => b.count - a.count)[0]?.name || "";
    result.activeDates = Object.keys(result.byDay);
    result.days = result.activeDates.length;
    return result;
  }
  function summary(state, period = "") {
    const rows = entries(state).filter((r) =>
      r.session.date.startsWith(period),
    );
    const result = totals(rows);
    // Keep the original best from each comparison. The share editor must not
    // infer it from rounded text or rescan the full training history on edits.
    if (period.length === 10)
      result.dayRecords = rows.flatMap((r) => r.records);
    return result;
  }
  function highlights(state, sessionId) {
    return (
      entries(state)
        .find((r) => r.session.id === sessionId)
        ?.records.map((r) => r.text) || []
    );
  }
  function range(rows, days, today) {
    const end = dayNumber(today);
    let start = end;
    if (days === "all")
      start = Math.min(dayNumber(rows[0]?.session.date || today), end);
    else if (days === "year") {
      const previous = new Date(today + "T00:00:00Z");
      previous.setUTCFullYear(previous.getUTCFullYear() - 1);
      start = previous.getTime() / dayMs + 1;
      if (today.endsWith("-02-29")) start--;
    } else start = end - Number(days) + 1;
    const from = dateAt(start);
    return {
      from,
      until: today,
      days: end - start + 1,
      rows: rows.filter(
        (r) => r.session.date >= from && r.session.date <= today,
      ),
    };
  }
  function exerciseTrend(rows, key, load) {
    const points = [];
    const loads = new Set();
    for (const r of rows) {
      let value = 0;
      for (const e of r.session.exercises) {
        if (exerciseKey(e) !== key) continue;
        for (const s of e.sets) {
          if (!valid(e, s) || s.type === "warmup") continue;
          if (e.mode === "weight" && s.weight) loads.add(s.weight);
          if (load && s.weight !== Number(load)) continue;
          value = Math.max(
            value,
            load || e.mode === "reps"
              ? s.reps
              : e.mode === "time"
                ? s.seconds
                : s.weight,
          );
        }
      }
      if (value > 0)
        points.push({ date: r.session.date, id: r.session.id, value });
    }
    return { points, loads: [...loads].sort((a, b) => b - a) };
  }

  const paths = {
    previous: "m15 6-6 6 6 6",
    next: "m9 6 6 6-6 6",
    stats: "M4 20V11M12 20V4M20 20V8",
    share: "M12 15V3m-5 5 5-5 5 5M5 12v8h14v-8",
    search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
    zoom: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6M7 10h6m-3-3v6",
    close: "M6 6l12 12M18 6 6 18",
    spark: "m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2z",
  };
  const icon = (which) =>
    `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[which]}"/></svg>`;
  const button = (action, label, extra = "", style = "") =>
    `<button type="button" class="${style}" data-fp="${action}" ${extra}>${label}</button>`;
  const smallBtn = (action, which, label, extra = "") =>
    button(action, icon(which), `aria-label="${label}" ${extra}`, "fp-icon");
  const share = (period, label, txt = "") =>
    button(
      "share",
      icon("share") + txt,
      `aria-label="${label}" data-period="${period}"`,
      txt ? "fp-link" : "fp-icon",
    );
  const choose = (kind, label, options, value) =>
    `<select aria-label="${label}" data-fp-select="${kind}">${options.map(([key, text]) => `<option value="${esc(key)}" ${key === value ? "selected" : ""}>${esc(text)}</option>`).join("")}</select>`;
  const segment = (kind, choices, selected, aria) =>
    `<div role="group" aria-label="${aria}" class="fp-segments">${choices.map(([id, label]) => button(kind, label, `data-value="${id}" aria-pressed="${id === selected}"`)).join("")}</div>`;
  const detail = (r, html, style) =>
    `<button type="button" data-action="session" data-id="${esc(r.session.id)}" class="${style}">${html}</button>`;
  const empty = (text) => `<p class="fp-empty">${text}</p>`;
  const more = (action, text) => button(action, text, "", "fp-link fp-more");
  const pair = (name, value) =>
    `<div><small>${name}</small><strong>${value}</strong></div>`;
  const photo = (w) =>
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(w.photo || "")
      ? `<img loading="lazy" decoding="async" alt="训练留影" class="fp-photo" src="${w.photo}">`
      : "";
  const tag = (txt) => `<span class="fp-pr">${icon("spark")}${txt}</span>`;
  const latest = (rows) => rows.slice().reverse();
  function summaryBlock(s) {
    const duration =
      s.duration < 60
        ? [s.duration, "秒"]
        : [num(Math.floor(s.duration / 60)), "分"];
    const metrics = [
      [s.days, "天", "训练日"],
      dataMetric(s),
      [...duration, "总时长"],
    ];
    return `<div class="summary fp-totals">${metrics
      .map(
        ([v, u, name]) =>
          `<div class="metric"><strong>${v}<i>${u}</i></strong><label>${name}</label></div>`,
      )
      .join("")}</div>`;
  }
  const ui = {
    view: "records",
    month: "",
    day: "",
    search: "",
    more: 24,
    days: "30",
    exercise: "",
    load: "",
    metric: "weight",
    prLimit: 5,
    year: "",
    focus: "",
    zoom: false,
    chapter: "",
    memoLimit: 3,
  };

  const weekday = (d) =>
    "周" + "日一二三四五六"[new Date(d + "T12:00:00").getDay()];
  function copyDay(date, count) {
    return count < 2
      ? ""
      : `<button type="button" class="copy-day" data-action="copyHistory" data-source-day="${date}" aria-label="复制${date}全天${count}场训练到今天">整天照练 · ${count} 场</button>`;
  }
  function historyItem(r, withYear = false, compact = false) {
    const { session: w, stats } = r;
    const metric = dataMetric(stats);
    const names = w.exercises.map((e) => e.name);
    const brief = `${stats.sets} 组 · ${metric[0]} ${metric[1]}`;
    const row = detail(
      r,
      `<span class="fp-date"><strong>${dateShort(w.date)}</strong><small>${weekday(w.date)}</small>${withYear ? `<small>${yearOf(w.date)}</small>` : ""}</span>
      <span class="fp-event"><span class="fp-row"><b>${esc(w.title)}</b>${r.records.length ? tag("突破") : ""}</span>
      ${compact ? "" : `<span>${brief} · ${time(stats.duration)}</span>`}
      <small>${compact ? stats.sets + " 组 · " : ""}${esc(names.slice(0, 3).join("、"))}${names.length > 3 ? " 等" : ""}</small></span>${compact ? "" : photo(w)}`,
      "history-item fp-history-row",
    );
    return `<div class="fp-entry">${row}<button type="button" class="copy-history" data-action="copyHistory" data-id="${esc(w.id)}" aria-label="复制${w.date}的${esc(w.title)}到今天开练">照练</button></div>`;
  }
  function matchesSession(w, query, plans) {
    return (
      !query ||
      [
        w.title,
        w.date,
        weekday(w.date),
        plans.get(w.planId),
        ...w.exercises.flatMap((e) => [e.name, e.category]),
      ].some((x) => x && x.toLowerCase().includes(query))
    );
  }
  function quickHistory(session) {
    return historyItem(
      { session, stats: C.workoutStats(session), records: [] },
      yearOf(session.date) !== yearOf(C.dateKey()),
      true,
    );
  }
  function repeatList(state, { query = "", lastWeek, limit = 24 }) {
    const today = C.dateKey();
    const day = otherDay(today, -7);
    const plans = new Map(state.plans.map((p) => [p.id, p.name]));
    const q = query.trim().toLowerCase();
    const sessions = state.sessions
      .filter(
        (w) =>
          w.endedAt !== null &&
          (lastWeek ? w.date === day : w.date <= today) &&
          matchesSession(w, q, plans),
      )
      .sort(C.newestFirst);
    const date = lastWeek
      ? dateShort(day) + " · " + weekday(day)
      : q
        ? "搜索结果"
        : "最近训练";
    const group = lastWeek && !q ? copyDay(day, sessions.length) : "";
    return (
      `<div class="fp-between repeat-caption"><span>${date} · ${sessions.length} 条</span>${group}</div>` +
      (sessions.length
        ? sessions.slice(0, limit).map(quickHistory).join("")
        : empty(
            q
              ? "没有匹配的训练，试试其他动作或部位。"
              : "这天没有训练记录，可以从日历选其他日期。",
          )) +
      (sessions.length > limit
        ? '<button type="button" data-action="moreHistory" class="fp-link fp-more">查看更多记录</button>'
        : "")
    );
  }
  function homeHistory(state, featuredId) {
    const today = C.dateKey();
    const weekAgo = otherDay(today, -7);
    const sameDay = state.sessions
      .filter((w) => w.date === weekAgo)
      .sort(C.newestFirst);
    const previous = sameDay.length
      ? sameDay
      : state.sessions
          .filter((w) => w.date < today && w.id !== featuredId)
          .sort(C.newestFirst);
    if (
      !previous.length ||
      (previous.length === 1 && previous[0].id === featuredId)
    )
      return "";
    return `<section class="fp home-history">
      <div class="between section"><h2>${sameDay.length ? "上周今天" : "最近训练"}</h2>
      ${
        sameDay.length > 1
          ? copyDay(weekAgo, sameDay.length)
          : `<button type="button" class="text-btn" data-action="historyCalendar">查看日历${icon("next")}</button>`
      }</div>
      ${previous.slice(0, 2).map(quickHistory).join("")}</section>`;
  }
  function showCalendar() {
    ui.view = "records";
    ui.month = monthOf(C.dateKey());
    ui.day = ui.search = "";
    ui.more = 24;
  }
  function list(ctx) {
    const query = ui.search.trim().toLowerCase();
    const records = latest(
      ctx.all.filter(({ session: w }) => {
        if (!query) return w.date.startsWith(ui.day || ui.month);
        return matchesSession(w, query, ctx.plans);
      }),
    );
    const label = query
      ? `全部 · ${records.length} 场`
      : ui.day
        ? dateShort(ui.day)
        : `${Number(ui.month.slice(5))} 月 · ${records.length} 场`;
    return `<div class="fp-between"><div class="fp-row"><h2>历史</h2><small>${label}</small></div>${query ? button("clear", "退出搜索", "", "fp-link") : ui.day ? `<div class="fp-row">${button("clear", "本月全部", "", "fp-link")}${records.length ? share(ui.day, "分享当日训练") : ""}</div>` : ""}</div>${ui.day && !query ? copyDay(ui.day, records.length) : ""}${
      records.length
        ? records
            .slice(0, ui.more)
            .map((r) => historyItem(r, !!query))
            .join("")
        : empty(
            query
              ? "没找到相关训练"
              : ui.day
                ? "当天没有训练记录"
                : ctx.all.length
                  ? "本月没有训练记录"
                  : "保存第一场训练，日历就会亮起。",
          )
    }${records.length > ui.more ? more("more", "查看更多记录") : ""}`;
  }
  function recordsPage(ctx) {
    const { month, day } = ui;
    const { start, length } = span(month),
      offset = (new Date(start).getUTCDay() + 6) % 7;
    const s = totals(ctx.all.filter((r) => r.session.date.startsWith(month)));
    const current = monthOf(ctx.today);
    const months = [
      ...new Set([
        current,
        month,
        ...ctx.all.map((r) => monthOf(r.session.date)),
      ]),
    ].sort().reverse();
    const monthName = (m) => `${yearOf(m)} 年 ${Number(m.slice(5))} 月`;
    const picker =
      months.length === 1
        ? `<h2>${monthName(month)}</h2>`
        : choose(
            "month",
            "选择训练月份",
            months.map((m) => [m, monthName(m)]),
            month,
          );
    const cells = Array.from({ length }, (_, i) => {
      const date = month + "-" + two(i + 1),
        d = s.byDay[date];
      const label =
        date +
        (d ? ` 已训练 ${d.count} 次` : "") +
        (d?.prCount ? "，有突破" : "");
      return button(
        "day",
        i + 1,
        `data-date="${date}" aria-label="${label}" aria-pressed="${date === day}" ${date === ctx.today ? 'aria-current="date"' : ""}`,
        `${d ? "trained" : ""} ${d?.prCount ? "recorded" : ""}`,
      );
    }).join("");
    return `<div data-fp-month ${ui.search.trim() ? "hidden" : ""}>
      <div class="fp-between fp-month-head"><div class="fp-row">${smallBtn("prev", "previous", "上个月")}${picker}${smallBtn("next", "next", "下个月")}</div>
      <div class="fp-row">${current !== month ? button("today", "本月", "", "fp-link") : ""}${s.days ? share(month, "分享本月训练", "月报") : ""}</div></div>
      <div class="fp-calendar">${[..."一二三四五六日"].map((d) => `<small>${d}</small>`).join("")}${"<span></span>".repeat(offset)}${cells}</div>
      ${day || !s.days ? "" : summaryBlock(s)}</div>
      <div class="fp-search">${icon("search")}<input type="search" enterkeyhint="search" aria-label="搜索全部训练" placeholder="搜索动作、部位、计划或日期" data-fp-input="search" value="${esc(ui.search)}"><button type="button" class="icon-btn" aria-label="清空搜索" data-action="clearSearch" ${ui.search ? "" : "hidden"}>${icon("close")}</button></div>
      <section data-fp-list aria-live="polite">${list(ctx)}</section>`;
  }
  const ranges = [
    ["7", "7 天"],
    ["30", "30 天"],
    ["90", "90 天"],
    ["year", "一年"],
    ["all", "全部"],
  ];
  function heatMap(period, s) {
    const start = dayNumber(period.from);
    const max = Math.max(1, ...Object.values(s.byDay).map((d) => d.sets));
    // Long histories use month cells, bounded by months with activity.
    const large = period.days > 366;
    if (period.days === 7) {
      return `<div class="fp-seven">${Array.from({ length: 7 }, (_, i) => {
        const date = dateAt(start + i),
          d = s.byDay[date];
        const label = `${date} · ${d?.sets || 0} 组`;
        const height = (100 * (d?.sets || 0)) / max;
        return button(
          "open-day",
          `<small>${d?.sets || "—"}</small><span><i style="height:${height}%"></i></span><b>${date.slice(-2)}</b>`,
          `data-date="${date}" aria-label="${label}" title="${label}"`,
        );
      }).join(
        "",
      )}</div><div class="fp-between fp-caption"><small>${period.from} — ${period.until}</small><small>完成组数</small></div>`;
    }
    let cells;
    if (large) {
      const years = new Map();
      for (const d of s.activeDates) {
        const year = yearOf(d);
        if (!years.has(year)) years.set(year, new Map());
        const yearCounts = years.get(year);
        const m = monthOf(d);
        yearCounts.set(m, (yearCounts.get(m) || 0) + 1);
      }
      cells = [...years]
        .reverse()
        .map(
          ([year, months]) =>
            `<div class="fp-annual-heat"><small>${year}</small><div>${Array.from(
              { length: 12 },
              (_, i) => {
                const m = year + "-" + two(i + 1);
                const n = months.get(m) || 0;
                const label = `${m} 训练 ${n} 天`;
                return button(
                  "open-month",
                  i + 1,
                  `data-date="${m}" aria-label="${label}" title="${label}"`,
                  n ? "fp-heat-" + Math.ceil(n / 8) : "",
                );
              },
            ).join("")}</div></div>`,
        )
        .join("");
      return `<div class="fp-month-heat">${cells}</div>${heatLegend("每月训练天数")}`;
    }
    const offset = (new Date(period.from).getUTCDay() + 6) % 7;
    const short = period.days === 30;
    const weekdays = [..."一二三四五六日"];
    cells =
      "<i></i>".repeat(offset) +
      Array.from({ length: period.days }, (_, i) => {
        const date = dateAt(start + i),
          d = s.byDay[date];
        return d
          ? button(
              "open-day",
              short ? `${num(d.sets)}<i>组</i>` : "",
              `data-date="${date}" aria-label="${date} ${d.sets} 组" title="${date} · ${d.sets} 组"`,
              "fp-heat-" + Math.max(1, Math.ceil((d.sets / max) * 4)),
            )
          : `<span title="${date}"></span>`;
      }).join("");
    return `<div class="fp-heat-wrap ${short ? "fp-month-grid" : period.days > 100 ? "fp-long" : ""}"><div class="fp-week-labels">${weekdays.map((s, i) => `<span>${!short && i % 2 ? "" : s}</span>`).join("")}</div><div class="fp-heat" style="--columns:${Math.ceil((period.days + offset) / 7)}">${cells}</div></div>
      ${heatLegend(period.from + " — " + period.until, short ? "" : "组数")}`;
  }
  function heatLegend(text, unit = "") {
    return `<div class="fp-between fp-caption"><small>${text}</small><span>${unit}少<i class="fp-heat-1"></i><i class="fp-heat-2"></i><i class="fp-heat-3"></i><i class="fp-heat-4"></i>多</span></div>`;
  }
  function plot(points, unit, legend, id) {
    if (!points.length) return empty("这段时间没有可比较的记录");
    const first = points[0],
      last = points.at(-1);
    const values = points.map((r) => r.value);
    const min = Math.min(...values),
      max = Math.max(...values),
      gap = dayNumber(last.date) - dayNumber(first.date);
    const left = 49,
      width = 270;
    const coords = points.map(({ date, value }, i) => {
      const pos = gap
        ? (dayNumber(date) - dayNumber(first.date)) / gap
        : points.length > 1
          ? i / (points.length - 1)
          : 0.5;
      return [
        left + pos * width,
        max === min ? 51 : 90 - (78 * (value - min)) / (max - min),
      ]
        .map((v) => v.toFixed(1))
        .join(",");
    });
    const change = Math.round((last.value - first.value) * 100) / 100;
    const delta =
      points.length === 1
        ? "仅 1 条记录"
        : (change > 0 ? "+" : "") +
          num(change) +
          " " +
          (unit === "%" ? "个百分点" : unit);
    const label = `${legend}，最近 ${num(last.value)} ${unit}，${points.length} 条数据`;
    const area = coords.length > 1
      ? `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".24"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
        <polygon points="${left},100 ${coords.join(" ")} ${left + width},100" fill="url(#${id})"/>`
      : "";
    return `<div class="fp-between fp-latest"><span>${num(last.value)} <small>${unit}</small></span><small>${points.length > 1 ? "区间变化 " : ""}${delta}</small></div>
      <svg class="fp-plot" viewBox="0 0 330 105" role="img" aria-label="${esc(label)}">
      ${area}
      ${(max === min ? [51] : [12, 51, 90]).map((y) => `<line x1="43" x2="324" y1="${y}" y2="${y}"/><text x="37" y="${y + 4}" text-anchor="end">${num(y === 90 ? min : y === 12 ? max : (max + min) / 2)}</text>`).join("")}
      <polyline points="${coords.join(" ")}"/>${coords.length < 40 ? coords.map((p) => `<circle cx="${p.split(",")[0]}" cy="${p.split(",")[1]}" r="3"/>`).join("") : ""}
      <circle cx="${coords.at(-1).split(",")[0]}" cy="${coords.at(-1).split(",")[1]}" r="4.5" class="is-last"/></svg>
      <div class="fp-between fp-caption"><small>${first.date}</small><small>${last.date !== first.date ? last.date : ""}</small></div>`;
  }
  function movements(rows, history) {
    const options = new Map();
    for (const { session: w } of latest(rows)) {
      for (const e of w.exercises) {
        if (!options.has(exerciseKey(e)))
          options.set(exerciseKey(e), [e.name, e.mode]);
      }
    }
    if (!options.size) return empty("暂无动作记录");
    if (!options.has(ui.exercise)) {
      ui.exercise = options.keys().next().value;
      ui.load = "";
    }
    const [name, mode] = options.get(ui.exercise);
    let { points, loads } = exerciseTrend(rows, ui.exercise, ui.load);
    if (ui.load && !loads.includes(Number(ui.load))) {
      ui.load = "";
      points = exerciseTrend(rows, ui.exercise, "").points;
    }
    const unit =
      mode === "time" ? "秒" : mode === "reps" || ui.load ? "次" : "kg";
    const selection = choose(
      "exercise",
      "选择动作",
      [...options].map(([key, [name]]) => [key, name]),
      ui.exercise,
    );
    const load =
      mode === "weight"
        ? choose(
            "load",
            "选择比较方式",
            [
              ["", "单组最高重量"],
              ...loads.map((kg) => [String(kg), `${num(kg)} kg 最多次数`]),
            ],
            ui.load,
          )
        : "";
    const best = exerciseTrend(history, ui.exercise, ui.load).points.reduce(
      (top, p) => (!top || p.value > top.value ? p : top),
      null,
    );
    const personal = best
      ? detail(
          { session: best },
          `<small>历史最佳</small><span>${num(best.value)} ${unit} · ${best.date}</span>${icon("next")}`,
          "fp-record",
        )
      : "";
    const rule =
      mode === "weight"
        ? "单边重量按两侧合计"
        : mode === "time"
          ? "每场单组最长时间"
          : "每场单组最多次数";
    return `<div class="fp-options">${selection}${load}</div>${plot(points, unit, name, "fp-performance")}${personal}<p class="fp-note">${rule} · 不含热身组</p>`;
  }
  function trendsPage(ctx) {
    const period = range(ctx.all, ui.days, ctx.today);
    const { rows } = period,
      s = totals(rows);
    const parts = new Map();
    for (const { session: w } of rows) {
      for (const e of w.exercises) {
        const count = e.sets.filter((set) => valid(e, set)).length;
        if (count) parts.set(e.category, (parts.get(e.category) || 0) + count);
      }
    }
    const bars = [...parts]
      .sort((a, b) => b[1] - a[1])
      .map(
        ([part, count]) =>
          `<div class="fp-bar"><span>${esc(part)}</span><i><i style="width:${(100 * count) / s.sets}%"></i></i><small>${num(count)} 组</small></div>`,
      )
      .join("");
    const prs = latest(rows).flatMap((r) => r.records.map((pr) => ({ r, pr })));
    const trend = C.bodyTrend(ctx.state, ui.metric, "all", ctx.today);
    const body = trend.entries.filter(
      (r) =>
        r.date <= period.until && (ui.days === "all" || r.date >= period.from),
    );
    const metric = C.bodyMetrics[ui.metric];
    const freq = s.days / Math.max(1, period.days / 7);
    return `${segment("range", ranges, ui.days, "统计时段")}
    ${s.count ? `<section class="fp-section fp-rhythm"><div class="fp-between"><h2>训练节奏</h2><small>${s.days} 天 · ${s.count} 场</small></div>
      ${heatMap(period, s)}
      <div class="fp-pairs">${pair("完成组数", num(s.sets) + " 组")}${pair("周均训练", num(freq) + " 天")}${pair("总时长", time(s.duration))}${pair("训练容量", num(s.volume) + " kg")}${pair("累计次数", num(s.reps) + " 次")}${pair("计时动作", num(s.seconds) + " 秒")}</div>
    </section>
    <section class="fp-section"><h2>动作进展</h2>${movements(rows, ctx.all)}</section>
    <section class="fp-section"><h2>部位分布</h2>${bars || empty("暂无完成组")}</section>
    <section class="fp-section"><div class="fp-between"><h2>个人突破</h2>${tag(s.prCount + " 项")}</div>
    ${
      prs
        .slice(0, ui.prLimit)
        .map(({ r, pr }) =>
          detail(
            r,
            `<small>${r.session.date}</small><span>${esc(pr.text)}</span>${icon("next")}`,
            "fp-record",
          ),
        )
        .join("") || empty("首次训练作为起点，暂无新纪录")
    }
    ${prs.length > ui.prLimit ? more("pr-more", "查看更多突破") : ""}</section>` : empty("这段时间没有训练记录")}
    <section class="fp-section"><div class="fp-between"><h2>身体变化</h2>${button("body", "身体记录" + icon("next"), "", "fp-link")}</div>
    ${segment(
      "metric",
      Object.entries(C.bodyMetrics).map(([id, m]) => [id, m.label]),
      ui.metric,
      "身体指标",
    )}
    ${plot(body, metric.unit, metric.label, "fp-body")}</section>`;
  }

  const unitCircle = Math.PI * 2;
  const angleOf = (period, date) => {
    const { start, length } = span(period);
    return ((dayNumber(date) - dayNumber(start)) / length) * 360;
  };
  // Each mark has one date. Rotation affects its position only. Duration never changes its angular width.
  function clockFace(period, totals, selected) {
    const { start, length } = span(period);
    const zoom = period.length === 7;
    const projection = (n, r) =>
      [
        180 + r * Math.sin((n / length) * unitCircle),
        180 - r * Math.cos((n / length) * unitCircle),
      ].map((v) => v.toFixed(2));
    let ticks = "",
      labels = "";
    for (let n = 0; n < length; n++) {
      const date = otherDay(start, n),
        d = totals.byDay[date],
        first = date.endsWith("-01");
      const height = d
        ? 13 + Math.sqrt(Math.min(1, d.duration / 7200)) * 29
        : first
          ? 17
          : n % 7 === 0
            ? 11
            : 6;
      const [x1, y1] = projection(n, 130),
        [x2, y2] = projection(n, 130 + height);
      const hue = 153 - (67 * (Number(date.slice(5, 7)) - 1)) / 11;
      const color = d?.prCount
        ? "var(--fp-gold)"
        : d
          ? `hsl(${hue} 53% var(--fp-luma))`
          : first
            ? "var(--muted)"
            : "var(--fp-track)";
      ticks += `<line data-tick="${date}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${zoom ? (d ? 5 : 2) : d ? 1.8 : 1.1}"/>`;
      if (d?.prCount) {
        const [x, y] = projection(n, 130 + height + 4);
        ticks += `<circle cx="${x}" cy="${y}" r="${zoom ? 3 : 1.7}" fill="var(--fp-gold)"/>`;
      }
      if (first || (zoom && (n + 1) % 5 === 0 && length - n > 2)) {
        const [x, y] = projection(n, 113);
        const [dx, dy] = projection(n, 124);
        labels += `<circle cx="${dx}" cy="${dy}" r="1.6" fill="var(--muted)"/><text x="${x}" y="${y}" dy="4" text-anchor="middle">${zoom ? n + 1 : date.slice(5, 7)}</text>`;
      }
    }
    return `<svg viewBox="0 0 360 360" class="fp-face" aria-hidden="true">
      <g class="fp-rotate"><circle cx="180" cy="180" r="128" stroke="var(--fp-track)" fill="none" stroke-width=".65"/>
      <circle cx="180" cy="180" r="97" stroke="var(--fp-track)" fill="none" stroke-dasharray="1 4"/>
      <g stroke-linecap="round">${ticks}</g>${labels}
      <g class="fp-needle" transform="rotate(${angleOf(period, selected)} 180 180)">
        <path d="M176 3h8l-4 6zM176 58h8l-4-6z" fill="var(--text)"/>
        <path d="M180 13v37" stroke="var(--text)" opacity=".85"/>
      </g></g></svg>`;
  }
  function moonShape(date) {
    const { phase, label } = moon(date);
    const x = Math.cos(phase * unitCircle);
    const side = phase < 0.5 ? 1 : 0;
    const sweep = x > 0 ? side : 1 - side;
    return `<span class="fp-moon" title="近似月相 · ${label}"><svg viewBox="-12 -12 24 24" aria-hidden="true">
      <circle r="10" fill="var(--fp-track)" stroke="var(--fp-gold)" stroke-width=".5"/>
      <path d="M0 -10 A10 10 0 0 ${side} 0 10 A${Math.abs(10 * x).toFixed(2)} 10 0 0 ${sweep} 0 -10" fill="var(--fp-gold)"/></svg>${label}</span>`;
  }
  function dayPreview(ctx) {
    const visited = ctx.all.filter((r) => r.session.date === ui.focus);
    return `<div class="fp-between fp-date-picker">
      ${smallBtn("day-prev", "previous", "前一天")}
      <label>${ui.focus.replaceAll("-", ".")}<input type="date" min="${ui.year}-01-01" max="${ui.year}-12-31" aria-label="查看年鉴日期" data-fp-select="date" value="${ui.focus}"></label>
      ${smallBtn("day-next", "next", "后一天")}
      ${visited.length ? share(ui.focus, "分享当日训练") : ""}
      </div>${visited.length ? visited.map((r) => historyItem(r)).join("") : empty("当天没有训练记录")}`;
  }
  function narrative(rows, s) {
    const first = rows[0];
    const prs = rows.filter((r) => r.records.length);
    const comeback = rows
      .filter((r) => r.breakDays >= 14)
      .sort((a, b) => b.breakDays - a.breakDays)[0];
    const longest = rows.reduce((a, b) =>
      a.stats.duration >= b.stats.duration ? a : b,
    );
    const record = latest(prs).find((r) => r.weightRecord) || prs.at(-1);
    const chapters = [
      [
        "第一场",
        first,
        `${dateShort(first.session.date)} · ${first.session.title}`,
      ],
      [
        "最长一场",
        longest,
        `${dateShort(longest.session.date)} · ${time(longest.stats.duration)}`,
      ],
    ];
    if (s.topExercise)
      chapters.push([
        "最常练",
        rows.find((r) =>
          r.session.exercises.some((e) => e.name === s.topExercise),
        ),
        s.topExercise,
      ]);
    if (record)
      chapters.push([
        "新纪录",
        record,
        `${dateShort(record.session.date)} · ${record.achievement}`,
      ]);
    if (comeback)
      chapters.push([
        "再出发",
        comeback,
        `${dateShort(comeback.session.date)} · 间隔 ${comeback.breakDays} 天`,
      ]);
    const notes = latest(
      rows.filter(
        (r) => r.session.photo || r.session.notes || r.session.feeling,
      ),
    );
    const [value, unit, metric] = dataMetric(s);
    return `<section class="fp-story"><h2>${ui.year} 年回顾</h2>
      <div class="fp-pairs">${pair("完成组数", num(s.sets) + " 组")}${pair(metric, value + " " + unit)}${pair("个人突破", num(s.prCount) + " 项")}</div>
      ${chapters.map(([title, r, body]) => detail(r, `<b>${title}</b><span>${esc(body)}</span>${icon("next")}`, "fp-chapter")).join("")}
      ${share(ui.year, "分享年度训练", "制作年度海报")}</section>
      ${
        notes.length
          ? `<section class="fp-section"><h2>训练手记</h2>${notes
              .slice(0, ui.memoLimit)
              .map((r) =>
                detail(
                  r,
                  `${photo(r.session)}<span><small>${r.session.date} · ${esc(r.session.title)}</small><span>${esc(r.session.notes || r.session.feeling || "训练留影")}</span></span>${icon("next")}`,
                  "fp-memo",
                ),
              )
              .join(
                "",
              )}${notes.length > ui.memoLimit ? more("memo-more", "更多手记") : ""}</section>`
          : ""
      }`;
  }
  function monthChapters(rows, s) {
    const counts = Array.from(
      { length: 12 },
      (_, i) =>
        s.activeDates.filter((d) => Number(d.slice(5, 7)) === i + 1).length,
    );
    const month = ui.chapter;
    const list = rows.filter((r) => r.session.date.startsWith(month));
    const stat = totals(list);
    const marks = list.filter((r) => r.milestone);
    return `<section class="fp-section"><h2>月度回顾</h2>
    <div class="fp-months">${counts
      .map((count, i) => {
        const m = ui.year + "-" + two(i + 1);
        return button(
          "chapter",
          `<b>${i + 1} 月</b><small>${count ? count + " 天" : "—"}</small>`,
          `data-date="${m}" aria-pressed="${month === m}"`,
        );
      })
      .join("")}</div>
    <div class="fp-between"><h3>${Number(month.slice(5))} 月 · ${stat.count} 次训练</h3>${stat.days ? share(month, "分享月度训练", "月度海报") : ""}</div>
    ${marks.map((r) => detail(r, `<small>${dateShort(r.session.date)}</small><span>${esc(r.milestone)}${r.records[0] ? " · " + esc(r.records[0].text) : ""}</span>${icon("next")}`, "fp-record")).join("")}
    ${list.length ? button("open-month", "查看当月全部记录 " + icon("next"), `data-date="${month}"`, "fp-link") : ""}</section>`;
  }
  function yearPage(ctx) {
    const years = [
      ...new Set([
        yearOf(ctx.today),
        ...ctx.all.map((r) => yearOf(r.session.date)),
      ]),
    ]
      .sort()
      .reverse();
    if (!years.includes(ui.year)) ui.year = years[0];
    const rows = ctx.all.filter((r) => r.session.date.startsWith(ui.year));
    const year = totals(rows);
    if (!ui.focus.startsWith(ui.year))
      ui.focus =
        year.activeDates.at(-1) ||
        (ui.year === yearOf(ctx.today) ? ctx.today : ui.year + "-01-01");
    if (!ui.chapter.startsWith(ui.year)) ui.chapter = monthOf(ui.focus);
    const period = ui.zoom ? monthOf(ui.focus) : ui.year;
    const { start, length } = span(period);
    const current = ui.zoom
      ? totals(rows.filter((r) => r.session.date.startsWith(period)))
      : year;
    return `<div class="fp-between fp-year-head"><div><h2>时间之环</h2>${choose(
      "year",
      "选择年鉴",
      years.map((y) => [y, y + " 年"]),
      ui.year,
    )}</div><div class="fp-row">
      ${button("zoom", icon("zoom") + (ui.zoom ? "全年" : "按月"), `aria-pressed="${ui.zoom}" aria-label="${ui.zoom ? "缩小到全年" : "放大到当月"}"`, "fp-link")}${year.days ? share(ui.year, "分享年度海报") : ""}</div></div>
      <section class="fp-orbit">
      <div class="fp-dial" role="slider" aria-label="时间之环，左右方向键切换日期" aria-valuemax="${length}" aria-valuemin="1" aria-valuenow="${dayNumber(ui.focus) - dayNumber(start) + 1}" aria-valuetext="${ui.focus}" tabindex="0" data-period="${period}">
      ${clockFace(period, year, ui.focus)}<div class="fp-center"><span data-fp-moon>${moonShape(ui.focus)}</span><strong>${current.days}</strong><span>${ui.zoom ? Number(period.slice(5)) + " 月" : "全年"}训练天数</span><small>${current.count} 次 · ${time(current.duration)}</small></div></div>
      <div class="fp-legend"><span>训练时长</span><span>个人突破</span><span>轻点或滑动选日</span></div></section>
      <div data-fp-preview aria-live="polite">${dayPreview(ctx)}</div>
      ${rows.length ? narrative(rows, year) + monthChapters(rows, year) : ""}`;
  }

  const views = { records: recordsPage, trends: trendsPage, year: yearPage };
  function back() {
    if (ui.view === "year" && ui.zoom) ui.zoom = false;
    else if (ui.view !== "records") ui.view = "records";
    else if (ui.search) ui.search = "";
    else if (ui.day) ui.day = "";
    else return false;
    return true;
  }
  function content(ctx) {
    return `<header class="topbar"><div><div class="eyebrow">累计训练 ${num(ctx.all.length)} 场</div><h1>足迹</h1></div>
    <button type="button" class="icon-btn" aria-label="训练统计" data-action="stats">${icon("stats")}</button></header>
    ${segment(
      "view",
      [
        ["records", "记录"],
        ["trends", "趋势"],
        ["year", "年鉴"],
      ],
      ui.view,
      "足迹视图",
    )}
    <div class="fp-view" data-fp-view="${ui.view}">${views[ui.view](ctx)}</div>`;
  }
  let pending, lastDate;
  function render(state, actions = {}) {
    const today = C.dateKey();
    const all = entries(state);
    pending = {
      today,
      state,
      actions,
      all,
      plans: new Map(state.plans.map((p) => [p.id, p.name])),
    };
    if (
      !ui.month ||
      (lastDate && ui.month === monthOf(lastDate) && !ui.day && !ui.search)
    )
      ui.month = monthOf(today);
    lastDate = today;
    if (!ui.year) ui.year = yearOf(all.at(-1)?.session.date || today);
    return `<div class="fp">${content(pending)}</div>`;
  }
  function mount(page) {
    const root = page.querySelector(".fp"),
      ctx = pending;
    pending = null;
    if (!root || !ctx) return;
    const q = (selector) => root.querySelector(selector);
    const long = q(".fp-long");
    if (long) long.scrollLeft = long.scrollWidth;
    function draw(reset = false) {
      const active = document.activeElement;
      const key = active?.dataset.fpSelect;
      const kind = active?.dataset.fp;
      const keyboard = active?.matches(":focus-visible");
      root.innerHTML = content(ctx);
      const long = q(".fp-long");
      if (long) long.scrollLeft = long.scrollWidth;
      if (keyboard) {
        const equivalent = key
          ? q(`[data-fp-select="${key}"]`)
          : kind
            ? [...root.querySelectorAll(`[data-fp="${kind}"]`)].find(
                (el) =>
                  el.dataset.value === active.dataset.value &&
                  el.dataset.date === active.dataset.date,
              )
            : q(".fp-dial");
        equivalent?.focus({ preventScroll: true });
      }
      if (reset) window.scrollTo(0, 0);
    }
    function historyDate(date) {
      ui.view = "records";
      ui.search = "";
      ui.month = monthOf(date);
      ui.day = date.length === 10 ? date : "";
      ui.more = 24;
    }
    let rotation = 0;
    function rotate(value) {
      rotation = value;
      const marks = q(".fp-rotate");
      marks.setAttribute("transform", `rotate(${rotation} 180 180)`);
      for (const label of marks.querySelectorAll("text")) {
        label.setAttribute(
          "transform",
          `rotate(${-rotation} ${label.getAttribute("x")} ${label.getAttribute("y")})`,
        );
      }
    }
    function chooseDay(date, updateDetails = true) {
      if (!C.validDate(date) || yearOf(date) !== ui.year) return;
      const dial = q(".fp-dial");
      const period = dial.dataset.period;
      ui.focus = date;
      if (!date.startsWith(period)) {
        draw();
        return;
      }
      dial.setAttribute(
        "aria-valuenow",
        String(dayNumber(date) - dayNumber(span(period).start) + 1),
      );
      dial.setAttribute("aria-valuetext", date);
      q(".fp-needle").setAttribute(
        "transform",
        `rotate(${angleOf(period, date)} 180 180)`,
      );
      q("[data-fp-moon]").innerHTML = moonShape(date);
      if (updateDetails) q("[data-fp-preview]").innerHTML = dayPreview(ctx);
      else
        q(".fp-date-picker label").firstChild.textContent = date.replaceAll(
          "-",
          ".",
        );
    }
    function increment(delta) {
      const date = otherDay(ui.focus, delta);
      chooseDay(
        yearOf(date) === ui.year
          ? date
          : ui.year + (delta > 0 ? "-01-01" : "-12-31"),
      );
    }
    function click(event) {
      const el = event.target.closest("[data-fp]");
      if (!el) return;
      let reset = false;
      const { fp, value, date, period } = el.dataset;
      switch (fp) {
        case "view":
          ui.view = value;
          reset = true;
          break;
        case "share":
          return ctx.actions.share?.(period);
        case "prev":
        case "next": {
          if (
            (fp === "prev" && ui.month === "0001-01") ||
            (fp === "next" && ui.month === "9999-12")
          )
            return;
          historyDate(shiftMonth(ui.month, fp === "prev" ? -1 : 1));
          break;
        }
        case "clear":
          historyDate(ui.month);
          break;
        case "today":
          historyDate(monthOf(ctx.today));
          break;
        case "day":
          ui.day = ui.day === date ? "" : date;
          ui.more = 24;
          break;
        case "more":
          ui.more += 24;
          break;
        case "pr-more":
          ui.prLimit += 12;
          break;
        case "memo-more":
          ui.memoLimit += 6;
          break;
        case "body":
          return ctx.actions.body?.();
        case "range":
          ui.days = value;
          ui.prLimit = 5;
          break;
        case "metric":
          ui.metric = value;
          break;
        case "zoom":
          ui.zoom = !ui.zoom;
          break;
        case "day-next":
          return increment(1);
        case "day-prev":
          return increment(-1);
        case "chapter":
          ui.chapter = date;
          break;
        case "open-month":
        case "open-day":
          historyDate(date);
          reset = true;
          break;
        default:
          return;
      }
      draw(reset);
      if ((fp === "day" || fp === "open-day") && ui.day) {
        const entry =
          q("[data-fp-list] .fp-entry") || q("[data-fp-list] .fp-empty");
        const bottom =
          (
            document.querySelector(".rest-bar") ||
            document.querySelector(".bottom-nav")
          )?.getBoundingClientRect().top || innerHeight;
        if (entry) {
          const delta = entry.getBoundingClientRect().bottom - bottom + 12;
          if (delta > 0) window.scrollBy(0, delta);
        }
      }
    }
    function change({ target }) {
      const value = target.value;
      switch (target.dataset.fpSelect) {
        case "month":
          historyDate(value);
          break;
        case "exercise":
          ui.exercise = value;
          ui.load = "";
          break;
        case "load":
          ui.load = value;
          break;
        case "year":
          ui.year = value;
          ui.zoom = false;
          ui.memoLimit = 3;
          break;
        case "date":
          if (!C.validDate(value) || !value.startsWith(ui.year)) {
            target.value = ui.focus;
            return;
          }
          return chooseDay(value);
        default:
          return;
      }
      draw();
    }
    function input({ target }) {
      if (target.dataset.fpInput !== "search") return;
      ui.search = target.value;
      target.nextElementSibling.hidden = !ui.search;
      ui.more = 24;
      q("[data-fp-month]").hidden = !!ui.search.trim();
      q("[data-fp-list]").innerHTML = list(ctx);
    }
    function keydown(event) {
      if (!event.target.matches(".fp-dial")) return;
      const { key } = event,
        period = event.target.dataset.period;
      const { start, length } = span(period);
      if (
        [
          "ArrowLeft",
          "ArrowRight",
          "ArrowUp",
          "ArrowDown",
          "Home",
          "End",
        ].includes(key)
      ) {
        event.preventDefault();
        if (key === "Home" || key === "End")
          chooseDay(key === "Home" ? start : otherDay(start, length - 1));
        else increment(["ArrowRight", "ArrowUp"].includes(key) ? 1 : -1);
      }
    }
    let drag;
    function pointerDown(e) {
      const dial = e.target.closest(".fp-dial");
      if (!dial || !e.isPrimary || e.button !== 0) return;
      const rect = dial.getBoundingClientRect();
      const x = rect.left + rect.width / 2,
        y = rect.top + rect.height / 2;
      if (Math.hypot(e.clientX - x, e.clientY - y) < rect.width * 0.23) return;
      const angle = (ev) =>
        (Math.atan2(ev.clientX - x, y - ev.clientY) * 180) / Math.PI;
      if (!q(".fp-rotate").hasAttribute("transform")) rotation = 0;
      drag = {
        id: e.pointerId,
        angle,
        initial: angle(e),
        rotation,
        x: e.clientX,
        y: e.clientY,
        moved: false,
        ...span(dial.dataset.period),
      };
      dial.setPointerCapture(e.pointerId);
    }
    function chooseAngle(angle, finish) {
      const { length, start } = drag;
      const n = Math.round(((angle - rotation) / 360) * length);
      chooseDay(otherDay(start, ((n % length) + length) % length), finish);
    }
    function pointerMove(e) {
      if (!drag || drag.id !== e.pointerId) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5)
        return;
      drag.moved = true;
      rotate(drag.rotation + drag.angle(e) - drag.initial);
      chooseAngle(0, false);
    }
    function pointerUp(e) {
      if (!drag || drag.id !== e.pointerId) return;
      if (e.type === "pointercancel") chooseDay(ui.focus);
      else chooseAngle(drag.moved ? 0 : drag.angle(e), true);
      drag = null;
    }
    const handlers = {
      click,
      input,
      change,
      keydown,
      pointerdown: pointerDown,
      pointermove: pointerMove,
      pointerup: pointerUp,
      pointercancel: pointerUp,
    };
    for (const [type, handler] of Object.entries(handlers))
      root.addEventListener(type, handler);
    return () => {
      for (const [type, handler] of Object.entries(handlers))
        root.removeEventListener(type, handler);
    };
  }
  return {
    render,
    repeatList,
    homeHistory,
    showCalendar,
    copyDay,
    mount,
    back,
    summary,
    highlights,
    entries,
    moon,
    range,
    exerciseTrend,
  };
});
