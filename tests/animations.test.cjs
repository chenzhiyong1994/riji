const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const vm = require("node:vm");
const assets = path.resolve(__dirname, "../app/src/main/assets");
const source = path.resolve(__dirname, "../art/exercise-library");
const hash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

test("503 个动作覆盖完整的男版目录与 4 份自制示范，安装包只含登记媒体", () => {
  const context = { window: {} };
  for (const file of ["catalog.js", "animation-catalog.js"])
    vm.runInNewContext(
      fs.readFileSync(path.join(assets, file), "utf8"),
      context,
    );
  const catalog = context.window.EXERCISE_ANIMATIONS;
  const manifest = read(path.join(assets, "animation-manifest.json"));
  const specs = read(path.join(source, "specs.json"));
  assert.equal(Object.keys(catalog).length, 503);
  assert.equal(manifest.count, 503);
  assert.equal(manifest.files.length, 1509);
  const { owngym, riji } = manifest.sources;
  assert.equal(owngym.license, "CC-BY-4.0");
  assert.equal(owngym.baseUrl, "https://assets.owngym.app/gifs/male/");
  assert.deepEqual(owngym.originals, require("../scripts/owngym.json"));
  assert.deepEqual(riji.ids, [
    "machine_pulldown",
    "dumbbellbackpull",
    "Dumbbell-Standing-Calf-Raise",
    "Lever-Seated-Calf-Raise",
  ]);
  const upstream = new Map(owngym.originals.map((e) => [e.id, e]));
  assert.equal(upstream.size, 499);
  assert.equal(new Set(owngym.originals.map((e) => e.sourceId)).size, 499);
  assert.equal(new Set(owngym.originals.map((e) => e.sha256)).size, 499);
  // Snapshot of exercises.json, independent of our local ordering and translations.
  const inventory = owngym.originals
    .map((e) => [e.sourceId, e.name, e.version])
    .sort();
  assert.equal(
    hash(JSON.stringify(inventory)),
    "acbd5e74870e52e6ac8251b4dbfa6f1b6a5e8a376e89f9ff991e392da9c575b3",
  );
  for (const source of Object.values(manifest.sources)) {
    assert.equal(
      hash(fs.readFileSync(path.join(assets, source.licensePath))),
      source.licenseSha256,
    );
  }
  const license = fs.readFileSync(
    path.join(assets, owngym.licensePath),
    "utf8",
  );
  assert.match(license, /OwnGym exercise library/);
  assert.ok(license.includes("https://creativecommons.org/licenses/by/4.0/"));
  assert.ok(license.includes("https://assets.owngym.app/"));
  assert.match(license, /converted to animated WebP/);
  assert.equal(manifest.poseAcceptance, "pending_user_review");
  assert.equal(
    JSON.stringify(Object.keys(catalog).sort()),
    JSON.stringify(context.window.MOVEMENTS.map((e) => e.id).sort()),
  );
  const registered = new Map(manifest.files.map((f) => [f.path, f]));
  assert.equal(registered.size, 1509);
  const animations = new Set();
  for (const [i, movement] of context.window.MOVEMENTS.entries()) {
    const spec = specs[i];
    const entry = catalog[movement.id];
    assert.equal(entry.index, i + 1);
    if (spec) assert.equal(movement.id, spec.id);
    const original = upstream.get(movement.id);
    if (original) {
      assert.equal(entry.source, "OwnGym");
      assert.match(original.sourceId, /^[a-zA-Z0-9_-]+$/);
      assert.match(original.sha256, /^[a-f0-9]{64}$/);
      assert.ok(original.thumbFrame >= 0 && original.thumbFrame < entry.frames);
      assert.ok(entry.frames > 1 && entry.durationMs > 0);
    } else {
      assert.ok(riji.ids.includes(movement.id));
      assert.equal(entry.frames, 72);
      assert.equal(entry.durationMs, 3000);
    }
    for (const kind of ["animation", "poster", "thumb"]) {
      const file = registered.get(entry[kind]);
      assert.ok(file, movement.id + " " + kind);
      assert.equal(file.exerciseId, movement.id);
      assert.equal(file.kind, kind);
      const bytes = fs.readFileSync(path.join(assets, file.path));
      assert.equal(hash(bytes), file.sha256);
      assert.equal(bytes.length, file.size);
      if (!original)
        assert.equal(
          hash(
            fs.readFileSync(
              path.join(source, "output", spec.slug, kind + ".webp"),
            ),
          ),
          file.sha256,
        );
      assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
      assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
      let frames = 0,
        duration = 0,
        loop = null;
      for (let offset = 12; offset < bytes.length; ) {
        const chunk = bytes.toString("ascii", offset, offset + 4),
          size = bytes.readUInt32LE(offset + 4);
        if (chunk === "ANIM") loop = bytes.readUInt16LE(offset + 12);
        if (chunk === "ANMF") {
          frames++;
          duration += bytes.readUIntLE(offset + 20, 3);
        }
        offset += 8 + size + (size % 2);
      }
      assert.equal(frames, kind === "animation" ? entry.frames : 0);
      if (kind === "animation") {
        assert.ok(bytes.length <= 2 * 1024 * 1024);
        assert.match(
          file.path,
          /^animations\/[0-9]{2,3}-[a-z0-9_-]+\/animation\.webp$/,
        );
        assert.equal(bytes.readUIntLE(24, 3) + 1, entry.width);
        assert.equal(bytes.readUIntLE(27, 3) + 1, entry.height);
        assert.equal(duration, entry.durationMs);
        assert.equal(loop, 0);
        animations.add(file.sha256);
      }
    }
  }
  assert.equal(animations.size, 503);
  const expected = [...registered.keys()];
  // Normal and file: WebViews must use the same registered poster pixels.
  const posterArt = read(path.join(assets, "poster-art/manifest.json"));
  assert.equal(posterArt.files.length, 1);
  vm.runInNewContext(
    fs.readFileSync(path.join(assets, "poster-art/art.js"), "utf8"),
    context,
  );
  for (const file of posterArt.files) {
    const png = fs.readFileSync(path.join(assets, file.path));
    assert.equal(hash(png), file.sha256);
    assert.equal(
      context.window.RIJI_POSTER_ART,
      "data:image/png;base64," + png.toString("base64"),
    );
    expected.push(file.path);
  }
  const actual = [];
  function walk(dir) {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, item.name);
      if (item.isDirectory()) walk(file);
      else if (/\.(gif|webp|png|jpe?g|mp4)$/i.test(file))
        actual.push(path.relative(assets, file).replaceAll("\\", "/"));
    }
  }
  walk(assets);
  assert.deepEqual(actual.sort(), expected.sort());
});
