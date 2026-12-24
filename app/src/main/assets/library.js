window.RijiLibrary = (() => {
  "use strict";
  // Keep search offline, including initials for the complete built-in vocabulary.
  const chars = new Map();
  const vocabulary =
    "杠gang 铃ling 卧wo 推tui 哑ya 上shang 斜xie 器qi 械xie 胸xiong 史shi 密mi 斯si 机ji 飞fei 鸟niao 蝴hu 蝶die" +
    " 夹jia 绳sheng 索suo 双shuang 臂bi 屈qu 伸shen 俯fu 撑cheng 跪gui 姿zi 宽kuan 距ju 高gao 位wei 下xia 拉la 窄zhai" +
    " 划hua 船chuan 坐zuo 杆gan 引yin 体ti 向xiang 反fan 手shou 辅fu 助zhu 直zhi 压ya 深shen 蹲dun 硬ying 相xiang 扑pu" +
    " 罗luo 马ma 尼ni 亚ya 哈ha 克ke 前qian 酒jiu 杯bei 腿tui 弯wan 举ju 箭jian 步bu 自zi 重zhong 臀tun 冲chong" +
    " 髋kuan 外wai 展zhan 内nei 收shou 桥qiao 肩jian 侧ce 平ping 身shen 站zhan 阿a 诺nuo 德de 面mian 锤chui 式shi 牧mu" +
    " 师shi 凳deng 过guo 头tou 碎sui 颅lu 者zhe 敞chang 开kai 提ti 踵zhong 卷juan 腹fu 仰yang 抬tai 板ban 支zhi 悬xuan" +
    " 挂gua 死si 虫chong 跑pao 动dong 感gan 单dan 车che 椭tuo 圆yuan 爬pa 楼lou 梯ti 坡po 走zou 潘pan 雷lei 对dui" +
    " 握wo 山shan 羊yang 挺ting 保bao 加jia 利li 分fen 后hou 撤che 地di 踢ti 胯kua 壶hu 摆bai 交jiao 叉cha 耸song" +
    " 集ji 中zhong 佐zuo 特te 曼man 负fu 抗kang 旋xuan 转zhuan 伐fa 木mu 弓gong 弹tan 力li 带dai 替ti 拍pai 击ji" +
    " 掌zhang 门men 框kuang 挤ji 印yin 度du 离li 心xin 片pian 文wen 倾qing 吊diao 环huan 海hai 豹bao 合he 跳tiao 打da" +
    " 字zi 靠kao 墙qiang 主zhu 垂chui 背bei 水shui 低di 猫mao 牛niu 婴ying 儿er 突tu 队dui 阔kuo 肌ji 型xing 扶fu" +
    " 梅mei 多duo 雪xue 天tian 使shi 胛jia 滑hua 游you 泳yong 训xun 练lian 穿chuan 针zhen 毛mao 巾jin 团tuan 世shi 界jie" +
    " 最zui 好hao 的de 绕rao 立li 抓zhua 束shu 战zhan 横heng 脚jiao 折zhe 刀dao 倒dao 借jie 空kong 拳quan 土tu 耳er" +
    " 其qi 起qi 尤you 里li 部bu 热re 包bao 拖tuo 曳ye 正zheng 托tuo 球qiu 健jian 等deng 长chang 阻zu 桌zhuo 脑nao" +
    " 膝xi 半ban 椅yi 螃pang 蟹xie 泰tai 肱gong 三san 颈jing 芬fen 腕wan 指zhi 尖jian 农nong 夫fu 行xing 拧ning 触chu" +
    " 滚gun 轮lun 熊xiong 狗gou 静jing 态tai 持chi 架jia 龙long 旗qi 程cheng 波bo 比bi 摇yao 角jiao 药yao 砸za 登deng" +
    " 俄e 两liang 雨yu 刷shua 脊ji 柱zhu 扭niu 哥ge 本ben 根gen 箱xiang 眼yan 镜jing 蛇she 杰jie 斐fei 逊xun 曲qu" +
    " 超chao 人ren 蚌bang 蛙wa 怪guai 兽shou 翻fan 趾zhi 垫dian 户hu 徒tu 鸽ge 子zi 早zao 安an 六liu 萨sa 泽ze" +
    " 奇qi 风feng 枪qiang 顶ding 阶jie 初chu 虾xia 腰yao 青qing 趴pa 跟gen 原yuan 骑qi 枕zhen 快kuai 速su 北bei 欧ou" +
    " 西xi 冰bing 橇qiao 班ban 牙ya 股gu 四si 路lu 攀pan 腘guo 拜bai 日ri 踝huai 台tai 小xiao";
  for (const part of vocabulary.split(" ")) chars.set(part[0], part.slice(1));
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
            e.id.replace(/^owngym-/, ""),
            ...e.parts,
            ...(e.aliases || []),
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
  function rank(entries, data, scope, query = "") {
    const favorite = new Set(data.favorites);
    const used = usage(data.sessions);
    if (scope === "常用" || scope === "最近")
      entries = entries
        .filter((e) => used.has(e.id))
        .sort((a, b) =>
          scope === "常用"
            ? used.get(b.id).count - used.get(a.id).count
            : used.get(a.id).position - used.get(b.id).position,
        );
    else if (scope === "收藏")
      entries = entries.filter((e) => favorite.has(e.id));
    else
      entries.sort(
        (a, b) =>
          Number(favorite.has(b.id)) - Number(favorite.has(a.id)) ||
          (used.get(a.id)?.position ?? 1e6) - (used.get(b.id)?.position ?? 1e6),
      );
    // Keep an exact exercise or alias ahead of its variations, even across pages.
    const needle = clean(query.trim());
    if (!needle) return entries;
    const exact = [],
      alias = [],
      partial = [];
    for (const e of entries) {
      if (clean(e.name) === needle) exact.push(e);
      else if (e.aliases?.some((a) => clean(a) === needle)) alias.push(e);
      else partial.push(e);
    }
    return [...exact, ...alias, ...partial];
  }
  function detail(sheet, e, data, esc) {
    const scroller = sheet.querySelector(".detail-scroll"),
      records = sheet.querySelector(".detail-records");
    const targets = [
      ["演示", ".detail-overview"],
      ["动作说明", ".exercise-guide, .exercise-notes"],
      ["我的记录", ".detail-records"],
    ].filter(([, sel]) => scroller.querySelector(sel));
    const nav = document.createElement("nav");
    nav.className = "ex-nav";
    nav.setAttribute("aria-label", "动作详情导航");
    const sections = targets.map(([, selector]) =>
      scroller.querySelector(selector),
    );
    let active = -1;
    function highlight(index) {
      if (index === active) return;
      nav.children[active]?.removeAttribute("aria-current");
      nav.children[index].setAttribute("aria-current", "location");
      active = index;
    }
    let requestedTop;
    for (const [index, [text]] of targets.entries()) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.className = "text-btn";
      button.onclick = () => {
        const y =
          sections[index].getBoundingClientRect().top -
          scroller.getBoundingClientRect().top;
        scroller.scrollTop = index === 0 ? 0 : scroller.scrollTop + y - 12;
        requestedTop = scroller.scrollTop;
        highlight(index);
      };
      nav.appendChild(button);
    }
    scroller.before(nav);
    highlight(0);
    scroller.addEventListener(
      "scroll",
      () => {
        if (requestedTop === scroller.scrollTop) return;
        requestedTop = undefined;
        const edge =
          scroller.getBoundingClientRect().top + scroller.clientHeight * 0.3;
        const bottom =
          scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <=
          1;
        const next = sections.findIndex(
          (s) => s.getBoundingClientRect().top > edge,
        );
        highlight(
          bottom || next === -1 ? sections.length - 1 : Math.max(0, next - 1),
        );
      },
      { passive: true },
    );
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
