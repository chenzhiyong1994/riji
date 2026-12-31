const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../../app/src/main/assets/core.js");
const root = ".rp-studio";
function records() {
  const state = C.initialState();
  state.sessions = ["2024-02-27", "2024-02-29", "2024-02-29", "2024-03-05"].map(
    (date, i) => {
      const at = Date.parse(date) + i * 3600000;
      return {
        id: "workout" + i,
        date,
        title: "私人计划",
        notes: "私人备注",
        startedAt: at,
        endedAt: at + 600000,
        exercises: [
          {
            exerciseId: "custom-time",
            id: "exercise" + i,
            name: "私人动作",
            category: "其他",
            mode: "time",
            sets: [
              { ...C.initialSet("time"), seconds: 30 + i * 10, done: true },
              { ...C.initialSet("time"), seconds: 700, done: false },
            ],
          },
        ],
      };
    },
  );
  state.bodyLogs = [
    { id: "secret", date: "2024-02-29", weight: 88.9, waist: 100 },
  ];
  return state;
}
async function launch(page, state = records()) {
  await page.goto(
    process.env.RIJI_PORT
      ? "http://127.0.0.1:" + process.env.RIJI_PORT + "/"
      : "/",
  );
  await page.evaluate((data) => {
    document.getElementById("welcome")?.click();
    window.testData = data;
    window.drawn = [];
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (this.canvas.closest(".rp-studio")) window.drawn.push(String(text));
      return fillText.call(this, text, ...args);
    };
  }, state);
}
const open = (page, period) =>
  page.evaluate(
    (period) => RijiPosters.open({ state: window.testData, period }),
    period,
  );
const choose = (page, key, value) =>
  page.locator(root + " [data-rp-" + key + '="' + value + '"]').click();
const act = (page, name) =>
  page.locator(root + ' [data-rp="' + name + '"]:visible').click();
const art = (page) => page.locator(root + " canvas");
async function png(page, height) {
  const promise = page.waitForEvent("download");
  await act(page, "save");
  const file = await promise;
  expect(file.suggestedFilename()).toMatch(/\.png$/);
  const bytes = fs.readFileSync(await file.path());
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(bytes.readUInt32BE(16)).toBe(1080);
  expect(bytes.readUInt32BE(20)).toBe(height);
  expect(bytes.length).toBeGreaterThan(10000);
}
test("训练日签合并当日记录，隐私选项和高清图片按预览输出", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 660 });
  await launch(page);
  const before = await page.evaluate(() => JSON.stringify(testData));
  await open(page, "2024-02-29");
  await expect(art(page)).toHaveAttribute(
    "aria-label",
    /训练时长20分钟.*计时动作90秒.*完成组数2组.*个人突破2项/,
  );
  expect(await page.evaluate(() => drawn.join(" "))).not.toMatch(
    /私人|88\.9|kg/,
  );
  await choose(page, "tab", "text");
  await page.getByLabel("海报文案").fill("<i>自己的文字</i>");
  await page.getByLabel("海报文案").blur();
  await page.getByLabel("主数字").selectOption("完成组数");
  await page.getByLabel("最常练动作名称").check();
  await expect(art(page)).toHaveAttribute("aria-label", /自己的文字.*私人动作/);
  await page.evaluate(() => (drawn.length = 0));
  await page.getByLabel("日跻标识").uncheck();
  await page.getByRole("checkbox", { name: "个人突破", exact: true }).uncheck();
  await expect(art(page)).not.toHaveAttribute("aria-label", /个人突破/);
  expect(await page.evaluate(() => drawn.includes("日跻"))).toBe(false);
  await choose(page, "tab", "styles");
  for (const style of ["speed", "press", "peak"]) {
    await choose(page, "style", style);
    await expect(art(page)).toBeVisible();
  }
  await choose(page, "tab", "size");
  for (const [ratio, height] of [
    ["1:1", 1080],
    ["9:16", 1920],
    ["4:5", 1350],
  ]) {
    await choose(page, "ratio", ratio);
    expect(
      await page.locator(root).evaluate((el) => el.scrollWidth <= innerWidth),
    ).toBe(true);
    await expect(art(page)).toHaveAttribute("height", String(height));
  }
  await png(page, 1350);
  await act(page, "zoom");
  await page.keyboard.press("Escape");
  await expect(page.locator(root)).toBeVisible();
  await page.evaluate(() => window.handleBack());
  await expect(page.locator(root)).toHaveCount(0);
  await open(page, "2024-02-29");
  await expect(page.locator('[data-rp-style="peak"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(art(page)).toHaveAttribute("height", "1350");
  await expect(art(page)).not.toHaveAttribute("aria-label", /私人|自己的文字/);
  expect(await page.evaluate(() => JSON.stringify(testData))).toBe(before);
  expect(
    await page.evaluate(() => localStorage.getItem("riji-poster-preferences")),
  ).not.toMatch(/私人|自己的文字/);
});

test("离线山海日签仅在选中时加载内嵌图片，仍能导出完整 PNG", async ({
  page,
}) => {
  const artFiles = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/poster-art/art.js")) artFiles.push(r.url());
  });
  const { pathToFileURL } = require("node:url");
  await page.goto(
    pathToFileURL(path.resolve("app/src/main/assets/index.html")).href,
  );
  await page.evaluate((state) => {
    document.getElementById("welcome")?.click();
    RijiPosters.open({ state, period: "2024-02-29" });
  }, records());
  await expect(art(page)).toBeVisible();
  expect(artFiles).toHaveLength(0);
  for (const style of ["peak", "press", "peak"]) {
    await choose(page, "style", style);
    await expect(art(page)).toBeVisible();
  }
  expect(artFiles).toHaveLength(1);
  expect(artFiles[0]).toMatch(/\/poster-art\/art\.js$/);
  await png(page, 1440);
});

test("摄影仅在选图后启用，支持纪念照、本机选图、拖动和系统分享", async ({
  page,
}) => {
  await launch(page);
  await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.getContext("2d").fillRect(0, 0, 100, 100);
    testData.sessions[1].photo = c.toDataURL("image/jpeg");
  });
  await open(page, "2024-02-29");
  await choose(page, "style", "photo");
  await expect(art(page)).toBeHidden();
  await expect(page.locator('[data-rp="share"]')).toBeDisabled();
  await act(page, "memory");
  await expect(art(page)).toBeVisible();
  await act(page, "clear");
  await expect(art(page)).toBeHidden();
  const input = page.locator(root + ' input[type="file"]');
  await input.setInputFiles({
    name: "bad.png",
    mimeType: "image/png",
    buffer: Buffer.from("not a photo"),
  });
  await expect(page.locator(".rp-message")).toContainText("JPEG");
  await input.setInputFiles(
    path.resolve(
      __dirname,
      "../../app/src/main/assets/poster-art/mountain-dawn.png",
    ),
  );
  await expect(art(page)).toBeVisible();
  await page.getByLabel("缩放", { exact: true }).fill("1.5");
  const b = await art(page).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 35, b.y + b.height / 2 + 25);
  await page.mouse.up();
  expect(
    Number(await page.getByLabel("水平", { exact: true }).inputValue()),
  ).toBeGreaterThan(0);
  await png(page, 1440);
  await page.evaluate(() => {
    window.NativeStore = {
      exportPoster: (payload, share) =>
        (window.imageRequest = { start: payload.slice(0, 8), share }),
    };
  });
  await act(page, "share");
  await expect
    .poll(() => page.evaluate(() => window.imageRequest))
    .toEqual({ start: "iVBORw0K", share: true });
  await act(page, "save");
  await expect
    .poll(() => page.evaluate(() => window.imageRequest.share))
    .toBe(false);
  await act(page, "back");
  await open(page, "2024-02-29");
  await expect(art(page)).toBeHidden();
});

test("月报及年鉴使用真实训练日，长图与三联画独立输出，空档期不造数据", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await launch(page);
  await page.evaluate(() => document.body.classList.add("light"));
  await open(page, "2024-02");
  await expect(art(page)).toHaveAttribute("aria-label", /2 个训练日/);
  for (const style of ["phase", "calendar", "progress"]) {
    await choose(page, "style", style);
    await expect(art(page)).toBeVisible();
  }
  await open(page, "2024");
  await expect(art(page)).toHaveAttribute("aria-label", /3 个训练日/);
  await choose(page, "style", "annual");
  await png(page, 3240);
  await choose(page, "style", "series");
  const images = [];
  for (const index of [0, 1, 2]) {
    await choose(page, "page", index);
    images.push(
      await art(page).evaluate((canvas) => canvas.toDataURL().length),
    );
  }
  expect(new Set(images).size).toBe(3);
  expect(await page.evaluate(() => drawn.join(" "))).not.toMatch(
    /私人|88\.9|kg/,
  );
  await open(page, "2023");
  await expect(page.locator(root)).toContainText("还没有训练记录");
  await expect(art(page)).toHaveCount(0);
  await act(page, "back");
  expect(errors).toEqual([]);
});
