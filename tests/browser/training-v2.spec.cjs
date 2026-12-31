const { test, expect } = require("@playwright/test");
const C = require("../../app/src/main/assets/core.js");
const enableRest = require("../enable-rest.cjs");
const act = (page, id) => page.locator('[data-action="' + id + '"]').first();
const click = (p, a) => act(p, a).click();
const state = (p) =>
  p.evaluate(() => JSON.parse(localStorage.getItem("jilian-state")));
const begin = async (p, ids = ["benchpress"]) => {
  await p.goto("/");
  await click(p, "freeStart");
  for (const id of ids) {
    if (id === "plank_recorder") {
      await p.locator("#picker-search").fill("pingbanzhicheng");
      await p.locator("#picker-search").blur();
    }
    await p.locator('[data-action=pick][data-id="' + id + '"]').click();
  }
  await expect(act(p, "confirmPicker")).toBeInViewport({ ratio: 1 });
  await click(p, "confirmPicker");
};
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.setViewportSize({ width: 320, height: 700 });
});
test("勾组单次提交并同步统计，删除后清除关联计时且不弹撤销条", async ({
  page: p,
}) => {
  const requests = [];
  p.on("request", (r) => requests.push(r.url()));
  await begin(p);
  await enableRest(p);
  expect(
    requests.some((r) =>
      /legacy-catalog|poster-art|exercise-guidance/.test(r),
    ),
  ).toBeFalsy();
  const first = p.locator('[data-field="weight"]').first();
  await first.fill("60");
  await expect(p.locator("[data-delta]")).toHaveCount(0);
  await first.blur();
  await p.evaluate(() => {
    window.saves = 0;
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (...args) {
      window.saves++;
      return original.apply(this, args);
    };
  });
  await click(p, "toggleSet");
  expect(await p.evaluate(() => window.saves)).toBe(1);
  await expect(p.locator("#running-summary")).toContainText("600 kg");
  const check = p.locator(".check").nth(1);
  expect(
    await check.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
      );
    }),
  ).toBe(true);
  await act(p, "timerPlus").focus();
  await p.waitForTimeout(1200);
  await expect(act(p, "timerPlus")).toBeFocused();
  await click(p, "timerPause");
  await p.reload();
  await expect(p.locator(".rest-bar")).toContainText("已暂停");
  await click(p, "toggleSet");
  await expect(p.locator(".rest-bar")).toHaveCount(0);
  await click(p, "toggleSet");
  const reps = p.locator("[data-field=reps]").first();
  await reps.fill("8");
  await reps.blur();
  await expect(p.locator("#running-summary")).toContainText("480 kg");
  await reps.fill("0");
  await reps.blur();
  await click(p, "finish");
  await expect(p.locator("#toast")).toContainText("有效");
  expect((await state(p)).sessions.length).toBe(0);
  await reps.fill("8");
  await reps.blur();
  await click(p, "removeSet");
  await click(p, "deleteSet");
  await expect(p.locator(".set-row.done")).toHaveCount(0);
  await expect(p.locator("#undo, [data-action=undoRemove]")).toHaveCount(0);
  expect((await state(p)).timer).toBeNull();
  expect((await state(p)).active.exercises[0].sets).toHaveLength(2);
  await p.locator("[data-field=weight]").first().fill("60");
  await reps.fill("8");
  await reps.blur();
  await click(p, "toggleSet");
  await click(p, "finish");
  await expect(p.getByRole("dialog")).toContainText("480 kg");
  await click(p, "confirmFinish");
  await click(p, "feeling");
  await expect(p.locator(".finish-page")).toContainText("480");
  await click(p, "editSession");
  await expect(p.locator("#session-notes")).toHaveCount(0);
  await p.locator("#edit-0-0-reps").fill("9");
  await p.locator("#edit-0-0-reps").blur();
  await p
    .locator("#session-photo")
    .setInputFiles("app/src/main/assets/poster-art/mountain-dawn.png");
  await expect(p.locator("#memory-photo img")).toBeVisible();
  await click(p, "applySession");
  await expect(p.locator(".finish-page")).toContainText("540");
  const w = (await state(p)).sessions[0];
  expect(w.photo.startsWith("data:image/jpeg;base64,")).toBe(true);
  expect(w.notes).toBe("");
  expect(w.feeling).toBe("轻松");
  expect(C.importBackup(C.exportBackup(await state(p))).sessions[0]).toEqual(w);
  await click(p, "sharePeriod");
  await expect(p.locator(".rp-studio")).toBeVisible();
  await p.evaluate(() => window.handleBack());
  await expect(p.locator(".finish-page")).toBeVisible();
});
test("动作替换、排序、交替组、RPE 和动作备注随重启保留", async ({
  page: p,
}) => {
  await begin(p, ["benchpress", "dumbellpress"]);
  await enableRest(p);
  await click(p, "exerciseMenu");
  await click(p, "swap");
  await p.locator("[data-action=pick][data-id=incline-benchpress]").click();
  await click(p, "confirmPicker");
  await expect(p.locator(".exercise-card").first()).toContainText(
    "上斜杠铃卧推",
  );
  await click(p, "exerciseMenu");
  await click(p, "moveDown");
  await click(p, "exerciseMenu");
  await p.locator("#ex-note").fill("2 档");
  await p.locator("#ex-note").blur();
  await p.locator("#ex-pair").selectOption({ index: 1 });
  await click(p, "saveExercise");
  await click(p, "removeSet");
  await p.locator("#group-effort").selectOption("RPE 7");
  await click(p, "saveSetMeta");
  await click(p, "toggleSet");
  expect((await state(p)).timer).toBeNull();
  await p.locator(".exercise-card").nth(1).locator(".check").first().click();
  const timer = (await state(p)).timer;
  expect(timer.duration).toBe(90);
  await p.reload();
  const paired = (await state(p)).active.exercises;
  expect(paired[0].pair).toBe(paired[1].id);
  expect(paired[1].pair).toBe(paired[0].id);
  await p
    .locator(".exercise-card")
    .nth(1)
    .locator("[data-action=exerciseMenu]")
    .click();
  await click(p, "removeExercise");
  expect((await state(p)).timer).toBeNull();
  await expect(p.locator("#undo, [data-action=undoRemove]")).toHaveCount(0);
  await p.reload();
  const w = (await state(p)).active;
  expect(w.exercises[0].note).toBe("2 档");
  expect(w.exercises).toHaveLength(1);
  expect(w.exercises[0].pair).toBeUndefined();
  expect(w.exercises[0].sets[0].effort).toBe("RPE 7");
});
test("足迹在跨年后跟随当前月份", async ({ page: p }) => {
  await p.clock.install({ time: new Date(2026, 11, 31, 23, 55) });
  await p.goto("/");
  await p.locator("[data-tab=history]").click();
  await expect(p.locator(".fp")).toContainText("2026 年 12 月");
  await p.clock.fastForward(360000);
  await expect(p.locator(".fp")).toContainText("2027 年 1 月");
  await expect(p.locator(".fp [aria-current=date]")).toHaveAttribute(
    "data-date",
    "2027-01-01",
  );
});
test("跨日首页切换到新的一天，已开始的训练保留原日期", async ({ page: p }) => {
  await p.clock.install({ time: new Date(2026, 0, 19, 23, 55) });
  await p.goto("/");
  await expect(p.locator(".day.selected")).toHaveAttribute(
    "data-date",
    "2026-01-19",
  );
  await p.clock.fastForward(360000);
  await expect(p.locator(".day.selected")).toHaveAttribute(
    "data-date",
    "2026-01-20",
  );
  await click(p, "freeStart");
  await p.clock.fastForward(86400000);
  expect((await state(p)).active.date).toBe("2026-01-20");
});
test("自动计时确认后以秒数结算，历史修正及备份替换前可恢复", async ({
  page: p,
}) => {
  await begin(p, ["plank_recorder"]);
  await click(p, "holdSet");
  await click(p, "endHold");
  await p.locator("#hold-value").fill("45");
  await p.locator("#hold-value").blur();
  await click(p, "saveHold");
  expect((await state(p)).timer).toBeNull();
  await click(p, "finish");
  await expect(p.getByRole("dialog")).toContainText("45 秒");
  await click(p, "confirmFinish");
  await expect(p.locator(".finish-page")).not.toContainText("kg");
  const old = await state(p);
  await p.locator("[data-tab=me]").click();
  await p.locator("#import-file").setInputFiles({
    name: "blank.json",
    mimeType: "application/json",
    buffer: Buffer.from(C.exportBackup(C.initialState())),
  });
  await click(p, "applyImport");
  expect((await state(p)).sessions.length).toBe(0);
  await click(p, "preferences");
  await click(p, "restorePrevious");
  await p.evaluate(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "jilian-state") {
        Storage.prototype.setItem = save;
        throw Error("模拟写入失败");
      }
      return save.apply(this, arguments);
    };
  });
  await click(p, "applyImport");
  await expect(p.locator("#toast")).toContainText("模拟写入失败");
  expect((await state(p)).sessions.length).toBe(0);
  expect(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem("riji-before-import")).sessions,
    ),
  ).toEqual(old.sessions);
  await click(p, "applyImport");
  expect((await state(p)).sessions).toEqual(old.sessions);
});
