window.RijiLibrary = (() => {
  "use strict";
  // Keep search offline, including initials for the complete built-in vocabulary.
  const chars = new Map();
  for (const part of "杠gang 铃ling 卧wo 推tui 哑ya 上shang 斜xie 器qi 械xie 胸xiong 史shi 密mi 斯si 机ji 飞fei 鸟niao 蝴hu 蝶die 夹jia 绳sheng 索suo 双shuang 臂bi 屈qu 伸shen 俯fu 撑cheng 跪gui 姿zi 宽kuan 距ju 高gao 位wei 下xia 拉la 窄zhai 划hua 船chuan 坐zuo 杆gan 引yin 体ti 向xiang 反fan 手shou 辅fu 助zhu 直zhi 压ya 深shen 蹲dun 硬ying 相xiang 扑pu 罗luo 马ma 尼ni 亚ya 哈ha 克ke 前qian 酒jiu 杯bei 腿tui 弯wan 举ju 箭jian 步bu 自zi 重zhong 臀tun 冲chong 髋kuan 外wai 展zhan 内nei 收shou 桥qiao 肩jian 侧ce 平ping 身shen 站zhan 阿a 诺nuo 德de 面mian 锤chui 式shi 牧mu 师shi 凳deng 过guo 头tou 碎sui 颅lu 者zhe 敞chang 开kai 提ti 踵zhong 卷juan 腹fu 仰yang 抬tai 板ban 支zhi 悬xuan 挂gua 死si 虫chong 跑pao 动dong 感gan 单dan 车che 椭tuo 圆yuan 爬pa 楼lou 梯ti 坡po 走zou".split(
    " ",
  ))
    chars.set(part[0], part.slice(1));
  const aliases = {
    深蹲: "squat",
    卧推: "benchpress",
    平板支撑: "plank 平板",
    引体向上: "pullup 引体",
    硬拉: "deadlift",
    俯卧撑: "pushup 伏地挺身",
    划船: "row",
    臀冲: "臀推",
    下拉: "pulldown",
    绳索: "龙门架",
    酒杯: "高脚杯",
    罗马尼亚硬拉: "rdl",
    锤式: "hammer",
    推肩: "肩推",
  };
  const clean = (q) => q.toLowerCase().replace(/[\s·()（）-]/g, "");
  const names = new WeakMap();
  function matches(e, q) {
    if (!q.trim()) return true;
    if (!names.has(e)) {
      const p = [...clean(e.name)].map((c) => chars.get(c) || c);
      names.set(
        e,
        clean(
          [
            e.name,
            e.category,
            e.equipment,
            e.id,
            ...e.parts,
            p.join(""),
            p.map((v) => v[0]).join(""),
            ...Object.keys(aliases)
              .filter((k) => e.name.includes(k))
              .map((k) => aliases[k]),
          ].join("|"),
        ),
      );
    }
    const needle = clean(q);
    if (names.get(e).includes(needle)) return true;
    if (needle.length < 2) return false;
    let i = 0;
    for (const c of clean(e.name)) if (needle[i] === c) i++;
    return i === needle.length;
  }
  const rankingCache = new WeakMap();
  function usage(sessions) {
    if (rankingCache.has(sessions)) return rankingCache.get(sessions);
    const used = new Map();
    sessions
      .slice()
      .sort(TrainCore.newestFirst)
      .forEach((w) =>
        w.exercises.forEach((e) => {
          const use = used.get(e.exerciseId) || {
            position: used.size,
            count: 0,
          };
          use.count++;
          used.set(e.exerciseId, use);
        }),
      );
    rankingCache.set(sessions, used);
    return used;
  }
  function rank(entries, data, scope) {
    const favorite = new Set(data.favorites);
    const used = usage(data.sessions);
    if (scope === "常用" || scope === "最近")
      return entries
        .filter((e) => used.has(e.id))
        .sort((a, b) =>
          scope === "常用"
            ? used.get(b.id).count - used.get(a.id).count
            : used.get(a.id).position - used.get(b.id).position,
        );
    if (scope === "收藏") return entries.filter((e) => favorite.has(e.id));
    return entries.sort(
      (a, b) =>
        Number(favorite.has(b.id)) - Number(favorite.has(a.id)) ||
        (used.get(a.id)?.position ?? 1e6) - (used.get(b.id)?.position ?? 1e6),
    );
  }
  function detail(sheet, e, data, esc) {
    const scroller = sheet.querySelector(".detail-scroll"),
      records = sheet.querySelector(".detail-records");
    const targets = [
      ["演示", ".detail-overview"],
      ["我的记录", ".detail-records"],
      ["动作说明", ".exercise-guide, .exercise-notes"],
    ].filter(([, sel]) => scroller.querySelector(sel));
    const nav = document.createElement("div");
    nav.className = "ex-nav";
    for (const [text, sel] of targets) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.className = "text-btn";
      button.onclick = () => {
        scroller.scrollTop +=
          scroller.querySelector(sel).getBoundingClientRect().top -
          scroller.getBoundingClientRect().top;
      };
      nav.appendChild(button);
    }
    scroller.before(nav);
    const field =
      e.mode === "weight" ? "weight" : e.mode === "time" ? "seconds" : "reps";
    const pts = [];
    for (const w of data.sessions.slice().sort(TrainCore.newestFirst)) {
      const sets = w.exercises
        .filter((x) => x.exerciseId === e.id && e.mode === x.mode)
        .flatMap((x) =>
          x.sets.filter(
            (t) => t.done && t.type !== "warmup" && TrainCore.validSet(e, t),
          ),
        );
      if (sets.length)
        pts.push({
          best: Math.max(...sets.map((t) => t[field])),
          date: w.date,
        });
      if (pts.length === 12) break;
    }
    if (pts.length > 1) {
      pts.reverse();
      const max = Math.max(1, ...pts.map((p) => p.best));
      records
        .querySelector(".record-grid")
        .insertAdjacentHTML(
          "afterend",
          `<div class="axis-note">近 ${pts.length} 次 · 单组最佳（不计热身）</div><div class="ex-spark">${pts.map((p) => `<span aria-label="${esc(p.date)} · ${p.best}" style="height:${Math.max(2, (p.best / max) * 80)}%"></span>`).join("")}</div><div class="between"><small>${pts[0].date}</small><strong>${pts[0].best} → ${pts.at(-1).best}</strong><small>${pts.at(-1).date}</small></div>`,
        );
    }
  }
  return { matches, rank, detail };
})();
