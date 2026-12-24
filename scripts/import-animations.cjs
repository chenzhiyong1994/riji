// Import reviewed IDs only. Do not mutate the exercise list or user data.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const assets = path.join(root, "app/src/main/assets");
const source = path.join(root, "art/exercise-library");
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const sha = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const context = { window: {} };
vm.runInNewContext(
  fs.readFileSync(path.join(assets, "catalog.js"), "utf8"),
  context,
);
const entries = context.window.MOVEMENTS;
const specs = read(path.join(source, "specs.json"));
const production = read(path.join(source, "production-validation.json"));
assert.equal(production.complete, true);
const selected = require("./owngym.json");
const byId = new Map(selected.map((e) => [e.id, e]));
assert.equal(byId.size, selected.length);
assert.equal(new Set(selected.map((e) => e.sourceId)).size, selected.length);
const local = new Set([
  "machine_pulldown",
  "dumbbellbackpull",
  "Dumbbell-Standing-Calf-Raise",
  "Lever-Seated-Calf-Raise",
]);
assert.deepEqual(
  new Set(entries.map((e) => e.id)),
  new Set([...local, ...byId.keys()]),
);
const sizes = JSON.parse(
  execFileSync(
    process.env.PYTHON || "python",
    [
      path.join(__dirname, "encode-owngym.py"),
      ...(process.argv.includes("--fetch") ? ["--fetch"] : []),
    ],
    { cwd: root, encoding: "utf8" },
  ),
);
const catalog = {},
  files = [],
  copies = [];
for (const [i, entry] of entries.entries()) {
  const index = i + 1;
  const spec = specs[i];
  if (spec) assert.equal(spec.id, entry.id);
  const slug = spec?.slug || index + "-owngym";
  assert.match(slug, /^[0-9]{2,3}-[a-z0-9_-]+$/);
  const match = byId.get(entry.id);
  const folder = match
    ? path.join(root, "qa/owngym/encoded", match.sourceId)
    : path.join(source, "output", slug);
  const record = match ? null : read(path.join(folder, "validation.json"));
  if (record) {
    assert.equal(record.id, entry.id);
    assert.equal(record.animation.frames, 72);
    assert.equal(record.animation.durationMs, 3000);
  }
  const media = {
    index,
    source: match ? "OwnGym" : "Riji / MakeHuman CC0",
    review: match?.warning ? "flagged" : "pending",
    ...(match?.warning ? { warning: match.warning } : {}),
    ...(match
      ? sizes[match.sourceId]
      : { width: 768, height: 896, frames: 72, durationMs: 3000 }),
  };
  assert.ok(media.frames > 1 && media.durationMs > 0);
  for (const kind of ["animation", "poster", "thumb"]) {
    const bytes = fs.readFileSync(path.join(folder, kind + ".webp"));
    assert.ok(bytes.length <= 2 * 1024 * 1024);
    if (record) {
      assert.equal(sha(bytes), record[kind].sha256);
      assert.equal(bytes.length, record[kind].bytes);
    }
    const target = "animations/" + slug + "/" + kind + ".webp";
    media[kind] = target;
    files.push({
      path: target,
      exerciseId: entry.id,
      kind,
      sha256: sha(bytes),
      size: bytes.length,
    });
    copies.push({ target, bytes });
  }
  catalog[entry.id] = media;
}
const licensePath = "licenses/makehuman-cc0.txt";
const license = fs.readFileSync(
  path.join(
    root,
    "art/muscle-preview/refined-curl/source/makehuman/LICENSE.ASSETS.md",
  ),
);
copies.push({ target: licensePath, bytes: license });
const ownPath = "licenses/owngym.txt";
const manifest = {
  version: 2,
  count: entries.length,
  poseAcceptance: "pending_user_review",
  sources: {
    owngym: {
      license: "CC-BY-4.0",
      licensePath: ownPath,
      licenseSha256: sha(fs.readFileSync(path.join(assets, ownPath))),
      baseUrl: "https://assets.owngym.app/gifs/male/",
      originals: selected,
    },
    riji: {
      license: "CC0-1.0 (MakeHuman core graphics assets)",
      licensePath,
      licenseSha256: sha(license),
      sourceRevision: production.sourceRevision,
      sourceManifestSha256: production.sourceManifestSha256,
      ids: [...local],
    },
  },
  files,
};
for (const { target, bytes } of copies) {
  const file = path.join(assets, target);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
}
fs.writeFileSync(
  path.join(assets, "animation-catalog.js"),
  "window.EXERCISE_ANIMATIONS = " + JSON.stringify(catalog, null, 2) + ";\n",
);
fs.writeFileSync(
  path.join(assets, "animation-manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);
console.log({
  imported: entries.length,
  ownGym: byId.size,
  files: files.length,
  bytes: files.reduce((n, f) => n + f.size, 0),
});
