const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("../app/src/main/assets/core.js");
const F = require("../app/src/main/assets/footprint.js");
const J = require("../app/src/main/assets/journey.js");
function example(id, date, kg = 50, reps = 8, mode = "weight", time = 0) {
  const t = Date.parse(date);
  return {
    id,
    date,
    title: "训练 " + id,
    startedAt: t,
    endedAt: t + 900000,
    notes: "私人感受",
    exercises: [
      {
        id: "e",
        exerciseId: "bench",
        name: "卧推",
        category: "胸",
        mode,
        sets: [
          {
            id: "s",
            weight: kg,
            reps,
            done: true,
            type: "normal",
            seconds: time,
          },
        ],
      },
    ],
  };
}
test("日、月、年与长卷共享同日多练、补录后的突破及真实休息日", () => {
  const s = C.initialState();
  const older = example("a", "2024-02-12");
  const first = example("b", "2024-02-29", 55);
  const next = example("c", "2024-02-29", 55, 9);
  next.startedAt += 1000;
  next.endedAt += 1000;
  s.sessions = [next, older, first];
  s.active = example("active", "2024-03-01", 70);
  const before = JSON.stringify(s);
  const day = F.summary(s, "2024-02-29");
  assert.deepEqual(
    [
      day.days,
      day.count,
      day.sets,
      day.reps,
      day.duration,
      day.volume,
      day.prCount,
    ],
    [1, 2, 2, 17, 1800, 935, 2],
  );
  assert.equal(day.byDay["2024-02-29"].prCount, 2);
  assert.deepEqual(F.summary(s, "2024-02"), F.summary(s, "2024"));
  assert.deepEqual(F.summary(s, "2024").activeDates, [
    "2024-02-12",
    "2024-02-29",
  ]);
  assert.doesNotMatch(day.safeMilestones.join(""), /卧推|私人|55 kg/);
  assert.match(day.milestones.join(""), /间隔 16 天/);
  assert.match(F.highlights(s, "b")[0], /55 kg.*重量新纪录/);
  assert.match(F.highlights(s, "c")[0], /同重量多做 1 次/);
  assert.equal(J.entries(s)[2].achievement, F.highlights(s, "c")[0]);
  assert.equal(JSON.stringify(s), before);
  s.sessions.splice(1, 1);
  assert.deepEqual(F.highlights(s, "b"), []);
});
test("热身组参与训练容量，未勾和无效组剔除，热身不产生突破", () => {
  const s = C.initialState();
  s.sessions = [
    example("first", "2024-02-01"),
    example("second", "2024-02-02", 60, 0),
  ];
  const e = s.sessions[1].exercises[0];
  e.sets.push(
    { ...e.sets[0], id: "warm", weight: 80, reps: 3, type: "warmup" },
    { ...e.sets[0], id: "unchecked", weight: 100, reps: 8, done: false },
  );
  assert.equal(F.summary(s, "2024-02-02").volume, 240);
  assert.deepEqual(F.highlights(s, "second"), []);
  e.sets.push({ ...e.sets[0], id: "ok", weight: 60, reps: 8 });
  assert.equal(F.summary(s, "2024").prCount, 1);
  const rows = F.entries(s);
  const trend = F.exerciseTrend(
    rows,
    JSON.stringify(["bench", "weight"]),
    "50",
  );
  assert.deepEqual(trend.loads, [60, 50]);
  assert.deepEqual(
    trend.points.map((p) => p.value),
    [8],
  );
});
test("计时、计次独立比较，新动作首次、无效数据不产生虚构个人纪录", () => {
  const s = C.initialState();
  s.sessions = [
    example("start", "2026-01-01", 0, 0, "time", 60),
    example("next", "2026-01-02", 0, 0, "time", 90),
    example("r1", "2026-01-03", 0, 10, "reps"),
    example("r2", "2026-01-04", 0, 11, "reps"),
    example("zero", "2026-01-05", 0, 10, "time", 0),
  ];
  const stat = F.summary(s, "2026");
  assert.deepEqual(
    [stat.seconds, stat.reps, stat.sets, stat.prCount, stat.volume],
    [150, 21, 4, 2, 0],
  );
  assert.match(F.highlights(s, "next")[0], /90 秒/);
  assert.match(F.highlights(s, "r2")[0], /11 次/);
  assert.deepEqual(F.highlights(s, "start"), []);
  assert.deepEqual(F.highlights(s, "zero"), []);
});
test("滚动窗口含当天，跨闰年按日历年计算，月相周期归一", () => {
  const rows = F.entries({
    sessions: [
      example("a", "2024-02-29"),
      example("b", "2024-03-01"),
      example("c", "2025-03-01"),
    ],
  });
  assert.equal(F.range(rows, "year", "2024-02-29").from, "2023-03-01");
  assert.equal(F.range(rows, "year", "2024-03-01").days, 366);
  assert.equal(F.range(rows, "year", "2025-02-28").rows.length, 2);
  assert.equal(F.range(rows, "7", "2024-03-06").rows.length, 2);
  assert.equal(F.range(rows, "7", "2024-03-07").rows.length, 1);
  assert.equal(F.range(rows, "30", "2024-03-06").rows.length, 2);
  assert.equal(F.range(rows, "all", "2024-03-06").rows.length, 2);
  assert.ok(F.moon("1980-02-29").phase >= 0 && F.moon("1980-02-29").phase < 1);
  assert.equal(F.moon("2000-01-06").label, "新月");
  assert.deepEqual(F.summary({ sessions: [] }, "2026").safeMilestones, []);
});
