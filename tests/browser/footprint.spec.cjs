const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");
function buildState() {
  const state = C.initialState();
  const date = C.dateKey();
  const yesterday = new Date(Date.parse(date) - 86400000)
    .toISOString()
    .slice(0, 10);
  state.plans.push({
    id: "plan-a",
    name: "休息日前的推拉",
    exerciseIds: ["benchpress"],
  });
  state.sessions = [date, date, yesterday, "2024-02-29", "2023-11-01"].map(
    (day, i) => {
      const startedAt = Date.parse(day) + (i === 0 ? 3600000 : 0);
      return {
        id: "id" + i,
        date: day,
        title: "自主训练 " + i,
        startedAt,
        endedAt: startedAt + (i + 1) * 600000,
        notes: i === 0 ? "记录 <b>原样文字</b>" : "",
        feeling: "轻松",
        ...(i === 0 ? { planId: "plan-a" } : {}),
        exercises: [
          {
            id: "e" + i,
            name: "杠铃卧推",
            exerciseId: "benchpress",
            mode: "weight",
            category: "胸",
            sets: [
              {
                id: "s" + i,
                weight: i < 3 ? 55 : 50,
                reps: 12 - i,
                seconds: 0,
                type: "normal",
                done: true,
              },
            ],
          },
        ],
      };
    },
  );
  state.bodyLogs = [
    { id: "a", date: yesterday, weight: 65, waist: 0 },
    { id: "b", date, weight: 64.8, waist: 0 },
  ];
  return state;
}
async function launch(page, state) {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.addInitScript(
    (data) => localStorage.setItem("jilian-state", data),
    JSON.stringify(state),
  );
  await page.goto("/");
  await page.locator('[data-tab="history"]').click();
}
async function poster(page, name, period) {
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.locator(".rp-studio header")).toContainText(
    period.replaceAll("-", "."),
  );
  await page.locator('[data-rp="back"]').click();
}
const shot = (page, name) =>
  page.screenshot({
    path: "qa/footprint-v2/" + name + ".png",
    fullPage: false,
    animations: "disabled",
  });
test("足迹按日月切换、跨月检索、趋势与日月分享使用真实记录", async ({
  page,
}) => {
  const state = buildState(),
    day = state.sessions[0].date;
  await launch(page, state);
  await poster(page, "分享本月训练", day.slice(0, 7));
  await page.locator(`[data-fp="day"][data-date="${day}"]`).click();
  await expect(page.locator(".history-item")).toHaveCount(2);
  await poster(page, "分享当日训练", day);
  const search = page.getByLabel("搜索全部训练");
  await search.fill("休息日前");
  await expect(page.locator(".history-item")).toHaveCount(1);
  await search.fill("胸");
  await expect(page.locator(".history-item")).toHaveCount(5);
  await search.fill("杠铃卧推");
  await expect(page.locator(".history-item")).toHaveCount(5);
  await search.fill("");
  await search.blur();
  await page.locator('[data-fp="clear"]').click();
  await shot(page, "calendar-live");
  await page.getByRole("button", { name: "趋势", exact: true }).click();
  await expect(page.locator(".fp-plot")).toHaveCount(2);
  await expect(page.locator(".fp-latest").last()).toContainText("-0.2 kg");
  await page.getByLabel("选择比较方式").selectOption("55");
  await expect(page.locator(".fp-latest").first()).toContainText("12 次");
  for (const key of ["7", "30", "90", "year", "all"]) {
    await page.locator(`[data-fp="range"][data-value="${key}"]`).click();
    await expect(page.locator(".fp-latest").first()).toContainText("12 次");
  }
  await page.locator('[data-fp="range"][data-value="30"]').click();
  await shot(page, "progress-live");
  await page.locator(".fp-record").last().click();
  await expect(page.getByRole("dialog")).toContainText("自主训练");
});
test("时间之环按闰年、月份、日期旋转和放大，明暗模式与年报入口可用", async ({
  page,
}) => {
  const state = buildState();
  state.settings.theme = "light";
  await page.setViewportSize({ width: 320, height: 760 });
  await launch(page, state);
  await page.getByRole("button", { name: "年鉴", exact: true }).click();
  const dial = page.locator(".fp-dial");
  await expect(page.locator(".fp-memo").first()).toContainText(
    "<b>原样文字</b>",
  );
  await expect(page.locator(".fp-memo b")).toHaveCount(0);
  await page.getByLabel("选择年鉴").selectOption("2023");
  await expect(page.locator("[data-tick]")).toHaveCount(365);
  await page.getByLabel("选择年鉴").selectOption("2024");
  await expect(page.locator("[data-tick]")).toHaveCount(366);
  await expect(dial).toHaveAttribute("aria-valuetext", "2024-02-29");
  await poster(page, "分享年度海报", "2024");
  await page.getByRole("button", { name: "放大到当月" }).click();
  await expect(page.locator("[data-tick]")).toHaveCount(29);
  await dial.press("ArrowRight");
  await expect(dial).toHaveAttribute("aria-valuetext", "2024-03-01");
  await page.getByLabel("查看年鉴日期").fill("2024-02-29");
  await page.getByRole("button", { name: "缩小到全年" }).click();
  await shot(page, "almanac-live");
  const { x, y, width } = await dial.boundingBox();
  await page.mouse.move(x + width / 2, y + width * 0.1);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.9, y + width * 0.5, { steps: 8 });
  await page.mouse.up();
  await expect(dial).not.toHaveAttribute("aria-valuetext", "2024-02-29");
  await dial.press("Home");
  await expect(dial).toHaveAttribute("aria-valuetext", "2024-01-01");
  await page.locator('[data-fp="chapter"][data-date="2024-02"]').click();
  await poster(page, "分享月度训练", "2024-02");
  await page.getByRole("button", { name: "查看当月全部记录" }).click();
  await expect(page.locator(".history-item")).toHaveCount(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("窄屏可直达有记录的月份，点组数和周柱回到对应训练日", async ({
  page,
}) => {
  const state = buildState(),
    day = state.sessions[0].date,
    yesterday = state.sessions[2].date;
  await page.setViewportSize({ width: 320, height: 720 });
  await launch(page, state);
  await page.getByLabel("选择训练月份").selectOption("2023-11");
  await expect(page.locator(".history-item")).toHaveCount(1);
  await expect(page.locator(".history-item")).toContainText("自主训练 4");
  await expect(page.locator(".fp-month-head select")).toHaveValue("2023-11");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.locator("[data-fp=today]").click();
  await expect(page.locator(".fp-month-head select")).toHaveValue(day.slice(0, 7));
  await expect(page.locator(".fp-calendar [aria-pressed=true]")).toHaveCount(0);
  const trends = page.getByRole("button", { name: "趋势", exact: true });
  await trends.click();
  const cell = page.locator(`.fp-month-grid [data-date="${day}"]`);
  await expect(cell).toHaveText("2组");
  await cell.click();
  await expect(page.locator(".history-item")).toHaveCount(2);
  await trends.click();
  await page.locator('[data-fp="range"][data-value="7"]').click();
  const bar = page.locator(`.fp-seven [data-date="${yesterday}"]`);
  await expect(bar).toHaveAccessibleName(yesterday + " · 1 组");
  await bar.click();
  await expect(page.locator(".history-item")).toHaveCount(1);
  await expect(page.locator(".history-item")).toContainText("自主训练 2");
  expect(await page.evaluate(() => localStorage.getItem("jilian-state"))).toBe(
    JSON.stringify(state),
  );
});
test("记录、年鉴已移除长卷入口，空年鉴没有伪造记录", async ({
  page,
}) => {
  const urls = [];
  page.on("request", (request) => urls.push(request.url()));
  await launch(page, C.initialState());
  await expect(page.getByText("训练长卷")).toHaveCount(0);
  await page.getByRole("button", { name: "年鉴", exact: true }).click();
  await expect(page.locator(".fp-center strong")).toHaveText("0");
  await expect(page.locator("[data-fp=share]")).toHaveCount(0);
  await expect(page.getByText("训练长卷")).toHaveCount(0);
  expect(urls.some((url) => /journey|poster-art/.test(url))).toBeFalsy();
});
