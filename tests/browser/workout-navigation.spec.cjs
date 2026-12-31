const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");
const enableRest = require("../enable-rest.cjs");
const action = (p, key) => p.locator(`[data-action="${key}"]`).first();
const tap = (p, key) => action(p, key).click();
const tab = (p, key) => p.locator(`[data-tab="${key}"]`).click();
const back = (p) => p.evaluate(() => window.handleBack());
const stored = (p) =>
  p.evaluate(() => JSON.parse(localStorage.getItem("jilian-state")));

async function begin(p) {
  await p.goto("/");
  await tap(p, "freeStart");
  for (const id of ["benchpress", "dumbellpress"])
    await p.locator(`[data-action=pick][data-id="${id}"]`).click();
  await tap(p, "confirmPicker");
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.setViewportSize({ width: 320, height: 690 });
});

test("非 Android 宿主只接管边缘横滑，年鉴和设置可逐层返回", async ({
  page: p,
}) => {
  await p.goto("/");
  await tab(p, "history");
  await p.locator('[data-fp="view"][data-value="year"]').click();
  const swipe = async (x, endX, endY = 350) => {
    const main = p.locator("main");
    await main.dispatchEvent("touchstart", {
      touches: [{ identifier: 1, clientX: x, clientY: 350 }],
    });
    await main.dispatchEvent("touchend", {
      changedTouches: [{ identifier: 1, clientX: endX, clientY: endY }],
    });
  };
  await swipe(200, 50);
  await swipe(319, 235, 560);
  await expect(p.locator('[data-fp-view="year"]')).toBeVisible();
  await swipe(319, 175);
  await expect(p.locator('[data-fp-view="records"]')).toBeVisible();
  await swipe(3, 122);
  await expect(action(p, "freeStart")).toBeVisible();
  await tab(p, "me");
  await tap(p, "body");
  await tap(p, "newBody");
  await swipe(318, 110);
  await expect(p.locator("#body-height")).toHaveCount(0);
  await expect(action(p, "newBody")).toBeVisible();
});

test("收起不中断训练或休息，返回首页仍可查看计划，恢复已录入内容和位置", async ({
  page: p,
}) => {
  await begin(p);
  await enableRest(p);
  await tap(p, "exerciseMenu");
  await p.locator("#ex-note").fill("座椅 4 档");
  await p.locator("#ex-note").blur();
  await tap(p, "saveExercise");
  await p.locator("[data-field=weight]").first().fill("47.5");
  await p.locator("[data-field=weight]").first().blur();
  await tap(p, "toggleSet");
  await tap(p, "timerPause");
  const before = await stored(p);
  const scrollY = await p.evaluate(() => {
    window.scrollTo(0, 230);
    const y = window.scrollY;
    if (!window.handleBack()) throw Error("训练中不应退出");
    return y;
  });
  await expect(action(p, "resumeWorkout")).toBeVisible();
  await expect(p.locator(".ongoing")).toContainText("1 / 6 组");
  await expect(p.locator(".rest-bar")).toContainText("已暂停");
  await expect(action(p, "freeStart")).toHaveCount(0);
  await expect(action(p, "newWorkout")).toHaveCount(0);
  await expect(action(p, "repeatSession")).toHaveCount(0);
  await tap(p, "templates");
  await tap(p, "program");
  expect(await back(p)).toBe(true);
  await expect(p.locator(".program-card")).toHaveCount(8);
  await back(p);
  await tab(p, "history");
  await tab(p, "me");
  await back(p);
  await expect(p.locator(".fp")).toBeVisible();
  await back(p);
  await tap(p, "resumeWorkout");
  expect(await p.evaluate(() => window.scrollY)).toBe(scrollY);
  await expect(p.locator(".exercise-card").first()).toContainText("座椅 4 档");
  await expect(p.locator(".set-row.done")).toHaveCount(1);
  expect((await stored(p)).active.id).toBe(before.active.id);
  expect((await stored(p)).timer).toEqual(before.timer);
  await tap(p, "minimizeWorkout");
  await expect(p.locator(".ongoing")).toBeVisible();
  expect(await back(p)).toBe(false);
  await p.reload();
  await expect(p.locator(".running")).toBeVisible();
  await expect(p.locator("[data-field=weight]").first()).toHaveValue("47.5");
  await expect(p.locator(".exercise-card").first()).toContainText("座椅 4 档");
  await tap(p, "discard");
  await tap(p, "confirmDiscard");
  await expect(action(p, "resumeWorkout")).toHaveCount(0);
  await expect(action(p, "freeStart")).toBeVisible();
});

test("勾完最后一组保留原行和视野，只手动收起，重新打开仍可修改", async ({
  page: p,
}) => {
  await begin(p);
  const card = p.locator(".exercise-card").first();
  const sets = card.locator("[data-action=toggleSet]");
  await sets.nth(0).click();
  await sets.nth(1).click();
  await sets.nth(2).scrollIntoViewIfNeeded();
  await sets.nth(2).click();
  await expect(card.locator(".set-row.done:visible")).toHaveCount(3);
  await expect(sets.nth(2)).toBeInViewport();
  await tap(p, "expandExercise");
  await expect(card.locator(".set-row.done:visible")).toHaveCount(0);
  await tap(p, "expandExercise");
  await expect(card.locator(".set-row.done:visible")).toHaveCount(3);
  await p.reload();
  await expect(card.locator(".set-row.done:visible")).toHaveCount(3);
  await sets.nth(2).click();
  await expect(card.locator(".set-row.done")).toHaveCount(2);
});

test("关闭组间休息会取消已有定时及计划覆盖，时长留空后跨重启和备份保留", async ({
  page: p,
}) => {
  await begin(p);
  expect((await stored(p)).settings.restSeconds).toBe(0);
  await tap(p, "toggleSet");
  expect((await stored(p)).timer).toBeNull();
  await expect(p.locator(".rest-bar")).toHaveCount(0);
  await tap(p, "toggleSet");
  await tap(p, "timerSettings");
  await expect(p.locator('[data-seconds="0"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(action(p, "startRest")).toBeDisabled();
  await p.locator('[data-seconds="90"]').click();
  await tap(p, "saveRest");
  await tap(p, "exerciseMenu");
  await p.locator("#ex-rest").fill("120");
  await p.locator("#ex-rest").blur();
  await tap(p, "saveExercise");
  await tap(p, "toggleSet");
  expect((await stored(p)).timer.duration).toBe(120);
  await tap(p, "timerSettings");
  const off = p.getByRole("button", { name: "不计时", exact: true });
  await off.click();
  await expect(off).toHaveAttribute("aria-pressed", "true");
  await expect(action(p, "startRest")).toBeDisabled();
  await tap(p, "saveRest");
  await expect(p.locator(".rest-bar")).toHaveCount(0);
  await p.reload();
  await p.locator(".check").nth(1).click();
  await expect(p.locator(".exercise-head").first()).toContainText("不计时");
  const s = await stored(p);
  expect(s.timer).toBeNull();
  expect(C.importBackup(C.exportBackup(s)).settings.restSeconds).toBe(0);
  expect(s.active.exercises[0].restSeconds).toBe(120);
  await tap(p, "timerSettings");
  await p.locator("[data-seconds='60']").click();
  await tap(p, "saveRest");
  await tap(p, "exerciseMenu");
  await p.locator("#ex-rest").fill("");
  await p.locator("#ex-rest").blur();
  await tap(p, "saveExercise");
  await p.locator(".check").nth(2).click();
  expect((await stored(p)).timer).toBeNull();
  await p.locator(".exercise-card").nth(1).locator(".check").first().click();
  expect((await stored(p)).timer.duration).toBe(60);
  await tap(p, "timerSettings");
  await p.locator("#rest-seconds").fill("");
  await p.locator("#rest-seconds").blur();
  await tap(p, "saveRest");
  expect((await stored(p)).timer).toBeNull();
});

test("系统返回分层恢复计划草稿、动作设置和上一页，只在首页交给系统", async ({
  page: p,
}) => {
  await p.goto("/");
  await tap(p, "newPlan");
  await p.locator("#plan-name").fill("腿部");
  await p.locator("#plan-name").blur();
  await tap(p, "planPicker");
  expect(await back(p)).toBe(true);
  await expect(p.locator("#plan-name")).toHaveValue("腿部");
  await back(p);
  await tab(p, "me");
  await tap(p, "showFavorites");
  await back(p);
  await expect(action(p, "showFavorites")).toBeVisible();
  await back(p);
  expect(await back(p)).toBe(false);
  await begin(p);
  await tap(p, "exerciseMenu");
  await p.locator("#ex-note").fill("器械 3 档");
  await tap(p, "swap");
  await expect(p.locator("#ex-note")).not.toBeFocused();
  await expect(p.locator("#ex-note")).toHaveValue("器械 3 档");
  await tap(p, "swap");
  await back(p);
  await expect(p.locator("#ex-note")).toHaveValue("器械 3 档");
  await back(p);
  await expect(p.locator(".running")).toBeVisible();
  await tab(p, "me");
  await back(p);
  await expect(p.locator(".running")).toBeVisible();
  await back(p);
  await expect(action(p, "resumeWorkout")).toBeVisible();
});
