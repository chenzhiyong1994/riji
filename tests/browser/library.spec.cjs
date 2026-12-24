const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");
const click = (page, action) =>
  page.locator(`[data-action="${action}"]`).first().click();

test("健身房器械筛选兼顾史密斯、壶铃和自由训练选择器", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-tab="movements"]').click();
  await click(page, "gearMenu");
  await expect(page.locator(".gear-option")).toHaveCount(12);
  await page.locator('[data-action="equipment"][data-value="壶铃"]').click();
  const list = page.locator("#movement-results");
  await expect(list.locator(".move-name")).toHaveCount(18);
  await expect(list.locator(".move-name").first()).toHaveText("壶铃摆动");
  await click(page, "gearMenu");
  await expect(page.locator(".gear-option[aria-pressed=true]")).toHaveText(
    "壶铃",
  );
  await page
    .locator('[data-action="equipment"][data-value="史密斯机"]')
    .click();
  await expect(list.locator(".move-name")).toHaveCount(16);
  await expect(list).toContainText("史密斯机保加利亚分腿蹲");
  await click(page, "gearMenu");
  await page.locator('[data-action="equipment"][data-value="器械"]').click();
  await expect(list).toContainText("史密斯机保加利亚分腿蹲");
  for (const [gear, count] of [
    ["吊环", 14],
    ["弹力带", 30],
  ]) {
    await click(page, "gearMenu");
    await page
      .locator(`[data-action="equipment"][data-value="${gear}"]`)
      .click();
    await expect(list.locator(".move-name")).toHaveCount(count);
    await expect(list.locator(".move-meta").first()).toContainText(gear);
  }
  await click(page, "gearMenu");
  await page.locator('[data-action="equipment"][data-value="负重"]').click();
  await expect(list).toContainText("负重卷腹");
  await page.locator('[data-tab="training"]').click();
  await click(page, "newWorkout");
  await click(page, "startWorkout");
  await page.locator("#pick-gear").selectOption("壶铃");
  await expect(page.locator("#picker-results .move-name")).toHaveCount(18);
  await expect(page.locator("#picker-results .move-name").first()).toHaveText(
    "壶铃摆动",
  );
  await page.locator("#pick-gear").selectOption("绳索");
  await page.locator("#picker-search").fill("绳索锤式弯举");
  await page.locator("#picker-search").blur();
  await page
    .locator('[data-action="pick"][data-id="cable-hammer-curl"]')
    .click();
  await click(page, "confirmPicker");
  await expect(page.locator(".exercise-card")).toContainText("绳索锤式弯举");
  await page.reload();
  await expect(page.locator(".exercise-card")).toContainText("绳索锤式弯举");
});

test("新动作能从替补选择器按器械与英文名称换入，重启后保留原计划和组数", async ({
  page,
}) => {
  const plan = { id: "p", name: "练胸", exerciseIds: ["benchpress"] };
  const initial = C.startPlan(C.savePlan(C.initialState(), plan), plan, [
    { id: "benchpress", name: "杠铃卧推", category: "胸", mode: "weight" },
  ]);
  await page.addInitScript((state) => {
    if (!localStorage.getItem("jilian-state"))
      localStorage.setItem("jilian-state", JSON.stringify(state));
  }, initial);
  await page.goto("/");
  await click(page, "quickSwap");
  await page.locator("#pick-gear").selectOption("吊环");
  await page.locator("#picker-search").fill("Ring Push-Up");
  await page.locator("#picker-search").blur();
  await page.locator('[data-action="pick"][data-id="owngym-rNG2pus"]').click();
  await click(page, "confirmPicker");
  await page.reload();
  const state = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("jilian-state")),
  );
  expect(state.plans).toEqual(initial.plans);
  expect(state.active.exercises).toHaveLength(1);
  expect(state.active.exercises[0]).toMatchObject({
    originalExerciseId: "benchpress",
    exerciseId: "owngym-rNG2pus",
  });
  expect(state.active.exercises[0].sets).toHaveLength(
    initial.active.exercises[0].sets.length,
  );
  expect(state.substituteGroups).toEqual([["benchpress", "owngym-rNG2pus"]]);
});

test("杠铃哈克深蹲明确提示器械错位，允许手动播放", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await page.goto("/");
  await page.locator('[data-tab="movements"]').click();
  await page.locator("#movement-search").fill("Barbell Hack Squat");
  await page.locator("#movement-search").blur();
  await click(page, "detail");
  await expect(page.locator(".motion-warning")).toContainText("双腿后方");
  await expect(page.locator(".motion-warning")).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".motion-image")).toHaveAttribute(
    "src",
    /poster\.webp$/,
  );
  await page.getByRole("button", { name: "播放动画", exact: true }).click();
  await expect(page.locator(".motion-canvas")).toBeVisible();
});

test("旧计划的泽奇深蹲恢复为内置动作，未恢复的动作仍在已用旧动作中", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator('[data-tab="movements"]').click();
  await expect(page.locator(".library-summary")).toContainText(
    "503 个内置动作",
  );
  await page.screenshot({ path: "qa/library-compact.png", fullPage: true });
  await page.locator('[data-action="category"][data-value="全部"]').click();
  const zercher = "15451201-Barbell-full-Zercher-Squat_Thighs.gif";
  await page.locator("#movement-search").fill("Zercher Squat");
  await expect(
    page.locator(`[data-action="detail"][data-id="${zercher}"]`),
  ).toContainText("泽奇深蹲");
  await page.locator("#movement-search").fill("杰弗森深蹲");
  await expect(page.locator("#movement-results")).toContainText("没有找到动作");
  await page.locator("#movement-search").blur();
  const state = C.initialState();
  state.plans = [
    {
      id: "legacy-plan",
      name: "旧版腿训练",
      exerciseIds: [zercher],
    },
  ];
  state.favorites = ["Barbell-Jefferson-Squat"];
  await page.locator("#import-file").setInputFiles({
    name: "迹练旧备份.json",
    mimeType: "application/json",
    buffer: Buffer.from(C.exportBackup(state)),
  });
  await click(page, "applyImport");
  await page
    .locator('[data-action="category"][data-value="已用旧动作"]')
    .click();
  await expect(page.locator("#movement-results .move-name")).toHaveText([
    "杰弗森深蹲",
  ]);
  await page.locator('[data-tab="training"]').click();
  await page.getByRole("button", { name: /旧版腿训练/ }).click();
  await expect(page.getByRole("dialog")).toContainText("泽奇深蹲");
  await click(page, "startPlan");
  await expect(page.locator(".exercise-card")).toContainText("泽奇深蹲");
  await page.reload();
  await expect(page.locator(".exercise-card")).toContainText("泽奇深蹲");
});

test("自定义动作能编辑、按次数记录、删除并保留训练历史", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("/");
  await page.locator('[data-tab="movements"]').click();
  await page.getByRole("button", { name: "自定义动作", exact: true }).click();
  await page.locator("#custom-name").fill("我的台阶训练");
  await page.locator("#custom-category").selectOption("腿");
  await page.locator("#custom-mode").selectOption("reps");
  await page.locator("#custom-notes").fill("台阶第 2 档，左右交替");
  await page.screenshot({ path: "qa/library-custom.png", fullPage: true });
  await page.locator("#custom-notes").blur();
  await click(page, "saveCustom");
  await page.getByRole("button", { name: /我的台阶训练.*自重/ }).click();
  await expect(page.getByRole("dialog")).toContainText("台阶第 2 档，左右交替");
  await click(page, "editCustom");
  await page.locator("#custom-name").fill("自定台阶上步");
  await page.locator("#custom-name").blur();
  await click(page, "saveCustom");
  await page.getByRole("button", { name: /自定台阶上步.*自重/ }).click();
  await page.getByRole("dialog").locator('[data-action="quickAdd"]').click();
  await expect(page.locator('[data-field="weight"]')).toHaveCount(0);
  await page.locator('[data-field="reps"]').first().fill("12");
  await page.locator('[data-field="reps"]').first().blur();
  await click(page, "toggleSet");
  await click(page, "finish");
  await click(page, "confirmFinish");
  await page.locator('[data-tab="movements"]').click();
  await page.getByRole("button", { name: /自定台阶上步.*自重/ }).click();
  await expect(page.getByRole("dialog")).toContainText("12");
  await click(page, "editCustom");
  await expect(page.locator("#custom-mode")).toBeDisabled();
  await page.locator("#custom-name").fill("我的新名称");
  await page.locator("#custom-name").blur();
  await click(page, "saveCustom");
  await page.getByRole("button", { name: /我的新名称.*自重/ }).click();
  await click(page, "deleteCustom");
  await click(page, "confirmDeleteCustom");
  await expect(page.locator("#movement-results")).not.toContainText(
    "我的新名称",
  );
  await page.reload();
  await page.locator('[data-tab="history"]').click();
  await expect(page.locator(".history-item")).toContainText("自定台阶上步");
  await page.locator(".history-item").first().click();
  await expect(page.locator(".saved-set")).toContainText("12 次");
  await expect(page.locator(".saved-set")).not.toContainText("kg");
  await click(page, "close");
  await page.locator('[data-tab="movements"]').click();
  await page.locator('[data-action="category"][data-value="已删除"]').click();
  await page.getByRole("button", { name: /我的新名称.*自重/ }).click();
  await click(page, "restoreCustom");
  await click(page, "close");
  await page.locator('[data-action="category"][data-value="自定义"]').click();
  await expect(page.locator("#movement-results")).toContainText("我的新名称");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("选动作时能直接新建计时动作，返回和保存都保留已选项", async ({ page }) => {
  await page.goto("/");
  await click(page, "newWorkout");
  await click(page, "startWorkout");
  await page.locator('[data-action="pick"][data-id="benchpress"]').click();
  await click(page, "customFromPicker");
  await click(page, "close");
  await expect(page.locator("#confirm-picker")).toHaveText("添加已选（1）");
  await click(page, "customFromPicker");
  await page.locator("#custom-name").fill("我的耐力保持");
  await page.locator("#custom-category").selectOption("核心");
  await page.locator("#custom-mode").selectOption("time");
  await page.locator("#custom-notes").fill("<保持> 30 秒\n保持自己的节奏");
  await page.locator("#custom-notes").blur();
  await click(page, "saveCustom");
  await expect(page.locator("#confirm-picker")).toHaveText("添加已选（2）");
  await click(page, "confirmPicker");
  await expect(page.locator(".exercise-card")).toHaveCount(2);
  const customCard = page.locator(".exercise-card").nth(1);
  await expect(customCard.locator('[data-field="weight"]')).toHaveCount(0);
  await customCard.locator('[data-field="seconds"]').first().fill("30");
  await customCard.locator('[data-field="seconds"]').first().blur();
  await customCard.locator('[data-action="toggleSet"]').first().click();
  await page.reload();
  await expect(page.locator('[data-field="seconds"]').first()).toHaveValue(
    "30",
  );
  await page
    .locator(".exercise-card")
    .nth(1)
    .locator('[data-action="detail"]')
    .click();
  await expect(page.locator(".exercise-notes")).toContainText("<保持> 30 秒");
  await expect(page.locator(".exercise-notes img")).toHaveCount(0);
});
