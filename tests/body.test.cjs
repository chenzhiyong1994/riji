const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("../app/src/main/assets/core.js");

test("身体记录可分别测量四项数据，同日补录不丢失旧值，备份保持兼容", () => {
  const old = C.initialState();
  old.bodyLogs = [{ id: "old-body", date: "2025-01-01", weight: 72, waist: 0 }];
  assert.deepEqual(C.importBackup(C.exportBackup(old)), old);
  let state = C.saveBodyLog(old, {
    date: "2025-02-01",
    height: "175.5",
    weight: "70.5",
  });
  const id = state.bodyLogs[0].id;
  state = C.saveBodyLog(state, {
    date: "2025-02-01",
    bodyFat: "18.2",
    weight: "",
    waist: "81",
  });
  assert.deepEqual(state.bodyLogs[0], {
    id,
    date: "2025-02-01",
    height: 175.5,
    weight: 70.5,
    bodyFat: 18.2,
    waist: 81,
  });
  assert.equal(state.bodyLogs.length, 2);
  assert.deepEqual(C.importBackup(C.exportBackup(state)), state);
  assert.equal(old.bodyLogs.length, 1);
});

test("编辑可清空未测项目，日期冲突和非法数据不会改变已有记录", () => {
  let state = C.saveBodyLog(C.initialState(), {
    date: "2025-02-01",
    weight: 70,
    height: 175,
  });
  state = C.saveBodyLog(state, { date: "2025-02-02", bodyFat: 18 });
  const firstId = state.bodyLogs[1].id;
  const edited = C.saveBodyLog(state, {
    id: firstId,
    date: "2025-01-31",
    weight: 69.5,
    height: "",
  });
  assert.equal(edited.bodyLogs[0].id, firstId);
  assert.equal(edited.bodyLogs[0].height, undefined);
  assert.equal(edited.bodyLogs[0].weight, 69.5);
  const before = JSON.stringify(state);
  for (const input of [
    { id: firstId, date: "2025-02-02", weight: 70 },
    { id: "missing", date: "2025-02-03", weight: 70 },
    { date: "2025-02-30", weight: 70 },
    { date: "2025-02-03" },
    { date: "2025-02-03", bodyFat: 101 },
    { date: "2025-02-03", height: -1 },
    { date: "2025-02-03", weight: 0 },
    { date: "2025-02-03", waist: Infinity },
    { date: "2025-02-03", weight: true },
  ])
    assert.throws(() => C.saveBodyLog(state, input));
  assert.equal(JSON.stringify(state), before);
  for (const patch of [
    { height: "175" },
    { height: 301 },
    { bodyFat: 101 },
    { bodyFat: -1 },
  ]) {
    const invalid = C.clone(state);
    Object.assign(invalid.bodyLogs[0], patch);
    assert.throws(() => C.importBackup(C.exportBackup(invalid)));
  }
});

test("趋势按测量日期排序和筛选，不把漏测项算成零，变化只比较范围内数据", () => {
  let state = C.initialState();
  for (const input of [
    { date: "2025-03-31", weight: 70, bodyFat: 18.2 },
    { date: "2025-02-28", weight: 80 },
    { date: "2025-03-01", weight: 75 },
    { date: "2025-03-02", weight: 72 },
    { date: "2025-03-20", height: 175 },
  ])
    state = C.saveBodyLog(state, input);
  const recent = C.bodyTrend(state, "weight", 30, "2025-03-31");
  assert.deepEqual(
    recent.entries.map(({ date, value }) => [date, value]),
    [
      ["2025-03-02", 72],
      ["2025-03-31", 70],
    ],
  );
  assert.equal(recent.change, -2);
  assert.equal(C.bodyTrend(state, "weight").change, -10);
  const fat = C.bodyTrend(state, "bodyFat");
  assert.equal(fat.entries.length, 1);
  assert.equal(fat.change, null);
  assert.equal(C.bodyTrend(state, "waist").latest, null);
  assert.throws(() => C.bodyTrend(state, "invalid"));
});
