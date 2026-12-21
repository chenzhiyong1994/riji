const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("../app/src/main/assets/core.js");

const day = "2024-02-29";
function saved(id, hour) {
  const startedAt = Date.parse(day) + hour * 3600000;
  const set = {
    id: "one",
    done: true,
    seconds: 0,
    weight: 37.5,
    reps: 9,
    type: "warmup",
    effort: "RPE 8",
  };
  return {
    id,
    startedAt,
    endedAt: startedAt + 900000,
    date: day,
    title: id,
    planId: "old-plan",
    notes: "当天的状态",
    feeling: "适中",
    photo: "data:image/jpeg;base64,AAAA",
    exercises: [
      {
        id: "a",
        name: "哑铃卧推",
        exerciseId: "dumbellpress",
        category: "胸",
        mode: "weight",
        perSide: true,
        restSeconds: 120,
        note: "座椅 3 档",
        pair: "b",
        sets: [set, { ...set, id: "two", weight: 25, type: "drop" }],
      },
      {
        id: "b",
        name: "平板支撑",
        exerciseId: "plank_recorder",
        category: "核心",
        mode: "time",
        pair: "a",
        restSeconds: 0,
        sets: [{ ...set, weight: 0, type: "normal", seconds: 40, reps: 0 }],
      },
      {
        id: "c",
        name: "自定动作",
        exerciseId: "retired-id",
        category: "腿",
        mode: "reps",
        sets: [{ ...set, weight: 0, type: "normal", reps: 15 }],
      },
    ],
  };
}

test("照练直接复制选定历史，保留单边、超级组和动作备注，清空个人感受与完成状态", () => {
  const state = C.initialState();
  state.sessions = [saved("后来", 18), saved("清晨", 7)];
  state.sessions[0].exercises[0].sets[0].weight = 60;
  const snapshot = JSON.stringify(state);
  const result = C.repeatWorkout(state, { id: "清晨" });
  const w = result.active;
  assert.equal(w.date, C.dateKey());
  assert.equal(w.title, "清晨");
  assert.equal(w.planId, "old-plan");
  assert.notEqual(w.id, "清晨");
  assert.equal(w.notes, "");
  assert.equal(w.endedAt, null);
  assert.equal(w.photo, undefined);
  assert.equal(w.feeling, undefined);
  const [a, b, c] = w.exercises;
  assert.equal(a.pair, b.id);
  assert.equal(b.pair, a.id);
  assert.equal(a.note, "座椅 3 档");
  assert.equal(a.restSeconds, 120);
  assert.equal(b.restSeconds, 0);
  assert.equal(a.perSide, true);
  assert.equal(C.displayWeight(a, a.sets[0].weight), 18.75);
  assert.equal(b.sets[0].seconds, 40);
  assert.equal(c.exerciseId, "retired-id");
  assert.equal(c.sets[0].reps, 15);
  assert.deepEqual(
    a.sets.map((s) => s.type),
    ["warmup", "drop"],
  );
  for (const t of w.exercises.flatMap((e) => e.sets)) {
    assert.equal(t.done, false);
    assert.equal(t.effort, undefined);
    assert.ok(!["one", "two"].includes(t.id));
  }
  assert.equal(C.workoutStats(w).sets, 0);
  assert.deepEqual(C.importBackup(C.exportBackup(result)), result);
  a.sets[0].weight = 100;
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(state.sessions[1].exercises[0].sets[0].weight, 37.5);
});

test("整天照练按照开练顺序拼接，同一天不同场次的同名动作和重复编号各自独立", () => {
  const state = C.initialState();
  state.sessions = [saved("下午", 16), saved("上午", 9)];
  state.sessions[0].exercises[0].sets[0].weight = 50;
  const result = C.repeatWorkout(state, { day });
  const [first, second, , fourth, fifth] = result.active.exercises;
  assert.equal(result.active.exercises.length, 6);
  assert.equal(result.active.planId, undefined);
  assert.equal(first.sets[0].weight, 37.5);
  assert.equal(fourth.sets[0].weight, 50);
  assert.equal(first.pair, second.id);
  assert.equal(fourth.pair, fifth.id);
  assert.notEqual(second.id, fifth.id);
  assert.deepEqual(C.restore(C.serialize(result)), result);
});

test("已有训练只允许明确追加到今天，保留已完成组、原计划、休息计时和备注", () => {
  const initial = C.initialState();
  initial.sessions = [saved("练腿", 9)];
  const state = C.repeatWorkout(initial, { id: "练腿" });
  state.active.notes = "今天的备注";
  state.active.exercises[0].sets[0].done = true;
  state.timer = {
    duration: 90,
    paused: 32,
    endsAt: Date.now(),
    setId: state.active.exercises[0].sets[0].id,
  };
  const snapshot = C.clone(state);
  assert.throws(() => C.repeatWorkout(state, { day }), /已有进行中的训练/);
  const result = C.repeatWorkout(state, { day, append: true });
  assert.deepEqual(state, snapshot);
  assert.equal(result.active.exercises.length, 6);
  assert.equal(C.workoutStats(result.active).sets, 1);
  assert.deepEqual(result.timer, state.timer);
  assert.deepEqual(
    { ...result.active, exercises: result.active.exercises.slice(0, 3) },
    state.active,
  );
  assert.deepEqual(C.restore(C.serialize(result)), result);
  state.active.date = "2000-12-21";
  assert.throws(() => C.repeatWorkout(state, { day, append: true }), /今天/);
});

test("来源不存在、没有有效完成组或复制超限均不写入部分训练", () => {
  const state = C.initialState();
  assert.throws(() => C.repeatWorkout(state, { id: "无记录" }), /没有找到/);
  const w = saved("旧记录", 9);
  state.sessions = [w];
  w.exercises = [];
  assert.throws(() => C.repeatWorkout(state, { day }), /已完成组/);
  const e = saved("其他", 6).exercises[0];
  w.exercises = Array.from({ length: 200 }, (_, i) => ({ ...e, id: "el" + i }));
  state.sessions.push(saved("超过上限", 11));
  assert.throws(() => C.repeatWorkout(state, { day }), /200/);
  assert.equal(state.active, null);
  assert.equal(state.sessions[0].exercises.length, 200);
});
