const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("../app/src/main/assets/core.js");
const J = require("../app/src/main/assets/journey.js");

function workout(id, date, weight = 40, extra = {}) {
  return {
    id,
    date,
    title: id,
    startedAt: Date.parse(date),
    endedAt: Date.parse(date) + 120000,
    notes: "",
    exercises: [
      {
        exerciseId: "bench",
        name: "卧推",
        mode: "weight",
        sets: [
          { done: true, weight, reps: 8, seconds: 0, type: "normal" },
          { done: false, weight: 999, reps: 8, seconds: 0, type: "normal" },
        ],
      },
    ],
    ...extra,
  };
}

test("长卷只读取已保存训练，按日期排列，同日训练独立，休息和实际突破可回看", () => {
  const state = C.initialState();
  state.active = workout("进行中", "2026-07-01", 100);
  state.sessions = [
    workout("回来", "2026-06-25", 45),
    workout("第二次", "2026-06-02", 45),
    workout("同日", "2026-06-02", 42, {
      startedAt: Date.parse("2026-06-02") + 1000,
    }),
    workout("首次", "2026-06-01"),
  ];
  const before = JSON.stringify(state);
  const entries = J.entries(state);
  assert.deepEqual(
    entries.map((x) => x.session.id),
    ["首次", "第二次", "同日", "回来"],
  );
  assert.equal(entries[0].milestone, "从这里出发");
  assert.equal(entries[1].milestone, "记住这次突破");
  assert.equal(entries[1].achievement, "卧推 · 45 kg");
  assert.equal(entries[2].milestone, "");
  assert.equal(entries[3].milestone, "回来，接着走");
  assert.equal(entries[3].breakDays, 22);
  assert.equal(entries[0].stats.volume, 320);
  assert.equal(JSON.stringify(state), before);
  assert.deepEqual(J.entries(C.initialState()), []);
});

test("长记录分卷不丢失，同日顺序稳定，新增训练不移动已存在的节点", () => {
  const state = C.initialState();
  state.sessions = Array.from({ length: 49 }, (_, i) =>
    workout(`训练-${i}`, "2026-06-01", 40, { startedAt: i + 1 }),
  );
  const all = J.entries(state),
    first = J.chapter(all, 0),
    last = J.chapter(all, 2);
  assert.equal(first.records.length, 24);
  assert.equal(last.records.length, 1);
  assert.equal(last.records[0].ordinal, 49);
  assert.equal(first.records[9].milestone, "已经走过 10 次");
  const total = [0, 1, 2].flatMap((i) =>
    J.chapter(all, i).records.map((r) => r.session.id),
  );
  assert.equal(new Set(total).size, 49);
  const oldPoint = last.points[0];
  state.sessions.push(workout("新增", "2026-06-02"));
  assert.deepEqual(J.chapter(J.entries(state), 2).points[0], oldPoint);
  assert.equal(J.chapter(all, 99).index, 2);
});
