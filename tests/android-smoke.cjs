const { _android } = require("playwright");
const { expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const C = require("../app/src/main/assets/core.js");
let device;
const focus = (pattern) =>
  expect
    .poll(
      async () =>
        (await device.shell("dumpsys window"))
          .toString()
          .split("\n")
          .find((l) => l.includes("mCurrentFocus")) || "",
      { timeout: 15000 },
    )
    .toMatch(pattern);
const cancelSystemSheet = async (pattern) => {
  await focus(pattern);
  await device.shell("input keyevent 4");
  await focus(/local\.jilian\.app\//);
};
const documents = /com\.(?:google\.)?android\.documentsui\//;
(async () => {
  if (!process.env.ANDROID_SERIAL)
    throw Error("必须显式指定空白测试设备 ANDROID_SERIAL");
  device = (await _android.devices()).find(
    (d) => d.serial() === process.env.ANDROID_SERIAL,
  );
  if (!device) throw Error("指定模拟器不在线");
  let page = await (await device.webView({ pkg: "local.jilian.app" })).page();
  const before = await page.evaluate(() => NativeStore.load());
  if (
    before &&
    JSON.stringify(C.restore(before)) !== JSON.stringify(C.initialState())
  )
    throw Error("只在空白测试安装中运行，不覆盖已有训练数据");
  const previous = await page.evaluate(() => NativeStore.previous?.());
  if (
    previous &&
    JSON.stringify(C.restore(previous)) !== JSON.stringify(C.initialState())
  )
    throw Error("测试副本须为空白，未覆盖任何恢复副本");
  // An in-place APK update may leave an earlier WebView document attached briefly.
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "训练", exact: true }),
  ).toBeVisible();
  const click = (action) =>
    page.locator(`[data-action="${action}"]`).first().click();
  await click("newWorkout");
  await page.locator("#new-title").fill("NATIVE-QA");
  await click("startWorkout");
  await page.locator('[data-action="pick"][data-id="benchpress"]').click();
  await click("confirmPicker");
  await page.locator('[data-field="weight"]').first().fill("40");
  await click("syncField");
  await expect(page.locator('[data-field="weight"]').last()).toHaveValue("40");
  await page.locator('[data-field="reps"]').first().fill("12");
  await click("toggleSet");
  let saved = JSON.parse(await page.evaluate(() => NativeStore.load()));
  assert.equal(C.workoutStats(saved.active).volume, 480);
  await device.shell("am force-stop local.jilian.app");
  await device.shell("am start -n local.jilian.app/.MainActivity");
  page = await (await device.webView({ pkg: "local.jilian.app" })).page();
  await expect(page.locator('[data-field="weight"]').first()).toHaveValue("40");
  await expect(page.locator(".check.done")).toHaveCount(1);
  await expect(page.locator("#welcome")).toHaveCount(0);
  await device.shell("input keyevent 4");
  await expect(page.locator('[data-action="resumeWorkout"]')).toBeVisible();
  await click("resumeWorkout");
  await expect(page.locator('[data-field="weight"]').last()).toHaveValue("40");
  await expect(page.locator(".check.done")).toHaveCount(1);
  await click("finish");
  await click("confirmFinish");
  await click("sharePeriod");
  await expect(page.locator(".rp-studio canvas").first()).toBeVisible();
  await page.locator('.rp-studio [data-rp="save"]:visible').click();
  await cancelSystemSheet(documents);
  await page.locator('.rp-studio [data-rp="share"]:visible').click();
  await cancelSystemSheet(/intentresolver|ChooserActivity/);
  await device.shell("input keyevent 4");
  await expect(page.locator(".rp-studio")).toHaveCount(0);
  await page.locator('[data-tab="history"]').click();
  await expect(page.locator(".summary")).toContainText("480");
  await page.screenshot({ path: "qa/android-history.png" });
  saved = JSON.parse(await page.evaluate(() => NativeStore.load()));
  assert.equal(saved.sessions.length, 1);
  assert.equal(saved.sessions[0].exercises[0].sets.length, 1);
  await click("journey");
  await expect(page.locator(".journey-node")).toHaveCount(1);
  await expect(page.locator(".journey-detail")).toContainText("480");
  await expect(page.locator(".journey-detail")).toContainText("NATIVE-QA");
  await page.screenshot({ path: "qa/android-journey.png" });
  await page.getByRole("button", { name: "查看完整训练" }).click();
  await expect(page.getByRole("dialog")).toContainText("NATIVE-QA");
  await device.shell("input keyevent 4");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "保存本卷图片" }).click();
  await cancelSystemSheet(documents);
  await expect(page.locator(".journey-detail")).toBeVisible();
  await device.shell("input keyevent 4");
  await expect(
    page.getByRole("heading", { name: "足迹", exact: true }),
  ).toBeVisible();
  await page.locator('[data-tab="movements"]').click();
  await page.locator('[data-action="detail"][data-id="benchpress"]').click();
  await expect(page.locator(".detail-image").first()).toBeVisible();
  await expect(page.locator(".motion-canvas")).toBeVisible();
  await page.getByRole("button", { name: "中段", exact: true }).click();
  assert.equal(
    await page
      .locator(".detail-image")
      .evaluateAll(
        (images) =>
          images.length > 0 &&
          images.every((e) => e.complete && e.naturalWidth > 0),
      ),
    true,
  );
  await device.shell("input keyevent 4");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator('[data-tab="me"]').click();
  await click("body");
  await click("newBody");
  await page.locator("#body-date").fill("2025-01-01");
  await page.locator("#body-height").fill("175");
  await page.locator("#body-weight").fill("72");
  await page.locator("#body-bodyFat").fill("20");
  await page.locator("#body-waist").fill("80");
  await click("saveBody");
  await click("newBody");
  await page.locator("#body-date").fill("2025-02-01");
  await page.locator("#body-weight").fill("70");
  await page.locator("#body-bodyFat").fill("18.3");
  await click("saveBody");
  await device.shell("am force-stop local.jilian.app");
  await device.shell("am start -n local.jilian.app/.MainActivity");
  page = await (await device.webView({ pkg: "local.jilian.app" })).page();
  await page.locator('[data-tab="me"]').click();
  await click("body");
  await expect(page.locator(".body-log")).toHaveCount(2);
  await expect(page.locator("#body-change")).toContainText("-2 kg");
  await page
    .locator('[data-action="bodyMetric"][data-metric="bodyFat"]')
    .click();
  await expect(page.locator("#body-change")).toContainText("-1.7 个百分点");
  saved = C.restore(await page.evaluate(() => NativeStore.load()));
  assert.equal(saved.bodyLogs[1].height, 175);
  assert.equal(saved.bodyLogs[0].bodyFat, 18.3);
  await page.screenshot({ path: "qa/android-body.png" });
  await device.shell("input keyevent 4");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const next = C.initialState();
  const ok = await page.evaluate(
    (state) => NativeStore.save(state),
    JSON.stringify(next),
  );
  assert.equal(ok, true);
  const copyCheck = await page.evaluate((blank) => {
    const old = NativeStore.load();
    const alternate = JSON.stringify({
      ...JSON.parse(blank),
      settings: { ...JSON.parse(blank).settings, weekGoal: 5 },
    });
    const first =
      NativeStore.snapshot() &&
      NativeStore.save(alternate) &&
      NativeStore.previous() === old;
    const rejected = NativeStore.snapshot() && !NativeStore.save("[]");
    const kept =
      NativeStore.load() === alternate && NativeStore.previous() === old;
    const restored =
      NativeStore.save(blank) &&
      NativeStore.load() === blank &&
      NativeStore.previous() === old;
    return { first, rejected, kept, restored };
  }, JSON.stringify(next));
  assert.deepEqual(copyCheck, {
    first: true,
    rejected: true,
    kept: true,
    restored: true,
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "训练", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "qa/android-clean-home.png" });
  fs.writeFileSync(
    "qa/android-smoke.json",
    JSON.stringify(
      {
        passed: true,
        checks: [
          "native_save",
          "sync_unfinished_weights",
          "process_restart_restore",
          "back_minimize_resume",
          "finish_and_statistics",
          "poster_export_and_share_cancel",
          "journey_history_details_export_and_back",
          "offline_animation",
          "android_back",
          "body_measurements_and_trend",
          "body_restart_restore",
          "snapshot_failure_rollback",
          "blank_final_state",
        ],
        device: device.serial(),
      },
      null,
      2,
    ),
  );
  console.log(
    "Android smoke passed: native storage, process restart, offline images, back gesture, clean final state",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (!device) return;
    await device.close();
  });
