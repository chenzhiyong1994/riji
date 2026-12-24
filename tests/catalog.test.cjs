const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const vm = require("node:vm");
const C = require("../app/src/main/assets/core.js");
const fs = require("node:fs"),
  path = require("node:path");
const assets = path.resolve(__dirname, "../app/src/main/assets");
const text = fs.readFileSync(path.join(assets, "catalog.js"), "utf8");
const entries = JSON.parse(
  text.replace(/^window\.MOVEMENTS\s*=\s*/, "").replace(/;\s*$/, ""),
);
const legacy = JSON.parse(
  fs
    .readFileSync(path.join(assets, "legacy-catalog.js"), "utf8")
    .replace(/^[\s\S]*?window\.LEGACY_MOVEMENTS\s*=\s*/, "")
    .replace(/;\s*$/, ""),
);

test("内置库扩至 503 项，全部旧编号与记录方式保留且无旧配图引用", () => {
  assert.equal(entries.length, 503);
  assert.equal(new Set(entries.map((e) => e.name)).size, entries.length);
  assert.equal(legacy.length, 938);
  const all = [...entries, ...legacy];
  assert.equal(new Set(all.map((e) => e.id)).size, 1441);
  const existing = all.filter((e) => !e.id.startsWith("owngym-"));
  assert.equal(existing.length, 1201);
  const digest = (items) =>
    createHash("sha256").update(JSON.stringify(items)).digest("hex");
  assert.equal(
    digest(existing.map((e) => [e.id, e.mode]).sort()),
    "bfd9f53b4fbfb8dbf116fbb63830841c80675e67d81cd273bda3163fa4e126cc",
  );
  assert.equal(
    digest(
      entries
        .slice(0, 120)
        .map(({ id, name, category, equipment, mode }) => [
          id,
          name,
          category,
          equipment,
          mode,
        ]),
    ),
    "4158a308a6a54a5a09a9eb77b144e88683b0d92d40762d9c5485595c23ed0d4b",
  );
  // 30 项从旧库恢复，10 项首次入库。仅对升级前的 ID 和计量方式核对基线。
  const added = new Set([
    "incline-dumbbell-row",
    "barbell-reverse-lunge",
    "landmine-squat",
    "dumbbell-romanian-deadlift",
    "dumbbell-sumo-squat",
    "dumbbell-preacher-curl",
    "zottman-curl",
    "cable-hammer-curl",
    "landmine-press",
    "weighted-crunch",
  ]);
  const previous = existing
    .filter((e) => !added.has(e.id))
    .map((e) => [e.id, e.mode])
    .sort();
  assert.equal(previous.length, 1191);
  assert.equal(
    digest(previous),
    "82e4cde60c023b590f120417ed33f71418badaa70610c2ad7b71e6f251d71fda",
  );
  assert.equal(legacy.find((e) => e.id === "plan-king").mode, "weight");
  assert.equal(entries.find((e) => e.id === "plank_recorder").mode, "time");
  assert.ok(entries.slice(80, 120).every((e) => e.mode === "weight"));
  assert.ok(
    !entries.some((e) => /杰弗森深蹲|Tabata|TRX|布拉德福德/.test(e.name)),
  );
  for (const id of [
    "benchpress",
    "squat",
    "pulldown",
    "romaniadeadlift",
    "sit_cable_row",
    "shoulderpress",
    "dumbbellcurl",
    "vbar_pulldown",
    "landmine-squat",
    "machine_tricep_extendsion",
    "cable-hammer-curl",
    "Sled-45-Calf-Press_Calves",
    "15451201-Barbell-full-Zercher-Squat_Thighs.gif",
    "owngym-banded-dead-bug",
  ])
    assert.ok(
      entries.some((e) => e.id === id),
      `缺少常用动作 ${id}`,
    );
  for (const e of all) {
    assert.ok(e.name && e.category);
    for (const field of ["image", "thumb", "media"])
      assert.equal(e[field], undefined, e.id + ":" + field);
  }
  assert.equal(entries.find((e) => e.id === "benchpress").name, "杠铃卧推");
  assert.equal(
    entries.find(
      (e) => e.id === "21411301-Walk-Elliptical-Cross-Trainer_Cardio_180",
    ).mode,
    "time",
  );
});

test("恢复常用的动作仍能承接旧计划、收藏和同一编号的历史重量", () => {
  const id = "36801201.mp4";
  const old = { id, name: "壶铃甩", category: "臀部", mode: "weight" };
  let state = C.initialState();
  state.plans.push({ id: "k", name: "壶铃训练", exerciseIds: [id] });
  state.favorites.push(id);
  state = C.startPlan(state, state.plans[0], [old]);
  const exercise = state.active.exercises[0];
  state = C.updateSet(state, exercise.id, exercise.sets[0].id, {
    weight: 16,
    reps: 12,
    done: true,
  });
  state = C.importBackup(C.exportBackup(C.finishWorkout(state)));
  const catalog = C.exerciseCatalog(state, entries, legacy);
  assert.equal(catalog.legacy.length, 0);
  assert.equal(
    catalog.library.find((e) => e.id === state.favorites[0]).name,
    "壶铃摆动",
  );
  state = C.startPlan(state, state.plans[0], catalog.all);
  assert.equal(state.sessions[0].exercises[0].name, "壶铃甩");
  assert.equal(state.active.exercises[0].name, "壶铃摆动");
  assert.equal(state.active.exercises[0].sets[0].weight, 16);
});

test("常用动作扩容后可用中文别名、英文、全拼和首字母检索", () => {
  const context = { window: {}, TrainCore: C };
  vm.runInNewContext(
    fs.readFileSync(path.join(assets, "library.js"), "utf8"),
    context,
  );
  const { matches, rank } = context.window.RijiLibrary;
  const byId = new Map(entries.map((e) => [e.id, e]));
  for (const { id, name } of require("../scripts/owngym.json")) {
    assert.ok(matches(byId.get(id), name), name);
  }
  const state = C.initialState();
  state.favorites = ["squat"];
  const squats = entries.filter((e) => matches(e, "squat"));
  assert.ok(squats.length > 20);
  assert.equal(rank(squats, state, "")[0].id, "squat");
  for (const query of ["泽奇深蹲", "Zercher Squat"]) {
    assert.equal(rank(squats, state, "", query)[0].name, "泽奇深蹲");
    assert.equal(rank(squats, state, "收藏", query).length, 1);
  }
  for (const [name, queries] of [
    ["壶铃摆动", ["壶铃甩", "Kettlebell Swing", "hulingbaidong", "hlbd"]],
    [
      "地雷杆深蹲",
      ["地雷管深蹲", "Landmine Squat", "dileiganshendun", "dlgsd"],
    ],
    ["绳索高位伐木", ["绳索伐木", "Cable Woodchop", "ssgwfm"]],
    [
      "史密斯机保加利亚分腿蹲",
      ["保加利亚蹲", "Bulgarian Split Squat", "bjlyftd"],
    ],
    ["绳索抗旋转推", ["帕洛夫推", "Pallof Press", "kangxuanzhuantui"]],
    ["泽奇深蹲", ["Zercher Squat", "zeqishendun", "zqsd"]],
    ["吊环俯卧撑", ["Ring Push-Up", "diaohuanfuwocheng", "dhfwc"]],
  ]) {
    const entry = entries.find((e) => e.name === name);
    for (const query of queries)
      assert.ok(matches(entry, query), name + " " + query);
  }
});
