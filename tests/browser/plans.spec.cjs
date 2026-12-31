const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");
const enableRest = require("../enable-rest.cjs");
const click = (page, action) =>
  page.locator(`[data-action="${action}"]`).first().click();
const saved = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("jilian-state")));
const target = (page, name) =>
  page.locator(".plan-toggle").filter({ hasText: name });

test("按经验目标筛选模板，添加多日计划并修改，重启与备份后按目标开始", async ({
  page,
}) => {
  await page.goto("/");
  await click(page, "templates");
  await page.getByLabel("训练经验").selectOption("入门");
  await page
    .getByRole("dialog")
    .getByRole("combobox", { name: "训练目标", exact: true })
    .selectOption("建立习惯");
  await expect(page.locator(".program-card")).toHaveCount(2);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /健身房入门/ })
    .click();
  await expect(page.getByRole("dialog")).toContainText("全身 B");
  await click(page, "addProgram");
  await expect(
    page.getByRole("dialog", { name: "已添加到我的计划" }),
  ).toBeVisible();
  const original = (await saved(page)).plans[0];
  await page.getByRole("button", { name: /编辑 全身 A/ }).click();
  await expect(page.getByRole("dialog").locator("input")).toHaveCount(1);
  await expect(page.getByRole("dialog")).not.toContainText(
    /计划分组|训练日|计划说明/,
  );
  await expect(
    page.locator("#plan-group, .weekday-edit, #plan-notes"),
  ).toHaveCount(0);
  await page.getByLabel("计划名称").fill("我的入门 A");
  await page.getByLabel("计划名称").blur();
  await target(page, "腿举").click();
  await page.getByLabel("腿举 组数").fill("3");
  await page.getByLabel("腿举 次数").fill("8");
  await page.getByLabel("腿举 休息秒数").fill("120");
  await page.getByLabel("腿举 休息秒数").blur();
  await target(page, "器械推胸").click();
  await click(page, "planUp");
  await click(page, "savePlan");
  expect((await saved(page)).plans[0]).toMatchObject({
    notes: original.notes,
    group: original.group,
  });
  await page.reload();
  await page.getByRole("button", { name: /我的入门 A/ }).click();
  await expect(page.getByRole("dialog")).toContainText("3 组 × 8 次");
  await click(page, "startPlan");
  await expect(page.locator(".exercise-card").first()).toContainText(
    "器械推胸",
  );
  const leg = page.locator(".exercise-card").filter({ hasText: "腿举" });
  await expect(leg.locator('[data-field="reps"]')).toHaveCount(3);
  await expect(leg.locator('[data-field="reps"]').first()).toHaveValue("8");
  await leg.locator('[data-action="toggleSet"]').first().click();
  await expect(page.locator(".rest-bar")).toHaveCount(0);
  expect((await saved(page)).timer).toBeNull();
  await leg.locator('[data-action="toggleSet"]').first().click();
  await enableRest(page);
  await leg.locator('[data-action="toggleSet"]').first().click();
  await expect(page.locator(".rest-bar")).toContainText("02:00");
  await page.reload();
  await expect(page.locator("#workout-notes")).toHaveCount(0);
  expect((await saved(page)).active.notes).toBe("");
  await page.locator('[data-tab="me"]').click();
  const downloaded = page.waitForEvent("download");
  await click(page, "export");
  const file = await downloaded;
  await page.locator("#import-file").setInputFiles(await file.path());
  await click(page, "applyImport");
  await page.reload();
  await expect(page.locator(".check.done")).toHaveCount(1);
  expect((await saved(page)).plans[0].notes).toBe(original.notes);
  await click(page, "templates");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /健身房入门/ })
    .click();
  await expect(page.getByRole("dialog")).toContainText("2 组 × 10 次");
  await click(page, "addProgram");
  await click(page, "close");
  await expect(
    page.getByRole("button", { name: /健身房入门 · 全身 B \(2\)/ }),
  ).toBeVisible();
  await expect(page.locator(".check.done")).toHaveCount(1);
});

test("模板筛选空状态可重置，窄屏与浅色布局可用，取消编辑不保存", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await page.locator('[data-tab="me"]').click();
  await click(page, "theme");
  await page.locator('[data-tab="training"]').click();
  await click(page, "templates");
  await page.getByLabel("训练经验").selectOption("进阶");
  await page
    .getByRole("dialog")
    .getByRole("combobox", { name: "训练目标", exact: true })
    .selectOption("建立习惯");
  await expect(page.getByText("没有符合条件的模板")).toBeVisible();
  await click(page, "resetTemplateFilters");
  await expect(page.locator(".program-card")).toHaveCount(8);
  await page.screenshot({ path: "qa/templates-light-320.png" });
  await page.getByRole("button", { name: /居家徒手起步/ }).click();
  await page.screenshot({ path: "qa/template-detail-light-320.png" });
  await click(page, "addProgram");
  await page.getByRole("button", { name: /编辑 基础活动/ }).click();
  await target(page, "平板支撑").click();
  await page.getByLabel("平板支撑 秒数").fill("25");
  await page.getByLabel("平板支撑 秒数").blur();
  await click(page, "planPicker");
  await click(page, "confirmPicker");
  await expect(page.getByLabel("平板支撑 秒数")).toHaveValue("25");
  await expect(page.locator('[data-action="savePlan"]')).toBeInViewport({
    ratio: 1,
  });
  await page.getByLabel("平板支撑 秒数").scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "qa/plan-edit-light-320.png",
    animations: "disabled",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page
      .locator(".sheet")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await click(page, "close");
  await page.getByRole("button", { name: /居家徒手起步 · 基础活动/ }).click();
  await expect(page.getByRole("dialog")).toContainText("2 组 × 20 秒");
});

test("精简计划兼容旧训练日与说明，休息留空后重开不启动倒数", async ({
  page,
}) => {
  const plan = {
    id: "test-plan",
    name: "卧推训练",
    exerciseIds: ["benchpress", "incline-benchpress"],
    group: "原分组",
    weekdays: [0, 4],
    notes: "原计划备注",
  };
  const state = C.savePlan(C.initialState(), plan);
  state.settings.restSeconds = 90;
  await page.goto("/");
  await page.evaluate(
    (data) => localStorage.setItem("jilian-state", JSON.stringify(data)),
    state,
  );
  await page.reload();
  await click(page, "plan");
  await expect(page.getByRole("dialog")).not.toContainText(/原分组|原计划备注/);
  await click(page, "editPlan");
  await click(page, "togglePlanTarget");
  await click(page, "setPlanTarget");
  await page.locator('[data-target="weight"]').fill("12.5");
  await page.locator('[data-target="restSeconds"]').fill("");
  await page.locator('[data-target="restSeconds"]').blur();
  await page.locator(".plan-toggle").last().click();
  await click(page, "planRemove");
  await expect(page.locator("#plan-count")).toHaveText("1");
  await click(page, "togglePlanTarget");
  await expect(page.locator('[data-target="weight"]')).toHaveValue("12.5");
  await expect(page.locator('[data-target="restSeconds"]')).toHaveValue("");
  await click(page, "savePlan");
  expect((await saved(page)).plans[0]).toMatchObject({
    ...plan,
    exerciseIds: ["benchpress"],
    targets: { benchpress: { restSeconds: 0, weight: 12.5 } },
  });
  await page.reload();
  await click(page, "plan");
  await expect(page.getByRole("dialog")).toContainText("不计时");
  await click(page, "startPlan");
  await click(page, "toggleSet");
  await expect(page.locator(".rest-bar")).toHaveCount(0);
  expect((await saved(page)).timer).toBeNull();
});
