// Loaded by scripts/serve.cjs --movekit only. No media is fetched by the server.
function previewMovements(matches) {
  "use strict";
  const local = window.RijiMotion;
  const slugs = new Map(
    Object.entries(matches).map(([id, slug]) => [
      window.EXERCISE_ANIMATIONS[id],
      slug,
    ]),
  );
  const style = document.createElement("style");
  style.textContent = `
    .mk-notice {
      color:var(--accent-ink); background:var(--soft); text-align:center;
      font-size:13px; font-weight:600; padding:10px 12px;
    }
    .mk-bar {display:flex; align-items:center; gap:12px}
    .mk-bar .motion-controls {margin:0; flex:1}
    .mk-bar .motion-jumps {grid-template-columns:1fr 1fr}
    .mk-bar .motion-toggle {position:static; flex:none}
    .mk-bar .motion-toggle:focus-visible {outline-color:var(--accent-ink)}
    .mk-active .motion-image {display:none}
    .mk-active video {
      display:block; width:100%; aspect-ratio:auto 16/9; max-height:min(48dvh, 420px);
      object-fit:contain; background:#fff;
    }
    .detail-overview .mk-status {margin:-6px 0 0; color:var(--text)}
    .mk-status:empty {display:none}
  `;
  document.head.append(style);
  const notice = document.createElement("aside");
  notice.className = "mk-notice";
  notice.textContent =
    "开发预览 · " +
    [...slugs.values()].filter(Boolean).length +
    " 项动作可联网查看 MoveKit 水印视频";
  document.querySelector("#app").before(notice);

  let remote, timeout;
  function dispose() {
    clearTimeout(timeout);
    if (remote) {
      const video = remote;
      remote = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
      video.remove();
    }
    local.dispose();
  }

  function play(playing) {
    const video = remote;
    if (!video) return local.play(playing);
    if (!playing) return video.pause();
    video.play().catch((error) => {
      if (video !== remote || error.name === "AbortError") return;
      if (error.name === "NotAllowedError") {
        // Autoplay policy. Let the user retry with a direct tap.
        document.querySelector('.motion-toggle[aria-pressed="true"]')?.click();
      } else video.onerror();
    });
  }

  function attach(sheet, motion, playing) {
    dispose();
    const slug = slugs.get(motion);
    const player = sheet.querySelector(".motion-player");
    const status = document.createElement("p");
    status.className = "mk-status hint";
    status.setAttribute("role", "status");
    player.before(status);
    if (!slug) {
      status.textContent = "暂无对应的 MoveKit 演示，使用日跻动画。";
      return local.attach(sheet, motion, playing);
    }

    const bar = document.createElement("div");
    bar.className = "mk-bar";
    bar.innerHTML = `<div class="motion-controls" role="group" aria-label="演示来源">
      <div class="motion-jumps">
        <button type="button">MoveKit</button>
        <button type="button">日跻</button>
      </div>
    </div>`;
    status.before(bar);
    const [online, offline] = bar.querySelectorAll("button");
    const toggle = player.querySelector(".motion-toggle");
    const image = player.querySelector(".motion-image");
    const warning = sheet.querySelector(".motion-warning");
    const isPlaying = () => toggle.getAttribute("aria-pressed") === "true";

    function select(useRemote, error = "") {
      dispose();
      image.srcset = motion.poster;
      online.setAttribute("aria-pressed", String(useRemote));
      offline.setAttribute("aria-pressed", String(!useRemote));
      player.classList.toggle("mk-active", useRemote);
      if (warning) warning.hidden = useRemote;
      status.textContent = error;
      if (!useRemote) {
        player.append(toggle);
        if (warning && isPlaying()) toggle.click();
        return local.attach(sheet, motion, isPlaying());
      }

      // Keep the control outside the video so no part of its watermark is hidden.
      bar.append(toggle);
      const video = (remote = document.createElement("video"));
      video.muted = video.loop = video.playsInline = true;
      video.crossOrigin = "anonymous";
      video.setAttribute("aria-label", image.alt + " · MoveKit 开发预览");
      video.onerror = () => {
        if (remote === video) select(false, "预览加载失败，已切换到日跻动画。");
      };
      const loading = () => {
        if (remote !== video) return;
        status.textContent = "正在加载 MoveKit 水印预览…";
        clearTimeout(timeout);
        timeout = setTimeout(video.onerror, 12000);
      };
      video.onwaiting = loading;
      video.oncanplay = () => {
        if (remote !== video) return;
        clearTimeout(timeout);
        status.textContent = "MoveKit 水印预览 · 仅供开发评估";
      };
      loading();
      video.src =
        "https://previews.movekit.com/exercises/" + slug + "/video.mp4";
      player.append(video);
      if (isPlaying()) play(true);
    }
    online.onclick = () => {
      if (!remote) select(true);
    };
    offline.onclick = () => {
      if (remote) select(false);
    };
    select(true);
    // The flagged local animations stay paused. The review flag does not
    // apply to the independent preview, but reduced motion still does.
    if (
      warning &&
      !playing &&
      !document.hidden &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      toggle.click();
  }

  window.RijiMotion = { ...local, attach, play, dispose };
  window.addEventListener("pagehide", () => {
    if (remote)
      document.querySelector('.motion-toggle[aria-pressed="true"]')?.click();
  });
  document.querySelector("#welcome")?.click();
  document.querySelector('[data-tab="movements"]')?.click();
}
