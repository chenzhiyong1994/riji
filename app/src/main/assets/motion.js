window.RijiMotion = (() => {
  "use strict";
  let active;
  // Earlier catalogues omitted the format shared by every local animation.
  const legacy = { width: 768, height: 896, frames: 72, durationMs: 3000 };
  const maxBytes = 2 * 1024 * 1024;
  const bounded = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  const u24 = (b, i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
  const tag = (b, i) => String.fromCharCode(...b.subarray(i, i + 4));

  // The bundled animations contain opaque full frames (flag 2) and alpha
  // patches (flag 0). Decode only this audited subset, not arbitrary uploads.
  function parse(encoded, { width, height, frames: count, durationMs }) {
    if (
      typeof encoded !== "string" ||
      encoded.length > 4 * Math.ceil(maxBytes / 3)
    )
      throw Error("动画大小异常");
    const raw = atob(encoded);
    if (!bounded(raw.length, 44, maxBytes)) throw Error("动画大小异常");
    const b = new Uint8Array(raw.length);
    for (let i = 0; i < b.length; i++) b[i] = raw.charCodeAt(i);
    const view = new DataView(b.buffer);
    if (
      tag(b, 0) !== "RIFF" ||
      tag(b, 8) !== "WEBP" ||
      view.getUint32(4, true) + 8 !== b.length ||
      tag(b, 12) !== "VP8X" ||
      view.getUint32(16, true) !== 10 ||
      !(b[20] & 2) ||
      u24(b, 24) + 1 !== width ||
      u24(b, 27) + 1 !== height ||
      tag(b, 30) !== "ANIM" ||
      view.getUint32(34, true) !== 6 ||
      view.getUint16(42, true) !== 0
    )
      throw Error("动画格式异常");
    let key = -1,
      duration = 0;
    const frames = [];
    for (let p = 44; p < b.length; ) {
      if (tag(b, p) !== "ANMF" || frames.length >= count)
        throw Error("动画帧异常");
      const n = view.getUint32(p + 4, true);
      const end = p + 8 + n;
      if (n <= 24 || end + (n & 1) > b.length) throw Error("动画不完整");
      const x = u24(b, p + 8) * 2,
        y = u24(b, p + 11) * 2;
      const w = u24(b, p + 14) + 1,
        h = u24(b, p + 17) + 1;
      const ms = u24(b, p + 20),
        flag = b[p + 23];
      if (flag === 2 && !x && !y && w === width && h === height)
        key = frames.length;
      else if (flag !== 0 || x + w > width || y + h > height || key < 0)
        throw Error("动画帧不受支持");
      if (!ms || duration + ms > durationMs) throw Error("动画帧时长异常");
      frames.push({ key, x, y, w, h, ms, data: b.subarray(p + 24, end) });
      duration += ms;
      p = end + (n & 1);
    }
    if (frames.length !== count || duration !== durationMs)
      throw Error("动画时长异常");
    return frames;
  }

  // ANMF stores a compressed rectangle, never a transcoded copy. Rewrap its
  // VP8 / ALPH chunks as a still WebP for the platform's own image decoder.
  async function bitmap(frame) {
    const alpha = tag(frame.data, 0) === "ALPH";
    const header = new Uint8Array(alpha ? 30 : 12);
    header.set([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]);
    new DataView(header.buffer).setUint32(
      4,
      header.length - 8 + frame.data.length,
      true,
    );
    if (alpha) {
      header.set([86, 80, 56, 88, 10, 0, 0, 0, 16], 12);
      header.set(
        [
          frame.w - 1,
          (frame.w - 1) >> 8,
          0,
          frame.h - 1,
          (frame.h - 1) >> 8,
          0,
        ],
        24,
      );
    }
    const blob = new Blob([header, frame.data], { type: "image/webp" });
    if (window.createImageBitmap) {
      try {
        return await createImageBitmap(blob);
      } catch {
        /* older WebKit */
      }
    }
    const image = new Image();
    image.src = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    await image.decode();
    return image;
  }

  function receive(path, encoded) {
    if (active?.path === path && active.script === document.currentScript)
      active.ready(encoded);
  }
  function dispose() {
    active?.destroy();
    active = null;
  }

  function attach(sheet, motion, playing) {
    dispose();
    const player = sheet.querySelector(".motion-player");
    const image = player?.querySelector(".motion-image");
    const toggle = player?.querySelector(".motion-toggle");
    if (!image || !toggle || !motion?.animation) return;
    const format = Object.keys(legacy).every((key) => motion[key] == null)
      ? legacy
      : motion;
    const { width, height, frames: count, durationMs } = format;
    if (
      !bounded(width, 1, 1024) ||
      !bounded(height, 1, 1024) ||
      !bounded(count, 2, 120) ||
      !bounded(durationMs, count, 30000)
    ) {
      image.removeAttribute("srcset");
      return;
    }
    // Show one static fallback until the first complete composite. On decoder
    // failure, destroy() removes srcset to reveal the original animated WebP.
    if (!image.complete || !image.naturalWidth) {
      image.style.visibility = "hidden";
      image.onload = image.onerror = () => {
        image.style.visibility = "";
        image.onload = image.onerror = null;
      };
    }
    const path = motion.animation;
    const controls = document.createElement("div");
    controls.className = "motion-controls";
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "动作分解");
    controls.innerHTML = `
      <div class="motion-track">
        <button type="button" data-step="-1" aria-label="上一帧"><svg viewBox="0 0 20 20"><path d="M4 4v12m12-12-9 6 9 6z"/></svg></button>
        <input type="range" min="0" max="${count - 1}" step="1" value="0" aria-label="查看动画帧">
        <button type="button" data-step="1" aria-label="下一帧"><svg viewBox="0 0 20 20"><path d="M16 4v12M4 4l9 6-9 6z"/></svg></button>
      </div>
      <div class="motion-jumps">
        <button type="button" data-frame="0">起始</button>
        <button type="button" data-frame="${Math.floor(count / 2)}">中段</button>
        <button type="button" data-frame="${count - 1}">末帧</button>
        <button type="button" data-slow aria-pressed="false" aria-label="半速播放">0.5×</button>
      </div>`;
    player.after(controls);
    const slider = controls.querySelector("input");
    const slow = controls.querySelector("[data-slow]");
    const label = document.createElement("span");
    label.className = "motion-counter";
    label.setAttribute("aria-hidden", "true");
    const canvas = document.createElement("canvas");
    canvas.className = "motion-canvas";
    canvas.setAttribute("aria-hidden", "true");
    canvas.hidden = true;
    player.insertBefore(canvas, toggle);
    player.append(label);
    let buffer,
      back,
      front,
      frames,
      loading = false,
      disposed = false;
    let speed = 1,
      index = 0,
      displayed = -1,
      composed = -1;
    let busy = false,
      timer,
      observer,
      visible = true;

    function update() {
      slider.value = index;
      const text = index + 1 + " / " + count;
      slider.setAttribute(
        "aria-valuetext",
        "第 " + (index + 1) + " 帧，共 " + count + " 帧",
      );
      label.hidden = playing;
      label.textContent = text;
      for (const jump of controls.querySelectorAll("[data-frame]"))
        jump.setAttribute(
          "aria-pressed",
          String(!playing && Number(jump.dataset.frame) === index),
        );
    }

    function destroy() {
      disposed = true;
      clearTimeout(timer);
      observer?.disconnect();
      session.script?.remove();
      image.removeAttribute("srcset");
      controls.remove();
      label.remove();
      canvas.remove();
      canvas.width = 0;
      if (buffer) buffer.width = 0;
      frames = null;
    }
    function unavailable() {
      if (disposed) return;
      dispose();
      const note = document.createElement("small");
      note.className = "hint";
      note.textContent = "当前设备无法逐帧查看，仍可播放原动画。";
      player.after(note);
    }

    // Only the finished frame reaches the visible canvas. A fast drag can
    // replace the target, without starting concurrent decoders or flashing
    // any intermediate reconstruction steps.
    async function draw() {
      if (busy || disposed || !visible || document.hidden) return;
      if (!frames) return load();
      busy = true;
      const start = performance.now();
      try {
        while (!disposed && displayed !== index) {
          const target = index;
          const key = frames[target].key;
          if (composed < key || composed > target) composed = key - 1;
          while (composed < target) {
            const patch = frames[composed + 1];
            const piece = await bitmap(patch);
            try {
              if (piece.width !== patch.w || piece.height !== patch.h)
                throw Error("动画帧尺寸异常");
              if (!disposed) back.drawImage(piece, patch.x, patch.y);
            } finally {
              piece.close?.();
            }
            if (disposed) return;
            composed++;
            if (index !== target) break;
          }
          if (target !== index) continue;
          front.drawImage(buffer, 0, 0);
          canvas.hidden = false;
          displayed = target;
          canvas.dataset.index = String(displayed);
          update();
        }
      } catch {
        unavailable();
      } finally {
        busy = false;
      }
      if (disposed || !playing || !visible || document.hidden) return;
      clearTimeout(timer);
      const delay = frames[displayed].ms / speed - (performance.now() - start);
      timer = setTimeout(
        () => {
          index = (displayed + 1) % count;
          draw();
        },
        Math.max(1, delay),
      );
    }

    function ready(encoded) {
      if (disposed) return;
      try {
        frames = parse(encoded, format);
        buffer = document.createElement("canvas");
        canvas.width = buffer.width = width;
        canvas.height = buffer.height = height;
        back = buffer.getContext("2d", { alpha: false });
        front = canvas.getContext("2d", { alpha: false });
        draw();
      } catch {
        unavailable();
      }
    }
    function load() {
      if (loading || disposed) return;
      loading = true;
      if (window.NativeStore) {
        try {
          ready(window.NativeStore.motionData(path));
        } catch {
          unavailable();
        }
      } else {
        const script = (session.script = document.createElement("script"));
        script.onerror = unavailable;
        script.onload = () => {
          script.remove();
          if (!frames) unavailable();
        };
        script.src = path + ".frames.js";
        document.head.append(script);
      }
    }
    function play(next) {
      if (disposed) return;
      clearTimeout(timer);
      playing = next;
      if (!next && displayed >= 0) index = displayed;
      update();
      if (next) draw();
    }
    function seek(value) {
      if (playing) toggle.click();
      index = (value + count) % count;
      update();
      draw();
    }

    const session = (active = { path, ready, destroy, play });
    controls.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button === slow) {
        speed = speed === 1 ? 0.5 : 1;
        slow.setAttribute("aria-pressed", String(speed === 0.5));
        if (!playing) toggle.click();
      } else if (button.dataset.step) seek(index + Number(button.dataset.step));
      else seek(Number(button.dataset.frame));
    });
    slider.oninput = () => seek(Number(slider.value));
    if (window.IntersectionObserver) {
      observer = new IntersectionObserver(([entry]) => {
        if (disposed || visible === entry.isIntersecting) return;
        visible = entry.isIntersecting;
        clearTimeout(timer);
        if (visible && (playing || frames)) draw();
      });
      observer.observe(player);
    }
    update();
    if (playing) timer = setTimeout(draw, 0);
  }
  return { attach, dispose, receive, play: (playing) => active?.play(playing) };
})();
