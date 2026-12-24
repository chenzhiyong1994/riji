const { test, expect } = require("@playwright/test");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const C = require("../../app/src/main/assets/core.js");

function workouts() {
  const state = C.initialState();
  const dates = [
    "01-29",
    "02-05",
    "02-12",
    "02-19",
    "02-29",
    "02-29",
    ...Array.from(
      { length: 10 },
      (_, i) => String(i + 3).padStart(2, "0") + "-01",
    ),
  ];
  state.sessions = dates.map((md, i) => {
    const date = "2024-" + md;
    const startedAt = Date.parse(date) + (i % 8) * 3600000;
    return {
      id: "session-" + i,
      date,
      startedAt,
      endedAt: startedAt + 600000,
      exercises: [
        {
          id: "movement-" + i,
          exerciseId: "custom-bench",
          name: "私人卧推",
          mode: "weight",
          sets: [
            { ...C.initialSet(), reps: 5, weight: i < 5 ? 75 : 80, done: true },
            { ...C.initialSet(), reps: 5, weight: 120, done: false },
          ],
        },
      ],
    };
  });
  return state;
}

const canvas = (page) => page.locator(".rp-studio canvas");
const focus = (page) => page.locator(".rp-hero select");
const flag = (page, key) => page.locator('[data-rp-flag="' + key + '"]');
const style = (page, key) => page.locator('[data-rp-style="' + key + '"]');
const open = (page, period) =>
  page.evaluate(
    (period) => RijiPosters.open({ state: window.workouts, period }),
    period,
  );
const drawn = (page) =>
  page.evaluate(() => window.printed.map(([s]) => s).join(" "));

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 660 });
  await page.goto(
    process.env.RIJI_PORT
      ? "http://127.0.0.1:" + process.env.RIJI_PORT + "/"
      : "/",
  );
  await page.evaluate((state) => {
    document.getElementById("welcome")?.click();
    window.workouts = state;
    window.printed = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (this.canvas.closest(".rp-studio"))
        window.printed.push([String(text), this.fillStyle]);
      return original.call(this, text, ...args);
    };
  }, workouts());
});

// Hash the actual preview before clicking Save, including texture and typography.
function previewHash(page) {
  return canvas(page).evaluate(async (el) => {
    const png = await new Promise((resolve) => el.toBlob(resolve, "image/png"));
    const digest = await crypto.subtle.digest(
      "SHA-256",
      await png.arrayBuffer(),
    );
    return Array.from(new Uint8Array(digest));
  });
}
async function savePreview(page) {
  const hash = await previewHash(page);
  const download = page.waitForEvent("download");
  await page.locator('[data-rp="save"]').click();
  const bytes = fs.readFileSync(await (await download).path());
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(bytes.readUInt32BE(16)).toBe(1080);
  expect(bytes.readUInt32BE(20)).toBe(1440);
  expect(createHash("sha256").update(bytes).digest()).toEqual(
    Buffer.from(hash),
  );
}

test("日签突出真实重量突破，手动重点失效时回退并移除隐藏的内容", async ({
  page,
}) => {
  await open(page, "2024-02-29");
  await expect(style(page, "iron")).toHaveAttribute("aria-pressed", "true");
  await expect(focus(page)).toHaveValue("");
  expect(await drawn(page)).toMatch(
    /重量新纪录.*80\s*kg.*原纪录 75 kg.*\+5 kg/,
  );
  expect(await drawn(page)).not.toMatch(/私人|120/);
  await page.locator('[data-rp-tab="text"]').click();
  await flag(page, "names").check();
  await expect.poll(() => drawn(page)).toContain("私人卧推");
  await flag(page, "names").uncheck();
  await focus(page).selectOption("完成组数");
  await expect.poll(() => drawn(page)).toMatch(/完成组数.*2\s*组/);
  await flag(page, "sets").uncheck();
  await expect(focus(page)).toHaveValue("");
  await expect(page.getByLabel("海报文案")).toHaveValue("原纪录 75 kg");
  await page.evaluate(() => (window.printed.length = 0));
  await flag(page, "work").uncheck();
  await expect(focus(page)).not.toContainText("kg");
  await flag(page, "pr").uncheck();
  await expect(focus(page)).not.toContainText("个人突破");
  await expect.poll(() => drawn(page)).toMatch(/训练时长.*20\s*分钟/);
  expect(await drawn(page)).not.toMatch(/私人|kg|新纪录/);
});

test("拾级按训练日比较上月，可换重点、恢复文案，切换训练日历后保留样式", async ({
  page,
}) => {
  await open(page, "2024-02");
  await expect(style(page, "rise")).toHaveAttribute("aria-pressed", "true");
  await expect(canvas(page)).toHaveAttribute("aria-label", /4 个训练日/);
  expect(await drawn(page)).toMatch(/比 1 月多练了 3 天/);
  await expect(focus(page)).toBeVisible();
  await focus(page).selectOption("weeks");
  await page.locator('[data-rp-tab="text"]').click();
  const caption = page.getByLabel("海报文案");
  await expect(caption).toHaveValue(/连续四周/);
  await caption.fill("自定义句子");
  await expect(canvas(page)).toHaveAttribute("aria-label", /自定义句子/);
  await caption.blur();
  await focus(page).selectOption("");
  await expect(caption).toHaveValue("比 1 月多练了 3 天");
  await focus(page).selectOption("weeks");
  await expect(caption).toHaveValue("自定义句子");
  await page.locator('[data-rp="restore"]').click();
  await expect(caption).toHaveValue(/连续四周/);
  await savePreview(page);
  await page.locator('[data-rp-tab="styles"]').click();
  await page.evaluate(() => (window.printed.length = 0));
  await style(page, "calendar").click();
  await expect.poll(() => drawn(page)).toContain("29");
  const colors = await page.evaluate(() =>
    Object.fromEntries(window.printed.filter(([n]) => /^\d{2}$/.test(n))),
  );
  expect(Object.keys(colors)).toHaveLength(29);
  expect(colors["29"]).not.toBe(colors["28"]);
  expect(
    Object.keys(colors)
      .filter((n) => colors[n] === colors["29"])
      .sort(),
  ).toEqual(["05", "12", "19", "29"]);
  await page.locator('[data-rp="back"]').click();
  await open(page, "2024-02");
  await expect(style(page, "calendar")).toHaveAttribute("aria-pressed", "true");
  await expect(focus(page)).toHaveValue("");
  expect(
    await page
      .locator(".rp-studio")
      .evaluate((el) => el.scrollWidth <= innerWidth),
  ).toBe(true);
});

test("年鉴默认纪念章，全年每月训练和去重天数均与导出预览一致", async ({
  page,
}) => {
  await open(page, "2024");
  await expect(style(page, "medal")).toHaveAttribute("aria-pressed", "true");
  await expect(canvas(page)).toHaveAttribute("aria-label", /15 个训练日/);
  expect(await drawn(page)).toContain("每个月都在练");
  const first = await previewHash(page);
  await style(page, "ring").click();
  await style(page, "medal").click();
  expect(await previewHash(page)).toEqual(first);
  await savePreview(page);
});
