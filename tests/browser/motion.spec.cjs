const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const assets = path.resolve(__dirname, "../../app/src/main/assets");
const bench = require(path.join(assets, "animation-manifest.json")).files
  .find((file) => file.exerciseId === "benchpress" && file.kind === "animation");
const hash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const openBench = async (page) => {
  await page.goto("/");
  await page.locator('[data-tab="movements"]').click();
  await page.locator('[data-action="detail"][data-id="benchpress"]').click();
};

test("动画沿用登记字节，暂停定格、三处定位和前后逐帧能复现同一帧", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const bytes = page.waitForResponse((response) => response.url().endsWith(".webp.frames.js"));
  await openBench(page);
  const script = await (await bytes).text();
  const base64 = script.match(/,"([A-Za-z0-9+/=]+)"\);$/)[1];
  expect(hash(Buffer.from(base64, "base64"))).toBe(bench.sha256);
  const canvas = page.locator(".motion-canvas");
  const controls = page.locator(".motion-controls");
  const snapshot = () => canvas.evaluate((c) => c.toDataURL("image/png")).then(hash);
  await expect(canvas).toBeVisible();
  await expect.poll(() => canvas.getAttribute("data-index")).not.toBe("0");
  await page.getByRole("button", { name:"暂停动画", exact:true }).click();
  const still = await snapshot();
  await page.waitForTimeout(200);
  expect(await snapshot()).toBe(still);
  await controls.getByText("起始", { exact:true }).click();
  await expect(canvas).toHaveAttribute("data-index", "0");
  const first = await snapshot();
  await controls.getByText("中段", { exact:true }).click();
  await expect(canvas).toHaveAttribute("data-index", "36");
  const middle = await snapshot();
  expect(middle).not.toBe(first);
  await controls.getByRole("button", {name:"下一帧"}).click();
  await expect(canvas).toHaveAttribute("data-index","37");
  expect(await snapshot()).not.toBe(middle);
  await controls.getByRole("button", {name:"上一帧"}).click();
  await expect(canvas).toHaveAttribute("data-index","36");
  expect(await snapshot()).toBe(middle);
  await controls.getByText("末帧", {exact:true}).click();
  await expect(canvas).toHaveAttribute("data-index","71");
  await controls.getByRole("button", {name:"下一帧"}).click();
  await expect(canvas).toHaveAttribute("data-index","0");
  expect(await snapshot()).toBe(first);
  const slow = controls.getByRole("button", {name:"半速播放"});
  await slow.click();
  await expect(slow).toHaveAttribute("aria-pressed","true");
  await expect.poll(() => canvas.getAttribute("data-index")).not.toBe("0");
  await page.evaluate(() => window.pauseExerciseAnimation());
  const paused = await snapshot();
  await page.waitForTimeout(240);
  expect(await snapshot()).toBe(paused);
  await page.locator('[data-action="close"]').click();
  await expect(canvas).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("jilian-state"))).toBeNull();
  expect(errors).toEqual([]);
});

test("减少动效时按需读取单个离线动作，窄屏可拖帧及键盘查看", async ({ page }) => {
  await page.setViewportSize({width:320,height:690});
  await page.emulateMedia({reducedMotion:"reduce"});
  const calls = [];
  page.on("request", r => { if(r.url().endsWith(".frames.js")) calls.push(r.url()); });
  await openBench(page);
  const canvas = page.locator(".motion-canvas");
  await expect(canvas).toBeHidden();
  const source = fs.readFileSync(path.join(assets,bench.path)).toString("base64");
  await page.evaluate(({file,data}) => {
    window.createImageBitmap = undefined;
    window.NativeStore = { motionData: path => path === file ? data : "" };
  }, {file:bench.path,data:source});
  const slider = page.getByRole("slider",{name:"查看动画帧"});
  await slider.focus();
  await slider.press("ArrowRight");
  await expect(canvas).toHaveAttribute("data-index","1");
  await slider.press("End");
  await expect(canvas).toHaveAttribute("data-index","71");
  expect(calls).toEqual([]);
  expect(await page.locator(".detail-scroll").evaluate(el => el.scrollWidth<=el.clientWidth)).toBe(true);
  expect(await page.locator(".motion-controls button").evaluateAll(buttons => buttons.every(button => {
    const r = button.getBoundingClientRect();
    return r.width >= 44 && r.height >= 44;
  }))).toBe(true);
  await page.evaluate(() => { delete window.NativeStore; });
});
