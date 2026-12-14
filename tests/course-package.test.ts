import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import {
  continuationCheckpoint,
  courseCheckpoint,
  courseRegistry,
  entitledCheckpoint,
  lessonHref,
  preferredContinuation,
  readPackageCurriculum,
  readVerifiedFile,
  storageKey,
} from "../apps/web/lib/course-package";
import { searchCourses } from "../apps/web/lib/course-search";

const sha = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const bytes = (value: unknown) => Buffer.from(JSON.stringify(value) + "\n");
const data = (value: string) => Buffer.from(value + "\n");
async function put(root: string, file: string, value: Uint8Array) {
  const path = join(root, file);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, value);
}

const profile = (category: string) => ({
  category,
  keywords: [category],
  artwork: { source: "/ledger/cohorts.svg" },
  tools: ["Fixture tool"],
  outcomes: ["Fixture outcome"],
  audience: "Test only",
  prerequisites: "No real course",
  project: "Synthetic fixture",
  deliverables: [{ label: "Test", text: "Fixture evidence" }],
  resources: "Test data",
});
const dataset = (slug: string, category: string, size: number) => ({
  slug,
  id: randomUUID(),
  profile: profile(category),
  parts: [
    "sample",
    ...Array.from({ length: size }, (_, i) => "step-" + (i + 1)),
  ].map((key) => ({
    id: randomUUID(),
    key,
    title: slug + " " + key,
    minutes: 10,
  })),
});

async function stage(
  base: string,
  fixture: ReturnType<typeof dataset>,
  version: string,
  change?: (manifest: {
    resources: {
      id: string;
      checkpoints: string[];
      file: string;
      storageKeys: Record<string, string>;
    }[];
  }) => void,
) {
  const path = fixture.slug + "/v" + version;
  const root = join(base, path);
  const privatePart = fixture.parts[1]!.key;
  const manifest = {
    version,
    course: { id: fixture.id, slug: fixture.slug, title: fixture.slug },
    previewCheckpoint: "sample",
    publicResources: ["preview-table"],
    checkpoints: fixture.parts,
    resources: [
      {
        id: "preview-table",
        label: "Preview",
        file: "data/preview.csv",
        format: "csv",
        checkpoints: ["sample"],
        solution: false,
        storageKeys: {} as Record<string, string>,
      },
      {
        id: "worksheet",
        label: "Worksheet",
        file: "resources/exercise.txt",
        format: "txt",
        checkpoints: [privatePart],
        solution: false,
        storageKeys: {
          [privatePart]: path + "/" + privatePart + "/exercise.txt",
        },
      },
    ],
  };
  change?.(manifest);
  const files: Record<string, Buffer> = {
    "manifest.json": bytes(manifest),
    "data/preview.csv": data(fixture.slug + " public " + version),
    "resources/exercise.txt": data(fixture.slug + " protected " + version),
  };
  for (const part of fixture.parts)
    files["lessons/" + part.key + ".json"] = bytes([
      {
        id: "one",
        title: part.title,
        minutes: 10,
        objectives: ["Fixture"],
        explanation: ["Synthetic"],
        steps: ["Check scope"],
        outcome: "Test passed",
        mistake: "Test only",
      },
    ]);
  for (const [file, content] of Object.entries(files))
    await put(root, file, content);
  const seal = bytes({
    release: version,
    sha256: Object.fromEntries(
      Object.entries(files).map(([file, content]) => [file, sha(content)]),
    ),
  });
  await put(root, "integrity.json", seal);
  return {
    id: fixture.id,
    slug: fixture.slug,
    folder: fixture.slug,
    activeVersion: version,
    sealSha256: sha(seal),
    profile: fixture.profile,
  };
}

test("two isolated course packages keep preview, category, resources, continuation and entitlement independent", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "lessonlatch-fixtures-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const alpha = dataset("fixture-alpha", "Planning", 2);
  const beta = dataset("fixture-beta", "Communication", 3);
  const load = courseRegistry(root, [
    await stage(root, alpha, "1.0.0"),
    await stage(root, beta, "2.0.0"),
  ]);
  const first = await load(alpha.slug);
  const second = await load(beta.slug);
  assert.ok(first && second);
  const a = await readPackageCurriculum(first);
  const b = await readPackageCurriculum(second);
  assert.equal(a.parts.length, 3);
  assert.equal(b.parts.length, 4);
  assert.deepEqual(
    searchCourses(
      [a, b].map(({ course, profile }) => ({
        ...course,
        displayTitle: course.title,
        educator: "Synthetic educator",
        keywords: profile.keywords.slice(),
      })),
      "communication",
    ).map(({ slug }) => slug),
    [beta.slug],
  );
  assert.equal(lessonHref(a, "sample"), "/courses/fixture-alpha/preview");
  assert.equal(lessonHref(b, "sample"), "/courses/fixture-beta/preview");
  assert.notEqual(
    (await readVerifiedFile(first, "data/preview.csv")).toString(),
    (await readVerifiedFile(second, "data/preview.csv")).toString(),
  );
  const learnerA = [{ courseId: alpha.id, checkpoints: [alpha.parts[1]!] }];
  const learnerB = [{ courseId: beta.id, checkpoints: beta.parts.slice(1) }];
  const worksheetA = first.resources.find(({ id }) => id === "worksheet")!;
  const worksheetB = second.resources.find(({ id }) => id === "worksheet")!;
  assert.equal(
    entitledCheckpoint(first, worksheetA.checkpoints, learnerA)?.id,
    alpha.parts[1]!.id,
  );
  assert.equal(
    entitledCheckpoint(second, worksheetB.checkpoints, learnerA),
    undefined,
  );
  assert.equal(
    entitledCheckpoint(first, worksheetA.checkpoints, learnerB),
    undefined,
  );
  assert.equal(
    entitledCheckpoint(second, worksheetB.checkpoints, [
      { courseId: alpha.id, checkpoints: [beta.parts[1]!] },
    ]),
    undefined,
  );
  assert.equal(
    entitledCheckpoint(second, worksheetB.checkpoints, []),
    undefined,
  );
  assert.equal(
    entitledCheckpoint(second, worksheetB.checkpoints, learnerB)?.id,
    beta.parts[1]!.id,
  );
  assert.notEqual(
    storageKey(first, "step-1", worksheetA.file),
    storageKey(second, "step-1", worksheetB.file),
  );
  assert.equal(
    (await readVerifiedFile(second, worksheetB.file)).toString().trim(),
    "fixture-beta protected 2.0.0",
  );
  assert.equal(courseCheckpoint(first, beta.parts[1]!.id), undefined);
  assert.equal(
    continuationCheckpoint(a, learnerA[0]!.checkpoints, new Set())?.id,
    alpha.parts[1]!.id,
  );
  assert.equal(
    continuationCheckpoint(
      b,
      learnerB[0]!.checkpoints,
      new Set([alpha.parts[1]!.id, beta.parts[1]!.id]),
    )?.id,
    beta.parts[2]!.id,
  );
  const partial = {
    href: "/courses/fixture-alpha/learn/step-1",
    first: alpha.parts[1]!,
  };
  const ready = {
    href: "/courses/fixture-beta/learn/step-2",
    first: beta.parts[2]!,
  };
  assert.equal(
    preferredContinuation([partial, ready], new Set([partial.first.id])),
    ready,
  );
  assert.equal(
    preferredContinuation(
      [partial, ready],
      new Set([partial.first.id, ready.first.id]),
    ),
    partial,
  );
  assert.equal(
    continuationCheckpoint(a, learnerB[0]!.checkpoints, new Set()),
    undefined,
  );
});

test("activation and rollback use only the registered version and never select from the filesystem", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "lessonlatch-activation-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const fixture = dataset("fixture-rollback", "Planning", 2);
  const initial = await stage(root, fixture, "1.0.0");
  const updated = await stage(root, fixture, "1.0.1");
  for (const [entry, expected] of [
    [initial, "1.0.0"],
    [updated, "1.0.1"],
    [initial, "1.0.0"],
  ] as const) {
    const load = courseRegistry(root, [entry]);
    const selected = await load(fixture.slug);
    assert.ok(selected);
    assert.equal(selected.version, expected);
    assert.deepEqual(
      selected.checkpoints.map(({ id }) => id),
      fixture.parts.map(({ id }) => id),
    );
    assert.equal(await load("../fixture-rollback"), null);
    assert.equal(await load(fixture.slug + "/v1.0.1"), null);
  }
});

test("manifest identity, seal, path, scope and payload violations are rejected", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "lessonlatch-invalid-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const fixture = dataset("fixture-invalid", "Planning", 2);
  const entry = await stage(root, fixture, "1.0.0");
  const load = courseRegistry(root, [entry]);
  const current = await load(fixture.slug);
  assert.ok(current);
  assert.equal(await load("unknown-fixture"), null);
  await assert.rejects(
    courseRegistry(root, [{ ...entry, id: randomUUID() }])(fixture.slug),
    /identity/,
  );
  await assert.rejects(
    courseRegistry(root, [{ ...entry, activeVersion: "9.9.9" }])(fixture.slug),
    /ENOENT/,
  );
  const crossing = await stage(root, fixture, "1.0.2", (manifest) => {
    manifest.resources[1]!.storageKeys["step-1"] =
      "fixture-other/v1.0.2/step-1/exercise.txt";
  });
  await assert.rejects(
    courseRegistry(root, [crossing])(fixture.slug),
    /Storage key/,
  );
  const mixed = await stage(root, fixture, "1.0.3", (manifest) => {
    manifest.resources[1]!.checkpoints.push("sample");
  });
  await assert.rejects(
    courseRegistry(root, [mixed])(fixture.slug),
    /protected resource scope/,
  );
  const traversing = await stage(root, fixture, "1.0.4", (manifest) => {
    manifest.resources[1]!.file = "data/../exercise.txt";
  });
  await assert.rejects(courseRegistry(root, [traversing])(fixture.slug));
  await put(current.root, "resources/exercise.txt", data("modified"));
  await assert.rejects(
    readVerifiedFile(current, "resources/exercise.txt"),
    /checksum/,
  );
  const manifest = await readFile(join(current.root, "manifest.json"));
  await put(current.root, "manifest.json", Buffer.concat([manifest, data("")]));
  await assert.rejects(load(fixture.slug), /manifest/);
  await mkdir(join(root, fixture.slug, "v9.9.8"));
  await put(
    join(root, fixture.slug, "v9.9.8"),
    "integrity.json",
    data("invalid"),
  );
  await assert.rejects(
    courseRegistry(root, [{ ...entry, activeVersion: "9.9.8" }])(fixture.slug),
    /seal/,
  );
});
