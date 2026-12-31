const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");
const click = (page, action) =>
  page.locator(`[data-action="${action}"]`).first().click();

test("足迹可查看、编辑和删除真实记录，系统返回回到列表，保留旧备注", async ({
  page,
}) => {
  await page.goto("/");
  await click(page, "newWorkout");
  await page.locator("#new-title").fill("真实卧推");
  await page.locator("#new-title").blur();
  await click(page, "startWorkout");
  await page.locator('[data-action="pick"][data-id="benchpress"]').click();
  await click(page, "confirmPicker");
  await page.locator('[data-field="weight"]').first().fill("40");
  await page.locator('[data-field="reps"]').first().fill("8");
  await page.locator('[data-field="reps"]').first().blur();
  await expect(page.locator("#workout-notes")).toHaveCount(0);
  await click(page, "toggleSet");
  await click(page, "finish");
  await click(page, "confirmFinish");
  await page.locator('[data-tab="history"]').click();
  await expect(page.locator(".history-item")).toHaveCount(1);
  await expect(page.locator(".history-item")).toContainText("真实卧推");
  await expect(page.locator(".history-item")).toContainText("320");
  await click(page, "session");
  await expect(page.getByRole("dialog")).toContainText("真实卧推");
  await page.evaluate(() => window.handleBack());
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".history-item")).toBeVisible();
  // 模拟旧版本保存的备注，确认仍可只读回看，编辑训练不会清空它。
  const legacyNote = "今天练得很稳 <script>不是代码</script>";
  await page.evaluate((note) => {
    const state = JSON.parse(localStorage.getItem("jilian-state"));
    state.sessions[0].notes = note;
    localStorage.setItem("jilian-state", JSON.stringify(state));
  }, legacyNote);
  await page.reload();
  await page.locator('[data-tab="history"]').click();
  await click(page, "session");
  await expect(page.getByRole("dialog")).toContainText(legacyNote);
  await expect(page.getByRole("dialog").locator("script")).toHaveCount(0);
  await click(page, "editSession");
  await expect(page.locator("#session-notes")).toHaveCount(0);
  await page.locator("#session-name").fill("卧推修订");
  await page.locator("#session-name").blur();
  await click(page, "applySession");
  const saved = C.restore(
    await page.evaluate(() => localStorage.getItem("jilian-state")),
  );
  expect(C.importBackup(C.exportBackup(saved)).sessions[0]).toMatchObject({
    title: "卧推修订",
    notes: legacyNote,
  });
  await click(page, "session");
  await click(page, "deleteSession");
  await click(page, "confirmDeleteSession");
  await expect(page.locator(".history-item")).toHaveCount(0);
  expect(
    C.restore(await page.evaluate(() => localStorage.getItem("jilian-state")))
      .sessions,
  ).toHaveLength(0);
});

test("千场历史可跨月检索、分页与查看详情，窄屏浅色可用", async ({
  page,
}) => {
  const state = C.initialState();
  state.sessions = Array.from({ length: 1000 }, (_, i) => {
    const at = Date.parse("2020-01-01") + i * 86400000;
    return {
      id: `saved-${i}`,
      date: new Date(at).toISOString().slice(0, 10),
      title: `训练 ${i + 1} & <山径>`,
      startedAt: at,
      endedAt: at + 1800000,
      notes: "当时的感受",
      exercises: [
        {
          id: `e-${i}`,
          exerciseId: "benchpress",
          name: "杠铃卧推",
          category: "胸",
          mode: "weight",
          sets: [
            {
              id: `s-${i}`,
              weight: 40,
              reps: 8,
              seconds: 0,
              done: true,
              type: "normal",
            },
          ],
        },
      ],
    };
  });
  state.settings.theme = "light";
  await page.addInitScript(
    (value) => localStorage.setItem("jilian-state", value),
    JSON.stringify(state),
  );
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  const before = await page.evaluate(() =>
    localStorage.getItem("jilian-state"),
  );
  await page.locator('[data-tab="history"]').click();
  const search = page.getByLabel("搜索全部训练");
  await search.fill("卧推");
  await expect(page.locator(".history-item")).toHaveCount(24);
  await expect(page.locator(".history-item").first()).toContainText(
    "训练 1000 & <山径>",
  );
  await search.blur();
  await page.locator('[data-fp="more"]').click();
  await expect(page.locator(".history-item")).toHaveCount(48);
  await search.fill("2020-01-01");
  await search.blur();
  await expect(page.locator(".history-item")).toHaveCount(1);
  await click(page, "session");
  await expect(page.getByRole("dialog")).toContainText("训练 1 & <山径>");
  await page.evaluate(() => window.handleBack());
  await expect(page.getByRole("dialog")).toHaveCount(0);
  for (const width of [320, 390, 720]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(await page.evaluate(() => localStorage.getItem("jilian-state"))).toBe(
    before,
  );
  expect(errors).toEqual([]);
});
