import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const dir = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, dir));
const manifest = JSON.parse(read("manifest.json"));
assert.equal(manifest.version, "1.0.1");
assert.equal(manifest.dataset_version, "1.0.0");
const legacy = JSON.parse(
  readFileSync(new URL("../../demo-catalog.json", import.meta.url)),
);
assert.equal(manifest.course.id, legacy[0].id);
assert.equal(manifest.course.slug, legacy[0].slug);
assert.deepEqual(
  manifest.checkpoints.map((item) => item.id),
  legacy[0].checkpoints.map((item) => item.id),
);
assert.deepEqual(
  manifest.checkpoints.map((item) => item.minutes),
  [25, 85, 105, 130],
);
assert.equal(
  new Set(manifest.resources.map((item) => item.id)).size,
  manifest.resources.length,
);

const paths = [
  "README.md",
  "manifest.json",
  "tools/generate.mjs",
  "tools/verify.mjs",
  "tools/verify-release.mjs",
];
let lessonCount = 0;
for (const unit of manifest.checkpoints) {
  const file = "lessons/" + unit.key + ".json";
  paths.push(file);
  const lessons = JSON.parse(read(file));
  assert.ok(lessons.length);
  lessonCount += lessons.length;
  assert.equal(
    lessons.reduce((sum, l) => sum + l.minutes, 0),
    unit.minutes,
  );
  assert.equal(new Set(lessons.map((l) => l.id)).size, lessons.length);
  for (const lesson of lessons) {
    for (const field of ["objectives", "explanation", "steps"])
      assert.ok(lesson[field].length >= 2);
    assert.ok(lesson.title && lesson.outcome && lesson.mistake);
  }
}
assert.equal(lessonCount, 10);
const storage = new Set();
for (const item of manifest.resources) {
  assert.ok(item.label && item.file.endsWith("." + item.format), item.id);
  assert.match(item.file, /^(data|resources)\/[a-z0-9-]+\.[a-z0-9]+$/);
  assert.ok(
    item.checkpoints.every((key) =>
      manifest.checkpoints.some((unit) => unit.key === key),
    ),
  );
  assert.ok(read(item.file).length > 0);
  paths.push(item.file);
  if (item.checkpoints.includes("preview")) {
    assert.equal(item.id, "preview-data");
    assert.equal(item.file, "data/preview.csv");
    assert.equal(item.checkpoints.length, 1);
    assert.deepEqual(item.storageKeys, {});
  } else {
    assert.deepEqual(
      Object.keys(item.storageKeys).sort(),
      [...item.checkpoints].sort(),
    );
    for (const [checkpoint, key] of Object.entries(item.storageKeys)) {
      assert.equal(
        key,
        "customer-churn/v" + manifest.version + "/" +
          checkpoint +
          "/" +
          item.file.split("/").at(-1),
      );
      assert.ok(!storage.has(key), key);
      storage.add(key);
    }
  }
}
const assets = Object.fromEntries(
  [...new Set(paths)]
    .sort()
    .map((path) => [
      path,
      createHash("sha256").update(read(path)).digest("hex"),
    ]),
);
const integrity = { release: manifest.version, sha256: assets };
if (process.argv.includes("--seal"))
  writeFileSync(
    new URL("integrity.json", dir),
    JSON.stringify(integrity, null, 2) + "\n",
  );
else
  assert.deepEqual(
    JSON.parse(read("integrity.json")),
    integrity,
    "Release files changed from the sealed manifest",
  );
console.log(
  "Verified 10 lessons, 345 minutes, existing checkpoint IDs, " +
    manifest.resources.length +
    " resource entries, private keys and release SHA-256.",
);
