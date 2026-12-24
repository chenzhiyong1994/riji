const { test, expect } = require("@playwright/test");
const crypto = require("node:crypto");
const hash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

test("列表只加载缩略图，详情动图真实播放、暂停并在关闭后释放", async ({
  page,
}) => {
  const animations = [];
  page.on("request", (request) => {
    const url = request.url().replace(/\.frames\.js$/, "");
    if (url.endsWith("/animation.webp")) animations.push(url);
  });
  await page.goto("/");
  await page.locator('[data-tab="movements"]').click();
  expect(animations).toHaveLength(0);
  await page.locator('[data-action="detail"][data-id="benchpress"]').click();
  const image = page.locator(".motion-image");
  await expect(image).toBeVisible();
  const bench = await page.evaluate(() => EXERCISE_ANIMATIONS.benchpress);
  await expect(image).toHaveJSProperty("naturalWidth", bench.width);
  await expect(image).toHaveJSProperty("naturalHeight", bench.height);
  await expect(page.locator(".motion-canvas")).toBeVisible();
  const toggle = page.getByRole("button", { name: "暂停动画", exact: true });
  // Wait for the sheet to settle before measuring both in the same coordinate space.
  await toggle.click({ trial: true });
  const imageBox = await image.boundingBox();
  const toggleBox = await toggle.boundingBox();
  expect(toggleBox.width).toBeGreaterThanOrEqual(44);
  expect(toggleBox.height).toBeGreaterThanOrEqual(44);
  expect(toggleBox.x).toBeGreaterThanOrEqual(imageBox.x);
  expect(toggleBox.y).toBeGreaterThanOrEqual(imageBox.y);
  expect(toggleBox.x + toggleBox.width).toBeLessThanOrEqual(
    imageBox.x + imageBox.width,
  );
  expect(toggleBox.y + toggleBox.height).toBeLessThanOrEqual(
    imageBox.y + imageBox.height,
  );
  await expect(page.locator(".motion-player")).not.toContainText(
    /3 秒循环|红色肌群高亮|静态封面/,
  );
  const first = hash(await image.screenshot());
  await expect.poll(async () => hash(await image.screenshot())).not.toBe(first);
  await page.getByRole("button", { name: "暂停动画", exact: true }).click();
  await expect(image).toHaveAttribute("src", /poster\.webp$/);
  await image.evaluate((image) => image.decode());
  const paused = hash(await image.screenshot());
  await page.waitForTimeout(450);
  expect(hash(await image.screenshot())).toBe(paused);
  await page.getByRole("button", { name: "播放动画", exact: true }).click();
  await expect(image).toHaveAttribute("src", /animation\.webp$/);
  await page.evaluate(() => window.pauseExerciseAnimation());
  await expect(image).toHaveAttribute("src", /poster\.webp$/);
  await page.locator('[data-action="close"]').click();
  await expect(image).toHaveCount(0);
  expect(animations.length).toBeGreaterThan(0);
  expect(animations.every((url) => url.endsWith(bench.animation))).toBe(true);
  expect(
    await page.evaluate(() => localStorage.getItem("jilian-state")),
  ).toBeNull();
});

const total = 503,
  batchSize = 85;
for (let start = 0; start < total; start += batchSize) {
  const end = Math.min(start + batchSize, total);
  test(
    "减少动态效果时显示封面，手动播放动作 " +
      (start + 1) +
      "–" +
      end +
      " 并核对说明",
    async ({ page }) => {
      test.setTimeout(180000);
      const failures = [];
      page.on("pageerror", (error) => failures.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) failures.push(response.url());
      });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/");
      await page.locator('[data-tab="movements"]').click();
      await page.locator('[data-action="category"][data-value="全部"]').click();
      const entries = await page.evaluate(() =>
        MOVEMENTS.map(({ id, name }) => ({
          ...EXERCISE_ANIMATIONS[id],
          id,
          name,
        })),
      );
      expect(entries).toHaveLength(total);
      for (const entry of entries.slice(start, end)) {
        await page.locator("#movement-search").fill(entry.name);
        await page.locator("#movement-search").blur();
        await page
          .locator(`[data-action="detail"][data-id="${entry.id}"]`)
          .click();
        const image = page.locator(".motion-image");
        // The first detail waits for its local guide script. allTextContents() takes
        // an immediate snapshot, so first identify this exercise's rendered dialog.
        await expect(image, entry.name).toHaveAttribute("src", entry.poster);
        const labels = page.locator(".detail-tags .tag");
        await expect(labels.first(), entry.name).toBeVisible();
        const tags = await labels.allTextContents();
        expect(tags.length).toBeGreaterThan(0);
        expect(tags).toEqual([...new Set(tags)]);
        await expect(image).toHaveJSProperty("naturalWidth", entry.width);
        await expect(image).toHaveJSProperty("naturalHeight", entry.height);
        await page
          .getByRole("button", { name: "播放动画", exact: true })
          .click();
        await expect(image).toHaveAttribute("src", entry.animation);
        const canvas = page.locator(".motion-canvas");
        await expect(canvas, entry.name).toBeVisible();
        await expect(canvas).toHaveJSProperty("width", entry.width);
        await expect(canvas).toHaveJSProperty("height", entry.height);
        await expect(page.locator(".motion-track input")).toHaveAttribute(
          "max",
          String(entry.frames - 1),
        );
        const guide = page.getByRole("region", { name: "动作要点与误区" });
        await expect(guide.locator("ol li")).toHaveCount(3);
        await expect(guide.locator("ul li")).toHaveCount(2);
        await expect(
          guide.getByRole("heading", { name: "发力重点" }),
        ).toBeAttached();
        await page.locator('[data-action="close"]').click();
      }
      expect(failures).toEqual([]);
    },
  );
}
