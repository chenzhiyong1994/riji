const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");
const today = "2026-03-04";
const lastWeek = "2026-02-25";
const read = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("jilian-state")));
const act = (p, action) => p.locator(`[data-action="${action}"]`);
const tab = (p, target) => p.locator(`[data-tab="${target}"]`).click();

function session(id, date, hour, kg) {
  const start = Date.parse(date) + hour * 3600000;
  return {
    id,
    date,
    title: id,
    startedAt: start,
    endedAt: start + 1800000,
    notes: "旧状态",
    exercises: [
      ["dumbellpress", "哑铃卧推", "胸"],
      ["benchpress", "杠铃卧推", "胸"],
      ["legpress_machine", "腿举", "腿"],
    ].map(([exerciseId, name, category], i) => ({
      id: "e" + i,
      name,
      category,
      exerciseId,
      mode: "weight",
      perSide: i === 0,
      restSeconds: 120,
      sets: [12, 10, 8].map((reps, j) => ({
        id: "s" + j,
        weight: kg + i * 10 + j * 2.5,
        reps,
        seconds: 0,
        type: j === 0 ? "warmup" : "normal",
        done: true,
        effort: "RIR 2",
      })),
    })),
  };
}
async function launch(p, activeDate) {
  await p.clock.install({ time: new Date(today + "T14:30:00") });
  await p.setViewportSize({ width: 320, height: 680 });
  let s = C.initialState();
  s.settings.fastStart = true;
  s.settings.restSeconds = 90;
  s.sessions = [
    session("最近一次", "2026-03-03", 9, 60),
    session("晚间训练", lastWeek, 19, 40),
    session("早间训练", lastWeek, 8, 37.5),
    session("更早的训练", "2025-12-31", 10, 20),
  ];
  if (activeDate) s = C.startWorkout(s, { title: "已开始", date: activeDate });
  await p.addInitScript((state) => {
    if (!localStorage.getItem("jilian-state"))
      localStorage.setItem("jilian-state", JSON.stringify(state));
  }, s);
  await p.goto("/");
  return s;
}

test("按上周今天复练，预览长记录与返回保留筛选，单边录入取当天数据且上次可一键填入和撤销", async ({
  page: p,
}) => {
  const original = await launch(p);
  await expect(p.locator(".home-history .fp-entry")).toHaveCount(2);
  await act(p, "historyPicker").click();
  const dialog = p.getByRole("dialog");
  await act(dialog, "historyWeek").click();
  await expect(dialog.locator(".fp-entry")).toHaveCount(2);
  await dialog.locator("#history-search").fill("早间");
  await expect(dialog.locator(".fp-entry")).toHaveCount(1);
  await expect(dialog.locator(".copy-day")).toHaveCount(0);
  await dialog.locator("#history-search").blur();
  await dialog.locator(".history-item").click();
  const start = act(dialog, "repeatSession");
  await expect(start).toBeInViewport({ ratio: 1 });
  await dialog
    .locator(".body-scroll")
    .evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(start).toBeInViewport({ ratio: 1 });
  await p.keyboard.press("Escape");
  await expect(dialog.locator("#history-search")).toHaveValue("早间");
  await expect(act(dialog, "historyWeek")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await act(dialog, "copyHistory").click();
  await expect(dialog).toHaveCount(0);
  const draft = await read(p);
  expect(draft.active).toMatchObject({
    date: today,
    title: "早间训练",
    notes: "",
    endedAt: null,
  });
  expect(draft.sessions).toEqual(original.sessions);
  expect(draft.plans).toHaveLength(0);
  await expect(p.locator(".check.done")).toHaveCount(0);
  const card = p.locator(".exercise-card").first();
  const weight = card.locator("[data-field=weight]").first();
  const previous = act(card, "usePrevious").first();
  await expect(weight).toHaveValue("18.75");
  await expect(previous).toHaveText("30×12");
  await act(card, "toggleSet").first().click();
  await act(p, "timerPause").click();
  const before = await read(p);
  await previous.click();
  await expect(weight).toHaveValue("30");
  await expect(p.locator("#running-summary")).toContainText("720 kg");
  await expect(previous).toHaveText("撤销");
  await previous.click();
  await expect(weight).toHaveValue("18.75");
  await expect(p.locator("#running-summary")).toContainText("450 kg");
  expect(await read(p)).toEqual(before);
  await previous.click();
  await weight.fill("21.5");
  await weight.blur();
  await expect(previous).toHaveText("30×12");
  await p.reload();
  await expect(weight).toHaveValue("21.5");
  expect((await read(p)).active.exercises[0].sets[0].weight).toBe(43);
  expect((await read(p)).timer).toEqual(before.timer);
  expect((await read(p)).sessions).toEqual(original.sessions);
});

test("日历跨月选择两场，整天照练生成独立的新组，并保护当天进行中的训练", async ({
  page: p,
}) => {
  const s = await launch(p);
  await act(p, "historyPicker").click();
  await act(p.getByRole("dialog"), "historyCalendar").click();
  await p.locator("[data-fp=prev]").click();
  const date = p.locator(`[data-fp=day][data-date="${lastWeek}"]`);
  await date.click();
  await expect(p.locator(".fp-entry")).toHaveCount(2);
  await p.locator(".copy-day").click();
  const records = await read(p);
  expect(records.sessions).toEqual(s.sessions);
  expect(records.active.date).toBe(today);
  expect(records.active.exercises.map((e) => e.sets[0].weight)).toEqual([
    37.5, 47.5, 57.5, 40, 50, 60,
  ]);
  await expect(p.locator(".set-row.done")).toHaveCount(0);
  await act(p, "toggleSet").first().click();
  await act(p, "timerPause").click();
  const saved = await read(p);
  await tab(p, "history");
  await p.locator(".fp-entry [data-action=copyHistory]").first().click();
  await expect(p.getByRole("dialog")).toContainText("确认追加");
  await p.keyboard.press("Escape");
  expect(await read(p)).toEqual(saved);
  await p.locator(".fp-entry [data-action=copyHistory]").first().click();
  await act(p, "appendHistory").click();
  const appended = await read(p);
  expect(appended.active.id).toBe(saved.active.id);
  expect(appended.active.exercises.slice(0, 6)).toEqual(saved.active.exercises);
  expect(appended.active.exercises).toHaveLength(9);
  expect(appended.timer).toEqual(saved.timer);
  expect(appended.sessions).toEqual(s.sessions);
  expect(C.importBackup(C.exportBackup(appended))).toEqual(appended);
  await expect(p.locator(".exercise-card").nth(6)).toBeInViewport();
});

test("足迹能从跨年检索结果直接开始，勾选保存后旧记录完全不变", async ({
  page: p,
}) => {
  const s = await launch(p);
  await tab(p, "history");
  const input = p.getByLabel("搜索全部训练");
  await input.fill("12-31");
  await expect(p.locator(".fp-entry")).toHaveCount(1);
  await act(p, "clearSearch").click();
  await expect(input).toHaveValue("");
  await input.fill("更早");
  await input.blur();
  await act(p, "copyHistory").click();
  await expect(p.locator("[data-field=weight]").first()).toHaveValue("10");
  await act(p, "toggleSet").first().click();
  await act(p, "finish").click();
  await act(p, "confirmFinish").click();
  const result = await read(p);
  expect(result.active).toBeNull();
  expect(result.sessions[0].date).toBe(today);
  expect(result.sessions.slice(1)).toEqual(s.sessions);
  expect(C.workoutStats(result.sessions[0]).volume).toBe(240);
});

test("有跨日未结束训练时禁止覆盖和追加，返回原现场", async ({ page: p }) => {
  const s = await launch(p, "2026-03-03");
  await tab(p, "history");
  await act(p, "copyHistory").first().click();
  await expect(p.getByRole("dialog")).toContainText("2026-03-03");
  await expect(act(p, "appendHistory")).toHaveCount(0);
  await act(p, "resumeWorkout").click();
  await expect(p.locator(".work-meta")).toContainText("已开始");
  expect(await read(p)).toEqual(s);
});
