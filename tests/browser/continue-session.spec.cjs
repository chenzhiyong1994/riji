const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");
const action = (p, a) => p.locator('[data-action="' + a + '"]').first();
const tap = (p, a) => action(p, a).click();
const read = (p) =>
  p.evaluate(() => JSON.parse(localStorage.getItem("jilian-state")));
test("结算、今日首页和足迹可续练同一场，重启、取消与再次保存都不多记一场", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 700 });
  await p.goto("/");
  await tap(p, "freeStart");
  await p.locator("[data-action=pick][data-id=benchpress]").click();
  await tap(p, "confirmPicker");
  const load = p.locator("[data-field=weight]").first();
  await load.fill("45");
  await load.blur();
  await tap(p, "toggleSet");
  await tap(p, "finish");
  await tap(p, "confirmFinish");
  await tap(p, "feeling");
  const old = (await read(p)).sessions[0];
  await tap(p, "continueSession");
  await expect(p.locator(".set-row.done")).toHaveCount(1);
  await tap(p, "addSet");
  await p.locator(".check").nth(1).click();
  await p.reload();
  await expect(p.locator("#running-summary")).toContainText("900 kg");
  await p.locator("[data-tab=history]").click();
  await p.locator(".fp-entry .fp-history-row").first().click();
  await expect(action(p, "deleteSession")).toHaveCount(0);
  await expect(action(p, "editSession")).toHaveCount(0);
  await tap(p, "resumeWorkout");
  await tap(p, "discard");
  await tap(p, "confirmDiscard");
  expect((await read(p)).sessions).toEqual([old]);
  await tap(p, "continueSession");
  await tap(p, "addSet");
  await p.locator(".check").nth(1).click();
  await tap(p, "finish");
  await tap(p, "confirmFinish");
  await expect(p.locator(".finish-page")).toContainText("900");
  const state = await read(p);
  expect(state.sessions).toHaveLength(1);
  expect(state.sessions[0]).toMatchObject({
    id: old.id,
    feeling: old.feeling,
    startedAt: old.startedAt,
    date: old.date,
  });
  expect(state.sessions[0].exercises[0].sets[0]).toEqual(
    old.exercises[0].sets[0],
  );
  expect(state.active).toBeNull();
  await p.locator("[data-tab=history]").click();
  await p.locator(".fp-entry .fp-history-row").first().click();
  await tap(p, "continueSession");
  await expect(p.locator(".set-row.done")).toHaveCount(2);
  expect(C.importBackup(C.exportBackup(await read(p)))).toEqual(await read(p));
});
