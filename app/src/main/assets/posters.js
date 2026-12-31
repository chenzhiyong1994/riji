/* Offline print studio. Drawing functions never receive the training database. */
(() => {
  "use strict";
  const formats = { "3:4": 1440, "4:5": 1350, "9:16": 1920, "1:1": 1080 };
  const styles = {
    day: {
      iron: "力量",
      dawn: "晨光",
      speed: "疾速",
      peak: "山海",
      photo: "摄影",
      press: "杂志",
    },
    month: {
      rise: "拾级",
      calendar: "训练日历",
      progress: "进步",
      phase: "月相",
    },
    year: {
      medal: "纪念章",
      ring: "时间之环",
      annual: "年鉴长图",
      series: "三联画",
    },
  };
  const labels = { day: "训练日签", month: "训练月报", year: "训练年鉴" };
  const preferenceKey = "riji-poster-preferences";
  const two = (n) => String(n).padStart(2, "0");
  const number = (n) => n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const tau = Math.PI * 2;
  const sans = 'Arial, "PingFang SC", "Microsoft YaHei", sans-serif';
  const serif = 'Georgia, "Songti SC", "Noto Serif CJK SC", SimSun, serif';
  const mono = "Consolas, Menlo, monospace";
  const cream = "#f6f5e7";
  const ink = "#15322d";
  const gold = "#ffcf77";
  const mint = "#bbf1ab";
  const paper = "#f4f0e6";
  const width = 1080;
  const months = Array.from({ length: 12 }, (_, i) => two(i + 1));
  const daysOf = (month) => new Date(month + "-01T12:00:00Z");
  function dayCount(month) {
    const start = daysOf(month);
    start.setUTCMonth(start.getUTCMonth() + 1, 0);
    return start.getUTCDate();
  }
  function monthlyData(summary, year) {
    return months.map((m) => {
      const prefix = year + "-" + m;
      const active = summary.activeDates.filter((date) =>
        date.startsWith(prefix),
      );
      return { m, days: active.length, total: dayCount(prefix) };
    });
  }
  function milestones(s, opts) {
    return s.safeMilestones.filter((x) => opts.pr || !x.includes("突破"));
  }
  // Draw directly at export resolution. CSS alone scales the preview.
  function painter(ctx) {
    function box(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function dot(x, y, r, color) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, tau);
      ctx.fillStyle = color;
      ctx.fill();
    }
    function orbit(x, y, r, color, weight = 1, start = 0, end = tau) {
      ctx.beginPath();
      ctx.arc(x, y, r, start, end);
      ctx.lineWidth = weight;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    function line(x, y, x2, y2, color, weight = 2) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x2, y2);
      ctx.lineWidth = weight;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    function label(
      text,
      x,
      y,
      size,
      color,
      weight = 500,
      align = "left",
      max = 940,
      font = sans,
    ) {
      ctx.font = weight + " " + size + "px " + font;
      ctx.textBaseline = "middle";
      ctx.textAlign = align;
      ctx.fillStyle = color;
      const s = String(text);
      if (ctx.measureText(s).width > max) {
        const fit = Math.max(
          24,
          Math.floor((size * max) / ctx.measureText(s).width),
        );
        ctx.font = weight + " " + fit + "px " + font;
      }
      ctx.fillText(s, x, y, max);
    }
    function gradient(y, h, stops) {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      stops.forEach(([at, color]) => g.addColorStop(at, color));
      return g;
    }
    function glow(x, y, radius, color) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
      g.addColorStop(0, color);
      g.addColorStop(1, color.slice(0, 7) + "00");
      dot(x, y, radius, g);
    }
    function stars(h) {
      let seed = 1877;
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 500; i++)
        dot(
          random() * width,
          random() * h,
          0.5 + random() * 1.9,
          i % 9 ? "#f0fff62a" : "#fbffef88",
        );
    }
    function brand(x, y, color) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(0.58, 0.58);
      // Same outline as brand-mark.svg, tinted for print.
      ctx.fillStyle = color;
      ctx.fill(
        new Path2D(
          "M43 22H75C96 22 106 35 101 53C98 65 90 71 80 74L93 98H72L52 59H69C77 59 82 56 84 49C86 42 82 38 74 38H56L37 98H18Z",
        ),
      );
      ctx.restore();
      label("日跻", x + 78, y + 35, 38, color, 700);
    }
    function moon(x, y, r, phase, light, shade) {
      dot(x, y, r, shade);
      if (phase === 0) return;
      const side = phase <= 0.5 ? 1 : -1;
      const k = Math.cos(tau * phase);
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const a = Math.PI * (i / 60 - 0.5);
        ctx.lineTo(x + r * Math.cos(a) * side, y + r * Math.sin(a));
      }
      for (let i = 60; i >= 0; i--) {
        const a = Math.PI * (i / 60 - 0.5);
        ctx.lineTo(x + r * Math.cos(a) * k * side, y + r * Math.sin(a));
      }
      ctx.fillStyle = light;
      ctx.fill();
    }
    return {
      box,
      dot,
      orbit,
      line,
      label,
      gradient,
      glow,
      stars,
      brand,
      moon,
      ctx,
    };
  }
  function header(
    p,
    model,
    color,
    subtitle,
    date = model.period.replaceAll("-", "."),
  ) {
    if (model.opts.brand) p.brand(56, 53, color);
    else p.label(labels[model.kind], 68, 88, 36, color, 600);
    p.label(date, 1012, 85, 37, color, 600, "right", 470, mono);
    p.line(68, 144, 1012, 144, color + "62");
    p.label(subtitle, 68, 190, 28, color, 600, "left", 920, mono);
  }
  function statsRow(p, y, stats, color, accent) {
    if (!stats.length) return;
    const step = 960 / stats.length;
    stats.forEach(([value, unit, title], i) => {
      const x = 60 + step * (i + 0.5);
      p.label(value, x, y, 72, color, 700, "center", step - 16);
      p.label(
        title + " · " + unit,
        x,
        y + 68,
        30,
        accent,
        500,
        "center",
        step - 12,
      );
    });
  }
  function foot(p, m, h, color, accent, stats = m.facts) {
    const { summary } = m;
    const top = h - (stats.length ? 270 : 130);
    p.line(68, top, 1012, top, color + "55");
    statsRow(p, top + 68, stats, color, accent);
    const hasName = m.showName;
    p.label(m.caption, 68, h - 66, 39, color, 500, "left", hasName ? 560 : 944);
    if (hasName)
      p.label(summary.topExercise, 1012, h - 66, 35, accent, 600, "right", 350);
  }
  function mainFact(m) {
    const { value, unit, title } = m.story;
    return {
      hero: [value, unit, title],
      rest: m.facts.filter((f) => f[2] !== title),
    };
  }
  function drawDawn(p, m, h) {
    const { hero, rest } = mainFact(m);
    const horizon = (h - 260) * 0.73 + 65;
    const r = Math.min(366, horizon * 0.48);
    p.box(
      0,
      0,
      width,
      h,
      p.gradient(0, horizon, [
        [0, "#081e2b"],
        [0.41, "#21535b"],
        [0.78, "#be9a6f"],
        [1, "#fa9752"],
      ]),
    );
    p.stars(horizon);
    p.glow(540, horizon, r * 1.9, "#ffd96fc9");
    for (let i = 0; i < 135; i++) {
      const a = Math.PI * (1 + i / 134);
      const end = r + (i % 9 ? 35 : 71);
      p.line(
        540 + Math.cos(a) * (r + 14),
        horizon + Math.sin(a) * (r + 14),
        540 + Math.cos(a) * end,
        horizon + Math.sin(a) * end,
        "#fff5c680",
      );
    }
    p.dot(
      540,
      horizon,
      r,
      p.gradient(horizon - r, r, [
        [0, "#fffcd4"],
        [1, "#ffb151"],
      ]),
    );
    p.box(
      0,
      horizon,
      1080,
      h - horizon,
      p.gradient(horizon, h - horizon, [
        [0, "#a06b48"],
        [0.12, "#22524e"],
        [0.58, "#112d34"],
        [1, "#0c2028"],
      ]),
    );
    for (let i = 0; i < 22; i++) {
      const half = r * (1 - i / 25) * (0.78 + 0.2 * Math.cos(i * 47));
      const x = 540 + Math.sin(i * 7) * 46;
      const y = horizon + 9 + 5 * i + 0.25 * i * i;
      if (y < h - 284)
        p.line(
          x - half,
          y,
          x + half,
          y,
          i < 4 ? "#fff3ad" : "#f9b97799",
          6 - i * 0.21,
        );
    }
    p.line(0, horizon, 1080, horizon, "#ffeac1", 3);
    header(p, m, cream, "晨 光   /   D A I L Y   L O G");
    const event = milestones(m.summary, m.opts)[0];
    if (event)
      p.label(
        event.split(" · ").at(-1),
        1012,
        190,
        30,
        gold,
        500,
        "right",
        498,
      );
    p.label(
      hero[0],
      540,
      horizon - r * 0.44,
      r * 0.68,
      "#382920",
      800,
      "center",
      r * 1.44,
    );
    p.label(
      hero[2] + " · " + hero[1],
      540,
      horizon - r * 0.108,
      32,
      "#552e22",
      600,
      "center",
    );
    foot(p, m, h, cream, "#ded5bd", rest);
  }
  function drawSpeed(p, m, h) {
    const { hero, rest } = mainFact(m);
    const y = (h - 80) / 2;
    p.box(0, 0, width, h, "#111511");
    const acid = "#d5ff48";
    p.ctx.save();
    p.ctx.translate(540, y);
    p.ctx.transform(1, -0.28, -0.52, 1, 0, 0);
    for (let i = -14; i <= 14; i++) {
      p.box(
        i * 58,
        -h * 0.25,
        44 - Math.abs(i),
        h * 0.5,
        i % 3 ? "#2c3422" : "#323d20",
      );
    }
    p.box(-850, -h * 0.18, 1700, h * 0.36, acid);
    const c = "#10150f";
    p.label(hero[0], 0, 5, Math.min(400, h * 0.32), c, 900, "center", 900);
    p.ctx.restore();
    p.box(0, 0, 1080, 156, "#111511");
    header(p, m, cream, "");
    p.label("TRAIN HARD", 64, 218, 67, acid, 900, "left", 640);
    const tagY = h - 345;
    p.box(550, tagY - 40, 470, 80, "#111511");
    p.label(
      hero[2] + " / " + hero[1],
      1010,
      tagY,
      47,
      cream,
      700,
      "right",
      430,
    );
    p.box(0, h - 270, 1080, 270, "#111511");
    foot(p, m, h, cream, acid, rest);
  }
  function crop(image, h, opts) {
    const scale = Math.max(1080 / image.width, h / image.height) * opts.zoom;
    const w = image.width * scale,
      height = image.height * scale;
    return {
      x: ((1080 - w) * (1 - opts.x)) / 2,
      y: ((h - height) * (1 - opts.y)) / 2,
      w,
      h: height,
    };
  }
  function drawImage(p, m, h, image) {
    const mountain = m.style === "peak";
    const placement = crop(
      image,
      h,
      mountain ? { zoom: 1, x: -0.85, y: 0 } : m.opts,
    );
    p.box(0, 0, width, h, "#18372f");
    p.ctx.drawImage(image, placement.x, placement.y, placement.w, placement.h);
    p.box(
      0,
      0,
      width,
      h,
      p.gradient(0, h, [
        [0, "#0a181bbf"],
        [0.42, "#11282008"],
        [0.67, "#091c2088"],
        [1, "#061817f5"],
      ]),
    );
    header(
      p,
      m,
      cream,
      mountain
        ? "山 海   /   M O R N I N G"
        : "光 影   /   F I E L D   N O T E S",
    );
    const { hero, rest } = mainFact(m);
    if (mountain) {
      const r = Math.min(104, h * 0.07);
      const x = placement.x + placement.w * 0.818,
        y = h * 0.462;
      p.orbit(x, y, r, "#f9e3a86e", 2);
      p.orbit(x, y, r * 1.46, "#f9e3a844", 1.5);
      p.line(x - 200, y, x + 200, y, "#f9e3a870");
    }
    p.ctx.shadowColor = "#0c19197d";
    p.ctx.shadowBlur = 18;
    p.label(
      hero[0],
      62,
      h - 444,
      185,
      cream,
      600,
      "left",
      930,
      mountain ? serif : sans,
    );
    p.label(hero[2] + "  /  " + hero[1], 70, h - 323, 35, cream, 500);
    p.ctx.shadowBlur = 0;
    foot(p, m, h, cream, "#e5e4ce", rest);
  }
  function drawPress(p, m, h) {
    const red = "#bd351f";
    p.box(0, 0, 1080, h, paper);
    header(p, m, ink, "T R A I N I N G    /    N º " + m.period.slice(-2));
    const { hero, rest } = mainFact(m);
    const mid = (h - 80) / 2;
    const radius = Math.min(410, (h - 500) / 2);
    p.ctx.save();
    p.ctx.translate(540, mid);
    p.ctx.scale(1, Math.min(1, (h - 606) / (radius * 2.47)));
    p.ctx.rotate(-0.43);
    for (let i = 0; i < 82; i++) {
      const t = i / 81;
      p.ctx.beginPath();
      p.ctx.ellipse(
        0,
        (t - 0.5) * radius * 1.4,
        474 * (0.9 - 0.23 * Math.cos(t * tau)),
        radius * 0.46,
        -0.18 * Math.sin(t * tau),
        0,
        tau,
      );
      p.ctx.strokeStyle = red;
      p.ctx.lineWidth = 3;
      p.ctx.stroke();
    }
    p.ctx.restore();
    p.box(0, mid - 105, width, 210, paper);
    p.label(hero[0], 68, mid, 199, ink, 600, "left", 648, serif);
    p.label(hero[2], 1012, mid - 33, 45, red, 600, "right", 248, serif);
    p.label(hero[1], 1012, mid + 42, 42, ink, 500, "right");
    p.box(0, h - 285, width, 285, paper);
    foot(p, m, h, ink, "#565f51", rest);
  }

  function night(p, h) {
    p.box(
      0,
      0,
      width,
      h,
      p.gradient(0, h, [
        [0, "#0b1819"],
        [0.53, "#142f2b"],
        [1, "#091716"],
      ]),
    );
    p.glow(540, h * 0.5, 592, "#3273597f");
    p.stars(h);
  }
  // The same bearings as the history ring. Month boundaries respect leap years.
  function yearDial(p, m, y, r) {
    const { summary: s, opts, period: year } = m;
    const spans = monthlyData(s, year);
    const count = spans.reduce((sum, month) => sum + month.total, 0);
    const angle = (day) => (day * tau) / count - Math.PI / 2;
    const tick = (a, start, end, color, size) =>
      p.line(
        540 + Math.cos(a) * start,
        y + Math.sin(a) * start,
        540 + Math.cos(a) * end,
        y + Math.sin(a) * end,
        color,
        size,
      );
    p.orbit(540, y, r, "#dfffc757", 1.5);
    p.orbit(540, y, r * 0.728, "#dfffc766", 1.5);
    p.orbit(540, y, r * 0.545, "#dfffc734", 1.5);
    p.orbit(540, y, r * 0.512, "#dfffc71a", 1.5);
    let index = 0;
    const max = Math.max(1, ...Object.values(s.byDay).map((d) => d.duration));
    for (const { m: month, total } of spans) {
      const mid = angle(index + (total - 1) / 2);
      p.label(
        month,
        540 + Math.cos(mid) * r * 0.635,
        y + Math.sin(mid) * r * 0.635,
        Math.max(21, r * 0.064),
        "#dddcc7",
        500,
        "center",
        100,
        mono,
      );
      tick(angle(index), 0.69 * r, 0.725 * r, cream, 2);
      for (let day = 1; day <= total; day++, index++) {
        const d = s.byDay[year + "-" + month + "-" + two(day)];
        const a = angle(index);
        const pr = opts.pr && d?.prCount;
        const color = "hsl(" + (171 - (index / count) * 95) + ",72%,70%)";
        const length = d
          ? r *
            (0.82 + 0.16 * (opts.duration ? Math.sqrt(d.duration / max) : 0.75))
          : r * 0.783;
        tick(
          a,
          r * 0.746,
          length,
          d ? (pr ? gold : color) : "#72958b",
          d ? r * 0.0097 : r * 0.004,
        );
        if (d) {
          const x = 540 + Math.cos(a) * length,
            cy = y + Math.sin(a) * length;
          p.glow(x, cy, pr ? 19 : 12, pr ? "#ffcf77ac" : "#9ffcaa77");
          if (pr) p.dot(x, cy, 4, gold);
        }
      }
    }
    const phase = window.RijiFootprint.moon(s.activeDates.at(-1)).phase;
    p.moon(540, y - 0.32 * r, r * 0.078, phase, cream, "#517065");
    p.orbit(540, y - 0.32 * r, r * 0.078, "#deebba77");
    p.label(
      s.days,
      540,
      y + r * 0.023,
      0.4 * r,
      cream,
      600,
      "center",
      r * 0.88,
      serif,
    );
    p.label(
      "训 练 日",
      540,
      y + r * 0.315,
      Math.max(23, r * 0.075),
      "#d7ebca",
      500,
      "center",
    );
  }
  function monthDial(p, m, y, r) {
    const { summary: s, period, opts } = m;
    const count = dayCount(period);
    p.orbit(540, y, r * 0.755, "#dfffc756", 1.5);
    p.orbit(540, y, r * 0.712, "#dfffc731", 1.5);
    p.orbit(540, y, r, "#dfffc747", 1.5);
    for (let i = 0; i < count; i++) {
      const a = (i * tau) / count - Math.PI / 2;
      const date = period + "-" + two(i + 1);
      const x = 540 + Math.cos(a) * r * 0.875;
      const cy = y + Math.sin(a) * r * 0.875;
      const info = s.byDay[date];
      const color = opts.pr && info?.prCount ? gold : mint;
      if (info) p.glow(x, cy, r * 0.119, color + "84");
      p.moon(
        x,
        cy,
        r * 0.06,
        window.RijiFootprint.moon(date).phase,
        info ? color : "#648379",
        info ? "#577561" : "#294339",
      );
      p.orbit(x, cy, r * 0.067, info ? color : "#678177", info ? 3.4 : 1.5);
      if (info)
        p.dot(540 + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.011, color);
      if (!(i % 5) && i < 30)
        p.label(
          two(i + 1),
          540 + Math.cos(a) * r * 0.63,
          y + Math.sin(a) * r * 0.63,
          25,
          "#b6cbb9",
          500,
          "center",
          70,
          mono,
        );
    }
    p.label(
      s.days,
      540,
      y - r * 0.06,
      0.55 * r,
      cream,
      500,
      "center",
      400,
      serif,
    );
    p.label("训 练 日", 540, y + r * 0.292, r * 0.088, mint, 500, "center");
  }
  function drawDial(p, m, h) {
    const year = m.kind === "year";
    const bottom = h - (m.facts.length ? 270 : 130);
    const y = 185 + (bottom - 180) / 2;
    const r = Math.min(462, (bottom - 256) / 2);
    night(p, h);
    header(
      p,
      m,
      cream,
      year ? "时 间 之 环  /  O R B I T" : "月 相  /  L U N A",
    );
    if (year) yearDial(p, m, y, r);
    else monthDial(p, m, y, r);
    if (m.opts.pr && m.summary.prCount)
      p.label("金色 · 个人突破", 1012, 190, 25, gold, 500, "right");
    foot(p, m, h, cream, "#c5dac6");
  }
  function drawProgress(p, m, h) {
    const { summary: s, opts, period } = m;
    const count = dayCount(period);
    const low = h - 382;
    const high = Math.min(586, h * 0.39);
    const values = [];
    let days = 0;
    for (let i = 1; i <= count; i++) {
      const info = s.byDay[period + "-" + two(i)];
      if (info) days++;
      values.push({
        x: 72 + ((i - 1) * 936) / (count - 1),
        y: low + ((high - low) * days) / s.days,
        info,
      });
    }
    night(p, h);
    header(p, m, cream, "逐 日  /  P R O G R E S S");
    p.label("累计 " + s.days + " 个训练日", 64, high - 110, 78, cream, 650);
    for (let i = 0; i < 5; i++) {
      const y = high + ((low - high) * i) / 4;
      p.line(72, y, 1008, y, "#c7eacc38");
    }
    p.ctx.beginPath();
    p.ctx.moveTo(72, low);
    let lastY = low;
    values.forEach(({ x, y }) => {
      p.ctx.lineTo(x, lastY);
      p.ctx.lineTo(x, y);
      lastY = y;
    });
    p.ctx.lineWidth = 5;
    p.ctx.strokeStyle = mint;
    p.ctx.stroke();
    p.ctx.lineTo(1008, low);
    p.ctx.fillStyle = p.gradient(high, low - high, [
      [0, "#aef59469"],
      [1, "#71bc7806"],
    ]);
    p.ctx.fill();
    values.forEach(({ x, y, info }, i) => {
      if (info) {
        const color = info.prCount && opts.pr ? gold : mint;
        p.glow(x, y, 30, color + "85");
        p.dot(x, y, 9, color);
      }
      if ((i % 7 === 0 && i < count - 4) || i === count - 1)
        p.label(two(i + 1), x, low + 49, 28, cream, 500, "center", 80, mono);
    });
    foot(p, m, h, cream, mint);
  }
  function drawMonths(p, m, h) {
    const all = monthlyData(m.summary, m.period);
    const long = m.style === "annual";
    const top = long ? 246 : h * 0.38,
      low = h - (long ? 161 : 394);
    const peak = Math.max(...all.map((x) => x.days));
    p.box(0, 0, width, h, paper);
    if (long)
      p.label(
        "十 二 月  /  M O N T H S",
        68,
        65,
        28,
        ink,
        600,
        "left",
        920,
        mono,
      );
    else header(p, m, ink, "十 二 月  /  M O N T H S");
    p.label(
      all.filter((x) => x.days).length + " 个月留下了足迹",
      66,
      top - 102,
      68,
      ink,
      600,
      "left",
      940,
      serif,
    );
    for (let i = 0; i < 12; i++) {
      const x = 104 + i * 79;
      const { m: month, days } = all[i];
      const gap = (low - top) / (peak + 1);
      const color = days === peak ? "#bb4929" : "#20624a";
      const height = gap * days;
      p.box(x - 26, low - height, 52, height, color);
      for (let j = 0; j < days; j++)
        p.line(x - 28, low - gap * j, x + 28, low - gap * j, paper, 3);
      p.label(days, x, low - height - 25, 33, color, 700, "center", 65);
      p.label(month, x, low + 44, 29, ink, 500, "center", 60, mono);
    }
    p.line(68, low, 1012, low, ink);
    p.label("各月训练天数", 1012, long ? 65 : 190, 28, ink, 500, "right");
    if (long)
      p.label(
        "单月最多训练 " + peak + " 天",
        1012,
        h - 49,
        30,
        "#894127",
        600,
        "right",
      );
    else foot(p, m, h, ink, "#526352");
  }
  function drawHighlights(p, m, h) {
    const s = m.summary;
    const unique = Array.from(new Set(milestones(s, m.opts)));
    const events =
      unique.length > 5
        ? Array.from(
            { length: 5 },
            (_, i) => unique[Math.round(((unique.length - 1) * i) / 4)],
          )
        : unique;
    if (!events.length) {
      events.push(
        s.activeDates[0].slice(5).replace("-", ".") + " · 年内第一次训练",
      );
      if (s.days > 1)
        events.push(
          s.activeDates.at(-1).slice(5).replace("-", ".") +
            " · 年内最近一次训练",
        );
    }
    const long = m.style === "annual";
    const top = long ? 294 : Math.min(h * 0.45, 575);
    const gap = Math.min(
      165,
      (h - (long ? 200 : 330) - top) / Math.max(1, events.length - 1),
    );
    night(p, h);
    if (long)
      p.label(
        "年 度 片 段  /  M O M E N T S",
        68,
        64,
        28,
        cream,
        600,
        "left",
        920,
        mono,
      );
    else header(p, m, cream, "年 度 片 段  /  M O M E N T S");
    p.label(
      "这一年，练了 " + number(s.count) + " 次",
      66,
      top - 142,
      79,
      cream,
      600,
      "left",
      940,
      serif,
    );
    p.line(85, top - 58, 85, top + (events.length - 1) * gap + 47, "#c8edc154");
    events.forEach((event, i) => {
      const y = top + i * gap;
      const [date, text] = event.split(" · ");
      const tint = text.includes("突破") ? gold : mint;
      p.glow(85, y, 38, tint + "7f");
      p.dot(85, y, 10, tint);
      p.label(date, 132, y, 41, tint, 500, "left", 186, mono);
      p.label(text, 332, y, 42, cream, 500, "left", 680);
    });
    foot(p, m, h, cream, mint, long ? [] : m.facts);
  }
  function drawAnnual(p, m) {
    night(p, 1470);
    header(p, m, cream, "年 度 训 练  /  Y E A R B O O K");
    if (m.opts.pr && m.summary.prCount)
      p.label("金色 · 个人突破", 1012, 190, 25, gold, 500, "right");
    yearDial(p, m, 727, 470);
    p.line(68, 1253, 1012, 1253, "#f6f5e766");
    statsRow(
      p,
      1335,
      m.facts.length ? m.facts : [[number(m.summary.count), "次", "完成训练"]],
      cream,
      mint,
    );
    p.ctx.save();
    p.ctx.translate(0, 1470);
    drawMonths(p, m, 858);
    p.ctx.translate(0, 858);
    drawHighlights(p, m, 912);
    p.ctx.restore();
  }
  function paint(canvas, m, image) {
    const height = m.style === "annual" ? 3240 : formats[m.ratio];
    if (canvas.height !== height) canvas.height = height;
    const p = painter(canvas.getContext("2d", { alpha: false }));
    const series = [drawDial, drawMonths, drawHighlights];
    if (["iron", "rise", "calendar", "medal"].includes(m.style))
      window.RijiPosterEditions.draw(p.ctx, m, height);
    else if (m.style === "annual") drawAnnual(p, m);
    else if (m.style === "series") series[m.page](p, m, height);
    else if (m.style === "photo" || m.style === "peak")
      drawImage(p, m, height, image);
    else
      ({
        dawn: drawDawn,
        speed: drawSpeed,
        press: drawPress,
        phase: drawDial,
        progress: drawProgress,
        ring: drawDial,
      })[m.style](p, m, height);
    canvas.setAttribute(
      "aria-label",
      [
        labels[m.kind],
        m.period,
        m.summary.days + " 个训练日",
        ...m.facts.map(([n, unit, title]) => title + n + unit),
        m.story.title + m.story.value + m.story.unit,
        m.caption,
        m.showName ? m.summary.topExercise : m.story.extra,
      ]
        .filter(Boolean)
        .join("，"),
    );
  }

  function readURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(Error("无法读取图片"));
      reader.readAsDataURL(file);
    });
  }
  async function loadImage(src) {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  }
  let mountainSource;
  function posterMountain() {
    // A file: image can taint the canvas in offline WebViews. Only load its
    // embedded copy when this poster style is actually selected there.
    if (location.protocol !== "file:") return "poster-art/mountain-dawn.png";
    if (!mountainSource)
      mountainSource = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "poster-art/art.js";
        script.onload = () => resolve(window.RIJI_POSTER_ART);
        script.onerror = () => {
          mountainSource = null;
          script.remove();
          reject(Error("山景加载失败"));
        };
        document.head.appendChild(script);
      });
    return mountainSource;
  }
  async function photo(file) {
    if (file.size > 20 * 1024 * 1024) throw Error("请选择 20 MB 以内的照片");
    const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    const png = bytes.join() === "137,80,78,71,13,10,26,10";
    if (!jpeg && !png) throw Error("请使用 JPEG 或 PNG 图片");
    // Only decoded pixels enter the exported PNG, never EXIF or the original file.
    const source = await loadImage(
      await readURL(
        file.slice(0, file.size, jpeg ? "image/jpeg" : "image/png"),
      ),
    );
    const scale = Math.min(1, 3000 / Math.max(source.width, source.height));
    const pixels = document.createElement("canvas");
    pixels.width = Math.max(1, Math.round(source.width * scale));
    pixels.height = Math.max(1, Math.round(source.height * scale));
    pixels
      .getContext("2d")
      .drawImage(source, 0, 0, pixels.width, pixels.height);
    return pixels;
  }
  async function output(canvas, filename, share) {
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!blob) throw Error("图片生成失败，请换一个画幅重试");
    if (window.NativeStore) {
      if (!window.NativeStore.exportPoster)
        throw Error("请更新日跻后再导出图片");
      const base64 = (await readURL(blob)).split(",")[1];
      window.NativeStore.exportPoster(base64, share);
      return "";
    }
    if (share && navigator.share) {
      const files = [new File([blob], filename, { type: "image/png" })];
      if (navigator.canShare?.({ files })) {
        await navigator.share({ files });
        return "";
      }
    }
    const a = document.createElement("a");
    a.download = filename;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    return share
      ? "当前浏览器不支持分享图片，已改为下载"
      : "已请求下载 PNG 图片";
  }
  const icons = {
    back: "M15 5l-7 7 7 7",
    zoom: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
    download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
    share: "M12 15V3m-5 5 5-5 5 5M6 11H4v10h16V11h-2",
    photo: "M3 4h18v16H3zm0 12 5-5 5 5 3-3 5 5M15 8h.5v.5H15Z",
  };
  const icon = (name) =>
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
    icons[name] +
    '"/></svg>';
  const choice = (key, id, text) =>
    '<button type="button" data-rp-' +
    key +
    '="' +
    id +
    '">' +
    text +
    "</button>";
  function tools(m) {
    const { kind, summary: s } = m;
    const tabs = [
      ["styles", "样式"],
      ["text", "内容"],
      ["size", "画幅"],
      ["photo", "照片"],
    ];
    const fields = [
      ["duration", "训练时长", s.duration],
      ["sets", "完成组数", s.sets],
      ["work", "训练量", s.volume || s.reps || s.seconds, "训练量（容量、次数或计时）"],
      ["pr", "个人突破", s.prCount],
      ["brand", "日跻标识", true],
      [
        "names",
        "动作名称",
        s.topExercise,
        kind === "day" ? "纪录或最常练动作名称" : "最常练动作名称",
      ],
    ];
    return (
      '<div class="rp-stage"><canvas width="1080" height="1440" role="img"></canvas>' +
      '<div class="rp-source" hidden><button type="button" data-rp="pick" class="rp-pick">' +
      icon("photo") +
      "选择本机照片</button>" +
      (m.memories
        ? '<button type="button" data-rp="memory">使用当日纪念照</button>'
        : "") +
      "</div></div>" +
      '<div class="rp-options"><label class="rp-hero">分享重点<select aria-label="分享重点' +
      (kind === "day" ? " · 主数字" : "") +
      '"></select></label><div class="rp-series" hidden>' +
      ["01 时间之环", "02 月度足迹", "03 年度片段"]
        .map((name, i) => choice("page", i, name))
        .join("") +
      '</div><div class="rp-tabs" role="group" aria-label="编辑海报">' +
      tabs.map(([k, v]) => choice("tab", k, v)).join("") +
      '</div><div class="rp-panels"><div class="rp-styles" data-rp-panel="styles">' +
      Object.entries(styles[kind])
        .map(([key, name]) =>
          choice("style", key, '<i aria-hidden="true"></i>' + name),
        )
        .join("") +
      '</div><div class="rp-text" data-rp-panel="text" hidden>' +
      '<div class="rp-caption"><input type="text" maxlength="24" aria-label="海报文案" placeholder="写一句话（选填）" autocomplete="off">' +
      '<button type="button" data-rp="restore" aria-label="恢复推荐文案" hidden>恢复推荐</button></div>' +
      '<div class="rp-flags" role="group" aria-label="海报显示内容">' +
      fields
        .filter((x) => x[2])
        .map(
          ([key, name, , description]) =>
            '<label><input type="checkbox" data-rp-flag="' +
            key +
            '"' +
            (description ? ' aria-label="' + description + '"' : "") +
            (m.opts[key] ? " checked" : "") +
            ">" +
            name +
            "</label>",
        )
        .join("") +
      "</div><p>海报不含身体数据和训练时刻</p></div>" +
      '<div class="rp-sizes" data-rp-panel="size" hidden>' +
      Object.keys(formats)
        .map((r) =>
          choice(
            "ratio",
            r,
            '<i style="aspect-ratio:' + r.replace(":", "/") + '"></i>' + r,
          ),
        )
        .join("") +
      '</div><div class="rp-photo" data-rp-panel="photo" hidden>' +
      '<input type="file" accept="image/jpeg,image/png" aria-label="选择本机照片" hidden>' +
      '<button type="button" data-rp="pick">更换照片</button><button type="button" data-rp="reset">重置裁切</button>' +
      (m.memories
        ? '<button type="button" data-rp="memory">切换当日纪念照</button>'
        : "") +
      '<button type="button" data-rp="clear">移除照片</button>' +
      [
        ["zoom", "缩放"],
        ["x", "水平"],
        ["y", "垂直"],
      ]
        .map(
          ([k, v]) =>
            "<label>" +
            v +
            '<input type="range" data-rp-adjust="' +
            k +
            '" min="' +
            (k === "zoom" ? 1 : -1) +
            '" max="' +
            (k === "zoom" ? 3 : 1) +
            '" value="' +
            m.opts[k] +
            '" step="0.01"></label>',
        )
        .join("") +
      "<p>拖动照片调整构图，关闭后不保留照片</p></div></div>" +
      '<div class="rp-meta"></div></div>' +
      '<div class="rp-output"><button type="button" data-rp="save">' +
      icon("download") +
      "保存图片</button>" +
      '<button type="button" data-rp="share">' +
      icon("share") +
      "分享</button></div>"
    );
  }
  function preferencesFromBrowser() {
    try {
      return JSON.parse(localStorage.getItem(preferenceKey)) || {};
    } catch {
      return {};
    }
  }
  let studio;
  function close() {
    if (!studio) return false;
    if (studio.element.classList.contains("rp-zoomed")) {
      studio.toggleZoom();
      return true;
    }
    studio.destroy();
    return true;
  }
  function open({ state, period, preferences, onPreferences, onClose }) {
    const kind = { 4: "year", 7: "month", 10: "day" }[period?.length];
    if (
      !kind ||
      !window.TrainCore.validDate(
        period + (kind === "year" ? "-01-01" : kind === "month" ? "-01" : ""),
      )
    )
      throw Error("请选择有效日期");
    studio?.destroy();
    const saved =
      preferences ?? (onPreferences ? {} : preferencesFromBrowser());
    const pref = saved[kind] || {};
    const summary = window.RijiFootprint.summary(state, period);
    const memories =
      kind === "day"
        ? state.sessions.filter(
            (w) => w.date === period && w.endedAt !== null && w.photo,
          )
        : [];
    let memoryIndex = 0;
    const model = {
      kind,
      period,
      summary,
      memories: memories.length,
      page: 0,
      style: Object.hasOwn(styles[kind], pref.style)
        ? pref.style
        : Object.keys(styles[kind])[0],
      ratio: Object.hasOwn(formats, pref.ratio) ? pref.ratio : "3:4",
      opts: {
        duration: true,
        work: true,
        sets: true,
        pr: true,
        brand: true,
        names: false,
        zoom: 1,
        x: 0,
        y: 0,
      },
    };
    const initial = { style: model.style, ratio: model.ratio };
    const element = document.createElement("section");
    element.className = "rp-studio";
    element.setAttribute("role", "dialog");
    element.setAttribute("aria-modal", "true");
    element.setAttribute("aria-label", labels[kind]);
    const $ = (selector) => element.querySelector(selector);
    const all = (selector) => [...element.querySelectorAll(selector)];
    const control = (key) => $('[data-rp="' + key + '"]');
    element.innerHTML =
      '<div class="rp-body"><header><button type="button" data-rp="back" aria-label="返回">' +
      icon("back") +
      "</button><h2>" +
      labels[kind] +
      "</h2><span>" +
      period.replaceAll("-", ".") +
      "</span>" +
      (summary.days
        ? '<button type="button" data-rp="zoom" aria-label="放大预览">' +
          icon("zoom") +
          "</button>"
        : "") +
      "</header>" +
      (summary.days
        ? tools(model)
        : '<div class="rp-empty"><h3>这段时间还没有训练记录</h3><p>保存训练后即可制作海报</p></div>') +
      '<div class="rp-message" role="status" aria-live="polite"></div></div>';
    const previous = document.activeElement;
    const background = [...document.querySelectorAll("#app,#overlay")].filter(
      (el) => !el.inert,
    );
    background.forEach((el) => (el.inert = true));
    document.body.classList.add("rp-editing");
    document.body.append(element);
    control("back").focus({ preventScroll: true });
    const canvas = $("canvas");
    let mountain,
      photoImage,
      frame,
      infoTimeout,
      tab = "styles";
    let loading = false,
      busy = false,
      drag,
      ready = false;
    const current = () => studio?.element === element;
    function tell(text) {
      clearTimeout(infoTimeout);
      $(".rp-message").textContent = text;
      infoTimeout = setTimeout(() => ($(".rp-message").textContent = ""), 4200);
    }
    function destroy() {
      clearTimeout(infoTimeout);
      cancelAnimationFrame(frame);
      studio = null;
      document.body.classList.remove("rp-editing");
      background.forEach((el) => (el.inert = false));
      element.remove();
      previous?.focus?.({ preventScroll: true });
      photoImage = mountain = null;
      if (canvas) canvas.width = 1;
      window.RijiPosterMetal.release();
      const { style, ratio } = model;
      if (
        summary.days &&
        (style !== initial.style || ratio !== initial.ratio)
      ) {
        const value = { ...saved, [kind]: { style, ratio } };
        if (onPreferences) onPreferences(value);
        else {
          try {
            localStorage.setItem(preferenceKey, JSON.stringify(value));
          } catch {
            /* Private browsing can disable local preferences. */
          }
        }
      }
      onClose?.();
    }
    function toggleZoom() {
      const zoomed = element.classList.toggle("rp-zoomed");
      control("zoom").setAttribute(
        "aria-label",
        zoomed ? "收起预览" : "放大预览",
      );
      $(".rp-stage").scrollTop = 0;
      control("zoom").focus({ preventScroll: true });
    }
    studio = { element, destroy, toggleZoom };
    element.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        event.preventDefault();
        close();
      }
      if (event.key !== "Tab") return;
      const focusable = all(
        "button:enabled,input:enabled,select:enabled",
      ).filter((el) => el.getClientRects().length);
      if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault();
        focusable.at(-1).focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === focusable.at(-1)
      ) {
        event.preventDefault();
        focusable[0].focus();
      }
    });
    control("back").onclick = close;
    if (!canvas) return;

    const caption = $('.rp-text input[type="text"]');
    const selector = $(".rp-hero select");
    const recommend = window.RijiPosterFocus.prepare(state, period, summary);
    const focusKey = (item) =>
      kind === "day" &&
      ["duration", "volume", "seconds", "reps", "sets", "pr"].includes(item.id)
        ? item.title
        : item.id;
    let choices,
      selected = "",
      lastPrint = "",
      lastPhoto;
    // A daily caption belongs to the day. On period posters each focus
    // selects a different sentence, so keep that draft when switching back.
    const drafts = new Map();
    const draftKey = () => (kind === "day" ? "day" : selected);

    function updateStory() {
      if (!choices) {
        choices = recommend(model.opts);
        model.facts = window.RijiPosterFocus.metrics(summary, model.opts).map(
          ({ value, unit, title }) => [value, unit, title],
        );
        selector.replaceChildren(
          new Option("推荐 · " + choices[0].choice, ""),
          ...choices.map((item) => new Option(item.choice, focusKey(item))),
        );
        if (!choices.some((x) => focusKey(x) === selected)) selected = "";
        selector.value = selected;
      }
      model.story = choices.find((x) => focusKey(x) === selected) || choices[0];
      model.showName = !!(
        model.opts.names &&
        summary.topExercise &&
        !model.story.id.startsWith("pr-")
      );
      const copy = drafts.get(draftKey()) ?? model.story.caption;
      if (caption.value !== copy) caption.value = copy;
      model.caption = caption.value.trim();
      control("restore").hidden = !drafts.has(draftKey());
    }
    function setStatus(available) {
      ready = available;
      control("save").disabled = control("share").disabled =
        !ready || busy || loading;
      control("zoom").hidden = !ready;
    }
    function redraw() {
      cancelAnimationFrame(frame);
      updateStory();
      const image =
        model.style === "peak"
          ? mountain
          : model.style === "photo"
            ? photoImage
            : null;
      if (["peak", "photo"].includes(model.style) && !image) {
        if (!canvas.hidden) {
          canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
          canvas.removeAttribute("aria-label");
          lastPrint = "";
          lastPhoto = null;
        }
        canvas.hidden = true;
        setStatus(false);
        return;
      }
      // The visible canvas is also the exported PNG source. Switching tabs
      // or saving an unchanged print must never regenerate a different image.
      const key = JSON.stringify([
        model.style,
        model.ratio,
        model.page,
        model.story.id,
        model.caption,
        model.opts,
      ]);
      if (key !== lastPrint || image !== lastPhoto) {
        setStatus(false);
        try {
          paint(canvas, model, image);
          lastPrint = key;
          lastPhoto = image;
        } catch (error) {
          console.error(error);
          lastPrint = "";
          canvas.hidden = true;
          canvas.removeAttribute("aria-label");
          tell("无法绘制这张海报，请尝试其他样式");
          return;
        }
      }
      canvas.hidden = false;
      setStatus(true);
    }
    function refresh() {
      const isPhoto = model.style === "photo";
      const long = model.style === "annual";
      if (
        (tab === "photo" && (!isPhoto || !photoImage)) ||
        (tab === "size" && long)
      )
        tab = "styles";
      const keys = {
        style: model.style,
        ratio: model.ratio,
        tab,
        page: model.page,
      };
      for (const [key, selected] of Object.entries(keys))
        for (const el of all("[data-rp-" + key + "]"))
          el.setAttribute(
            "aria-pressed",
            String(el.getAttribute("data-rp-" + key) === String(selected)),
          );
      $('[data-rp-tab="photo"]').hidden = !isPhoto || !photoImage;
      $('[data-rp-tab="size"]').hidden = long;
      all("[data-rp-panel]").forEach(
        (el) => (el.hidden = el.dataset.rpPanel !== tab),
      );
      $(".rp-series").hidden = model.style !== "series";
      $(".rp-source").hidden = !isPhoto || !!photoImage;
      element.classList.toggle("rp-with-photo", isPhoto && !!photoImage);
      $(".rp-meta").textContent =
        "PNG   ·   1080 × " +
        (long ? 3240 : formats[model.ratio]) +
        (model.style === "series"
          ? "   ·   第 " + (model.page + 1) + " / 3 张"
          : "   ·   本机生成");
      $(".rp-panels").scrollTop = 0;
      redraw();
      if (model.style === "peak" && !mountain) loadMountain();
    }
    async function loadMountain() {
      try {
        const image = await loadImage(await posterMountain());
        if (!current()) return;
        mountain = image;
        if (model.style === "peak") redraw();
      } catch {
        if (current()) tell("山景加载失败，请切换样式");
      }
    }
    function resetCrop() {
      Object.assign(model.opts, { zoom: 1, x: 0, y: 0 });
      all("[data-rp-adjust]").forEach(
        (input) => (input.value = model.opts[input.dataset.rpAdjust]),
      );
    }
    async function selectPhoto(file) {
      if (loading) return;
      loading = true;
      setStatus(ready);
      try {
        const image = file
          ? await photo(file)
          : await loadImage(memories[memoryIndex++ % memories.length].photo);
        if (!current()) return;
        photoImage = image;
        resetCrop();
        if (model.style === "photo") tab = "photo";
      } catch (error) {
        if (current())
          tell(
            error.name === "Error"
              ? error.message
              : "无法打开照片，请换一张试试",
          );
      } finally {
        loading = false;
        if (current()) refresh();
      }
    }
    async function save(share) {
      if (!ready || busy || loading) return;
      redraw();
      if (!ready) return;
      busy = true;
      setStatus(true);
      const suffix = model.style === "series" ? "-" + (model.page + 1) : "";
      const file = labels[kind] + "-" + period + suffix + ".png";
      try {
        const notice = await output(canvas, file, share);
        if (current() && notice) tell(notice);
      } catch (error) {
        if (current() && error.name !== "AbortError")
          tell(
            error.name === "Error"
              ? error.message
              : "图片导出失败，请尝试保存图片",
          );
      } finally {
        busy = false;
        if (current()) setStatus(ready);
      }
    }
    const picker = $('input[type="file"]');
    element.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button || button.disabled || !current()) return;
      const { rp, rpTab, rpStyle, rpRatio, rpPage } = button.dataset;
      if (rp === "back") return;
      if (rp === "zoom") return toggleZoom();
      if (rp === "pick") return picker.click();
      if (rp === "memory") return selectPhoto();
      if (rp === "clear") photoImage = null;
      if (rp === "save" || rp === "share") return save(rp === "share");
      if (rp === "reset") resetCrop();
      if (rp === "restore") drafts.delete(draftKey());
      if (rpTab) tab = rpTab;
      if (rpStyle) model.style = rpStyle;
      if (rpRatio) model.ratio = rpRatio;
      if (rpPage !== undefined) model.page = Number(rpPage);
      refresh();
    });
    picker.onchange = () => {
      const file = picker.files[0];
      picker.value = "";
      if (file) selectPhoto(file);
    };
    element.addEventListener("input", (event) => {
      const el = event.target;
      if (el === picker) return;
      if (el === caption) drafts.set(draftKey(), caption.value);
      if (el === selector) selected = el.value;
      if (el.dataset.rpFlag) {
        model.opts[el.dataset.rpFlag] = el.checked;
        choices = null;
      }
      if (el.dataset.rpAdjust)
        model.opts[el.dataset.rpAdjust] = Number(el.value);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(redraw);
    });
    canvas.onpointerdown = (event) => {
      if (!photoImage || model.style !== "photo" || !event.isPrimary) return;
      const place = crop(photoImage, canvas.height, model.opts);
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        place,
        scale: 1080 / canvas.getBoundingClientRect().width,
      };
      canvas.setPointerCapture(event.pointerId);
    };
    canvas.onpointermove = (event) => {
      if (event.pointerId !== drag?.id) return;
      const { x, y, place, scale } = drag;
      const position = (initial, delta, excess) =>
        excess > 0
          ? clamp(1 + (2 * (initial + delta * scale)) / excess, -1, 1)
          : 0;
      model.opts.x = position(place.x, event.clientX - x, place.w - 1080);
      model.opts.y = position(
        place.y,
        event.clientY - y,
        place.h - canvas.height,
      );
      all("[data-rp-adjust]").forEach(
        (input) => (input.value = model.opts[input.dataset.rpAdjust]),
      );
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(redraw);
    };
    canvas.onlostpointercapture = () => {
      drag = null;
    };
    refresh();
  }
  window.RijiPosters = { open, close };
})();
