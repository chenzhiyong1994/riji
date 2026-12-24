const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const createServer = require("../scripts/serve.cjs");
const matches = require("../scripts/movekit-matches.json");
const ownNames = new Map(
  require("../scripts/owngym.json").map((e) => [e.id, e.name]),
);
const readAsset = (name) =>
  fs.readFileSync(path.join(__dirname, "../app/src/main/assets", name), "utf8");

test("开发预览保留原 80 个动作的对照表，新增动作只使用离线动画", () => {
  const context = { window: {} };
  vm.runInNewContext(readAsset("animation-catalog.js"), context);
  vm.runInNewContext(readAsset("catalog.js"), context);
  for (const e of context.window.MOVEMENTS) {
    const aliases = e.aliases || [];
    if (Object.hasOwn(matches, e.id) && !matches[e.id])
      assert.deepEqual(
        Array.from(aliases),
        ownNames.has(e.id) ? [ownNames.get(e.id)] : [],
        e.id,
      );
    else assert.ok(aliases.length > 0, e.id);
    assert.equal(new Set(aliases).size, aliases.length, e.id);
    assert.ok(!aliases.includes(e.name));
    assert.ok(
      aliases.every((a) => typeof a === "string" && !a.includes("://")),
    );
  }
  assert.match(readAsset("licenses/movekit-data.txt"), /MoveKit .*CC BY 4\.0/);
  assert.deepEqual(
    Object.keys(matches).sort(),
    Array.from(context.window.MOVEMENTS.slice(0, 80), (e) => e.id).sort(),
  );
  for (const id of Object.keys(matches))
    assert.ok(context.window.EXERCISE_ANIMATIONS[id], id);
  assert.equal(matches.benchpress, "barbell-bench-press");
  const slugs = Object.values(matches).filter((v) => v !== null);
  for (const slug of slugs) assert.match(slug, /^[a-z0-9-]+$/);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.deepEqual(
    Object.keys(matches)
      .filter((id) => matches[id] === null)
      .sort(),
    [
      "machine_pulldown",
      "smith_hiptrust",
      "vbar_pulldown",
      "Dumbbell-Standing-Calf-Raise",
      "f_s_f212",
    ].sort(),
  );
});

test("普通服务按原文交付离线页面，独立开发服务只开放 MoveKit 视频源", async (t) => {
  for (const preview of [false, true]) {
    const server = createServer(preview);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(() => server.close());
    const origin = "http://127.0.0.1:" + server.address().port;
    const response = await fetch(origin + "/");
    const html = await response.text();
    const script = await fetch(origin + "/movekit-preview.js");
    if (!preview) {
      assert.equal(html, readAsset("index.html"));
      assert.doesNotMatch(html, /previews\.movekit\.com|movekit-preview\.js/);
      assert.equal(script.status, 404);
    } else {
      assert.equal(response.headers.get("referrer-policy"), "no-referrer");
      assert.match(html, /media-src https:\/\/previews\.movekit\.com;/);
      assert.match(html, /connect-src 'none'/);
      assert.match(html, /script src="\/movekit-preview\.js"/);
      assert.equal(script.status, 200);
      const code = await script.text();
      new vm.Script(code);
      assert.ok(code.includes(JSON.stringify(matches)));
    }
  }
});
