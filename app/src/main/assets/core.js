(function (root, factory) {
  const api = factory();
  if (typeof module === "object") module.exports = api;
  else root.TrainCore = api;
})(this, function () {
  "use strict";
  const clone = (x) => JSON.parse(JSON.stringify(x));
  // Completed sessions are immutable between saves. Only copy editable state.
  function draft(state) {
    const { sessions, ...editable } = state;
    return { ...clone(editable), sessions };
  }
  function workoutDraft(state) {
    return { ...state, active: clone(state.active), timer: clone(state.timer) };
  }
  const byteCount = (s) => new TextEncoder().encode(s).byteLength;
  const maxBytes = 16 * 1024 * 1024;
  const cache = new WeakMap();
  function serialize(state) {
    const { sessions, ...rest } = state;
    let history = cache.get(sessions);
    if (!history) {
      const json = JSON.stringify(sessions);
      history = { json, bytes: byteCount(json) };
      cache.set(sessions, history);
    }
    const edit = JSON.stringify(rest).slice(0, -1) + ',"sessions":';
    if (byteCount(edit) + history.bytes + 1 > maxBytes - 256)
      throw Error(
        "本机记录已接近 16 MiB，未保存。请先导出备份或移除部分纪念照片。",
      );
    return edit + history.json + "}";
  }
  const newestFirst = (a, b) =>
    b.date.localeCompare(a.date) || b.startedAt - a.startedAt;
  function previousByExercise(sessions, date) {
    const map = new Map();
    for (const w of sessions.filter((w) => w.date <= date).sort(newestFirst)) {
      for (const e of w.exercises) {
        const key = e.exerciseId + "/" + e.mode;
        if (map.has(key)) continue;
        const sets = e.sets.filter((t) => t.done && validSet(e, t));
        if (sets.length)
          map.set(key, sets.length === e.sets.length ? e : { ...e, sets });
      }
    }
    return map;
  }
  const validSet = (e, t) => (e.mode === "time" ? t.seconds > 0 : t.reps > 0);
  // Sets and plan targets always store total kg, including in v1 backups.
  // Convert only at the UI boundary, never when copying or aggregating sets.
  const displayWeight = (item, kg) => (item.perSide ? kg / 2 : kg);
  const totalWeight = (item, kg) => (item.perSide ? kg * 2 : kg);
  function weightMode(item, bad) {
    if (item.perSide === undefined) return {};
    if (
      typeof item.perSide !== "boolean" ||
      (item.mode && item.mode !== "weight")
    )
      bad();
    return { perSide: item.perSide };
  }
  function validateWorkout(w) {
    if (!w || !w.exercises.some((e) => e.sets.some((s) => s.done)))
      throw Error("至少完成一组后才能保存训练");
    for (const e of w.exercises)
      for (const [i, s] of e.sets.entries()) {
        if (s.done && !validSet(e, s))
          throw Error(
            e.name +
              "第 " +
              (i + 1) +
              " 组请填写有效的" +
              (e.mode === "time" ? "秒数" : "次数"),
          );
      }
  }
  const uid = () =>
    Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  const dateKey = (date = new Date()) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  function initialState() {
    return {
      schemaVersion: 1,
      sessions: [],
      plans: [],
      customExercises: [],
      bodyLogs: [],
      favorites: [],
      substituteGroups: [],
      active: null,
      settings: { theme: "dark", restSeconds: 0, weekGoal: 3 },
      timer: null,
    };
  }
  function initialSet(mode = "weight") {
    return {
      id: uid(),
      weight: 0,
      reps: mode === "time" ? 0 : 10,
      seconds: mode === "time" ? 60 : 0,
      done: false,
      type: "normal",
    };
  }
  function exerciseCatalog(state, common, retired = []) {
    const referenced = new Set([
      ...state.favorites,
      ...(state.substituteGroups || []).flat(),
      ...state.plans.flatMap((p) => p.exerciseIds),
      ...[...state.sessions, state.active]
        .filter(Boolean)
        .flatMap((w) =>
          w.exercises.flatMap((e) => [e.exerciseId, e.originalExerciseId]),
        ),
    ]);
    return {
      library: [...common, ...state.customExercises.filter((e) => !e.archived)],
      legacy: retired.filter((e) => referenced.has(e.id)),
      all: [...common, ...retired, ...state.customExercises],
    };
  }
  function customExerciseInUse(state, id) {
    return [...state.sessions, state.active]
      .filter(Boolean)
      .some((w) =>
        w.exercises.some(
          (e) =>
            e.exerciseId === id ||
            e.originalExerciseId === id ||
            e.swapInputs?.some((input) => input.exerciseId === id),
        ),
      );
  }
  function saveCustomExercise(state, input, common = []) {
    const s = draft(state),
      existing = input.id
        ? s.customExercises.find((e) => e.id === input.id)
        : null;
    if (input.id && !existing) throw Error("自定义动作不存在");
    const name = String(input.name || "").trim();
    const category = String(input.category || "").trim(),
      equipment = String(input.equipment || "").trim();
    const notes = String(input.notes || "").trim();
    if (!name || name.length > 60) throw Error("动作名称须为 1–60 个字符");
    if (
      !category ||
      category.length > 40 ||
      !equipment ||
      equipment.length > 40
    )
      throw Error("请选择有效的部位和器械");
    if (!["weight", "reps", "time"].includes(input.mode))
      throw Error("请选择记录方式");
    if (notes.length > 2000) throw Error("动作说明不能超过 2000 个字符");
    // New built-ins may share the name of an existing, independently logged custom exercise.
    if (
      existing?.name.trim().toLowerCase() !== name.toLowerCase() &&
      [...common, ...s.customExercises].some(
        (e) =>
          e.id !== input.id &&
          !e.archived &&
          e.name.trim().toLowerCase() === name.toLowerCase(),
      )
    )
      throw Error("已有同名动作，请换个名称或直接使用已有动作");
    if (
      existing &&
      existing.mode !== input.mode &&
      customExerciseInUse(s, existing.id)
    )
      throw Error("已有训练记录的动作不能更改记录方式，请另建一个动作");
    const value = {
      id: existing?.id || "custom-" + uid(),
      name,
      category,
      equipment,
      parts: [category],
      mode: input.mode,
      notes,
      archived: existing?.archived || false,
    };
    if (existing) Object.assign(existing, value);
    else {
      if (s.customExercises.length >= 1000)
        throw Error("自定义动作已达到 1000 项上限");
      s.customExercises.push(value);
    }
    return s;
  }
  function archiveCustomExercise(state, id, archived = true) {
    const s = draft(state),
      e = s.customExercises.find((e) => e.id === id);
    if (!e) throw Error("自定义动作不存在");
    if (
      !archived &&
      s.customExercises.some(
        (other) =>
          other.id !== id &&
          !other.archived &&
          other.name.trim().toLowerCase() === e.name.trim().toLowerCase(),
      )
    )
      throw Error("已有同名动作，请先编辑名称再恢复");
    e.archived = archived;
    if (archived) {
      s.favorites = s.favorites.filter((x) => x !== id);
      s.substituteGroups = s.substituteGroups
        .map((group) => group.filter((x) => x !== id))
        .filter((group) => group.length > 1);
    }
    return s;
  }
  function startWorkout(
    state,
    { title = "自由训练", date = dateKey() } = {},
    catalog = [],
  ) {
    if (state.active) throw Error("已有进行中的训练，请先完成或放弃");
    if (!validDate(date)) throw Error("请选择有效日期");
    const s = { ...state };
    s.active = {
      id: uid(),
      title: String(title).trim() || "自由训练",
      date,
      startedAt: Date.now(),
      endedAt: null,
      notes: "",
      exercises: [],
    };
    return s;
  }
  // Repeat the saved rows themselves. A plan or a more recent performance
  // may have different targets, set counts or equipment by now.
  function repeatWorkout(state, { id, day, append = false }) {
    const today = dateKey();
    if (append && state.active?.date !== today)
      throw Error("只能追加到今天正在进行的训练");
    const sources = state.sessions
      .filter((w) => (id !== undefined ? w.id === id : w.date === day))
      .sort((a, b) => a.startedAt - b.startedAt);
    if (!sources.length) throw Error("没有找到对应的训练记录");
    const first = sources[0];
    const result = append
      ? workoutDraft(state)
      : startWorkout(state, {
          title: sources.length === 1 ? first.title : "组合训练",
          date: today,
        });
    const w = result.active;
    const offset = w.exercises.length;
    if (!append && sources.length === 1 && first.planId)
      w.planId = first.planId;
    for (const source of sources) {
      const exercises = source.exercises
        .map((e) => ({
          ...e,
          sets: e.sets.filter((t) => t.done && validSet(e, t)),
        }))
        .filter((e) => e.sets.length);
      if (w.exercises.length + exercises.length > 200)
        throw Error("复制后会超过 200 个动作，请分次训练");
      // Exercise IDs need only be unique within one source session.
      const ids = new Map(exercises.map((e) => [e.id, uid()]));
      const slots = new Map();
      for (const { pair, sets, ...e } of exercises) {
        // An appended row cannot claim a slot from an unrelated plan.
        if (source.planId !== w.planId) {
          delete e.originalExerciseId;
          delete e.swapSlot;
        } else if (e.swapSlot) {
          if (!slots.has(e.swapSlot)) slots.set(e.swapSlot, uid());
          e.swapSlot = slots.get(e.swapSlot);
        }
        w.exercises.push({
          ...e,
          id: ids.get(e.id),
          ...(ids.has(pair) ? { pair: ids.get(pair) } : {}),
          sets: sets.map(({ type, weight, reps, seconds }) => ({
            id: uid(),
            type,
            weight,
            reps,
            seconds,
            done: false,
          })),
        });
      }
    }
    if (w.exercises.length === offset) throw Error("没有可以复制的已完成组");
    return result;
  }
  function addExercise(state, id, catalog, previous) {
    if (!state.active) throw Error("请先开始训练");
    if (state.active.exercises.length >= 200)
      throw Error("每次最多 200 个动作");
    const s = workoutDraft(state),
      e = [...catalog, ...s.customExercises].find((x) => x.id === id);
    if (!e) throw Error("动作不存在");
    const prior = (
      previous || previousByExercise(s.sessions, s.active.date)
    ).get(id + "/" + (e.mode || "weight"));
    const sets = prior?.sets.length
      ? prior.sets.map(({ type, weight, reps, seconds }) => ({
          type,
          weight,
          reps,
          seconds,
          id: uid(),
          done: false,
        }))
      : Array.from({ length: 3 }, () => initialSet(e.mode));
    s.active.exercises.push({
      id: uid(),
      exerciseId: e.id,
      name: e.name,
      category: e.category,
      mode: e.mode || "weight",
      ...(prior?.perSide ? { perSide: true } : {}),
      sets,
    });
    return s;
  }
  function substitutesFor(state, id) {
    const group = state.substituteGroups.find((g) => g.includes(id));
    return group ? group.filter((x) => x !== id) : [];
  }
  // One group describes all directions. Explicitly moving a member leaves
  // the other members of its previous group together.
  function setSubstitutes(state, id, ids) {
    if ([id, ...ids].some((x) => typeof x !== "string" || !x || x.length > 200))
      throw Error("替补动作编号无效");
    const members = new Set([id, ...ids]);
    if (members.size !== ids.length + 1 || members.size > 200)
      throw Error("替补组最多 200 个动作，不能重复选择");
    const groups = state.substituteGroups
      .filter((group) => !group.includes(id))
      .map((group) => group.filter((x) => !members.has(x)))
      .filter((group) => group.length > 1);
    if (ids.length) groups.push([...members]);
    return { ...state, substituteGroups: groups };
  }
  const slotId = (e) => e.originalExerciseId ?? e.exerciseId;
  function completedPlanExercises(plan, workout) {
    const remaining = new Map();
    const counted = new Set();
    for (const id of plan.exerciseIds)
      remaining.set(id, (remaining.get(id) || 0) + 1);
    let count = 0;
    for (const e of workout.exercises) {
      if (e.swapSlot && counted.has(e.swapSlot)) continue;
      const id = slotId(e);
      if (remaining.get(id) && e.sets.some((t) => t.done && validSet(e, t))) {
        if (e.swapSlot) counted.add(e.swapSlot);
        remaining.set(id, remaining.get(id) - 1);
        count++;
      }
    }
    return count;
  }
  // Only unfinished set IDs travel to another movement. The original draft
  // keeps its 2.2 field so older clients can still switch back to it.
  function rememberInputs(drafts, row) {
    const pending = row.sets.filter((t) => !t.done);
    if (!pending.length) return;
    const ids = new Set(pending.map((t) => t.id));
    const add = (key, input) => {
      const sets = input.sets.filter((t) => ids.has(t.id));
      if (!sets.length) return;
      const previous = drafts.get(key);
      if (previous?.mode === input.mode) previous.sets.push(...sets);
      else drafts.set(key, { ...input, sets });
    };
    if (row.originalInputs) {
      // 2.2 kept one shared row note and only numeric values per set.
      const legacy = row.originalInputs.sets.every((t) => t.type === undefined);
      add(
        row.originalExerciseId,
        legacy && row.note
          ? { note: row.note, ...row.originalInputs }
          : row.originalInputs,
      );
    }
    for (const { exerciseId, ...input } of row.swapInputs || [])
      add(exerciseId, input);
    add(row.exerciseId, {
      mode: row.mode,
      ...(row.perSide !== undefined ? { perSide: row.perSide } : {}),
      ...(row.note !== undefined ? { note: row.note } : {}),
      sets: pending.map(({ done, ...values }) => values),
    });
  }
  function clearInputs(row) {
    delete row.originalInputs;
    delete row.swapInputs;
  }
  function completedExercises(rows) {
    const saved = [];
    for (const row of rows) {
      row.sets = row.sets.filter((t) => t.done);
      if (!row.sets.length) continue;
      clearInputs(row);
      saved.push(row);
    }
    // If the replacement was never used, keep the superset linked to
    // the movement that was actually performed in its place.
    const retained = new Map(saved.map((e) => [e.id, e]));
    for (const row of rows) {
      if (!row.pair || !row.swapSlot || retained.has(row.id)) continue;
      const prior = saved.find((e) => e.swapSlot === row.swapSlot && !e.pair);
      if (prior) {
        prior.pair = row.pair;
        retained.set(row.id, prior);
      }
    }
    for (const row of saved) {
      const partner = retained.get(row.pair);
      if (partner && partner !== row) row.pair = partner.id;
      else delete row.pair;
    }
    return saved;
  }
  function substituteExercise(state, rowId, replacement) {
    const next = workoutDraft(state);
    const w = next.active;
    const e = w?.exercises.find((row) => row.id === rowId);
    if (!e || !replacement) throw Error("找不到要替补的动作");
    const { id, name, category, mode = "weight" } = replacement;
    const original = slotId(e);
    if (id === e.exerciseId) throw Error("请选择其他动作");
    if (replacement.archived && id !== original)
      throw Error("请先恢复已删除的动作");
    // Reuse a previous split from this slot only. Never absorb another
    // planned row, a separately added movement or a second superset.
    const peer =
      e.swapSlot &&
      w.exercises.find(
        (x) =>
          x.swapSlot === e.swapSlot &&
          x.exerciseId === id &&
          x.mode === mode &&
          !(e.pair && x.pair),
      );
    const done = e.sets.filter((t) => t.done);
    const pending = e.sets.filter((t) => !t.done);
    if (!pending.length && !peer?.sets.some((t) => !t.done))
      pending.push(initialSet(mode));
    if (done.length && !peer && w.exercises.length >= 200)
      throw Error("每次最多 200 个动作");
    if (pending.length + (peer?.sets.length || 0) > 200)
      throw Error("每个动作最多 200 组");

    const drafts = new Map();
    rememberInputs(drafts, e);
    if (peer) {
      rememberInputs(drafts, peer);
      w.exercises.splice(w.exercises.indexOf(peer), 1);
      if (peer.pair) {
        e.pair = peer.pair;
        const partner = w.exercises.find((x) => x.id === peer.pair);
        if (partner) partner.pair = rowId;
      }
    }
    clearInputs(e);
    if (done.length) {
      // Keep the selected card and its superset link on the next movement.
      e.swapSlot ??= uid();
      const kept = { ...e, id: uid(), sets: done };
      delete kept.pair;
      w.exercises.splice(w.exercises.indexOf(e) + 1, 0, kept);
    }
    const prior = previousByExercise(state.sessions, w.date).get(
      id + "/" + mode,
    );
    const target = state.plans.find((p) => p.id === w.planId)?.targets?.[
      original
    ];
    const returning = id === original;
    const inputs = drafts.get(id)?.mode === mode ? drafts.get(id) : null;
    drafts.delete(id);
    if (drafts.has(original)) e.originalInputs = drafts.get(original);
    drafts.delete(original);
    if (drafts.size)
      e.swapInputs = Array.from(drafts, ([exerciseId, input]) => ({
        exerciseId,
        ...input,
      }));
    const saved = new Map(inputs?.sets.map((s) => [s.id, s]));
    const settings = peer || inputs;
    const perSide = settings
      ? settings.perSide
      : ((returning ? target?.perSide : undefined) ?? prior?.perSide);
    Object.assign(e, { exerciseId: id, name, category, mode });
    if (returning) delete e.originalExerciseId;
    else e.originalExerciseId = original;
    if (settings?.note === undefined) delete e.note;
    else e.note = settings.note;
    delete e.perSide;
    if (mode === "weight" && perSide !== undefined) e.perSide = perSide;
    e.sets = [...(peer?.sets || []), ...pending];
    for (const [i, t] of pending.entries()) {
      const values = saved.get(t.id);
      delete t.effort;
      if (values) {
        Object.assign(t, values);
        continue;
      }
      // Repeat the replacement's own performance, never the other
      // machine's load. Plan counts are a fallback for untried movements.
      const last = prior?.sets[i] || prior?.sets.at(-1);
      const guide = peer?.sets.at(-1) || (returning && target) || last;
      t.weight = mode === "weight" ? (guide?.weight ?? last?.weight ?? 0) : 0;
      t.reps =
        mode === "time" ? guide?.reps || 0 : guide?.reps || target?.reps || 10;
      t.seconds = mode === "time" ? guide?.seconds || target?.seconds || 60 : 0;
    }
    return next;
  }
  function updateSet(state, exerciseId, setId, patch) {
    const s = workoutDraft(state),
      e = s.active?.exercises.find((x) => x.id === exerciseId),
      set = e?.sets.find((x) => x.id === setId);
    if (!set) throw Error("训练组不存在");
    for (const key of ["weight", "reps", "seconds"])
      if (key in patch) {
        let value = Number(patch[key]);
        if (!Number.isFinite(value) || value < 0 || value > 100000)
          throw Error("请输入有效的非负数字");
        if (key !== "weight" && !Number.isInteger(value))
          throw Error("次数和时间须为整数");
        set[key] = value;
      }
    if ("done" in patch) set.done = !!patch.done;
    if (["normal", "warmup", "drop"].includes(patch.type))
      set.type = patch.type;
    return s;
  }
  function workoutStats(workout) {
    let volume = 0,
      sets = 0,
      reps = 0,
      seconds = 0;
    for (const e of workout?.exercises || [])
      for (const s of e.sets || [])
        if (s.done && validSet(e, s)) {
          sets++;
          reps += s.reps;
          seconds += s.seconds;
          if (e.mode === "weight") volume += s.weight * s.reps;
        }
    return {
      volume: Math.round(volume * 100) / 100,
      sets,
      reps,
      seconds,
      duration: workout
        ? Math.max(
            0,
            Math.round(
              ((workout.endedAt || Date.now()) - workout.startedAt) / 1000,
            ),
          )
        : 0,
    };
  }
  // Keep the last saved session available for stats and cancellation. A
  // separate draft ID also keeps older v1 readers' uniqueness check intact.
  function continueSession(state, id) {
    if (state.active) throw Error("请先结束正在进行的训练");
    const saved = state.sessions.find((w) => w.id === id);
    if (!saved) throw Error("找不到这次训练");
    const active = clone(saved);
    active.id = uid();
    active.resumeOf = saved.id;
    active.startedAt = Date.now() - (saved.endedAt - saved.startedAt);
    active.endedAt = null;
    return { ...state, active, timer: null };
  }
  function finishWorkout(state) {
    validateWorkout(state.active);
    const resume = state.active.resumeOf;
    const saved =
      resume === undefined ? null : state.sessions.find((w) => w.id === resume);
    if (resume !== undefined && !saved) throw Error("找不到原训练记录");
    if (!saved && state.sessions.length >= 10000)
      throw Error("已达到单份记录上限，请先导出备份");
    const s = workoutDraft(state),
      w = s.active;
    w.endedAt = Math.max(w.startedAt, Date.now());
    w.exercises = completedExercises(w.exercises);
    if (saved) {
      // Preserve the original chronological order and exclude time spent
      // away. As with a manually edited duration, endedAt is an effective end.
      w.endedAt = saved.startedAt + (w.endedAt - w.startedAt);
      w.startedAt = saved.startedAt;
      w.id = saved.id;
      delete w.resumeOf;
      s.sessions = state.sessions.map((x) => (x === saved ? w : x));
    } else s.sessions = [w, ...state.sessions];
    s.active = null;
    s.timer = null;
    return s;
  }
  function validDate(value) {
    return (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !isNaN(Date.parse(value)) &&
      new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value
    );
  }
  const bodyMetrics = {
    weight: { label: "体重", unit: "kg", max: 600 },
    bodyFat: { label: "体脂率", unit: "%", max: 100 },
    waist: { label: "腰围", unit: "cm", max: 400 },
    height: { label: "身高", unit: "cm", max: 300 },
  };
  function saveBodyLog(state, input) {
    if (!validDate(input.date)) throw Error("请选择有效的记录日期");
    const existing = input.id
      ? state.bodyLogs.find((record) => record.id === input.id)
      : state.bodyLogs.find((record) => record.date === input.date);
    if (input.id && !existing) throw Error("身体记录不存在");
    if (
      input.id &&
      state.bodyLogs.some(
        (record) => record.date === input.date && record.id !== input.id,
      )
    )
      throw Error("这一天已有记录，请编辑当天的记录");
    const record = {
      id: existing?.id || uid(),
      date: input.date,
      weight: 0,
      waist: 0,
    };
    for (const [key, metric] of Object.entries(bodyMetrics)) {
      const raw = input[key];
      const empty = raw == null || (typeof raw === "string" && !raw.trim());
      if (empty) {
        // Adding a measurement merges with the same day. Explicit editing can clear it.
        if (!input.id && existing?.[key]) record[key] = existing[key];
        continue;
      }
      const value = Number(raw);
      if (
        !["string", "number"].includes(typeof raw) ||
        !Number.isFinite(value) ||
        value <= 0 ||
        value > metric.max
      )
        throw Error(
          `${metric.label}须大于 0 且不超过 ${metric.max} ${metric.unit}`,
        );
      record[key] = value;
    }
    if (!Object.keys(bodyMetrics).some((key) => record[key] > 0))
      throw Error("请至少填写一项身体数据");
    if (!existing && state.bodyLogs.length >= 10000)
      throw Error("身体记录已达到 10000 条上限");
    const next = draft(state);
    next.bodyLogs = [
      record,
      ...next.bodyLogs.filter((entry) => entry.id !== record.id),
    ];
    return next;
  }
  function bodyTrend(
    state,
    metric = "weight",
    days = "all",
    today = dateKey(),
  ) {
    if (!Object.hasOwn(bodyMetrics, metric)) throw Error("身体指标不存在");
    if (!["all", 30, 90].includes(days) || !validDate(today))
      throw Error("请选择有效的日期范围");
    const start =
      days === "all"
        ? null
        : new Date(Date.parse(today + "T00:00:00Z") - (days - 1) * 86400000)
            .toISOString()
            .slice(0, 10);
    const entries = state.bodyLogs
      .filter(
        (record) =>
          Number.isFinite(record[metric]) &&
          record[metric] > 0 &&
          (!start || (record.date >= start && record.date <= today)),
      )
      .map((record) => ({
        id: record.id,
        date: record.date,
        value: record[metric],
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const first = entries[0] || null;
    const latest = entries.at(-1) || null;
    return {
      entries,
      first,
      latest,
      change:
        entries.length < 2
          ? null
          : Math.round((latest.value - first.value) * 100) / 100,
    };
  }
  function startPlan(state, plan, catalog, date = dateKey()) {
    let s = startWorkout(state, { title: plan.name, date }, catalog);
    if (plan.id) s.active.planId = plan.id;
    const previous = previousByExercise(state.sessions, date);
    for (const id of plan.exerciseIds) {
      s = addExercise(s, id, catalog, previous);
      const target = plan.targets?.[id];
      if (target) {
        const e = s.active.exercises[s.active.exercises.length - 1],
          previous = e.sets;
        if (!(e.mode === "time" ? target.seconds > 0 : target.reps > 0))
          throw Error("计划目标与动作记录方式不符，请编辑该动作的计划目标");
        if (e.mode === "weight" && target.perSide !== undefined)
          e.perSide = target.perSide;
        e.sets = Array.from({ length: target.sets }, (_, i) => ({
          ...initialSet(e.mode),
          weight:
            e.mode === "weight"
              ? (target.weight ??
                (previous[i] || previous[previous.length - 1])?.weight ??
                0)
              : 0,
          reps: e.mode === "time" ? 0 : target.reps,
          seconds: e.mode === "time" ? target.seconds : 0,
        }));
        e.restSeconds = target.restSeconds;
      }
    }
    return s;
  }
  function normalizePlan(p) {
    const bad = () => {
      throw Error("计划内容无效，请检查名称、动作和训练目标");
    };
    const text = (v, max) => {
      if (typeof v !== "string" || v.length > max) bad();
      return v;
    };
    if (
      !p ||
      typeof p !== "object" ||
      !Array.isArray(p.exerciseIds) ||
      p.exerciseIds.length > 200
    )
      bad();
    const result = {
      id: text(p.id, 200),
      name: text(p.name, 200),
      exerciseIds: p.exerciseIds.map((id) => text(id, 200)),
    };
    if (p.notes !== undefined) result.notes = text(p.notes, 2000);
    if (p.group !== undefined) result.group = text(p.group, 100);
    for (const key of ["pinned", "archived"])
      if (p[key] !== undefined) {
        if (typeof p[key] !== "boolean") bad();
        result[key] = p[key];
      }
    if (p.weekdays !== undefined) {
      if (
        !Array.isArray(p.weekdays) ||
        p.weekdays.length > 7 ||
        p.weekdays.some((v) => !Number.isInteger(v) || v < 0 || v > 6)
      )
        bad();
      result.weekdays = [...new Set(p.weekdays)];
    }
    if (p.targets !== undefined) {
      if (
        !p.targets ||
        typeof p.targets !== "object" ||
        Array.isArray(p.targets)
      )
        bad();
      result.targets = Object.fromEntries(
        Object.entries(p.targets).map(([id, t]) => {
          if (!result.exerciseIds.includes(id) || !t || typeof t !== "object")
            bad();
          for (const [key, min, max] of [
            ["sets", 1, 20],
            ["reps", 0, 1000],
            ["seconds", 0, 86400],
            ["restSeconds", 0, 3600],
          ]) {
            if (!Number.isInteger(t[key]) || t[key] < min || t[key] > max)
              bad();
          }
          if (!t.reps && !t.seconds) bad();
          if (
            t.weight != null &&
            (!Number.isFinite(t.weight) || t.weight < 0 || t.weight > 100000)
          )
            bad();
          if (
            t.high != null &&
            (!Number.isInteger(t.high) || t.high < t.reps || t.high > 1000)
          )
            bad();
          return [
            id,
            {
              sets: t.sets,
              reps: t.reps,
              seconds: t.seconds,
              restSeconds: t.restSeconds,
              ...weightMode(t, bad),
              ...(t.weight != null ? { weight: t.weight } : {}),
              ...(t.high != null ? { high: t.high } : {}),
            },
          ];
        }),
      );
    }
    return result;
  }
  function savePlan(state, input) {
    const p = normalizePlan(input);
    p.name = p.name.trim();
    if (!p.name || !p.exerciseIds.length)
      throw Error("请填写计划名称并至少添加一个动作");
    const s = draft(state),
      index = s.plans.findIndex((x) => x.id === p.id);
    if (index < 0) {
      if (s.plans.length >= 500) throw Error("个人计划已达到 500 个上限");
      s.plans.push(p);
    } else s.plans[index] = p;
    return s;
  }
  function addProgram(state, program, catalog) {
    if (!program?.sessions?.length) throw Error("训练模板不存在");
    let s = draft(state);
    for (const session of program.sessions) {
      if (session.exerciseIds.some((id) => !catalog.some((e) => e.id === id)))
        throw Error("模板包含不可用动作");
      const base = `${program.name} · ${session.name}`;
      let name = base,
        suffix = 2;
      while (s.plans.some((p) => p.name === name))
        name = `${base} (${suffix++})`;
      s = savePlan(s, {
        ...session,
        group: program.name,
        id: uid(),
        name,
        notes: [program.schedule, program.guidance, session.notes]
          .filter(Boolean)
          .join("\n"),
      });
    }
    return s;
  }
  function restore(text) {
    const v = JSON.parse(text),
      bad = () => {
        throw Error("备份内容损坏或格式不受支持，原有数据未改变");
      };
    const str = (x, max = 200) => {
      if (typeof x !== "string" || x.length > max) bad();
      return x;
    };
    const num = (x, max = 100000) => {
      if (typeof x !== "number" || !Number.isFinite(x) || x < 0 || x > max)
        bad();
      return x;
    };
    const arr = (x, max = 10000) => {
      if (!Array.isArray(x) || x.length > max) bad();
      return x;
    };
    const mode = (x) => {
      if (!["weight", "time", "reps"].includes(x)) bad();
      return x;
    };
    const day = (x) => {
      if (!validDate(x)) bad();
      return x;
    };
    function readInputs(input, active) {
      if (!active || !input) bad();
      const sets = arr(input.sets, 200).map((t) => {
        if (!Number.isInteger(t.reps) || !Number.isInteger(t.seconds)) bad();
        if (
          t.type !== undefined &&
          !["normal", "warmup", "drop"].includes(t.type)
        )
          bad();
        return {
          id: str(t.id),
          weight: num(t.weight),
          reps: num(t.reps),
          seconds: num(t.seconds),
          ...(t.type !== undefined ? { type: t.type } : {}),
          ...(t.effort !== undefined ? { effort: str(t.effort, 20) } : {}),
        };
      });
      if (new Set(sets.map((s) => s.id)).size !== sets.length) bad();
      return {
        mode: mode(input.mode),
        ...weightMode(input, bad),
        ...(input.note !== undefined ? { note: str(input.note, 500) } : {}),
        sets,
      };
    }
    function substitution(e, active) {
      const result = {};
      if (e.swapSlot !== undefined) {
        if (!str(e.swapSlot)) bad();
        result.swapSlot = e.swapSlot;
      }
      if (e.originalExerciseId !== undefined) {
        const id = str(e.originalExerciseId);
        if (!id || id === e.exerciseId) bad();
        result.originalExerciseId = id;
      }
      if (e.originalInputs !== undefined) {
        if (!result.originalExerciseId) bad();
        result.originalInputs = readInputs(e.originalInputs, active);
      }
      if (e.swapInputs !== undefined) {
        if (!active) bad();
        const seen = new Set([e.exerciseId, e.originalExerciseId]);
        result.swapInputs = arr(e.swapInputs).map((input) => {
          const exerciseId = str(input?.exerciseId);
          if (!exerciseId || seen.has(exerciseId)) bad();
          seen.add(exerciseId);
          return { exerciseId, ...readInputs(input, active) };
        });
      }
      return result;
    }
    function workout(w) {
      if (!w || typeof w !== "object") bad();
      const startedAt = num(w.startedAt, Number.MAX_SAFE_INTEGER),
        endedAt =
          w.endedAt === null ? null : num(w.endedAt, Number.MAX_SAFE_INTEGER);
      if (endedAt !== null && endedAt < startedAt) bad();
      return {
        id: str(w.id),
        title: str(w.title),
        date: day(w.date),
        startedAt,
        endedAt,
        notes: str(w.notes || "", 5000),
        ...(w.planId !== undefined ? { planId: str(w.planId) } : {}),
        ...(w.feeling !== undefined ? { feeling: str(w.feeling, 30) } : {}),
        ...(w.photo !== undefined
          ? {
              photo: /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(
                str(w.photo, 200000),
              )
                ? w.photo
                : bad(),
            }
          : {}),
        exercises: arr(w.exercises, 200).map((e) => ({
          id: str(e.id),
          exerciseId: str(e.exerciseId),
          name: str(e.name),
          category: str(e.category),
          mode: mode(e.mode),
          ...weightMode(e, bad),
          ...substitution(e, endedAt === null),
          ...(e.note !== undefined ? { note: str(e.note, 500) } : {}),
          ...(e.pair !== undefined ? { pair: str(e.pair) } : {}),
          ...(e.restSeconds !== undefined
            ? { restSeconds: num(e.restSeconds, 3600) }
            : {}),
          sets: arr(e.sets, 200).map((t) => {
            if (
              typeof t.done !== "boolean" ||
              !["normal", "warmup", "drop"].includes(t.type) ||
              !Number.isInteger(t.reps) ||
              !Number.isInteger(t.seconds)
            )
              bad();
            return {
              id: str(t.id),
              weight: num(t.weight),
              reps: num(t.reps),
              seconds: num(t.seconds),
              done: t.done,
              type: t.type,
              ...(t.effort !== undefined ? { effort: str(t.effort, 20) } : {}),
            };
          }),
        })),
      };
    }
    if (!v || v.schemaVersion !== 1) bad();
    const s = initialState();
    s.sessions = arr(v.sessions).map(workout);
    if (s.sessions.some((w) => w.endedAt === null)) bad();
    s.active = v.active === null ? null : workout(v.active);
    if (s.active && s.active.endedAt !== null) bad();
    if (v.active?.resumeOf !== undefined) {
      s.active.resumeOf = str(v.active.resumeOf);
      if (!s.sessions.some((w) => w.id === s.active.resumeOf)) bad();
    }
    s.plans = arr(v.plans, 500).map((p) => {
      try {
        return normalizePlan(p);
      } catch {
        return bad();
      }
    });
    s.customExercises = arr(v.customExercises, 1000).map((e) => {
      if (e.archived !== undefined && typeof e.archived !== "boolean") bad();
      return {
        id: str(e.id),
        name: str(e.name),
        category: str(e.category),
        equipment: str(e.equipment),
        parts: arr(e.parts, 20).map((x) => str(x)),
        mode: mode(e.mode),
        notes: str(e.notes || "", 2000),
        archived: e.archived || false,
      };
    });
    s.favorites = arr(v.favorites, 5000).map((x) => str(x));
    if (v.substituteGroups !== undefined) {
      const seen = new Set();
      s.substituteGroups = arr(v.substituteGroups).map((group) => {
        if (arr(group, 200).length < 2) bad();
        return group.map((id) => {
          if (!str(id) || seen.has(id)) bad();
          seen.add(id);
          return id;
        });
      });
    }
    s.bodyLogs = arr(v.bodyLogs).map((e) => ({
      id: str(e.id),
      date: day(e.date),
      weight: num(e.weight, 600),
      waist: num(e.waist, 400),
      ...(e.height !== undefined ? { height: num(e.height, 300) } : {}),
      ...(e.bodyFat !== undefined ? { bodyFat: num(e.bodyFat, 100) } : {}),
    }));
    if (!v.settings || !["dark", "light", "system"].includes(v.settings.theme))
      bad();
    s.settings = {
      theme: v.settings.theme,
      restSeconds:
        v.settings.restSeconds === undefined
          ? s.settings.restSeconds
          : num(v.settings.restSeconds, 3600),
      weekGoal: num(v.settings.weekGoal, 7),
    };
    for (const key of [
      "haptic",
      "sound",
      "notify",
      "fastStart",
      "backupReminder",
    ])
      if (v.settings[key] !== undefined) {
        if (typeof v.settings[key] !== "boolean") bad();
        s.settings[key] = v.settings[key];
      }
    if (v.settings.lastBackup)
      s.settings.lastBackup = day(v.settings.lastBackup);
    if (v.settings.posterPrefs) {
      s.settings.posterPrefs = {};
      for (const period of ["day", "month", "year"]) {
        const p = v.settings.posterPrefs[period];
        if (p)
          s.settings.posterPrefs[period] = {
            style: str(p.style, 20),
            ratio: str(p.ratio, 12),
          };
      }
    }
    if (v.timer !== null) {
      if (!v.timer) bad();
      s.timer = {
        endsAt: num(v.timer.endsAt, Number.MAX_SAFE_INTEGER),
        duration: num(v.timer.duration, 3600),
        ...(v.timer.setId !== undefined ? { setId: str(v.timer.setId) } : {}),
        ...(v.timer.paused !== undefined
          ? { paused: num(v.timer.paused, 86400) }
          : {}),
      };
    }
    const workouts = s.active ? [...s.sessions, s.active] : s.sessions;
    const checkIds = (items) => {
      if (new Set(items.map((x) => x.id)).size !== items.length) bad();
    };
    for (const items of [workouts, s.plans, s.customExercises, s.bodyLogs])
      checkIds(items);
    for (const w of workouts) {
      checkIds(w.exercises);
      const slots = new Map();
      for (const e of w.exercises) {
        checkIds(e.sets);
        if (!e.swapSlot) continue;
        if (!slots.has(e.swapSlot))
          slots.set(e.swapSlot, { original: slotId(e), ids: new Set() });
        const slot = slots.get(e.swapSlot);
        if (slot.original !== slotId(e)) bad();
        for (const set of e.sets) {
          if (slot.ids.has(set.id)) bad();
          slot.ids.add(set.id);
        }
      }
    }
    return s;
  }
  function exportBackup(state) {
    const text = JSON.stringify({
      format: "jilian-backup",
      version: 1,
      createdWith: "2.3.0",
      exportedAt: new Date().toISOString(),
      data: state,
    });
    if (byteCount(text) > maxBytes) throw Error("备份文件超过 16 MiB");
    return text;
  }
  function importBackup(text) {
    if (byteCount(text) > maxBytes) throw Error("备份文件超过 16 MiB");
    const v = JSON.parse(text);
    if (v?.format !== "jilian-backup" || v.version !== 1)
      throw Error("请选择日跻或旧版迹练导出的 JSON 备份");
    return restore(JSON.stringify(v.data));
  }
  return {
    draft,
    workoutDraft,
    serialize,
    validSet,
    displayWeight,
    totalWeight,
    validateWorkout,
    newestFirst,
    previousByExercise,
    clone,
    uid,
    dateKey,
    validDate,
    bodyMetrics,
    saveBodyLog,
    bodyTrend,
    initialState,
    initialSet,
    exerciseCatalog,
    customExerciseInUse,
    saveCustomExercise,
    archiveCustomExercise,
    startWorkout,
    repeatWorkout,
    startPlan,
    savePlan,
    addProgram,
    addExercise,
    substitutesFor,
    setSubstitutes,
    substituteExercise,
    slotId,
    completedPlanExercises,
    updateSet,
    workoutStats,
    finishWorkout,
    continueSession,
    restore,
    exportBackup,
    importBackup,
  };
});
