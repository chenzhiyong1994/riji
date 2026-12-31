const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function bridge(reply) {
  const calls = [];
  const window = {
    prompt(name, payload) {
      assert.equal(name, "__RIJI_NATIVE__");
      const request = JSON.parse(payload);
      calls.push(request);
      return reply(request);
    },
  };
  vm.runInNewContext(fs.readFileSync("ios/Riji/native-bridge.js", "utf8"), {
    window,
  });
  return { store: window.NativeStore, calls };
}

test("iOS 保存只有在原生磁盘写入成功后才返回成功，失败不能冒充已保存", () => {
  let persisted = '{"sessions":[]}';
  const { store } = bridge(({ method, value }) => {
    if (method === "load")
      return JSON.stringify({ ok: true, value: persisted });
    if (value.includes("reject"))
      return JSON.stringify({ ok: false, error: "磁盘已满" });
    persisted = value;
    return JSON.stringify({ ok: true, value: true });
  });
  assert.equal(store.load(), persisted);
  assert.equal(store.save('{"sessions":[1]}'), true);
  assert.equal(store.load(), '{"sessions":[1]}');
  assert.throws(() => store.save('{"reject":true}'), /磁盘已满/);
  assert.equal(store.load(), '{"sessions":[1]}');
  assert.throws(() => bridge(() => null).store.save("{}"), /本地存储/);
});

test("iOS 备份内容中的中文、引号和脚本样式文本原样传递", () => {
  const { store, calls } = bridge(() =>
    JSON.stringify({ ok: true, value: null }),
  );
  const backup = '{"name":"日跻\\n\\\"</script>"}';
  store.exportBackup(backup);
  store.importBackup();
  store.setTheme(true);
  assert.deepEqual(calls, [
    { method: "exportBackup", value: backup },
    { method: "importBackup", value: null },
    { method: "setTheme", value: true },
  ]);
});

test("iOS 桥透传替补组、当天实际动作和换回原动作所需的输入", () => {
  const C = require("../app/src/main/assets/core.js");
  let saved;
  const { store, calls } = bridge(({ method, value }) => {
    if (method === "save") saved = value;
    return JSON.stringify({
      ok: true,
      value: method === "load" ? saved : true,
    });
  });
  const a = { id: "a", name: "杠铃卧推", category: "胸", mode: "weight" };
  const b = { id: "b", name: "俯卧撑", category: "胸", mode: "reps" };
  const group = C.setSubstitutes(C.initialState(), a.id, [b.id]);
  const s = C.addExercise(C.startWorkout(group), a.id, [a, b]);
  const row = s.active.exercises[0];
  row.sets[0].weight = 42.5;
  const changed = C.substituteExercise(s, row.id, b);
  changed.active.exercises[0].sets[1].reps = 16;
  assert.equal(store.save(C.serialize(changed)), true);
  const restored = C.restore(store.load());
  assert.deepEqual(restored, changed);
  store.exportBackup(C.exportBackup(restored));
  const imported = C.importBackup(calls.at(-1).value);
  const returned = C.substituteExercise(imported, row.id, a);
  const expected = C.clone(s);
  expected.active.exercises[0].swapInputs = [
    {
      exerciseId: b.id,
      mode: b.mode,
      sets: changed.active.exercises[0].sets.map(
        ({ done, ...values }) => values,
      ),
    },
  ];
  assert.deepEqual(returned, expected);
  assert.deepEqual(
    C.substituteExercise(C.restore(C.serialize(returned)), row.id, b),
    changed,
  );
});

test("iOS 替换前快照保留原文，写入失败必须传回 false", () => {
  const original = '{"schemaVersion":1,"notes":"保留中文与空格 " }';
  let state = original,
    prior = "",
    writable = true;
  const { store } = bridge(({ method, value }) => {
    if (method === "previous")
      return JSON.stringify({ ok: true, value: prior });
    if (method === "snapshot" && writable) prior = state;
    if (method === "save") state = value;
    return JSON.stringify({ ok: true, value: writable });
  });
  assert.equal(store.previous(), "");
  assert.equal(store.snapshot(), true);
  store.save("{}");
  assert.equal(store.previous(), original);
  writable = false;
  assert.equal(store.snapshot(), false);
  assert.equal(store.previous(), original);
});

test("iOS 海报保存、分享、原始文件与普通备份的请求互相隔离", () => {
  const { store, calls } = bridge(() =>
    JSON.stringify({ ok: true, value: null }),
  );
  const png = "iVBORw0KGgo=";
  store.exportPoster(png, false);
  store.exportPoster(png, true);
  store.exportRaw("unreadable");
  assert.deepEqual(calls, [
    { method: "exportPoster", value: { png, share: false } },
    { method: "exportPoster", value: { png, share: true } },
    { method: "exportRaw", value: "unreadable" },
  ]);
  assert.throws(
    () =>
      bridge(() =>
        JSON.stringify({ ok: false, error: "图片无效" }),
      ).store.exportPoster("bad", true),
    /图片无效/,
  );
});

test("iOS 桥初始化不申请通知权限，休息提醒传毫秒时间戳并用零取消", () => {
  const { store, calls } = bridge(() =>
    JSON.stringify({ ok: true, value: null }),
  );
  assert.equal(calls.length, 0);
  store.feedback(true, false);
  store.feedback(false, true);
  store.scheduleRest(1900000000000);
  store.scheduleRest(0);
  assert.deepEqual(calls, [
    { method: "feedback", value: { vibrate: true, sound: false } },
    { method: "feedback", value: { vibrate: false, sound: true } },
    { method: "scheduleRest", value: 1900000000000 },
    { method: "scheduleRest", value: 0 },
  ]);
});

test("iOS 逐帧查看只向原生传递动画相对路径", () => {
  const file = "animations/01-press-flat-barbell/animation.webp";
  const { store, calls } = bridge(({ value }) =>
    JSON.stringify({ ok: true, value: value === file ? "UklGRg==" : "" }),
  );
  assert.equal(store.motionData(file), "UklGRg==");
  assert.deepEqual(calls, [{ method: "motionData", value: file }]);
});

test("iOS 跟随系统每次读取原生外观，页面手选主题不覆盖系统返回值", () => {
  let light = false;
  const { store, calls } = bridge(({ method }) =>
    JSON.stringify({
      ok: true,
      value: method === "systemLight" ? light : null,
    }),
  );
  assert.equal(store.systemLight(), false);
  store.setTheme(true);
  assert.equal(store.systemLight(), false);
  light = true;
  assert.equal(store.systemLight(), true);
  assert.deepEqual(
    calls.map((call) => call.method),
    ["systemLight", "setTheme", "systemLight", "systemLight"],
  );
});

test("iOS 透传续练草稿，重开与导入后更新同一场训练", () => {
  const C = require("../app/src/main/assets/core.js");
  let raw;
  const { store } = bridge(({ method, value }) => {
    if (method === "save") raw = value;
    return JSON.stringify({ ok: true, value: method === "load" ? raw : true });
  });
  let s = C.addExercise(C.startWorkout(C.initialState()), "a", [
    { id: "a", name: "推举", category: "肩" },
  ]);
  Object.assign(s.active.exercises[0].sets[0], {
    weight: 25,
    reps: 10,
    done: true,
  });
  s = C.finishWorkout(s);
  const prior = s.sessions[0];
  const draft = C.continueSession(s, prior.id);
  draft.active.exercises[0].sets.push({
    ...C.initialSet(),
    weight: 20,
    reps: 12,
    done: true,
  });
  assert.equal(store.save(C.serialize(draft)), true);
  const restored = C.restore(store.load());
  assert.deepEqual(restored, draft);
  const final = C.finishWorkout(C.importBackup(C.exportBackup(restored)));
  assert.equal(final.sessions.length, 1);
  assert.equal(final.sessions[0].id, prior.id);
  assert.equal(C.workoutStats(final.sessions[0]).volume, 490);
});
