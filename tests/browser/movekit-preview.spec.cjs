const { test, expect } = require("@playwright/test");
const createServer = require("../../scripts/serve.cjs");

test("开发页只在查看匹配动作时请求视频，失败后可用本地逐帧，原状态不变", async ({
  page,
}) => {
  const server = createServer(true);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  const requests = [];
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  // Exercise the fallback without depending on upstream availability or
  // fetching any third-party media in CI.
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (req.url().startsWith(origin + "/")) return route.continue();
    requests.push([req.url(), req.headers().referer]);
    await route.abort("failed");
  });
  try {
    await page.goto(origin);
    await expect(page.locator(".mk-notice")).toContainText("75");
    await page.locator("#movement-search").fill("器械下拉");
    await page.locator("#movement-search").blur();
    await page
      .locator("[data-action=detail][data-id=machine_pulldown]")
      .click();
    await expect(page.locator(".mk-status")).toContainText("暂无对应");
    await page.locator("[data-action=close]").click();
    await page.locator("#movement-search").fill("BB Bench Press");
    await page.locator("#movement-search").blur();
    expect(requests).toEqual([]);
    await page.locator("[data-action=detail][data-id=benchpress]").click();
    await expect(page.locator(".mk-status")).toContainText("已切换到日跻动画");
    expect(requests.length).toBeGreaterThan(0);
    for (const [url, referrer] of requests) {
      expect(url).toBe(
        "https://previews.movekit.com/exercises/barbell-bench-press/video.mp4",
      );
      expect(referrer).toBeUndefined();
    }
    await expect(page.locator("video")).toHaveCount(0);
    await page.getByRole("button", { name: "中段", exact: true }).click();
    await expect(page.locator(".motion-canvas")).toHaveAttribute(
      "data-index",
      String(
        await page.evaluate(() =>
          Math.floor(window.EXERCISE_ANIMATIONS.benchpress.frames / 2),
        ),
      ),
    );
    expect(
      await page.evaluate(() => localStorage.getItem("jilian-state")),
    ).toBeNull();
    expect(errors).toEqual([]);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
