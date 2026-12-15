const { test } = require("node:test");
const assert = require("node:assert/strict");
const F = require("../app/src/main/assets/footprint.js");
const { prepare } = require("../app/src/main/assets/poster-focus.js");

function session(
  date,
  {
    weight = 75,
    reps = 8,
    mode = "weight",
    seconds = 0,
    minutes = 50,
    offset = 0,
  } = {},
) {
  const startedAt = Date.parse(date) + offset;
  return {
    id: `${date}-${offset}`,
    date,
    startedAt,
    endedAt: startedAt + 60000 * minutes,
    title: "私人训练",
    notes: "不要分享",
    exercises: [
      {
        exerciseId: "bench",
        name: "卧推",
        mode,
        sets: [
          {
            weight,
            reps: mode === "time" ? 0 : reps,
            seconds,
            type: "normal",
            done: true,
          },
        ],
      },
    ],
  };
}
const days = (month, n) =>
  Array.from({ length: n }, (_, i) =>
    session(month + "-" + String(i + 1).padStart(2, "0")),
  );
const ids = (list) => list.map((f) => f.id);
const hidden = { duration: false, work: false, pr: false, sets: false };

test("日签按当时的真实纪录推荐，编辑选项时不读取历史或改写训练", () => {
  const date = "2026-11-20";
  const active = session("2026-11-19", { weight: 88 });
  active.endedAt = null;
  const state = {
    sessions: [
      session("2026-12-01", { weight: 105 }),
      session(date, { weight: 80 }),
      active,
      session("2026-11-18"),
    ],
  };
  const before = JSON.stringify(state);
  const recommendations = prepare(state, date, F.summary(state, date));
  assert.equal(JSON.stringify(state), before);
  Object.defineProperty(state, "sessions", {
    get() {
      throw Error("重新读取训练历史");
    },
  });
  assert.deepEqual(recommendations()[0], {
    id: "pr-0",
    title: "重量新纪录",
    value: "80",
    unit: "kg",
    caption: "原纪录 75 kg",
    extra: "+5 kg",
    choice: "重量新纪录 · 80 kg",
  });
  assert.equal(recommendations({ names: true })[0].title, "卧推新纪录");
  assert.doesNotMatch(JSON.stringify(recommendations()), /私人|卧推|不要分享/);
  assert.deepEqual(ids(recommendations()), [
    "pr-0",
    "duration",
    "volume",
    "sets",
    "pr",
  ]);
  const noWork = recommendations({ work: false, names: true });
  assert.deepEqual(ids(noWork), ["duration", "sets", "pr"]);
  assert.doesNotMatch(JSON.stringify(noWork), /卧推|kg|纪录|动作次数|计时动作/);
  assert.doesNotMatch(
    JSON.stringify(recommendations({ pr: false, names: true })),
    /卧推|新纪录|突破/,
  );
  assert.deepEqual(ids(recommendations(hidden)), ["sessions"]);
  assert.ok(
    recommendations().every((row) =>
      Object.values(row).every((v) => typeof v === "string"),
    ),
  );
});
test("隐藏动作名后相同突破不重复，开启名称仍可分别选择", () => {
  const date = "2026-11-20";
  const sessions = [session("2026-11-18"), session(date, { weight: 80 })];
  for (const row of sessions) {
    row.exercises.push({
      ...row.exercises[0],
      exerciseId: "squat",
      name: "深蹲",
    });
  }
  const recommend = prepare({ sessions }, date);
  assert.equal(recommend().filter((f) => f.id.startsWith("pr-")).length, 1);
  assert.deepEqual(
    recommend({ names: true })
      .slice(0, 2)
      .map((f) => f.title),
    ["卧推新纪录", "深蹲新纪录"],
  );
});
test("同日反复刷新只推荐最新一项，同重量次数与计时都使用对应旧纪录", () => {
  const date = "2026-11-20";
  const state = {
    sessions: [
      session("2026-11-18"),
      session(date, { weight: 77.5 }),
      session(date, { weight: 80, offset: 3600000 }),
      session(date, { weight: 80, reps: 10, offset: 7200000 }),
    ],
  };
  const list = prepare(state, date)();
  assert.deepEqual(
    list
      .filter((f) => f.id.startsWith("pr-"))
      .map((f) => [f.title, f.value, f.caption, f.extra]),
    [
      ["重量新纪录", "80", "原纪录 77.5 kg", "+2.5 kg"],
      ["80 kg 次数新纪录", "10", "原纪录 8 次", "+2 次"],
    ],
  );
  assert.equal(list.find((f) => f.id === "pr").value, "3");
  for (const [mode, field, unit] of [
    ["time", "seconds", "秒"],
    ["reps", "reps", "次"],
  ]) {
    const recommendations = prepare(
      {
        sessions: [
          session("2026-11-18", { mode, [field]: 30 }),
          session(date, { mode, [field]: 40 }),
        ],
      },
      date,
    );
    assert.deepEqual(
      [recommendations()[0].caption, recommendations()[0].extra],
      [`原纪录 30 ${unit}`, `+10 ${unit}`],
    );
    const basic = recommendations({ pr: false, duration: false });
    assert.equal(basic[0].id, field);
    assert.doesNotMatch(JSON.stringify(basic), /kg|纪录|突破/);
    assert.doesNotMatch(
      JSON.stringify(recommendations({ work: false })),
      /40|30|纪录/,
    );
  }
});
test("首次、回归与里程碑只依据当日和过去已完成的训练，主数字具名", () => {
  const date = "2026-11-20";
  const today = session(date);
  const first = prepare({ sessions: [session("2026-11-21"), today] }, date);
  assert.equal(first()[0].id, "first");
  assert.equal(first({ duration: false })[0].title, "首次训练 · 训练容量");
  assert.doesNotMatch(JSON.stringify(first()), /新纪录|突破|里程碑|回归/);
  const timed = prepare(
    { sessions: [session(date, { mode: "time", seconds: 45, minutes: 0 })] },
    date,
  )();
  assert.equal(timed[0].title, "首次训练 · 计时动作");
  assert.equal(timed[0].value, "45");
  const back = prepare(
    { sessions: [session("2026-11-05"), today] },
    date,
  )({ duration: false, work: false });
  assert.equal(back[0].title, "回归训练 · 完成组数");
  assert.match(back[0].caption, /间隔 14 天/);
  assert.equal(
    prepare({ sessions: [session("2026-11-06"), today] }, date)()[0].id,
    "duration",
  );
  for (const count of [10, 100]) {
    const earlier = Array.from({ length: count - 1 }, (_, offset) =>
      session("2026-11-19", { offset }),
    );
    const list = prepare(
      { sessions: [...earlier, today, session("2026-11-21")] },
      date,
    )();
    assert.equal(list[0].id, "milestone");
    assert.equal(list[0].value, String(count));
  }
});
test("月报比较去重后的天数，换分享重点仍保留训练天数，不重复时长", () => {
  const state = {
    sessions: [
      ...days("2026-10", 14),
      session("2026-10-01", { offset: 3600000 }),
      ...days("2026-11", 18),
      session("2026-12-01"),
    ],
  };
  const recommendations = prepare(state, "2026-11");
  const list = recommendations();
  assert.equal(list[0].id, "month-gain");
  assert.equal(list[0].caption, "比 10 月多练了 4 天");
  assert.equal(list[0].extra, "累计 15 小时");
  assert.ok(
    list.every(
      (f) => f.title === "11 月训练" && f.value === "18" && f.unit === "天",
    ),
  );
  const duration = list.find((f) => f.id === "duration");
  assert.equal(duration.caption, "累计 15 小时");
  assert.doesNotMatch(duration.extra, /小时/);
  assert.doesNotMatch(
    JSON.stringify(recommendations(hidden)),
    /小时|分钟|kg|组|纪录/,
  );
  assert.equal(recommendations(hidden)[0].extra, "");
  assert.deepEqual(prepare(state, "2026-09")(), []);
});
test("连续四周按自然周和训练日核实，跨年比较与闰月不混入其他月份", () => {
  const dates = [2, 5, 9, 14, 18, 21, 25, 29];
  const sessions = dates.map((d) =>
    session("2026-11-" + String(d).padStart(2, "0")),
  );
  assert.equal(
    prepare({ sessions }, "2026-11")()[0].caption,
    "连续四周，每周至少练 2 天",
  );
  const interrupted = [
    ...sessions.slice(0, 4),
    ...sessions.slice(-2),
    session("2026-10-31"),
  ];
  assert.ok(
    !ids(prepare({ sessions: interrupted }, "2026-11")()).includes("weeks"),
  );
  const jan = prepare(
    { sessions: [session("2025-12-31"), ...days("2026-01", 2)] },
    "2026-01",
  )();
  assert.equal(jan[0].caption, "比 12 月多练了 1 天");
  const feb = prepare({ sessions: [session("2024-02-29")] }, "2024-02")();
  assert.equal(feb[0].id, "start");
  assert.equal(feb[0].value, "1");
  assert.doesNotMatch(JSON.stringify(feb), /比 |连续|纪录/);
});
test("年鉴优先全年覆盖、时长及实际刷新次数，低频年份不补齐缺失的月份", () => {
  const sessions = Array.from({ length: 12 }, (_, i) =>
    session("2026-" + String(i + 1).padStart(2, "0") + "-01", {
      minutes: 60,
      weight: 50 + i,
    }),
  );
  const recommendations = prepare({ sessions }, "2026");
  const list = recommendations();
  assert.equal(list[0].id, "all-months");
  assert.equal(list[0].caption, "这一年，每个月都在练");
  assert.equal(list[0].extra, "累计 12 小时  /  11 次刷新个人纪录");
  assert.ok(
    list.every(
      (f) => f.title === "全年训练" && f.value === "12" && f.unit === "天",
    ),
  );
  assert.doesNotMatch(
    JSON.stringify(recommendations({ duration: false, pr: false })),
    /小时|纪录|突破/,
  );
  const partial = prepare({ sessions: sessions.slice(0, 2) }, "2026")();
  assert.doesNotMatch(JSON.stringify(partial), /每个月|连续四周|比去年/);
  assert.match(partial[0].caption, /2 个月/);
});
