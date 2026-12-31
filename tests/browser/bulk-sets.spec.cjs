const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");

const read = (p) =>
  p.evaluate(() => JSON.parse(localStorage.getItem("jilian-state")));
const sync = (p) => p.locator("[data-action=syncField]:visible");
const values = (w, field) => w.exercises[0].sets.map((s) => s[field]);

async function start(page, mode = "weight", allDone = false) {
  const exercise = {
    id: mode === "time" ? "plank_recorder" : "benchpress",
    name: "测试动作",
    category: "胸",
    mode,
  };
  let state = C.startWorkout(C.initialState());
  state.settings.fastStart = true;
  state.settings.restSeconds = 90;
  state = C.addExercise(state, exercise.id, [exercise]);
  const ex = state.active.exercises[0];
  ex.sets = Array.from({ length: 5 }, (_, i) => ({
    ...C.initialSet(mode),
    weight: mode === "weight" ? 5 + i : 0,
    reps: i + 6,
    done: allDone || i === 0,
  }));
  state.timer = {
    setId: ex.sets[0].id,
    duration: 90,
    endsAt: Date.now() + 90000,
  };
  state.active.exercises.push({ ...C.clone(ex), id: C.uid() });
  await page.addInitScript((data) => {
    if (!localStorage.getItem("jilian-state"))
      localStorage.setItem("jilian-state", JSON.stringify(data));
    window.selections = 0;
    const original = HTMLInputElement.prototype.select;
    HTMLInputElement.prototype.select = function () {
      if (this.dataset.field) window.selections++;
      return original.call(this);
    };
  }, state);
  await page.goto("/");
  await expect(page.locator(".exercise-card")).toHaveCount(2);
  return page.locator(".exercise-card").first();
}

test("重量输入不显示加减快捷项，首位键入覆盖，重量和次数同步到同一动作的所有组", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 690 });
  const card = await start(page);
  const before = await read(page);
  const weight = card.locator("[data-field=weight]").nth(2);
  const allowMenu = (el) =>
    el.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
    );
  await card.locator("[data-action=exerciseMenu]").click();
  expect(await page.locator("#ex-note").evaluate(allowMenu)).toBe(true);
  await page.locator("[data-action=close]").first().click();
  await weight.click();
  await expect(
    card.locator("[data-delta], [data-action=adjustWeight]"),
  ).toHaveCount(0);
  expect(await page.evaluate(() => window.selections)).toBe(0);
  expect(await weight.evaluate(allowMenu)).toBe(false);
  await weight.blur();
  await weight.click();
  await page.keyboard.type("37.5");
  await expect(weight).toHaveValue("37.5");
  await expect(sync(page)).toHaveAccessibleName("同步重量至全部组");
  await sync(page).click();
  const first = await read(page);
  expect(values(first.active, "weight")).toEqual([
    37.5, 37.5, 37.5, 37.5, 37.5,
  ]);
  expect(values(first.active, "done")).toEqual(values(before.active, "done"));
  expect(values(first.active, "reps")).toEqual(values(before.active, "reps"));
  expect(first.active.exercises[1]).toEqual(before.active.exercises[1]);
  expect(first.timer).toEqual(before.timer);
  await expect(weight).toBeFocused();
  await weight.press("Enter");
  const reps = card.locator("[data-field=reps]").nth(2);
  await expect(reps).toBeFocused();
  await page.keyboard.type("12");
  await expect(sync(page)).toHaveAccessibleName("同步次数至全部组");
  await sync(page).click();
  expect(values((await read(page)).active, "reps")).toEqual([
    12, 12, 12, 12, 12,
  ]);
  await expect(page.locator("#running-summary")).toContainText("480 kg");
  await page.reload();
  await expect(card.locator("[data-field=weight]").nth(4)).toHaveValue("37.5");
  await expect(card.locator("[data-field=reps]").nth(1)).toHaveValue("12");
  await expect(card.locator("[data-field=weight]").first()).toHaveValue("37.5");
  await expect(card.locator("[data-field=reps]").first()).toHaveValue("12");
});

test("已全部完成时仍能同步，修正组校验并保留计时和勾选", async ({ page }) => {
  const card = await start(page, "weight", true);
  const before = await read(page);
  const reps = card.locator("[data-field=reps]");
  await reps.first().fill("0");
  await reps.first().blur();
  await expect(card.locator(".set-row.invalid")).toHaveCount(1);
  await reps.last().fill("12");
  await sync(page).click();
  await expect(card.locator(".set-row.invalid")).toHaveCount(0);
  await expect(card.locator("[data-action=expandExercise]")).toBeVisible();
  await card.locator("[data-field=weight]").first().fill("10");
  await sync(page).click();
  const after = await read(page);
  expect(values(after.active, "weight")).toEqual([10, 10, 10, 10, 10]);
  expect(values(after.active, "reps")).toEqual([12, 12, 12, 12, 12]);
  expect(values(after.active, "done")).toEqual(values(before.active, "done"));
  expect(after.timer).toEqual(before.timer);
  await expect(page.locator("#running-summary")).toContainText("890 kg");
});

test("组菜单向下应用重量时包括已完成组，不改前面的组和次数", async ({
  page,
}) => {
  const card = await start(page, "weight", true);
  const before = await read(page);
  await card.locator("[data-action=removeSet]").nth(2).click();
  await page.getByRole("button", { name: "重量应用到后续组" }).click();
  const after = await read(page);
  expect(values(after.active, "weight")).toEqual([5, 6, 7, 7, 7]);
  expect(values(after.active, "reps")).toEqual(values(before.active, "reps"));
  expect(values(after.active, "done")).toEqual(values(before.active, "done"));
  expect(after.timer).toEqual(before.timer);
});

test("按方向修改单边重量和次数，保留另一侧的组和其他动作", async ({ page }) => {
  const card = await start(page, "weight", true);
  const before = await read(page);
  await card.locator("[data-action=toggleWeightMode]").click();
  const weights = card.locator("[data-field=weight]");
  await expect(weights.nth(2)).toHaveValue("3.5");
  await weights.nth(2).fill("12.5");
  await expect(card.locator(".sync-note")).toHaveText("总重 25 kg");
  await card.getByRole("button", { name: "向下同步重量" }).click();
  await expect(weights.nth(2)).toBeFocused();
  await expect(weights.last()).toHaveValue("12.5");
  await card.locator("[data-field=reps]").nth(2).fill("14");
  await card.getByRole("button", { name: "向上同步次数" }).click();
  const after = await read(page);
  expect(values(after.active, "weight")).toEqual([5, 6, 25, 25, 25]);
  expect(values(after.active, "reps")).toEqual([14, 14, 14, 9, 10]);
  expect(values(after.active, "done")).toEqual(values(before.active, "done"));
  expect(after.active.exercises[1]).toEqual(before.active.exercises[1]);
  expect(after.timer).toEqual(before.timer);
});

test("同步秒数不改可选次数，允许同步可选的零次", async ({ page }) => {
  const card = await start(page, "time");
  await card.locator("[data-field=seconds]").nth(3).fill("45");
  await expect(sync(page)).toHaveAccessibleName("同步秒数至未完成组");
  await sync(page).click();
  const w = (await read(page)).active;
  expect(values(w, "seconds")).toEqual([60, 45, 45, 45, 45]);
  expect(values(w, "reps")).toEqual([6, 7, 8, 9, 10]);
  await card.locator("[data-field=reps]").nth(2).fill("0");
  await sync(page).click();
  expect(values((await read(page)).active, "reps")).toEqual([0, 0, 0, 0, 0]);
});

test.describe("触屏录入", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 460 },
  });
  test("键盘压缩视口后，末组的输入框和同步按钮都在计时条上方", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 850 });
    const card = await start(page);
    const weight = card.locator("[data-field=weight]").last();
    await weight.tap();
    await expect(sync(page)).toBeVisible();
    await page.waitForTimeout(240);
    await page.setViewportSize({ width: 390, height: 380 });
    await expect
      .poll(async () => {
        const input = await weight.boundingBox();
        const action = await sync(page).boundingBox();
        const timer = await page.locator(".rest-bar").boundingBox();
        return input.y >= 0 && action.y + action.height <= timer.y;
      })
      .toBe(true);
  });
  test("触摸同步保留焦点，点下一组先收起输入，再点才勾选", async ({ page }) => {
    const card = await start(page);
    const input = card.locator("[data-field=weight]").nth(1);
    await input.tap();
    await input.fill("8.5");
    await expect(input).toBeFocused();
    await sync(page).tap();
    await expect(input).toBeFocused();
    await expect(card.locator("[data-field=weight]").last()).toHaveValue("8.5");
    const check = card.locator("[data-action=toggleSet]").nth(2);
    await check.tap();
    await expect(check).toHaveAttribute("aria-pressed", "false");
    await expect(input).not.toBeFocused();
    await expect(sync(page)).toHaveCount(0);
    await check.tap();
    await expect(check).toHaveAttribute("aria-pressed", "true");
  });
});

test("同步校验数值，写入失败回到保存前状态，批量更新只写一次", async ({
  page,
}) => {
  const card = await start(page);
  const before = await read(page);
  const weight = card.locator("[data-field=weight]").nth(1);
  const reps = card.locator("[data-field=reps]").nth(1);
  for (const invalid of ["", "0", "3.5", "-1"]) {
    await reps.fill(invalid);
    await sync(page).click();
    await expect(reps).toHaveValue("7");
    expect(await read(page)).toEqual(before);
  }
  await page.evaluate(() => {
    const save = Storage.prototype.setItem;
    window.writes = 0;
    Storage.prototype.setItem = function (...args) {
      if (++window.writes === 1) throw Error("测试写入失败");
      return save.apply(this, args);
    };
  });
  await weight.fill("100");
  await sync(page).click();
  await expect(page.locator("#toast")).toHaveText("测试写入失败");
  await expect(weight).toHaveValue("6");
  await expect(card.locator("[data-field=weight]").last()).toHaveValue("9");
  expect(await read(page)).toEqual(before);
  await weight.fill("0");
  await sync(page).click();
  await weight.blur();
  expect(values((await read(page)).active, "weight")).toEqual([0, 0, 0, 0, 0]);
  expect(await page.evaluate(() => window.writes)).toBe(2);
});
