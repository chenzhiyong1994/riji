const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");
const act = (p, a) => p.locator(`[data-action="${a}"]`);
const tap = (p, a) => act(p, a).first().click();
const tab = (p, a) => p.locator(`[data-tab="${a}"]`).click();
const stored = (p) =>
  p.evaluate(() => JSON.parse(localStorage.getItem("jilian-state")));
const pick = (p, id) =>
  p.locator(`[data-action="pick"][data-id="${id}"]`).click();

async function visit(p, state = C.initialState()) {
  state.settings.fastStart = true;
  await p.addInitScript((s) => {
    if (!localStorage.getItem("jilian-state"))
      localStorage.setItem("jilian-state", JSON.stringify(s));
  }, state);
  await p.goto("/");
}
async function inBounds(p) {
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
}
async function equalWidth(rows) {
  const widths = await rows.evaluateAll((items) =>
    items.map((x) => x.getBoundingClientRect().width),
  );
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1);
}
test.beforeEach(async ({ page: p }) => {
  p.on("pageerror", (e) => {
    throw e;
  });
  await p.setViewportSize({ width: 320, height: 680 });
});

test("首页各列对齐，预览健身房模板不创建计划，跨筛选选动作可按序移除", async ({
  page: p,
}) => {
  await visit(p);
  await expect(p.locator(".week .day")).toHaveCount(7);
  await equalWidth(p.locator(".week .day"));
  await equalWidth(p.locator("[data-tab]"));
  await expect(p.locator(".plan-suggestions .plan-preview")).toHaveCount(2);
  await p.locator(".plan-preview").first().click();
  await expect(p.getByRole("dialog")).toContainText("健身房入门");
  await p.keyboard.press("Escape");
  expect((await stored(p)).plans).toHaveLength(0);
  await tap(p, "freeStart");
  await pick(p, "benchpress");
  await pick(p, "dumbellpress");
  const query = p.locator("#picker-search");
  await query.fill("哑铃卧推");
  const second = p.locator('[data-action=pick][data-id="dumbellpress"]');
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await expect(second.locator(".check-circle")).toHaveText("2");
  await tap(p, "clearSearch");
  await expect(query).toHaveValue("");
  await expect(query).toBeFocused();
  await query.blur();
  await p.locator("#picker-category").selectOption("腿");
  await pick(p, "legpress_machine");
  await expect(p.locator(".picked-item span")).toHaveText([
    "杠铃卧推",
    "哑铃卧推",
    /腿举/,
  ]);
  await act(p, "unpick").nth(1).click();
  await expect(p.locator(".picked-item b")).toHaveText(["1", "2"]);
  await expect(act(p, "confirmPicker")).toBeInViewport({ ratio: 1 });
  await tap(p, "confirmPicker");
  expect((await stored(p)).active.exercises.map((e) => e.exerciseId)).toEqual([
    "benchpress",
    "legpress_machine",
  ]);
  await inBounds(p);
});

test("小屏键盘与横屏时搜索、动作列表和确认键保持可见", async ({ page: p }) => {
  await visit(p);
  await tap(p, "freeStart");
  await pick(p, "benchpress");
  await p.locator("#picker-search").focus();
  for (const [width, height] of [
    [320, 354],
    [360, 515],
    [390, 540],
    [812, 375],
    [932, 430],
  ]) {
    await p.setViewportSize({ width, height });
    const sheet = p.getByRole("dialog");
    const search = sheet.locator("#picker-search");
    const confirm = act(p, "confirmPicker");
    const first = act(sheet, "pick").first();
    for (const item of [search, confirm, first, act(sheet, "close")])
      await expect(item).toBeInViewport({ ratio: 0.99 });
    const input = await search.boundingBox(),
      close = await act(sheet, "close").boundingBox(),
      row = await first.boundingBox(),
      button = await confirm.boundingBox();
    expect(
      input.x + input.width <= close.x || close.y + close.height <= input.y,
    ).toBeTruthy();
    expect(row.y + row.height).toBeLessThanOrEqual(button.y);
    expect(row.y).toBeGreaterThanOrEqual(input.y + input.height);
    await inBounds(p);
  }
  await expect(p.locator("#picker-search")).toBeFocused();
  await tap(p, "confirmPicker");
  await expect(p.locator("#picker-search")).not.toBeFocused();
  await expect(p.getByRole("dialog")).toBeVisible();
  expect((await stored(p)).active.exercises).toHaveLength(0);
  await tap(p, "confirmPicker");
  await expect(p.locator(".exercise-card")).toHaveCount(1);
});

test("训练表头无装饰图标，手机各尺寸下行列和触控区对齐，动作列表可直达并恢复位置", async ({
  page: p,
}) => {
  const s = C.initialState();
  const sample = {
    id: "previous",
    title: "推力",
    date: "2024-03-02",
    startedAt: 1709348400000,
    endedAt: 1709350200000,
    notes: "",
    exercises: [
      {
        id: "A",
        exerciseId: "benchpress",
        name: "杠铃卧推",
        category: "胸",
        mode: "weight",
        sets: [
          {
            id: "a",
            weight: 67.5,
            reps: 12,
            seconds: 0,
            type: "normal",
            done: true,
          },
        ],
      },
    ],
  };
  s.sessions = [sample];
  await visit(p, s);
  await tap(p, "freeStart");
  for (const id of [
    "benchpress",
    "dumbellpress",
    "machinepress",
    "incline-benchpress",
  ])
    await pick(p, id);
  await tap(p, "confirmPicker");
  const card = p.locator(".exercise-card").first();
  const headers = card.locator(".set-row.labels");
  await expect(headers.locator("svg")).toHaveCount(0);
  await expect(headers.locator(":scope > *")).toHaveText([
    "组",
    "上次",
    "总重 kg",
    "次数",
    "完成",
  ]);
  await expect(p.locator(".jump-list")).toHaveCount(0);
  await expect(act(card, "usePrevious")).toHaveCSS(
    "text-decoration-line",
    "none",
  );
  for (const width of [320, 360, 375, 390, 430]) {
    await p.setViewportSize({ width, height: 765 });
    await inBounds(p);
    const result = await card.evaluate((el) => {
      const center = (x) =>
        x.getBoundingClientRect().x + x.getBoundingClientRect().width / 2;
      const title = document.querySelector(".live-title .work-meta");
      const labels = el.querySelector(".set-row.labels").children;
      const row = Array.from(
        el.querySelector(".set-row:not(.labels)").children,
      );
      return {
        title: center(title) - innerWidth / 2,
        alignment: row.map((x, i) => center(x) - center(labels[i])),
        heights: row.map((x) => x.getBoundingClientRect().height),
      };
    });
    expect(Math.abs(result.title)).toBeLessThan(1);
    expect(result.alignment.every((x) => Math.abs(x) < 1)).toBeTruthy();
    expect(Math.min(...result.heights)).toBeGreaterThanOrEqual(44);
  }
  await tap(p, "workoutIndex");
  await expect(act(p, "jumpExercise")).toHaveCount(4);
  await act(p, "jumpExercise").nth(2).click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  const target = p.locator(".exercise-card").nth(2).locator(".exercise-head");
  await expect(target).toBeInViewport({ ratio: 1 });
  const y = await p.evaluate(() => window.scrollY);
  expect(y).toBeGreaterThan(300);
  const before = await stored(p);
  await tab(p, "history");
  await tab(p, "training");
  await expect(target).toBeInViewport({ ratio: 1 });
  expect(await p.evaluate(() => window.scrollY)).toBe(y);
  expect(await stored(p)).toEqual(before);
});

test("收藏不重载演示，保留说明位置，取消最后一项收藏不唤起搜索键盘", async ({
  page: p,
}) => {
  await visit(p);
  await tab(p, "movements");
  const search = p.locator("#movement-search");
  await search.fill("卧推");
  await tap(p, "clearSearch");
  await expect(search).toBeFocused();
  await search.blur();
  await p.locator('[data-action=detail][data-id="benchpress"]').click();
  const nav = p.locator(".ex-nav");
  const current = nav.locator('[aria-current="location"]');
  await expect(current).toHaveText("演示");
  await nav.getByText("动作说明").click();
  await expect(current).toHaveText("动作说明");
  const scroll = p.locator(".detail-scroll");
  const y = await scroll.evaluate((x) => x.scrollTop);
  expect(y).toBeGreaterThan(100);
  const canvas = await p.locator(".motion-canvas").elementHandle();
  await tap(p, "favorite");
  await expect(act(p, "favorite")).toHaveAttribute("aria-pressed", "true");
  expect(await canvas.evaluate((c) => c.isConnected)).toBe(true);
  expect(await scroll.evaluate((x) => x.scrollTop)).toBe(y);
  await scroll.evaluate((x) => {
    x.scrollTop = x.scrollHeight;
  });
  await expect(current).toHaveText("我的记录");
  await tap(p, "close");
  const favorites = p.locator('[data-action=libraryScope][data-value="收藏"]');
  await favorites.click();
  await expect(act(p, "detail")).toHaveCount(1);
  await tap(p, "detail");
  await tap(p, "favorite");
  await tap(p, "close");
  await expect(act(p, "detail")).toHaveCount(0);
  await expect(favorites).toBeFocused();
  await expect(search).not.toBeFocused();
  await inBounds(p);
});
