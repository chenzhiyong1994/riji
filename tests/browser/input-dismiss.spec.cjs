const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");

const read = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("jilian-state")));

test.beforeEach(async ({ page }) => {
  const state = C.initialState();
  state.settings.fastStart = true;
  await page.addInitScript((s) => {
    localStorage.setItem("jilian-state", JSON.stringify(s));
  }, state);
  await page.goto("/");
});

test("编辑训练名和搜索时，先结束输入，再执行按钮操作", async ({ page }) => {
  await page.getByRole("button", { name: "新建训练" }).click();
  const title = page.locator("#new-title");
  const start = page.locator("[data-action=startWorkout]");
  await title.fill("推力训练");
  await start.click();
  await expect(title).not.toBeFocused();
  await expect(title).toHaveValue("推力训练");
  expect((await read(page)).active).toBeNull();
  await start.click();

  const search = page.locator("#picker-search");
  await search.fill("卧推");
  await page.locator("[data-action=clearSearch]").click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await search.fill("卧推");
  const bench = page.locator("[data-action=pick][data-id=benchpress]");
  await bench.click();
  await expect(search).not.toBeFocused();
  await expect(search).toHaveValue("卧推");
  await expect(bench).toHaveAttribute("aria-pressed", "false");
  await bench.click();
  await expect(bench).toHaveAttribute("aria-pressed", "true");
});

test("多行输入首击保留草稿，键盘导航仍可直接激活按钮", async ({ page }) => {
  await page.locator("[data-tab=movements]").click();
  await page.locator("[data-action=customExercise]").click();
  const note = page.locator("#custom-notes");
  await page.locator("#custom-name").fill("台阶训练");
  await note.click();
  await expect(note).toBeFocused();
  await note.fill("慢慢下放");
  const save = page.locator("[data-action=saveCustom]");
  await save.click();
  await expect(note).not.toBeFocused();
  await expect(note).toHaveValue("慢慢下放");
  expect((await read(page)).customExercises).toHaveLength(0);
  await note.press("Tab");
  await expect(save).toBeFocused();
  await page.keyboard.press("Enter");
  expect((await read(page)).customExercises[0].notes).toBe("慢慢下放");
});

test.describe("触屏输入", () => {
  test.use({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 360, height: 650 },
  });
  test("跨组切换不丢值，首击勾选和底栏只收起键盘，第二下立即生效", async ({
    page,
  }) => {
    await page.locator("[data-action=freeStart]").tap();
    await page.locator("[data-action=pick][data-id=benchpress]").tap();
    await page.locator("[data-action=confirmPicker]").tap();
    const weight = page.locator("[data-field=weight]").first();
    await weight.fill("37.5");
    const reps = page.locator("[data-field=reps]").nth(1);
    await reps.tap();
    await expect(reps).toBeFocused();
    await reps.fill("12");
    const check = page.locator(".check").last();
    await check.tap();
    await expect(reps).not.toBeFocused();
    await expect(check).toHaveAttribute("aria-pressed", "false");
    const state = await read(page);
    expect(state.active.exercises[0].sets[0].weight).toBe(37.5);
    expect(state.active.exercises[0].sets[1].reps).toBe(12);
    expect(state.timer).toBeNull();
    await check.tap();
    await expect(check).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".set-controls")).toHaveCount(0);
    await weight.tap();
    const tab = page.locator("[data-tab=history]");
    await tab.tap();
    await expect(weight).not.toBeFocused();
    await expect(page.locator(".running")).toBeVisible();
    await tab.tap();
    await expect(page.locator(".fp")).toBeVisible();
  });

  test("搜索时触摸筛选先收键盘，再点才展开原生选择器", async ({ page }) => {
    await page.locator("[data-action=freeStart]").tap();
    const search = page.locator("#picker-search");
    const category = page.locator("#picker-category");
    await search.fill("卧推");
    await category.tap();
    await expect(search).not.toBeFocused();
    await expect(search).toHaveValue("卧推");
    expect(await category.evaluate((el) => el.matches(":open"))).toBe(false);
    await category.tap();
    expect(await category.evaluate((el) => el.matches(":open"))).toBe(true);
  });

  test("输入栏淡出时组位置不动，同一位置连续两次点按只完成目标组", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 690 });
    await page.locator("[data-action=freeStart]").tap();
    await page.locator("[data-action=pick][data-id=benchpress]").tap();
    await page.locator("[data-action=confirmPicker]").tap();
    await page.locator("[data-action=addSet]").tap();
    const input = page.locator("[data-field=weight]").first();
    await input.fill("40");
    const tools = page.locator(".set-controls");
    const checks = page.locator(".check");
    const options = page.locator(".live-options");
    await expect(tools).toContainText("第 1 组 · 重量");
    await expect
      .poll(async () => {
        const bar = await tools.boundingBox();
        const bottom = await options.boundingBox();
        return bottom.y + bottom.height <= bar.y;
      })
      .toBe(true);
    const rect = await checks.nth(1).boundingBox();
    const tap = () =>
      page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await tap();
    await expect(input).not.toBeFocused();
    await expect(checks.nth(1)).toHaveAttribute("aria-pressed", "false");
    await tap();
    await expect(tools).toHaveCount(0);
    expect((await checks.nth(1).boundingBox()).y).toBe(rect.y);
    expect(
      (await read(page)).active.exercises[0].sets.map((s) => s.done),
    ).toEqual([false, true, false, false]);
  });
});
