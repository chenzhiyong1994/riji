// Covers use a fixed 1080 px print grid. Scale the landscape separately
// from the type so the sun, badge and dates stay round at every ratio.
window.RijiPosterEditions = (() => {
  "use strict";
  const metal = window.RijiPosterMetal;
  const W = 1080,
    tau = 2 * Math.PI,
    ink = "#181813",
    paper = "#f4f0e4",
    acid = "#d3f947";
  const zh = '"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif',
    serif = '"Noto Serif SC","Songti SC",serif',
    sans = "Arial,Roboto,sans-serif",
    times = '"Times New Roman",serif';
  const two = (n) => String(n).padStart(2, "0");
  function shortName(name, limit) {
    const chars = Array.from(name);
    return chars.length <= limit
      ? name
      : chars.slice(0, limit - 1).join("") + "…";
  }
  function draw(c, m, h) {
    const { story, caption, opts, summary } = m;
    const scale = Math.min(1, h / 1400);
    const extra = m.showName
      ? shortName(summary.topExercise, m.style === "medal" ? 22 : 12)
      : story.extra;
    let seed = 9367;
    function rng() {
      return (
        (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
      );
    }

    function text(
      str,
      x,
      y,
      size,
      color,
      weight = 500,
      family = zh,
      align = "left",
      space = 0,
      max = 950,
      stretch = 1,
    ) {
      if (!str) return 0;
      c.save();
      c.translate(x, y);
      c.fillStyle = color;
      c.font = weight + " " + size + "px " + family;
      c.textAlign = align;
      c.letterSpacing = space + "px";
      c.textBaseline = "alphabetic";
      const width = c.measureText(str).width;
      const fit = Math.min(1, max / (width * stretch));
      c.scale(stretch * fit, Math.max(0.62, fit));
      c.fillText(str, 0, 0);
      c.restore();
      return width * stretch * fit;
    }
    // Let longer personal captions use two lines in the narrow column.
    function captionLines() {
      const chars = Array.from(caption);
      if (chars.length <= 15) return [caption];
      const mid = Math.ceil(chars.length / 2);
      return [chars.slice(0, mid).join(""), chars.slice(mid).join("")];
    }
    function header(col) {
      const base = 0.069 * h;
      if (opts.brand) {
        metal.mark(c, 70, base - 36, 40, col);
        text("日跻", 124, base, 36, col, 770, zh, "left", 3);
      }
      text(
        m.period.replaceAll("-", "."),
        1010,
        base,
        35,
        col,
        600,
        sans,
        "right",
        1,
      );
    }
    function rect(x, y, w, h, col) {
      c.fillStyle = col;
      c.fillRect(x, y, w, h);
    }
    function line(x, y, a, b, col, w = 2) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(a, b);
      c.stroke();
    }
    function disc(x, y, r, col) {
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      c.fillStyle = col;
      c.fill();
    }
    function poly(pts, col) {
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.fillStyle = col;
      c.fill();
    }
    function grad(x1, y1, x2, y2, colors) {
      const g = c.createLinearGradient(x1, y1, x2, y2);
      colors.forEach((s, i) =>
        Array.isArray(s)
          ? g.addColorStop(...s)
          : g.addColorStop(i / (colors.length - 1), s),
      );
      return g;
    }

    function arrow(x, y, s, col) {
      c.save();
      c.translate(x, y);
      c.scale(s / 30, s / 30);
      c.strokeStyle = col;
      c.lineWidth = 4.5;
      c.beginPath();
      c.moveTo(1, 29);
      c.lineTo(28, 2);
      c.moveTo(2, 2);
      c.lineTo(28, 2);
      c.lineTo(28, 27);
      c.stroke();
      c.restore();
    }

    // Android and iOS may have no Impact font. Condense the heaviest
    // available numerals to the same footprint on these devices.
    function score(value, unit, x, y, size, limit, col, skew) {
      c.save();
      c.translate(x, y);
      c.transform(1, 0, skew, 1, 0, 0);
      const compact =
        'Impact,"Roboto Condensed","Arial Narrow",Arial,sans-serif';
      const unitSize = (unit === "kg" ? 82 : 70) * scale;
      const room = unitSize * (unit === "kg" ? 1.16 : [...unit].length);
      const max = limit - x - 18 - room;
      const target = 0.93 * size;
      c.font = "400 " + size + "px Impact,monospace";
      const face = c.measureText("08").width;
      c.font = "400 " + size + "px monospace";
      const impact = face !== c.measureText("08").width;
      const weight = impact ? 400 : 900;
      c.font = weight + " " + size + "px " + compact;
      const stretch = target / c.measureText("88").width;
      const len = text(
        value,
        0,
        0,
        size,
        col,
        weight,
        compact,
        "left",
        -7,
        max,
        stretch,
      );
      text(
        unit,
        len + 18,
        -5,
        unitSize,
        col,
        780,
        unit === "kg" ? sans : zh,
        "left",
        0,
        room,
      );
      c.restore();
    }
    function iron() {
      metal.iron(c, h, opts.brand);
      const gray = "#edeedc";
      header(gray);
      text(
        story.id.startsWith("pr-")
          ? shortName(story.title.slice(0, -3), 17) + "新纪录"
          : story.title,
        68,
        0.178 * h,
        66 * scale,
        gray,
        750,
        zh,
        "left",
        1,
        932,
      );
      const edge = h === 1080 ? 620 : 544;
      score(
        story.value,
        story.unit,
        39,
        0.408 * h,
        355 * scale,
        edge,
        acid,
        -0.13,
      );
      const y = 0.487 * h;
      const gain = story.id.startsWith("pr-") && extra;
      if (gain && caption === story.caption) {
        const right = extra.length > 7 ? 170 : 136;
        const len = text(
          caption,
          73,
          y,
          40 * scale,
          gray,
          550,
          zh,
          "left",
          0,
          edge - 73 - 76 - right,
        );
        arrow(94 + len, y - 32 * scale, 32 * scale, acid);
        text(
          extra,
          147 + len,
          y,
          44 * scale,
          acid,
          730,
          sans,
          "left",
          0,
          right,
        );
      } else {
        const lines = captionLines();
        lines.forEach((line, i) =>
          text(
            line,
            73,
            y + i * h * 0.04,
            40 * scale,
            gray,
            550,
            zh,
            "left",
            0,
            edge - 73,
          ),
        );
        text(
          extra,
          73,
          y + (lines.length === 1 ? 0.053 : 0.088) * h,
          36 * scale,
          gain ? acid : gray,
          600,
          zh,
          "left",
          0,
          edge - 100,
        );
      }
    }
    function medal() {
      metal.medal(c, h, summary.days, opts.brand);
      header("#f6eed6");
      text(
        caption,
        540,
        0.844 * h,
        60 * scale,
        "#ffeed1",
        640,
        serif,
        "center",
        2,
        942,
      );
      text(
        extra,
        540,
        (caption ? 0.91 : 0.868) * h,
        36 * scale,
        "#d9c9a8",
        540,
        zh,
        "center",
        1,
        942,
      );
    }
    function rise() {
      const n = summary.days,
        ratio = h / 1440;
      c.save();
      c.scale(1, ratio);
      rect(
        0,
        0,
        W,
        1440,
        grad(0, 0, 0, 1230, ["#f7f2e6", "#f5e9d4", "#eebc86"]),
      );
      c.restore();
      const sy = 654 * ratio,
        sr = 224 * scale;
      disc(
        796,
        sy,
        sr,
        grad(796, sy - sr, 796, sy + sr, ["#e93610", "#fa5721", "#ffa43e"]),
      );
      c.save();
      c.scale(1, ratio);
      for (let k = 0; k < 4; k++) {
        const land = [];
        let yy = 875 + k * 77;
        for (let i = -1; i < 1090; i += 2) {
          let amp = 118,
            freq = 0.0043,
            y = 0;
          for (let nr = 0; nr < 7; nr++) {
            y +=
              amp *
              (Math.sin(i * freq + k * 0.65 + nr * 4) +
                Math.sin(i * freq * 1.7 + 3 * nr + k * 3) * 0.45);
            amp *= 0.52;
            freq *= 2.3;
          }
          yy = yy * 0.75 + 0.25 * (875 + k * 80 + y * 0.8) + (rng() - 0.5) * 3;
          land.push([i, yy]);
        }
        land.push([1090, 1500], [-1, 1500]);
        poly(
          land,
          grad(0, 625 + k * 85, 0, 1050 + k * 85, ["#b7451d70", "#f9b65b03"]),
        );
      }
      // The upper edge of the block is an ascending stairway. Each lit tread represents a day.
      const num = n;
      const min = 150,
        step = (W - min) / num,
        hh = Math.min(51, 550 / num);
      const y0 = 654 + Math.max(0, 11 - n) * 46;
      const base = y0 + num * hh;
      const outline = [
        [0, base],
        [min, base],
      ];
      for (let i = 0; i < num; i++) {
        const x = min + i * step,
          y = base - (i + 1) * hh;
        outline.push([x, y], [x + step, y]);
      }
      poly(
        [...outline, [W, 1441], [0, 1441]],
        grad(0, y0, W, 1500, ["#362c22", "#211d18", "#161511"]),
      );
      const vanish = [1420, 1580];
      for (let i = 0; i < num; i++) {
        const x = min + i * step,
          y = base - (i + 1) * hh;
        const shiftX = (vanish[0] - x) * 0.67,
          shiftY = (vanish[1] - y) * 0.67;
        const a = [x + shiftX, y + shiftY],
          b = [x + shiftX + 0.33 * step, y + shiftY],
          d = [x + shiftX, y + shiftY + hh * 0.33];
        poly(
          [[x, y], [x, y + hh], d, a],
          grad(x, y, a[0], a[1], ["#483121", "#2c2118", "#201c16"]),
        );
        poly(
          [[x, y], [x + step, y], b, a],
          grad(x, y, a[0], a[1], ["#c48147", "#654128", "#231c15"]),
        );
      }
      rect(
        0,
        y0,
        W,
        1440 - y0,
        grad(0, y0, 0, 1377, ["#00000000", [0.6, "#00000000"], "#171512ff"]),
      );

      c.restore();
      header(ink);
      text(story.title, 68, 0.176 * h, 62 * scale, ink, 700, zh, "left", 5);
      const len = text(
        story.value,
        32,
        0.413 * h,
        392 * scale,
        ink,
        500,
        times,
        "left",
        -17,
        414,
        0.87,
      );
      text("天", 53 + len, 0.408 * h, 62 * scale, ink, 650);
      const lineY = 0.929 * h;
      const right = text(
        extra,
        1008,
        lineY,
        34,
        "#ece4d2",
        500,
        zh,
        "right",
        1,
        332,
      );
      text(
        caption,
        72,
        lineY,
        42,
        paper,
        540,
        zh,
        "left",
        1,
        936 - (right ? right + 44 : 0),
      );
      metal.grain(c, h);
    }
    function calendar() {
      const tinted = "#f2f3ea",
        muted = "#a3a69e",
        ca = "#d0fa43";
      rect(0, 0, W, h, "#151714");
      header(tinted);
      text("本月训练", 66, 0.158 * h, 61 * scale, tinted, 780, zh, "left", 2);
      score(story.value, "天", 34, 0.376 * h, 346 * scale, 480, ca, -0.143);
      const lines = captionLines();
      lines.forEach((line, i) =>
        text(
          line,
          1012,
          ((extra ? 0.331 : 0.375) - (lines.length - 1 - i) * 0.042) * h,
          43 * scale,
          tinted,
          610,
          zh,
          "right",
          1,
          485,
        ),
      );
      text(
        extra,
        1012,
        0.375 * h,
        37 * scale,
        "#c1c4ba",
        500,
        zh,
        "right",
        1,
        485,
      );
      line(65, 0.422 * h, 1015, 0.422 * h, "#797b72", 2);
      const left = 128;
      for (let i = 0; i < 7; i++)
        text(
          "一二三四五六日"[i],
          left + i * 137,
          0.473 * h,
          30 * scale,
          "#c9cbc3",
          540,
          zh,
          "center",
        );
      const start = new Date(m.period + "-01T00:00:00Z");
      const offset = (start.getUTCDay() + 6) % 7;
      start.setUTCMonth(start.getUTCMonth() + 1, 0);
      const last = start.getUTCDate();
      const rows = Math.ceil((offset + last) / 7);
      const pitch = (0.45 * h) / rows;
      const done = new Set(
        summary.activeDates.map((date) => Number(date.slice(-2))),
      );
      const ry = Math.min(46, pitch * 0.42);
      function spot(x, y, r) {
        c.save();
        c.translate(x, y);
        c.rotate(-0.19 + (rng() - 0.5) * 0.17);
        c.fillStyle = ca;
        c.beginPath();
        c.ellipse(0, 0, r, (ry * r) / 58, 0, 0, tau);
        c.fill();
        c.restore();
      }
      for (let i = 1; i <= last; i++) {
        const seq = i - 1 + offset,
          x = left + (seq % 7) * 137,
          y = 0.5 * h + (Math.floor(seq / 7) + 0.5) * pitch;
        const yes = done.has(i);
        if (yes) spot(x, y, 58);
        text(
          two(i),
          x,
          y + 16 * scale,
          45 * scale,
          yes ? "#121610" : muted,
          yes ? 750 : 450,
          sans,
          "center",
          -1,
        );
      }
      // Keep the key outside all occupied date cells, including six-week months.
      const x = offset >= 2 ? 113 : 845,
        y = offset >= 2 ? 0.5 * h + 0.5 * pitch : 0.15 * h;
      spot(x, y, 38);
      text("训练日", x + 59, y + 11, 32, ca, 680, zh, "left", 3);
      metal.grain(c, h);
    }
    c.save();
    try {
      ({ iron, medal, rise, calendar })[m.style]();
    } finally {
      c.restore();
    }
  }
  return { draw };
})();
