const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const guides = require("../app/src/main/assets/exercise-guidance.js");
const entries = JSON.parse(
  fs
    .readFileSync("app/src/main/assets/catalog.js", "utf8")
    .replace(/^window\.MOVEMENTS\s*=\s*/, "")
    .replace(/;\s*$/, ""),
);

test("503 个内置动作各有发力、要点和误区，说明不会错绑旧动作或遗漏变式", () => {
  assert.equal(entries.length, 503);
  assert.deepEqual(Object.keys(guides).sort(), entries.map((e) => e.id).sort());
  const distinct = new Set();
  for (const e of entries) {
    const g = guides[e.id];
    assert.equal(g.steps.length, 3, e.name);
    assert.equal(g.mistakes.length, 2, e.name);
    for (const mistake of g.mistakes)
      assert.match(
        mistake,
        /^[^：]+：.+$/,
        e.name + " 必须能分别展示误区和纠正办法",
      );
    for (const text of [g.focus, ...g.steps, ...g.mistakes]) {
      assert.equal(typeof text, "string", e.name);
      assert.ok(text.trim().length >= 8 && text.length <= 180, e.name);
    }
    distinct.add(JSON.stringify(g));
  }
  assert.equal(
    distinct.size,
    entries.length,
    "变式须有对应说明，不能用整段通用话术替代",
  );
});

test("动作说明区分滑轮高度、器械支撑和运动方向", () => {
  const steps = (name) =>
    guides[entries.find((e) => e.name === name).id].steps.join("");
  assert.match(steps("平板绳索夹胸"), /低位滑轮/);
  assert.match(steps("绳索交叉反向飞鸟"), /滑轮调至肩高/);
  assert.match(steps("绳索侧平举"), /绳索在身前交叉/);
  assert.match(steps("哑铃牧师凳弯举"), /双手各握一只哑铃/);
  assert.match(steps("器械臂屈伸"), /向下推把手/);
  assert.match(steps("器械弯举"), /把手向肩前/);
});
