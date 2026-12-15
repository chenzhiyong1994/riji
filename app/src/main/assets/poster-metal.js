// Offline artwork for the record and annual covers. Only the unlettered
// object is cached, so privacy and text edits can never reveal a stale label.
window.RijiPosterMetal = (() => {
  "use strict";
  const tau = Math.PI * 2;
  const logo =
    "M43 22H75C96 22 106 35 101 53C98 65 90 71 80 74L93 98H72L52 59H69C77 59 82 56 84 49C86 42 82 38 74 38H56L37 98H18Z";
  const chinese = '"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
  const sans = "Arial,Roboto,sans-serif";
  let object, texture;

  function buffer(w, h) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return canvas.getContext("2d");
  }
  function release() {
    if (texture) texture.width = 1;
    if (object) object.canvas.width = 1;
    object = texture = null;
  }
  function cached(build) {
    if (object?.build !== build) {
      if (object) object.canvas.width = 1;
      object = { build, canvas: build() };
    }
    return object.canvas;
  }
  function random() {
    let seed = 9367;
    return () =>
      ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296;
  }
  function gradient(ctx, x, y, right, bottom, colors) {
    const g = ctx.createLinearGradient(x, y, right, bottom);
    colors.forEach((color, i) =>
      g.addColorStop(i / (colors.length - 1), color),
    );
    return g;
  }
  function box(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function oval(ctx, x, y, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, tau);
    ctx.fill();
  }
  function mark(ctx, x, y, w, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w / 84, w / 84);
    ctx.translate(-18, -22);
    ctx.fillStyle = color;
    ctx.fill(new Path2D(logo));
    ctx.restore();
  }
  function grain(ctx, h) {
    if (!texture) {
      const b = buffer(233, 233),
        image = b.createImageData(233, 233);
      const rng = random();
      for (let i = 0; i < image.data.length; i += 4) {
        const n = rng() + rng() - 1;
        if (n > 0) image.data[i] = image.data[i + 1] = image.data[i + 2] = 255;
        image.data[i + 3] = Math.abs(n) * 15;
      }
      b.putImageData(image, 0, 0);
      texture = b.canvas;
    }
    box(ctx, 0, 0, 1080, h, ctx.createPattern(texture, "repeat"));
  }

  // Machine the rim and hub in radius space. This keeps the expensive
  // Gaussian bevels and sine waves out of the per-pixel loop.
  const squash = 0.63,
    radius = 536;
  function plateProfiles() {
    const size = radius * 4 + 1;
    const groove = new Float32Array(size),
      normal = new Float32Array(size);
    const rings = [
      [0.974, 0.021, 149],
      [0.9, 0.023, -80],
      [0.79, 0.017, -72],
      [0.375, 0.025, 91],
      [0.3, 0.02, -44],
    ];
    for (let i = 0; i < size; i++) {
      const t = i / (size - 1);
      groove[i] = 2 * Math.sin(t * 600) + 3 * Math.cos(t * 820);
      if (t > 0.9) groove[i] += 10 + 6 * Math.sin(t * 430);
      if (t > 0.39 && t < 0.787) groove[i] -= 6;
      if (t < 0.37) groove[i] += 9;
      for (const [position, width, height] of rings) {
        const u = (t - position) / width;
        normal[i] += Math.exp(-u * u) * (height * u + 31);
      }
      const edge = (t - 0.989) / 0.006;
      normal[i] += 48 * Math.exp(-edge * edge);
    }
    return { groove, normal };
  }
  // Project a cast iron disc with side light onto its foreshortened face.
  function plateFace(image, profile, front, rng) {
    const w = image.width,
      h = image.height,
      p = image.data;
    const lx = Math.cos(2.03),
      ly = -Math.sin(2.03);
    for (let j = 0; j < h; j++) {
      const y = j - h / 2;
      const end = Math.sqrt(radius * radius - y * y) * squash;
      // The front plate covers the rear one except for the 12px gap.
      const start = front ? -end : Math.max(-end, end - 18);
      for (let i = Math.ceil(w / 2 + start); i <= w / 2 + end; i++) {
        const x = (i - w / 2) / squash;
        const r = Math.sqrt(x * x + y * y),
          k = Math.round(4 * r);
        const facing = (lx * x + ly * y) / Math.max(1, r);
        let l =
          (front ? 31 : 19) +
          profile.groove[k] +
          facing * ((front ? 25.5 : 14.5) + profile.normal[k]);
        if (r < radius / 4) l *= 0.4;
        l += (rng() + rng() - 1) * Math.max(7, Math.sqrt(Math.max(0, l)) * 4);
        const at = (j * w + i) * 4;
        p[at] = Math.max(5, l);
        p[at + 1] = Math.max(7, l * 1.036);
        p[at + 2] = Math.max(7, l * 1.05);
        p[at + 3] = 255;
      }
    }
  }
  function makeBarbell() {
    const ctx = buffer(862, 1184);
    const tile = buffer(680, 1076);
    const face = tile.createImageData(680, 1076),
      profile = plateProfiles(),
      rng = random();
    ctx.translate(638, 690);
    ctx.rotate(-0.47);
    const chrome = [
      "#404340",
      "#d9dbd5",
      "#797b77",
      "#949894",
      "#eceee4",
      "#fffef9",
      "#b3b6b0",
      "#343737",
      "#161819",
      "#333735",
      "#3c4040",
      "#aaa997",
      "#413a35",
    ];
    const iron = [
      "#353839",
      "#727771",
      "#393e3f",
      "#242727",
      "#0f1211",
      "#101213",
      "#0d1010",
      "#0a0c0b",
      "#080a08",
    ];
    function cylinder(x, len, r, colors) {
      box(ctx, x, -r, len, 2 * r, gradient(ctx, 0, -r, 0, r, colors));
      for (let i = 0; i < len; i += 2)
        box(ctx, x + i, -r, 1, 2 * r, "rgba(0,0,0," + 0.18 * rng() + ")");
    }
    function cap(x, r, style) {
      oval(ctx, x, 0, r * squash, r, style);
    }
    for (let i = 1; i >= 0; i--) {
      const x = i * 86,
        depth = i ? 140 : 74;
      ctx.save();
      ctx.shadowColor = "#000";
      ctx.shadowBlur = 36;
      cap(x + depth, radius, "#0c0e10");
      ctx.restore();
      cylinder(x, depth, radius, iron);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(x + depth, 0, radius * squash, radius, 0, 0, tau);
      ctx.clip();
      cylinder(x + depth, radius * squash, radius, iron);
      ctx.restore();
      box(ctx, x + depth - 9, -radius, 3, 2 * radius, "#aaa79b33");
      plateFace(face, profile, i === 0, rng);
      tile.putImageData(face, 0, 0);
      ctx.drawImage(tile.canvas, x - 340, -538);
    }
    tile.canvas.width = 1;
    // Raised grip notches replace decorative weights, which could otherwise
    // be confused with the user's actual record.
    ctx.save();
    ctx.scale(squash, 1);
    for (const side of [-1, 1]) {
      for (let n = -2; n <= 2; n++) {
        ctx.save();
        ctx.rotate((side * Math.PI) / 2 + n * 0.078);
        box(ctx, -6, -365, 13, 68, "#0008");
        box(ctx, -8, -368, 13, 67, "#505454");
        box(ctx, -6, -366, 11, 65, "#222527");
        ctx.restore();
      }
    }
    ctx.restore();
    cap(-4, 132, gradient(ctx, -80, -100, 75, 103, chrome));
    cap(-8, 117, "#101111");
    cap(-12, 113, gradient(ctx, -90, 125, 42, -40, chrome));
    cap(-15, 87, "#090907");
    cap(-14, 79, gradient(ctx, 0, -79, 0, 79, chrome));
    cylinder(-527, 514, 79, chrome);
    box(
      ctx,
      -527,
      -79,
      514,
      158,
      gradient(ctx, -527, 0, 0, 0, [
        "#05070700",
        "#04060411",
        "#04050426",
        "#030303aa",
      ]),
    );
    for (let x = -525; x < -16; x += 5) box(ctx, x, -77, 1, 154, "#191e1d39");
    box(ctx, -526, -79, 18, 158, gradient(ctx, 0, -79, 0, 79, chrome));
    cap(
      -526,
      78,
      gradient(ctx, -554, -81, -501, 81, ["#d9d8c6", "#282b2a", "#bdc0b8"]),
    );
    cap(
      -530,
      72,
      gradient(ctx, 0, -72, 0, 72, ["#717570", "#b9bab3", "#505251"]),
    );
    cap(-531, 61, "#121411");
    cap(-532, 56, gradient(ctx, 0, -56, 0, 55, ["#151516", "#272826"]));
    return ctx.canvas;
  }
  function plateMarkings(ctx) {
    ctx.textBaseline = "alphabetic";
    ctx.rotate(-0.47);
    ctx.scale(squash, 1);
    ctx.textAlign = "center";
    ctx.font = "900 96px " + sans;
    const word = "RIJI";
    for (const start of [-0.25, Math.PI - 0.25]) {
      for (let i = 0; i < word.length; i++) {
        ctx.save();
        ctx.rotate(start + (i - 1.5) * 0.274);
        ctx.fillStyle = "#000b";
        ctx.fillText(word[i], 1, -299);
        ctx.fillStyle = "#e6efe775";
        ctx.fillText(word[i], -2, -306);
        ctx.fillStyle = "#222527";
        ctx.fillText(word[i], 0, -304);
        ctx.restore();
      }
    }
    mark(ctx, -532 / squash - 25, -22, 51, "#aaa995");
  }
  function iron(ctx, h, brand = true) {
    ctx.save();
    box(
      ctx,
      0,
      0,
      1080,
      h,
      gradient(ctx, 0, 0, 1080, h, [
        "#242626",
        "#181a1b",
        "#0d0f0e",
        "#050808",
      ]),
    );
    const s = Math.max(0.8, Math.min(1.13, h / 1440));
    ctx.translate(h > 1440 ? 990 : 936, h > 1440 ? 0.724 * h : h - 389 * s);
    ctx.scale(s, s);
    ctx.drawImage(cached(makeBarbell), -638, -690);
    if (brand) plateMarkings(ctx);
    ctx.restore();
    ctx.save();
    grain(ctx, h);
    ctx.restore();
  }
  const coinRadius = 423;
  function gaussian(t) {
    return Math.exp(-t * t);
  }
  // A single ray samples all of the concentric grooves. The fluting and
  // highlights around the edge come from the tangent of the same ray.
  function coinProfiles() {
    const rings = [
      [0.762, 0.21, 0.04],
      [0.775, -0.32, 0.15],
      [0.798, 0.37, 0.035],
      [0.954, -0.28, 0.2],
      [0.964, 0.2, 0.05],
      [0.992, 0.21, 0],
    ];
    const size = coinRadius * 4 + 1;
    const base = new Float32Array(size),
      shine = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      const r = i / 4,
        v = r / coinRadius;
      base[i] = 0.011 * Math.sin(3.4 * r);
      if (v > 0.795 && v < 0.953) base[i] += 0.022 * Math.cos(3.5 * r);
      for (const [distance, amplitude, depth] of rings) {
        const u = r - distance * coinRadius;
        const mask = gaussian(u / 2.3);
        base[i] -= mask * depth;
        shine[i] += mask * u * amplitude;
      }
      if (v > 0.998) base[i] -= 0.22;
    }
    const streaks = new Float32Array(4096);
    for (let i = 0; i < streaks.length; i++) {
      const a = (i / streaks.length) * tau - Math.PI;
      const light = Math.cos(2 * a - 1.25) * 0.5 + 0.5;
      streaks[i] =
        0.19 * gaussian((light - 0.96) / 0.13) +
        0.17 * gaussian((light - 0.08) / 0.1) +
        0.04 * Math.sin(6 * a + 2) +
        0.022 * Math.sin(14 * a - 0.2);
    }
    const metal = [
      [41, 26, 14],
      [90, 57, 28],
      [132, 96, 52],
      [184, 142, 78],
      [208, 170, 109],
      [232, 202, 148],
      [247, 227, 179],
      [255, 244, 210],
      [255, 253, 237],
    ];
    const colors = new Uint8ClampedArray(1024 * 3);
    for (let k = 0; k < 1024; k++) {
      const stop = k >> 7,
        f = (k % 128) / 128;
      for (let ch = 0; ch < 3; ch++)
        colors[k * 3 + ch] =
          metal[stop][ch] * (1 - f) + metal[stop + 1][ch] * f;
    }
    return { base, shine, streaks, colors };
  }
  function makeMedal() {
    const w = 850,
      mid = w / 2,
      r = coinRadius;
    const ctx = buffer(w, w),
      image = ctx.createImageData(w, w),
      p = image.data;
    const { base, shine, streaks, colors } = coinProfiles();
    const rng = random();
    const tone = new Float32Array(8 * r + 1);
    for (let i = 0; i < tone.length; i++) {
      const b = (i - 4 * r) / (4 * r);
      tone[i] =
        0.54 -
        0.13 * b +
        0.037 * Math.sin(b * 8 - 0.4) +
        0.048 * Math.cos(b * 4 + 0.1);
    }
    for (let y = -r; y <= r; y++) {
      const edge = Math.sqrt(r * r - y * y),
        lathe = Math.sin(y * 2.1) * 0.008;
      for (let x = Math.ceil(-edge); x <= edge; x++) {
        const dist = Math.sqrt(x * x + y * y),
          v = dist / r;
        const offset = (1 + Math.atan2(y, x) / Math.PI) * 0.5;
        const spec = streaks[Math.floor(offset * 4096) % 4096];
        const angle = (-0.54 * x - 0.84 * y) / Math.max(1, dist);
        const rim = Math.round(dist * 4);
        let l =
          base[rim] +
          shine[rim] * angle +
          lathe +
          (rng() - 0.5) * 0.047 +
          (rng() - 0.5) * 0.03;
        if (v > 0.953) l += 0.58 + spec + 0.12 * angle;
        else if (v > 0.795) {
          const pitch = ((offset + 0.75) * 365) % 1;
          l +=
            0.43 +
            spec +
            0.065 * angle +
            ((0.54 * y - 0.84 * x) / dist) * (pitch - 0.5) * 0.46;
          if (pitch < 0.12) l -= 0.19;
          if (pitch > 0.875) l += 0.16;
          if (pitch < 0.38) l -= 0.13;
        } else if (v > 0.77) l += 0.27 + spec + 0.13 * angle;
        else {
          const band = Math.round((x * 0.64 + y * 0.76 + r) * 4);
          l += spec * 0.36 + tone[band];
        }
        const t = Math.min(1023, Math.max(0, Math.round(1024 * l))) * 3;
        const i = ((y + mid) * w + x + mid) * 4;
        p[i] = colors[t];
        p[i + 1] = colors[t + 1];
        p[i + 2] = colors[t + 2];
        p[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    return ctx.canvas;
  }
  function ribbon(ctx, s, cy) {
    ctx.save();
    ctx.translate(540, 0);
    ctx.scale(s, 1);
    const end = cy - 250 * s;
    ctx.shadowColor = "#000a";
    ctx.shadowOffsetX = 17;
    ctx.shadowOffsetY = 14;
    ctx.shadowBlur = 24;
    box(ctx, -147, -50, 294, end + 50, "#122319");
    ctx.shadowColor = "transparent";
    box(
      ctx,
      -146,
      -50,
      292,
      end + 50,
      gradient(ctx, -146, 0, 146, 0, [
        "#526a4e",
        "#31482d",
        "#3d573a",
        "#254332",
        "#1d3524",
      ]),
    );
    for (const side of [-1, 1])
      for (const [d, w] of [
        [116, 5],
        [99, 12],
      ])
        box(ctx, side * d - w / 2, 0, w, end, "#b8a269");
    for (let i = 0; i < end; i += 3) {
      box(ctx, -147, i, 294, 1, "#0004");
      box(ctx, -147, i + 1, 294, 1, "#ffffde21");
    }
    box(
      ctx,
      -147,
      0,
      294,
      end,
      gradient(ctx, 0, 0, 0, end, ["#00000000", "#02090210", "#020702ef"]),
    );
    ctx.restore();
  }
  function engrave(ctx, days, brand) {
    ctx.textBaseline = "alphabetic";
    const digits = String(days),
      short = digits.length < 3;
    const color = gradient(ctx, -100, -125, 124, 132, [
      "#81572e",
      "#49240e",
      "#855529",
      "#48240c",
      "#301909",
    ]);
    for (const [d, fill] of [
      [3, "#fff8d6"],
      [-2, "#371e0d"],
      [0, color],
    ]) {
      ctx.shadowColor = d ? fill : "transparent";
      ctx.shadowBlur = d ? 2.5 : 0;
      if (brand) mark(ctx, d - 33, d - 277, 66, fill);
      ctx.fillStyle = fill;
      ctx.textAlign = "center";
      ctx.save();
      ctx.translate(d, d + (brand ? 0 : -48));
      ctx.scale(short ? 0.88 : 0.79, 1);
      ctx.font = "750 " + (short ? 305 : 269) + "px " + sans;
      if ("letterSpacing" in ctx) ctx.letterSpacing = "-14px";
      ctx.fillText(digits, -6, short ? 100 : 89);
      ctx.restore();
      ctx.font = "760 43px " + chinese;
      if ("letterSpacing" in ctx) ctx.letterSpacing = "6px";
      ctx.fillText("全年训练天数", d, d + (brand ? 193 : 159));
    }
  }
  function medal(ctx, h, days, brand = true) {
    ctx.save();
    const scale = Math.min(1.1, h / 1440),
      cy = h > 1440 ? 0.432 * h : (h * 610) / 1440;
    box(
      ctx,
      0,
      0,
      1080,
      h,
      gradient(ctx, 30, -60, 990, 0.9 * h, [
        "#30483b",
        "#152f27",
        "#0e251f",
        "#122b24",
        "#0c221d",
      ]),
    );
    ribbon(ctx, scale, cy);
    ctx.save();
    ctx.translate(540, cy);
    ctx.scale(scale, scale);
    const r = coinRadius;
    for (const [x, y, blur] of [
      [20, 45, 57],
      [5, 14, 12],
    ]) {
      ctx.save();
      ctx.shadowColor = "#010501dd";
      ctx.shadowOffsetX = x;
      ctx.shadowOffsetY = y;
      ctx.shadowBlur = blur;
      oval(ctx, 0, 10, r, r, "#171708");
      ctx.restore();
    }
    const edge = gradient(ctx, -440, 0, 425, 0, [
      "#947345",
      "#795836",
      "#3a281b",
      "#795836",
      "#947345",
      "#cfb075",
      "#947345",
      "#3a281b",
      "#795836",
    ]);
    for (let j = 13; j > 0; j -= 2) oval(ctx, j * 0.22, j, r, r, edge);
    ctx.drawImage(cached(makeMedal), -425, -425);
    engrave(ctx, days, brand);
    ctx.restore();
    grain(ctx, h);
    ctx.restore();
  }
  return { iron, medal, mark, grain, release };
})();
