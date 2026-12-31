const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");
const enableRest = require("../enable-rest.cjs");
const read = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("jilian-state")));
const click = (page, name) =>
  page.locator(`[data-action=${name}]`).first().click();

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await click(page, "freeStart");
  await page.locator("#picker-search").fill("DB Bench Press");
  await page.locator("#picker-search").blur();
  await page.locator("[data-action=pick][data-id=dumbellpress]").click();
  await page.locator("#picker-search").fill("倒蹬");
  await page.locator("#picker-search").blur();
  await page.locator("[data-action=pick][data-id=legpress_machine]").click();
  await click(page, "confirmPicker");
});

test("单边录入与总重显示可逆，重启、休息引导、修正历史与重复训练不重复折算", async ({
  page,
}) => {
  await enableRest(page);
  const weights = page
    .locator(".exercise-card")
    .first()
    .locator("[data-field=weight]");
  await weights.first().fill("20");
  await click(page, "syncField");
  await expect(weights.first()).toBeFocused();
  await weights.first().blur();
  await click(page, "toggleSet");
  await expect(page.locator("#running-summary")).toContainText("200 kg");
  await click(page, "toggleWeightMode");
  await expect(weights.first()).toHaveValue("10");
  await expect(page.locator("#toast.show")).toHaveCount(0);
  await expect(page.locator(".rest-next")).toContainText("单边 10 kg × 10 次");
  await expect(page.locator(".weight-mode").nth(1)).toHaveText("总重 kg");
  await weights.nth(1).fill("12.5");
  await click(page, "syncField");
  await expect(page.locator("#running-summary")).toContainText("250 kg");
  await expect(page.locator(".rest-next")).toContainText("单边 12.5 kg");
  await page.reload();
  await expect(weights.first()).toHaveValue("12.5");
  await click(page, "jumpNext");
  await expect(page.locator(".set-row.current .set-type")).toBeFocused();
  await expect(page.locator(".set-row.current .set-type")).toHaveText("2");
  await click(page, "toggleWeightMode");
  await expect(weights.first()).toHaveValue("25");
  await weights.nth(1).fill("37.5");
  await click(page, "toggleWeightMode");
  await expect(weights.nth(1)).not.toBeFocused();
  await expect(weights.nth(1)).toHaveValue("37.5");
  await expect(page.locator(".weight-mode").first()).toHaveText("总重 kg");
  await click(page, "toggleWeightMode");
  await expect(weights.nth(1)).toHaveValue("18.75");
  await expect(page.locator("#running-summary")).toContainText("250 kg");
  await expect(page.locator(".rest-next")).toContainText("单边 18.75 kg");
  await click(page, "finish");
  await click(page, "confirmFinish");
  await click(page, "editSession");
  const kg = page.locator("#edit-0-0-weight");
  await expect(kg).toHaveValue("12.5");
  await kg.fill("11.25");
  await page.locator("#edit-0-0-reps").fill("8");
  await page.locator("#edit-0-0-reps").blur();
  await click(page, "toggleEditWeight");
  await expect(kg).toHaveValue("22.5");
  await click(page, "toggleEditWeight");
  await click(page, "applySession");
  await expect(page.locator(".finish-page")).toContainText("180");
  const w = C.importBackup(C.exportBackup(await read(page))).sessions[0];
  expect(w.exercises[0].perSide).toBe(true);
  expect(w.exercises[0].sets[0].weight).toBe(22.5);
  await page.locator("[data-tab=history]").click();
  await page.locator(".history-item").first().click();
  await expect(page.locator(".saved-set")).toContainText(
    "单边 11.25 kg（总重 22.5 kg） × 8 次",
  );
  await click(page, "repeatSession");
  await expect(weights.first()).toHaveValue("11.25");
  await expect(page.locator(".previous").first()).toHaveText("11.25×8");
  await click(page, "toggleWeightMode");
  await expect(page.locator(".previous").first()).toHaveText("22.5×8");
});

test("单边目标随计划保存，超出总重上限的输入不会污染备份", async ({ page }) => {
  await click(page, "toggleWeightMode");
  const weight = page.locator("[data-field=weight]").first();
  await weight.fill("50001");
  await weight.blur();
  await expect(weight).toHaveValue("0");
  await weight.fill("12.5");
  await weight.blur();
  await click(page, "saveAsPlan");
  await expect(page.locator(".plan-exercise").first()).toContainText(
    "单边 12.5 kg",
  );
  await click(page, "togglePlanTarget");
  const goal = page.locator("[data-target=weight]");
  await expect(goal).toHaveValue("12.5");
  await click(page, "togglePlanWeight");
  await expect(goal).toHaveValue("25");
  await click(page, "togglePlanWeight");
  await goal.fill("15");
  await goal.blur();
  await click(page, "savePlan");
  const plan = (await read(page)).plans[0];
  expect(plan.targets.dumbellpress).toMatchObject({
    weight: 30,
    perSide: true,
  });
  await click(page, "discard");
  await click(page, "confirmDiscard");
  await click(page, "startSuggested");
  await expect(weight).toHaveValue("15");
  await expect(page.locator(".weight-mode").first()).toHaveText("单边 kg");
});
