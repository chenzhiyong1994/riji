const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("../app/src/main/assets/core.js");
const catalog = [
  { id: "benchpress", name: "杠铃卧推", category: "胸", mode: "weight" },
  { id: "plank", name: "平板支撑", category: "核心", mode: "time" },
];
function active(state, date, id = "benchpress") {
  return C.addExercise(C.startWorkout(state, { date }), id, catalog);
}
function patch(state, props) {
  const e = state.active.exercises[0];
  return C.updateSet(state, e.id, e.sets[0].id, props);
}
test("单边只改变录入和显示，备份、计划和历史比较始终保留总重", () => {
  let state = active(C.initialState(), "2026-12-20");
  const e = state.active.exercises[0];
  assert.equal(C.displayWeight(e, 20), 20);
  e.perSide = true;
  assert.equal(C.displayWeight(e, 20), 10);
  assert.equal(C.totalWeight(e, 12.5), 25);
  state = patch(state, { weight: C.totalWeight(e, 12.5), done: true });
  assert.deepEqual(C.restore(C.serialize(state)), state);
  state = C.finishWorkout(state);
  const t = {
    sets: 2,
    reps: 8,
    seconds: 0,
    weight: 25,
    perSide: true,
    restSeconds: 0,
  };
  state = C.savePlan(state, {
    id: "p",
    name: "推",
    exerciseIds: ["benchpress"],
    targets: { benchpress: t },
  });
  const restored = C.importBackup(C.exportBackup(state));
  assert.deepEqual(restored, state);
  assert.equal(C.workoutStats(restored.sessions[0]).volume, 250);
  const next = active(restored, "2026-12-22").active.exercises[0];
  assert.equal(next.perSide, true);
  assert.equal(next.sets[0].weight, 25);
  const fromPlan = () =>
    C.startPlan(restored, restored.plans[0], catalog, "2026-12-22").active
      .exercises[0];
  assert.equal(fromPlan().perSide, true);
  restored.plans[0].targets.benchpress.perSide = false;
  assert.equal(fromPlan().perSide, false);
  assert.equal(fromPlan().sets[1].weight, 25);
  for (const item of [
    state.sessions[0].exercises[0],
    state.plans[0].targets.benchpress,
  ]) {
    item.perSide = "false";
    assert.throws(() => C.importBackup(C.exportBackup(state)), /损坏/);
    item.perSide = true;
  }
});
test("补录不覆盖最近成绩，补录时也不会引用更晚的记录", () => {
  let s = C.initialState();
  for (const [date, weight] of [
    ["2026-12-14", 60],
    ["2026-12-01", 30],
  ])
    s = C.finishWorkout(patch(active(s, date), { weight, done: true }));
  const plan = { id: "p", name: "推", exerciseIds: ["benchpress"] };
  for (const [date, weight] of [
    ["2026-12-15", 60],
    ["2026-12-08", 30],
    ["2026-11-01", 0],
  ]) {
    assert.equal(active(s, date).active.exercises[0].sets[0].weight, weight);
    assert.equal(
      C.startPlan(s, plan, catalog, date).active.exercises[0].sets[0].weight,
      weight,
    );
  }
});
test("拒绝会导致训练完成后无法重启或同一条记录被重复删除的备份", () => {
  const state = active(
    C.finishWorkout(
      patch(active(C.initialState(), "2026-12-01"), { weight: 50, done: true }),
    ),
    "2026-12-02",
  );
  for (const duplicate of [
    (s) => (s.active.id = s.sessions[0].id),
    (s) => s.active.exercises.push(s.active.exercises[0]),
    (s) => s.active.exercises[0].sets.push(s.active.exercises[0].sets[0]),
    (s) =>
      (s.bodyLogs = Array(2).fill({
        id: "same",
        date: "2026-12-03",
        weight: 64,
        waist: 0,
      })),
  ]) {
    const other = C.clone(state);
    duplicate(other);
    assert.throws(() => C.importBackup(C.exportBackup(other)), /损坏/);
  }
});
test("已勾组归零不能结算，重量为零的有效自重记录仍可保存", () => {
  for (const id of ["benchpress", "plank"]) {
    let s = patch(active(C.initialState(), "2026-12-14", id), { done: true });
    const invalid = patch(s, { reps: 0, seconds: 0 });
    assert.equal(C.workoutStats(invalid.active).sets, 0);
    assert.throws(() => C.finishWorkout(invalid), /有效/);
    assert.equal(C.finishWorkout(s).sessions[0].exercises[0].sets.length, 1);
  }
});
test("组别、感受、超级组、休息与计划目标通过 v1 格式双向往返", () => {
  let s = C.savePlan(C.initialState(), {
    id: "plan",
    group: "循环",
    weekdays: [0, 6],
    pinned: true,
    name: "训练 A",
    exerciseIds: ["benchpress", "plank"],
    targets: {
      benchpress: {
        sets: 3,
        reps: 8,
        high: 10,
        weight: 62.5,
        restSeconds: 90,
        seconds: 0,
      },
    },
  });
  s = C.startPlan(s, s.plans[0], catalog);
  const [a, b] = s.active.exercises;
  assert.equal(a.sets[2].weight, 62.5);
  a.note = "测试";
  a.pair = b.id;
  b.pair = a.id;
  a.sets[0].effort = "RIR 2";
  s.timer = {
    setId: a.sets[0].id,
    endsAt: Date.now() + 2000,
    duration: 90,
    paused: 2,
  };
  s.settings.posterPrefs = { day: { style: "press", ratio: "4:5" } };
  assert.deepEqual(C.restore(C.serialize(s)), s);
  assert.deepEqual(C.importBackup(C.exportBackup(s)), s);
  assert.throws(() => C.savePlan(s, { ...s.plans[0], weekdays: [7] }));
  assert.throws(() =>
    C.savePlan(s, {
      ...s.plans[0],
      targets: { benchpress: { ...s.plans[0].targets.benchpress, high: 7 } },
    }),
  );
});
test("2500 次训练、六动作四组的大备份按 UTF-8 计量，勾组不重建历史", () => {
  const s = C.initialState(),
    w = active(s, "2026-12-14").active;
  w.endedAt = w.startedAt + 2000;
  const e = w.exercises[0];
  w.exercises = Array.from({ length: 6 }, () => ({
    ...e,
    id: C.uid(),
    sets: Array.from({ length: 4 }, () => ({
      ...C.initialSet(),
      weight: 60,
      done: true,
    })),
  }));
  s.sessions = Array.from({ length: 2500 }, () => ({
    ...w,
    id: C.uid(),
    notes: "每日训练的备注",
  }));
  const next = patch(active(s, "2026-12-15"), { done: true });
  assert.equal(next.sessions, s.sessions);
  const backup = C.exportBackup(next);
  const oldPrettyBackup = JSON.stringify(JSON.parse(backup), null, 2);
  assert.ok(Buffer.byteLength(oldPrettyBackup) > 16 * 1024 * 1024);
  assert.ok(Buffer.byteLength(backup) < 16 * 1024 * 1024);
  const restored = C.importBackup(backup);
  assert.equal(restored.sessions.length, 2500);
  assert.deepEqual(restored.sessions.at(-1), s.sessions.at(-1));
  assert.deepEqual(restored.active, next.active);
  assert.throws(() => C.importBackup("中".repeat(5600000)), /16 MiB/);
});

test("隔天续练只累计实际训练时长，沿用日期、照片和原场次，不能覆盖另一场进行中的训练", (t) => {
  const day = "2026-03-05";
  let now = Date.parse(day + "T12:00:00");
  t.mock.method(Date, "now", () => now);
  const first = patch(active(C.initialState(), day), {
    weight: 30,
    reps: 9,
    done: true,
  });
  first.active.photo = "data:image/jpeg;base64,AA==";
  first.active.notes = "原有备注";
  first.active.feeling = "适中";
  now += 25 * 60000;
  const saved = C.finishWorkout(first);
  const original = saved.sessions[0];
  const text = C.serialize(saved);
  now += 5 * 86400000;
  const later = C.finishWorkout(
    patch(active(saved, "2026-03-10"), { weight: 40, reps: 10, done: true }),
  );
  const draft = C.continueSession(later, original.id);
  assert.notEqual(draft.active.id, original.id);
  assert.equal(draft.sessions, later.sessions);
  assert.equal(C.workoutStats(draft.active).duration, 1500);
  assert.throws(() => C.continueSession(draft, original.id), /训练/);
  assert.throws(() => C.continueSession(saved, "missing"), /找不到/);
  assert.throws(
    () => C.restore(JSON.stringify({ ...draft, sessions: [] })),
    /备份/,
  );
  const next = C.importBackup(C.exportBackup(draft));
  assert.deepEqual(next, draft);
  next.active.exercises[0].sets.push({
    ...C.initialSet(),
    weight: 35,
    reps: 8,
    done: true,
  });
  now += 90000;
  const result = C.finishWorkout(next);
  assert.deepEqual(result.sessions[0], later.sessions[0]);
  assert.equal(result.sessions.length, 2);
  const extra = result.sessions[1];
  assert.equal(extra.resumeOf, undefined);
  for (const key of ["id", "date", "startedAt", "notes", "feeling", "photo"])
    assert.equal(extra[key], original[key]);
  assert.equal(C.workoutStats(extra).duration, 1590);
  assert.equal(C.workoutStats(extra).volume, 550);
  assert.equal(C.serialize(saved), text);
  assert.deepEqual(C.restore(C.serialize(result)), result);
});
