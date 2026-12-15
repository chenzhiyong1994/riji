// Rank only facts that can be shown under the current privacy settings.
// No recommendation, custom label or selected focus is saved to the workout.
(function (root, factory) {
  if (typeof module === "object")
    module.exports = factory(require("./footprint.js"));
  else root.RijiPosterFocus = factory(root.RijiFootprint);
})(this, function (F) {
  "use strict";
  const dayMs = 86400000;
  const formatter = new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 2,
  });
  const num = (n) => formatter.format(n);
  const defaults = {
    duration: true,
    work: true,
    sets: true,
    pr: true,
    names: false,
  };

  function elapsed(seconds) {
    if (seconds < 60) return [num(seconds), "秒"];
    if (seconds < 10800) return [num(Math.floor(seconds / 60)), "分钟"];
    return [num(Math.round(seconds / 360) / 10), "小时"];
  }

  // A streak uses calendar weeks starting on Monday. A session across the
  // period boundary never helps complete a week in the selected period.
  function weekly(dates) {
    const weeks = new Map();
    for (const date of dates) {
      const day = Date.parse(date) / dayMs;
      const week = Math.floor((day + 3) / 7);
      weeks.set(week, (weeks.get(week) || 0) + 1);
    }
    let best = 0;
    for (const week of weeks.keys()) {
      const minimum = Math.min(
        ...[0, 1, 2, 3].map((offset) => weeks.get(week - offset) || 0),
      );
      best = Math.max(best, minimum);
    }
    if (!best) return "";
    return `连续四周，每周至少练 ${best} 天`;
  }

  function context(state, period, s) {
    const day = period.length === 10,
      year = period.length === 4;
    const first = s.activeDates[0];
    const previous = new Set();
    let prior = "",
      ordinal = 0,
      prefix = "";
    if (!day) {
      const start = new Date(period + (year ? "-01-01" : "-01") + "T00:00:00Z");
      start.setUTCMonth(start.getUTCMonth() - (year ? 12 : 1));
      prefix = start.toISOString().slice(0, period.length);
    }
    for (const session of state.sessions) {
      if (session.endedAt === null || session.date >= first) continue;
      ordinal++;
      if (session.date > prior) prior = session.date;
      if (prefix && session.date.startsWith(prefix)) previous.add(session.date);
    }
    const last = ordinal + s.count;
    const hundreds = Math.floor(last / 100) * 100;
    const threshold =
      hundreds > ordinal ? hundreds : Math.floor(last / 10) * 10;
    const gap = prior ? (Date.parse(first) - Date.parse(prior)) / dayMs - 1 : 0;
    return {
      first: ordinal === 0,
      milestone: threshold > ordinal ? threshold : 0,
      back: gap >= 14 ? `间隔 ${gap} 天，再次出发` : "",
      months: year ? new Set(s.activeDates.map((d) => d.slice(0, 7))).size : 0,
      weeks: day ? "" : weekly(s.activeDates),
      gain:
        previous.size && s.days > previous.size
          ? `比${year ? "去年" : " " + Number(prefix.slice(5)) + " 月"}多练了 ${s.days - previous.size} 天`
          : "",
    };
  }

  // If the same movement broke its record twice in one day, the second
  // comparison is the current best. Keep a separate best for each fixed load.
  function personalBests(records) {
    const bests = new Map();
    for (const r of records) {
      bests.set(JSON.stringify([r.key, r.kind, r.load]), r);
    }
    const rank = { weight: 0, atLoad: 1, reps: 2, time: 2 };
    return [...bests.values()].sort((a, b) => rank[a.kind] - rank[b.kind]);
  }
  function recordFocus(r, i, names) {
    const unit = r.kind === "weight" ? "kg" : r.kind === "time" ? "秒" : "次";
    const load = r.kind === "atLoad" ? `${num(r.load)} kg ` : "";
    const subject =
      names && r.name
        ? r.name
        : unit === "kg"
          ? "重量"
          : unit === "秒"
            ? "单组计时"
            : "单组次数";
    const title = load
      ? (names && r.name ? r.name + " " : "") + load + "次数新纪录"
      : subject + "新纪录";
    const caption = `原纪录 ${num(r.previous)} ${unit}`;
    const delta = num(r.value - r.previous);
    const extra = delta === "0" ? "" : `+${delta} ${unit}`;
    return {
      id: "pr-" + i,
      title,
      value: num(r.value),
      unit,
      caption,
      extra,
      choice: `${title} · ${num(r.value)} ${unit}`,
    };
  }
  function metrics(s, o) {
    const list = [];
    const add = (id, title, value, unit, label = title) =>
      list.push({
        id,
        title,
        value,
        unit,
        choice: `${title} · ${value} ${unit}`,
        label: `${label} ${value} ${unit}`,
      });
    if (o.duration && s.duration)
      add("duration", "训练时长", ...elapsed(s.duration), "累计");
    if (o.work && s.volume)
      add("volume", "训练容量", num(s.volume), "kg", "容量");
    if (o.work && s.seconds)
      add("seconds", "计时动作", num(s.seconds), "秒", "计时");
    if (o.work && s.reps && !s.volume)
      add("reps", "动作次数", num(s.reps), "次", "完成");
    if (o.sets && s.sets) add("sets", "完成组数", num(s.sets), "组", "完成");
    if (o.pr && s.prCount) add("pr", "个人突破", num(s.prCount), "项", "突破");
    return list;
  }
  function daily(s, info, records, o, stats) {
    const result = [];
    if (o.pr && o.work) {
      // Hiding exercise names can make two different lifts look identical.
      const shown = new Set();
      records.forEach((r, i) => {
        const item = recordFocus(r, i, o.names);
        const key = item.choice + item.caption;
        if (!shown.has(key)) result.push(item);
        shown.add(key);
      });
    }
    const primary = stats[0] || {
      title: "训练次数",
      value: num(s.count),
      unit: "次",
    };
    const add = (id, title, value, unit, caption, extra = "") =>
      result.push({
        id,
        title,
        value,
        unit,
        caption,
        extra,
        choice: `${title} · ${value} ${unit}`,
      });
    if (info.milestone)
      add(
        "milestone",
        "训练里程碑",
        num(info.milestone),
        "次",
        stats[0]?.label || "今天，达成新的里程碑",
      );
    const headline = (event) =>
      primary.id === "duration" ? event : `${event} · ${primary.title}`;
    if (info.back)
      add(
        "return",
        headline("回归训练"),
        primary.value,
        primary.unit,
        info.back,
      );
    if (info.first)
      add(
        "first",
        headline("首次训练"),
        primary.value,
        primary.unit,
        "这是我训练的第一天",
      );
    for (const stat of stats) {
      const { id, title, value, unit, choice } = stat;
      const next = stats.find((x) => x.id !== id);
      result.push({
        id,
        title,
        value,
        unit,
        choice,
        caption: next?.label || "今天，完成训练",
        extra: "",
      });
    }
    if (!stats.length || s.count > 1)
      add("sessions", "当日训练", num(s.count), "次", "今天，完成训练");
    return result;
  }

  function overview(period, s, info, stats) {
    const year = period.length === 4;
    const title = year ? "全年训练" : `${Number(period.slice(5))} 月训练`;
    const value = num(s.days),
      result = [];
    const add = (id, caption, choice = caption) => {
      if (!caption) return;
      const other = stats.filter((x) => x.id !== id);
      const extra = other
        .slice(0, year ? 2 : 1)
        .map((x) => (x.id === "pr" ? `${x.value} 次刷新个人纪录` : x.label))
        .join("  /  ");
      result.push({
        id,
        title,
        value,
        unit: "天",
        caption,
        extra,
        choice,
      });
    };
    if (year) {
      const rank = { duration: 0, pr: 1 };
      stats.sort((a, b) => (rank[a.id] ?? 2) - (rank[b.id] ?? 2));
    }
    if (info.months === 12)
      add("all-months", "这一年，每个月都在练", "12 个月都有训练");
    add(year ? "year-gain" : "month-gain", info.gain);
    if (!year) add("weeks", info.weeks);
    if (info.milestone)
      add("milestone", `达成第 ${num(info.milestone)} 次训练`);
    if (year && info.months > 1 && info.months < 12)
      add("months", `这一年，有 ${info.months} 个月在练`);
    add("return", info.back);
    if (s.days === 1)
      add(
        "start",
        year ? "这一年，第一次出发" : "这个月，第一次出发",
        "第 1 个训练日",
      );
    if (stats.some((x) => x.id === "pr"))
      add("pr", `${num(s.prCount)} 次刷新个人纪录`);
    if (year) add("weeks", info.weeks);
    for (const x of stats) if (x.id !== "pr") add(x.id, x.label);
    if (result.length === 0 && s.count === s.days) {
      const first = s.activeDates[0];
      const date = `${Number(first.slice(5, 7))} 月 ${Number(first.slice(8))} 日`;
      add("start", `${year ? "今年" : "本月"}第一练在 ${date}`);
    }
    if (s.count > s.days) add("sessions", `共完成 ${num(s.count)} 次训练`);
    return result;
  }
  function prepare(state, period, summary = F.summary(state, period)) {
    if (!summary.days) return () => [];
    const info = context(state, period, summary);
    const records = personalBests(summary.dayRecords || []);
    return (opts = {}) => {
      const o = { ...defaults, ...opts },
        stats = metrics(summary, o);
      return period.length === 10
        ? daily(summary, info, records, o, stats)
        : overview(period, summary, info, stats);
    };
  }
  return { prepare, metrics };
});
