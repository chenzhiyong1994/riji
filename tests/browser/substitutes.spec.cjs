const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");

const action = (p, a) => p.locator(`[data-action="${a}"]`).first();
const tap = (p, a) => action(p, a).click();
const pick = (p, id) =>
  p.locator(`[data-action=pick][data-id="${id}"]`).click();
const read = (p) =>
  p.evaluate(() => JSON.parse(localStorage.getItem("jilian-state")));
const plan = {
  id: "push",
  name: "推力训练",
  exerciseIds: ["benchpress", "machinepress"],
  targets: {
    benchpress: { weight: 60, sets: 4, reps: 8, seconds: 0, restSeconds: 45 },
  },
};

async function visit(p, active = true) {
  const catalog = [
    { id: "benchpress", name: "杠铃卧推", category: "胸" },
    { id: "dumbellpress", name: "哑铃卧推", category: "胸" },
    { id: "machinepress", name: "器械推胸", category: "胸" },
  ];
  let s = C.savePlan(C.initialState(), plan);
  s.settings.fastStart = true;
  s.settings.restSeconds = 90;
  if (active) {
    s = C.addExercise(C.startWorkout(s), "dumbellpress", catalog);
    const prior = s.active.exercises[0];
    prior.perSide = true;
    Object.assign(prior.sets[0], { weight: 40, reps: 10, done: true });
    s = C.startPlan(C.finishWorkout(s), plan, catalog);
    const [a, b] = s.active.exercises;
    a.pair = b.id;
    b.pair = a.id;
  }
  await p.addInitScript((state) => {
    if (!localStorage.getItem("jilian-state"))
      localStorage.setItem("jilian-state", JSON.stringify(state));
  }, s);
  await p.goto("/");
  return s;
}

test("替补保留 7 组与超级组，结算按计划计数，历史与重量按实际动作记录", async ({
  page: p,
}) => {
  const initial = await visit(p);
  const card = p.locator(".exercise-card").first();
  await tap(card, "exerciseMenu");
  await tap(p, "swap");
  await expect(
    p.locator('[data-action=pick][data-id="benchpress"]'),
  ).toHaveCount(0);
  await pick(p, "dumbellpress");
  await expect(p.locator("#remember-swap")).toBeChecked();
  await tap(p, "confirmPicker");
  await p.reload();
  await expect(p.locator(".exercise-card")).toHaveCount(2);
  await expect(p.locator("#running-summary")).toContainText("0 / 7 组");
  await expect(card.locator("h3")).toHaveText("哑铃卧推");
  await expect(card).toContainText("替代「杠铃卧推」");
  await expect(card).toContainText(
    "超级组 · 胸 · 原计划 4 组 × 8 次 · 45 秒休息",
  );
  await expect(action(card, "usePrevious")).toHaveText("20×10");
  await expect(card.locator("[data-field=weight]").first()).toHaveValue("20");
  await expect(card.locator("[data-field=reps]").first()).toHaveValue("10");
  const { active, substituteGroups } = await read(p);
  expect(active.exercises[0].id).toBe(initial.active.exercises[0].id);
  expect(active.exercises[1]).toEqual(initial.active.exercises[1]);
  expect(substituteGroups).toEqual([["benchpress", "dumbellpress"]]);
  await tap(card, "toggleSet");
  await expect(p.locator("#running-summary")).toContainText("1 / 7 组");
  await expect(action(card, "quickSwap")).toBeVisible();
  await tap(card, "exerciseMenu");
  await expect(action(p, "swap")).toBeEnabled();
  await tap(p, "close");
  await tap(p, "finish");
  await tap(p, "confirmFinish");
  await expect(p.locator(".finish-page")).toContainText(
    "完成计划中的 1 / 2 个动作",
  );
  const state = await read(p);
  expect(state.plans).toEqual([plan]);
  expect(state.sessions[0].exercises).toHaveLength(1);
  expect(state.sessions[0].exercises[0]).toMatchObject({
    exerciseId: "dumbellpress",
    originalExerciseId: "benchpress",
  });
  expect(C.workoutStats(state.sessions[0]).volume).toBe(400);
  await tap(p, "saveAsPlan");
  await expect(p.locator(".plan-toggle").first()).toContainText("杠铃卧推");
  await expect(p.locator(".plan-toggle").first()).toContainText("60 kg");
  await tap(p, "close");
  await tap(p, "dismissSummary");
  await p
    .locator('[data-action=session][data-id="' + state.sessions[0].id + '"]')
    .first()
    .click();
  await expect(p.locator(".saved-exercise h3")).toHaveText("哑铃卧推");
  await expect(p.locator(".saved-exercise")).toContainText("替代「杠铃卧推」");
});

test("计划中多选互为替补，取消不写入，训练中可连续切换、换回与清空", async ({
  page: p,
}) => {
  await visit(p, false);
  for (const save of [false, true]) {
    await tap(p, "plan");
    await tap(p, "editPlan");
    await tap(p, "togglePlanTarget");
    await tap(p, "manageSubstitutes");
    await pick(p, "dumbellpress");
    await pick(p, "incline-benchpress");
    await tap(p, "confirmPicker");
    await expect(action(p, "manageSubstitutes")).toContainText(
      "哑铃卧推、上斜杠铃卧推",
    );
    expect((await read(p)).substituteGroups).toEqual([]);
    await tap(p, save ? "savePlan" : "close");
  }
  await p.reload();
  await tap(p, "startSuggested");
  const first = p.locator("[data-field=weight]").first();
  await first.fill("47.5");
  await first.blur();
  for (const id of ["dumbellpress", "incline-benchpress", "benchpress"]) {
    await tap(p, "quickSwap");
    const top = p.locator("#picker-results button").first();
    await expect(top).toContainText(
      id === "dumbellpress" ? "同组替补" : "原动作",
    );
    await pick(p, id);
    await tap(p, "confirmPicker");
    await expect(p.locator("#running-summary")).toContainText("0 / 7 组");
  }
  await expect(first).toHaveValue("47.5");
  await tap(p, "quickSwap");
  await tap(p, "manageSubstitutes");
  await tap(p, "unpick");
  await tap(p, "unpick");
  await expect(action(p, "confirmPicker")).toHaveText("清空替补组");
  await tap(p, "confirmPicker");
  await expect(p.getByRole("dialog")).toHaveAccessibleName("替补动作");
  expect((await read(p)).substituteGroups).toEqual([]);
});

test("窄屏并排添加，单次替补在键盘高度下仍能取消记忆", async ({ page: p }) => {
  await visit(p);
  for (const width of [320, 360, 412]) {
    await p.setViewportSize({ width, height: 740 });
    const add = p.locator(".workout-add button");
    await expect(add).toHaveText(["添加动作", "从历史追加动作"]);
    const [a, b] = await add.evaluateAll((nodes) =>
      nodes.map((n) => n.getBoundingClientRect()),
    );
    expect(a.top).toBe(b.top);
    expect(a.right).toBeLessThan(b.left);
    expect(b.right).toBeLessThanOrEqual(width);
    expect(a.height).toBeGreaterThanOrEqual(44);
    expect(b.height).toBeLessThanOrEqual(50);
  }
  await expect(p.locator("#workout-notes")).toHaveCount(0);
  await tap(p, "quickSwap");
  await pick(p, "dumbellpress");
  await p.setViewportSize({ width: 320, height: 354 });
  await expect(p.locator("#remember-swap")).toBeInViewport({ ratio: 1 });
  await expect(action(p, "confirmPicker")).toBeInViewport({ ratio: 1 });
  await p.locator("#remember-swap").uncheck();
  await tap(p, "confirmPicker");
  expect((await read(p)).substituteGroups).toEqual([]);
  await tap(p, "quickSwap");
  await expect(action(p, "pick")).toHaveAttribute("data-id", "benchpress");
});

test("器械占用时点卡片上的动作名直切，勾组前后来回切换、重启和结算都按实际动作记", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 700 });
  const initial = await visit(p);
  const saved = C.setSubstitutes(initial, "benchpress", [
    "dumbellpress",
    "incline-benchpress",
  ]);
  await p.evaluate(
    (s) => localStorage.setItem("jilian-state", JSON.stringify(s)),
    saved,
  );
  await p.reload();
  const card = p.locator(".exercise-card").first();
  const swap = async (id) => {
    await card
      .locator('[data-action=switchExercise][data-target="' + id + '"]')
      .click();
    await expect(p.getByRole("dialog")).toHaveCount(0);
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      320,
    );
  };
  const weight = card.locator("[data-field=weight]").first(),
    reps = card.locator("[data-field=reps]").first();
  await swap("dumbellpress");
  await expect(weight).toHaveValue("20");
  await expect(reps).toHaveValue("10");
  await weight.fill("22.5");
  await reps.fill("12");
  await reps.blur();
  await swap("incline-benchpress");
  await expect(weight).toHaveValue("0");
  await p.reload();
  await swap("benchpress");
  await expect(weight).toHaveValue("60");
  await expect(reps).toHaveValue("8");
  await swap("dumbellpress");
  await expect(weight).toHaveValue("22.5");
  await expect(reps).toHaveValue("12");
  await tap(card, "toggleSet");
  await swap("benchpress");
  await expect(card.locator(".set-row:not(.labels)")).toHaveCount(3);
  await expect(weight).toHaveValue("60");
  await tap(card, "toggleSet");
  await p.reload();
  await swap("dumbellpress");
  await expect(card.locator(".set-row.done")).toHaveCount(1);
  await expect(weight).toHaveValue("22.5");
  await expect(p.locator("#running-summary")).toContainText("2 / 7 组");
  await expect(p.locator("#running-summary")).toContainText("1,020 kg");
  await tap(p, "finish");
  await tap(p, "confirmFinish");
  const s = await read(p);
  expect(
    s.sessions[0].exercises.map((e) => [
      e.exerciseId,
      e.sets[0].weight,
      e.sets[0].reps,
    ]),
  ).toEqual([
    ["dumbellpress", 45, 12],
    ["benchpress", 60, 8],
  ]);
  expect(s.plans).toEqual(saved.plans);
  expect(C.completedPlanExercises(plan, s.sessions[0])).toBe(1);
  expect(C.importBackup(C.exportBackup(s))).toEqual(s);
  await p.locator("[data-tab=movements]").click();
  await p.locator("[data-action=detail][data-id=dumbellpress]").click();
  const history = p.locator(".exercise-history");
  await expect(history.first()).toContainText("单边 22.5 kg × 12 次");
  await expect(history.nth(1)).toContainText("单边 20 kg × 10 次");
  await expect(history.first()).not.toContainText("60 kg");
  await history.first().click();
  await expect(p.locator(".saved-exercise")).toHaveCount(2);
});
