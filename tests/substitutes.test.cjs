const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("../app/src/main/assets/core.js");

const bench = { id: "bench", name: "卧推", category: "胸", mode: "weight" };
const press = { id: "press", name: "推胸", category: "胸", mode: "weight" };
const hold = { id: "hold", name: "支撑", category: "核心", mode: "time" };
const catalog = [bench, press, hold];
const plan = {
  id: "a",
  name: "推力",
  exerciseIds: ["bench", "press"],
  targets: {
    bench: {
      sets: 2,
      reps: 8,
      seconds: 0,
      weight: 70,
      perSide: false,
      restSeconds: 120,
    },
  },
};
const backup = (s) => C.importBackup(C.exportBackup(s));
const first = (s) => s.active.exercises[0];
const swap = (s, replacement) =>
  C.substituteExercise(s, first(s).id, replacement);

function start() {
  let s = C.setSubstitutes(C.initialState(), "bench", ["press", "hold"]);
  s = C.savePlan(s, plan);
  return C.startPlan(s, plan, catalog);
}

test("同组动作互为替补，移动、移除成员或清空时不影响其他组", () => {
  const s = C.setSubstitutes(C.initialState(), "a", ["b", "c"]);
  assert.deepEqual(C.substitutesFor(s, "a"), ["b", "c"]);
  assert.deepEqual(C.substitutesFor(s, "b"), ["a", "c"]);
  assert.deepEqual(C.substitutesFor(s, "c"), ["a", "b"]);
  const t = C.setSubstitutes(s, "d", ["e", "f"]);
  const moved = C.setSubstitutes(t, "b", ["a", "e"]);
  assert.deepEqual(C.substitutesFor(moved, "d"), ["f"]);
  assert.deepEqual(C.substitutesFor(moved, "c"), []);
  assert.deepEqual(C.substitutesFor(moved, "e"), ["b", "a"]);
  const cleared = C.setSubstitutes(moved, "a", []);
  assert.deepEqual(cleared.substituteGroups, [["d", "f"]]);
  assert.deepEqual(s.substituteGroups, [["a", "b", "c"]]);
  assert.throws(() => C.setSubstitutes(s, "a", ["b", "a"]));
  assert.throws(() => C.setSubstitutes(s, "a", ["b", "b"]));
  for (const invalid of ["", 42, "x".repeat(201)]) {
    assert.throws(() => C.setSubstitutes(s, invalid, ["b"]));
    assert.throws(() => C.setSubstitutes(s, "a", [invalid]));
  }
  assert.throws(() =>
    C.setSubstitutes(
      s,
      "a",
      Array.from({ length: 200 }, (_, i) => String(i)),
    ),
  );
  assert.deepEqual(backup(moved), moved);
});

test("归档自定义动作时移出替补组，已记录的原动作仍可追溯", () => {
  let s = C.saveCustomExercise(C.initialState(), {
    name: "自定推胸",
    category: "胸",
    equipment: "器械",
    mode: "weight",
  });
  const custom = s.customExercises[0];
  s = C.setSubstitutes(s, custom.id, ["bench", "press"]);
  s = C.addExercise(C.startWorkout(s), custom.id, catalog);
  s = C.archiveCustomExercise(swap(s, bench), custom.id);
  assert.deepEqual(s.substituteGroups, [["bench", "press"]]);
  assert.equal(C.customExerciseInUse(s, custom.id), true);
  assert.equal(first(backup(s)).originalExerciseId, custom.id);
  assert.throws(() => C.saveCustomExercise(s, { ...custom, mode: "reps" }));
  const archived = s.customExercises[0];
  assert.throws(() => swap(start(), archived), /恢复/);
  assert.equal(first(swap(s, archived)).exerciseId, custom.id);
  const pair = C.setSubstitutes(C.initialState(), "bench", ["retired"]);
  const retired = [{ id: "retired" }, { id: "unused" }];
  assert.deepEqual(C.exerciseCatalog(pair, catalog, retired).legacy, [
    retired[0],
  ]);
});

test("切换器械和计时动作不增组，不拆超级组，重启后换回仍保留手填值", () => {
  const s = start();
  const [row, partner] = s.active.exercises;
  row.pair = partner.id;
  partner.pair = row.id;
  row.note = "三档";
  Object.assign(row.sets[0], { type: "warmup", weight: 42.5, reps: 6 });
  partner.sets[0].done = true;
  s.timer = {
    duration: 60,
    endsAt: Date.now() + 60000,
    setId: partner.sets[0].id,
  };
  const original = C.clone(s);
  const changed = swap(s, press);
  assert.deepEqual(s, original);
  assert.equal(first(changed).sets[0].weight, 0);
  assert.equal(first(changed).restSeconds, 120);
  assert.equal(first(changed).pair, partner.id);
  assert.equal(first(changed).id, row.id);
  assert.equal(first(changed).sets[0].type, "warmup");
  assert.deepEqual(changed.active.exercises[1], partner);
  assert.deepEqual(changed.timer, s.timer);
  first(changed).perSide = true;
  first(changed).note = "靠背 5";
  Object.assign(first(changed).sets[0], {
    weight: 28,
    reps: 12,
    effort: "轻松",
    type: "drop",
  });
  const timed = C.restore(C.serialize(swap(changed, hold)));
  assert.equal(timed.active.exercises.length, 2);
  assert.equal(first(timed).originalExerciseId, "bench");
  assert.equal(first(timed).perSide, undefined);
  assert.deepEqual(
    first(timed).sets.map((t) => [t.id, t.weight, t.seconds]),
    row.sets.map((t) => [t.id, 0, 60]),
  );
  assert.equal(C.workoutStats(timed.active).sets, 1);
  first(timed).sets[1].seconds = 33;
  const returned = swap(backup(timed), bench);
  const expected = C.clone(original);
  first(expected).swapInputs = [first(changed), first(timed)].map(
    ({ exerciseId, mode, perSide, note, sets }) => ({
      exerciseId,
      mode,
      ...(perSide !== undefined ? { perSide } : {}),
      ...(note ? { note } : {}),
      sets: sets.map(({ done, ...values }) => values),
    }),
  );
  assert.deepEqual(returned, expected);
  const again = swap(backup(returned), press);
  assert.deepEqual(first(again).sets, first(changed).sets);
  assert.equal(first(again).perSide, true);
  assert.equal(first(again).note, "靠背 5");
  assert.deepEqual(swap(backup(again), hold), timed);
  const edited = C.clone(timed);
  first(edited).sets.shift();
  first(edited).sets.push(C.initialSet("time"));
  const restored = first(swap(backup(edited), bench));
  assert.deepEqual(restored.sets[0], row.sets[1]);
  assert.equal(restored.sets[1].weight, 70);
  assert.equal(restored.sets[1].seconds, 0);
  first(timed).sets[0].done = true;
  assert.equal(C.workoutStats(timed.active).seconds, 60);
  const partial = swap(timed, bench);
  assert.deepEqual(first(partial).sets, [row.sets[1]]);
  assert.deepEqual(partial.active.exercises[1].sets, [first(timed).sets[0]]);
  assert.equal(C.workoutStats(partial.active).seconds, 60);
  assert.throws(() => swap(s, bench), /其他动作/);
});

test("替补沿用自身的重量和单边方式，只计入原计划项，不冒领同名计划动作", () => {
  let s = C.addExercise(C.startWorkout(C.initialState()), "press", catalog);
  first(s).perSide = true;
  Object.assign(first(s).sets[0], { done: true, weight: 24, reps: 12 });
  s = C.savePlan(C.finishWorkout(s), plan);
  s = swap(C.startPlan(s, plan, catalog), press);
  const row = first(s);
  assert.equal(row.perSide, true);
  assert.deepEqual(
    row.sets.map((t) => [t.weight, t.reps]),
    [
      [24, 12],
      [24, 12],
    ],
  );
  assert.equal(C.completedPlanExercises(plan, s.active), 0);
  row.sets[0].done = true;
  row.sets[0].reps = 0;
  assert.equal(C.completedPlanExercises(plan, s.active), 0);
  row.sets[0].reps = 8;
  assert.equal(C.completedPlanExercises(plan, s.active), 1);
  assert.equal(C.workoutStats(s.active).volume, 192);
  s.active.exercises[1].sets[0].done = true;
  assert.equal(C.completedPlanExercises(plan, s.active), 2);
  const saved = backup(C.finishWorkout(s));
  const w = saved.sessions[0];
  assert.deepEqual(saved.plans[0], plan);
  assert.equal(C.completedPlanExercises(plan, w), 2);
  assert.equal(w.exercises[0].exerciseId, "press");
  assert.equal(w.exercises[0].originalExerciseId, "bench");
  assert.equal(w.exercises[0].originalInputs, undefined);
  assert.equal(
    C.previousByExercise(saved.sessions, w.date).has("bench/weight"),
    false,
  );
});

test("练到一半来回换三种动作，已做组按实际动作保存，独立计划项和配对不变", () => {
  const initial = start();
  const [a, partner] = initial.active.exercises;
  a.sets.push({ ...C.initialSet(), weight: 65, reps: 6 });
  a.sets[0].done = true;
  a.pair = partner.id;
  partner.pair = a.id;
  const planWithRepeat = { exerciseIds: ["bench", "bench", "press"] };
  let s = backup(swap(initial, press));
  const b = first(s);
  assert.equal(b.id, a.id);
  assert.equal(b.pair, partner.id);
  assert.deepEqual(b.sets.map((t) => t.weight), [0, 0]);
  assert.deepEqual(s.active.exercises[1].sets, [a.sets[0]]);
  assert.equal(s.active.exercises[1].pair, undefined);
  assert.deepEqual(s.active.exercises[2], partner);
  b.perSide = true;
  Object.assign(b.sets[0], { done: true, weight: 24, reps: 11 });
  Object.assign(b.sets[1], { weight: 30, reps: 6 });
  s = backup(swap(s, hold));
  assert.equal(first(s).sets.length, 1);
  first(s).sets[0].seconds = 42;
  for (let i = 0; i < 3; i++) {
    s = backup(swap(s, press));
    assert.equal(first(s).perSide, true);
    assert.deepEqual(first(s).sets, b.sets);
    assert.equal(s.active.exercises.length, 3);
    s = backup(swap(s, bench));
    assert.deepEqual(first(s).sets, [a.sets[0], a.sets[2]]);
    assert.equal(first(s).pair, partner.id);
    assert.deepEqual(s.active.exercises.at(-1), partner);
    s = backup(swap(s, hold));
    assert.equal(first(s).sets[0].seconds, 42);
    assert.equal(s.active.exercises.length, 4);
    assert.equal(C.completedPlanExercises(planWithRepeat, s.active), 1);
    assert.equal(C.workoutStats(s.active).sets, 2);
    assert.equal(C.workoutStats(s.active).volume, 824);
  }
  first(s).sets[0].done = true;
  const saved = backup(C.finishWorkout(s));
  const w = saved.sessions[0];
  assert.equal(C.workoutStats(w).seconds, 42);
  assert.equal(C.completedPlanExercises(planWithRepeat, w), 1);
  assert.deepEqual(w.exercises.map((x) => x.exerciseId), ["hold", "bench", "press"]);
  assert.ok(w.exercises.every((e) => !e.originalInputs && !e.swapInputs));
  const copy = C.repeatWorkout(saved, { id: w.id });
  const appended = backup(C.repeatWorkout(copy, { id: w.id, append: true }));
  assert.equal(new Set(appended.active.exercises.map((e) => e.swapSlot)).size, 2);
  assert.notEqual(first(appended).swapSlot, w.exercises[0].swapSlot);
});

test("勾完再换只补一组，切回及单独加练保留本场重量和完成记录", () => {
  const s = start();
  const a = first(s);
  a.sets.forEach((t) => (t.done = true));
  Object.assign(a.sets.at(-1), { weight: 55, reps: 7 });
  const switched = backup(swap(s, press));
  assert.equal(first(switched).sets.length, 1);
  assert.equal(first(switched).sets[0].weight, 0);
  assert.equal(first(switched).sets[0].done, false);
  const returned = swap(switched, bench);
  assert.equal(returned.active.exercises.length, 2);
  assert.deepEqual(first(returned).sets.slice(0, 2), a.sets);
  assert.equal(first(returned).sets[2].weight, 55);
  assert.equal(first(returned).sets[2].reps, 7);
  assert.equal(first(returned).sets[2].done, false);
  const saved = backup(C.finishWorkout(switched));
  assert.equal(saved.sessions[0].exercises.length, 1);
  assert.deepEqual(saved.sessions[0].exercises[0].sets, a.sets);
  assert.equal(C.workoutStats(saved.sessions[0]).volume, 945);
});

test("超级组的两张卡都换掉但尚未用替补训练，保存后配对仍在", () => {
  const s = start();
  const [a, b] = s.active.exercises;
  a.pair = b.id;
  b.pair = a.id;
  a.sets[0].done = true;
  b.sets[0].done = true;
  const swapped = C.substituteExercise(swap(s, hold), b.id, hold);
  const saved = backup(C.finishWorkout(swapped));
  const [first, second] = saved.sessions[0].exercises;
  assert.equal(first.exerciseId, a.exerciseId);
  assert.equal(second.exerciseId, b.exerciseId);
  assert.equal(first.pair, second.id);
  assert.equal(second.pair, first.id);
});

test("计时替补优先使用自己的逐组历史，未练过的器械不带入其他动作的重量", () => {
  const historical = C.addExercise(C.startWorkout(C.initialState()), "hold", catalog);
  Object.assign(first(historical).sets[0], { done: true, seconds: 45 });
  Object.assign(first(historical).sets[1], { done: true, seconds: 31 });
  const s = C.startPlan(C.savePlan(C.finishWorkout(historical), plan), plan, catalog);
  const timed = swap(s, hold);
  assert.deepEqual(first(timed).sets.map((t) => t.seconds), [45, 31]);
  const machine = swap(timed, press);
  assert.deepEqual(first(machine).sets.map((t) => t.weight), [0, 0]);
  assert.deepEqual(first(machine).sets.map((t) => t.reps), [8, 8]);
});

test("照练保留原计划归属，追加到其他计划时只带实际动作和完成组", () => {
  const s = swap(start(), hold);
  first(s).sets[1].done = true;
  const saved = C.finishWorkout(s);
  const id = saved.sessions[0].id;
  const repeated = C.repeatWorkout(saved, { id });
  assert.equal(C.slotId(first(repeated)), "bench");
  assert.equal(first(repeated).exerciseId, "hold");
  assert.equal(first(repeated).sets.length, 1);
  assert.equal(C.completedPlanExercises(plan, repeated.active), 0);
  assert.equal(first(swap(repeated, bench)).sets[0].weight, 70);
  const other = { ...plan, id: "other" };
  const appended = C.repeatWorkout(C.startPlan(saved, other, catalog), {
    id,
    append: true,
  });
  const last = appended.active.exercises.at(-1);
  assert.equal(last.exerciseId, "hold");
  assert.equal(last.originalExerciseId, undefined);
  last.sets[0].done = true;
  assert.equal(C.completedPlanExercises(other, appended.active), 0);
  assert.deepEqual(backup(appended), appended);
});

test("旧版 v1 默认没有替补，备份拒绝重复、越界或归属不明的替补数据", () => {
  const old = C.initialState();
  delete old.substituteGroups;
  assert.deepEqual(backup(old), C.initialState());
  const s = swap(start(), hold);
  for (const groups of [
    null,
    [["a"]],
    [["a", "a"]],
    [
      ["a", "b"],
      ["c", "a"],
    ],
    [["", "a"]],
    [["a", 1]],
    [Array.from({ length: 201 }, (_, i) => String(i))],
  ])
    assert.throws(() => backup({ ...s, substituteGroups: groups }), /备份/);
  for (const corrupt of [
    (e) => delete e.originalExerciseId,
    (e) => (e.originalExerciseId = e.exerciseId),
    (e) => (e.originalInputs.mode = "unknown"),
    (e) => (e.originalInputs.sets[0].weight = -1),
    (e) => e.originalInputs.sets.push(e.originalInputs.sets[0]),
  ]) {
    const invalid = C.clone(s);
    corrupt(first(invalid));
    assert.throws(() => backup(invalid), /备份/);
  }
  first(s).sets[0].done = true;
  const finished = C.finishWorkout(s);
  finished.sessions[0].exercises[0].originalInputs = first(s).originalInputs;
  assert.throws(() => backup(finished), /备份/);
});

test("原有备份能换回，新草稿不允许重复、越界或混淆实际动作及计划归属", () => {
  const old = swap(start(), hold);
  first(old).note = "原动作备注";
  for (const set of first(old).originalInputs.sets) delete set.type;
  const original = first(swap(backup(old), bench));
  assert.equal(original.sets[0].weight, 70);
  assert.equal(original.note, "原动作备注");
  const s = swap(old, press);
  for (const corrupt of [
    (e) => (e.swapInputs = null),
    (e) => e.swapInputs.push(e.swapInputs[0]),
    (e) => (e.swapInputs[0].exerciseId = e.exerciseId),
    (e) => (e.swapInputs[0].exerciseId = e.originalExerciseId),
    (e) => (e.swapInputs[0].perSide = true),
    (e) => (e.swapInputs[0].sets[0].seconds = -1),
    (e) => (e.swapInputs[0].sets[0].type = "unknown"),
    (e) => (e.swapSlot = ""),
  ]) {
    const invalid = C.clone(s);
    corrupt(first(invalid));
    assert.throws(() => backup(invalid), /备份/);
  }
  first(s).sets[0].done = true;
  const split = swap(s, hold);
  split.active.exercises[1].originalExerciseId = "wrong";
  assert.throws(() => backup(split), /备份/);
  const finished = C.finishWorkout(s);
  finished.sessions[0].exercises[0].swapInputs = first(s).swapInputs;
  assert.throws(() => backup(finished), /备份/);
});
