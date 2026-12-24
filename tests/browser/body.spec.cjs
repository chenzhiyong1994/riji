const { test, expect } = require("@playwright/test");
const click = (page, action) =>
  page.locator(`[data-action="${action}"]`).first().click();
async function openBody(page) {
  await page.locator('[data-tab="me"]').click();
  await click(page, "body");
}
async function addBody(page, date, values) {
  await click(page, "newBody");
  await page.locator("#body-date").fill(date);
  for (const [key, value] of Object.entries(values))
    await page.locator(`#body-${key}`).fill(value);
  await page.locator("input:focus").blur();
  await click(page, "saveBody");
}

test("身体数据可独立测量、补录、编辑并在重启和备份后保留，趋势不使用漏测值", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await openBody(page);
  await expect(page.getByRole("dialog")).toContainText("还没有体重记录");
  await addBody(page, "2025-01-01", {
    height: "175",
    weight: "72.5",
    bodyFat: "20.5",
    waist: "83",
  });
  await addBody(page, "2025-02-01", { weight: "70.5" });
  await addBody(page, "2025-02-01", { bodyFat: "19" });
  await expect(page.locator(".body-log")).toHaveCount(2);
  await expect(page.locator(".body-log").first()).toContainText("70.5 kg");
  await expect(page.locator("#body-change")).toContainText("-2 kg");
  await page
    .locator('[data-action="bodyMetric"][data-metric="bodyFat"]')
    .click();
  await expect(page.locator("#body-change")).toContainText("-1.5 个百分点");
  await click(page, "editBody");
  await page.locator("#body-bodyFat").fill("18.5");
  await page.locator("#body-bodyFat").blur();
  await click(page, "saveBody");
  await expect(page.locator("#body-change")).toContainText("-2 个百分点");
  await page.reload();
  await openBody(page);
  await page
    .locator('[data-action="bodyMetric"][data-metric="height"]')
    .click();
  await expect(page.locator("#body-latest-value")).toHaveText("175 cm");
  await expect(page.locator("#body-change")).toContainText("再记录一次");
  await page.locator('[data-action="bodyRange"][data-days="30"]').click();
  await expect(page.locator(".body-trend")).toContainText(
    "此范围内还没有身高记录",
  );
  await page.locator('[data-action="bodyRange"][data-days="all"]').click();
  await expect(page.locator("#body-latest-value")).toHaveText("175 cm");
  await click(page, "close");
  const downloadEvent = page.waitForEvent("download");
  await click(page, "export");
  const download = await downloadEvent;
  const stream = await download.createReadStream();
  let backup = "";
  for await (const chunk of stream) backup += chunk.toString();
  const parsed = JSON.parse(backup);
  expect(parsed.data.bodyLogs[0].bodyFat).toBe(18.5);
  expect(parsed.data.bodyLogs[1].height).toBe(175);
  await page.locator("#import-file").setInputFiles({
    name: "body-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(backup),
  });
  await click(page, "applyImport");
  await openBody(page);
  await expect(page.locator(".body-log")).toHaveCount(2);
  await click(page, "deleteBody");
  await click(page, "close");
  await expect(page.locator(".body-log")).toHaveCount(2);
  await click(page, "deleteBody");
  await click(page, "confirmDeleteBody");
  await expect(page.locator(".body-log")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("旧身体记录可继续编辑，窄屏表单校验和失败保存不会清空原数据", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await page.evaluate(() => {
    const state = TrainCore.initialState();
    state.bodyLogs = [
      { id: "legacy-body", date: "2025-01-01", weight: 70, waist: 0 },
    ];
    localStorage.setItem("jilian-state", JSON.stringify(state));
  });
  await page.reload();
  await openBody(page);
  await expect(page.locator(".body-log")).toContainText("70 kg");
  await click(page, "editBody");
  await page.locator("#body-bodyFat").fill("105");
  await page.locator("#body-bodyFat").blur();
  await click(page, "saveBody");
  await expect(page.locator("#toast")).toContainText("体脂率");
  await expect(page.locator("#body-weight")).toHaveValue("70");
  await page.locator("#body-bodyFat").fill("18");
  await page.locator("#body-bodyFat").blur();
  await page.evaluate(() => {
    window.NativeStore = { save: () => false };
  });
  await click(page, "saveBody");
  await expect(
    page.getByRole("dialog", { name: "编辑身体记录" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("jilian-state")).bodyLogs[0].bodyFat,
    ),
  ).toBeUndefined();
  await page.evaluate(() => {
    delete window.NativeStore;
  });
  await click(page, "saveBody");
  await expect(page.locator(".body-log")).toContainText("18 %");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
