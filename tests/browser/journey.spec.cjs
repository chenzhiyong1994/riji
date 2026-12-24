const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");
const fs = require("node:fs");
const click = (page, action) =>
  page.locator(`[data-action="${action}"]`).first().click();

test("训练长卷使用真实完成记录，详情、删除与系统返回保持一致", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-action="journey"]')).toHaveCount(0);
  await page.locator('[data-tab="history"]').click();
  await click(page, "journey");
  await expect(page.getByText("第一步，从一次训练开始")).toBeVisible();
  await page.evaluate(() => window.handleBack());
  await expect(
    page.getByRole("heading", { name: "历史", exact: true }),
  ).toBeVisible();
  await page.locator('[data-tab="training"]').click();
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
  await expect(page.locator('[data-action="journey"]')).toHaveCount(0);
  await page.locator('[data-tab="history"]').click();
  await click(page, "journey");
  await expect(page.locator(".journey-node")).toHaveCount(1);
  await expect(page.locator(".journey-detail")).toContainText("真实卧推");
  await expect(page.locator(".journey-detail")).toContainText("320");
  await expect(page.locator(".journey-detail blockquote")).toHaveCount(0);
  await page.getByRole("button", { name: "查看完整训练" }).click();
  await expect(page.getByRole("dialog")).toContainText("真实卧推");
  await page.evaluate(() => window.handleBack());
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".journey-detail")).toBeVisible();
  // 模拟旧版本保存的备注，确认仍可只读回看，编辑训练不会清空它。
  const legacyNote = "今天练得很稳 <script>不是代码</script>";
  await page.evaluate((note) => {
    const state = JSON.parse(localStorage.getItem("jilian-state"));
    state.sessions[0].notes = note;
    localStorage.setItem("jilian-state", JSON.stringify(state));
  }, legacyNote);
  await page.reload();
  await page.locator('[data-tab="history"]').click();
  await click(page, "journey");
  await expect(page.locator(".journey-node")).toHaveCount(1);
  await expect(page.locator(".journey-detail")).toContainText(legacyNote);
  await expect(page.locator(".journey-detail script")).toHaveCount(0);
  await page.getByRole("button", { name: "查看完整训练" }).click();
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
  await page.getByRole("button", { name: "查看完整训练" }).click();
  await click(page, "deleteSession");
  await click(page, "confirmDeleteSession");
  await expect(page.getByText("第一步，从一次训练开始")).toBeVisible();
  expect(
    C.restore(await page.evaluate(() => localStorage.getItem("jilian-state")))
      .sessions,
  ).toHaveLength(0);
});

test("大量真实历史可分卷回看，离线图片完整导出，窄屏和浅色可用", async ({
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
  await click(page, "journey");
  await expect(page.locator(".journey-node")).toHaveCount(16);
  await expect(page.locator(".journey-detail")).toContainText(
    "训练 1000 & <山径>",
  );
  await page.getByLabel("选择长卷").selectOption("0");
  await expect(page.locator(".journey-node")).toHaveCount(24);
  await expect(page.locator(".journey-detail")).toContainText(
    "训练 1 & <山径>",
  );
  await page.locator(".journey-viewport").press("End");
  await expect(page.locator(".journey-detail")).toContainText(
    "训练 1000 & <山径>",
  );
  await page.getByLabel("选择长卷").selectOption("0");
  await page.locator(".journey-viewport").press("ArrowRight");
  await expect(page.locator(".journey-position")).toHaveText("2 / 1000");
  for (const width of [320, 390, 720]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "保存本卷图片" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.svg$/);
  const svg = fs.readFileSync(await download.path(), "utf8");
  const decoded = await page.evaluate(async (svg) => {
    const xml = new DOMParser().parseFromString(svg, "image/svg+xml");
    const image = new Image();
    image.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
    await image.decode();
    return {
      errors: xml.querySelectorAll("parsererror").length,
      image: xml
        .querySelector("image")
        .getAttribute("href")
        .startsWith("data:image/png;base64,"),
      circles: xml.querySelectorAll("circle").length,
      width: image.naturalWidth,
      height: image.naturalHeight,
      external: [...xml.querySelectorAll("[href]")].filter((n) =>
        /^(https?:|file:)/.test(n.getAttribute("href")),
      ).length,
    };
  }, svg);
  expect(decoded.errors).toBe(0);
  expect(decoded.image).toBe(true);
  expect(decoded.circles).toBe(24);
  expect(decoded.width).toBeGreaterThan(2500);
  expect(decoded.height).toBe(410);
  expect(decoded.external).toBe(0);
  expect(svg).toContain("训练 1 &amp; &lt;山径&gt;");
  expect(await page.evaluate(() => localStorage.getItem("jilian-state"))).toBe(
    before,
  );
  expect(errors).toEqual([]);
});
