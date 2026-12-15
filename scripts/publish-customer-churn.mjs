import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  verifyUpgradeBaseline,
  verifyUpgradeConfiguration,
} from "./migrate-pudge-upgrade.mjs";

const root = "content/customer-churn/v1.0.0";
const prefix = "customer-churn/v1.0.0";
const bucketName = "lessonlatch-content";
const legacyKey = "fixture/customer-churn-synthetic.csv";
const legacyHash =
  "3a81d012e39a165d27e434ea3dd30dce030d62c57a9617cdea3fb40f0525e860";
const mime = {
  csv: "text/csv",
  md: "text/markdown",
  sql: "text/plain",
  json: "application/json",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  dax: "text/plain",
  png: "image/png",
  txt: "text/plain",
};
export const churnCatalogueCopy = {
  summary:
    "Follow a fictional telecommunications retention case from raw data to business decisions. The five-hour course uses a synthetic cohort, Excel, SQLite and Power BI.",
  preview:
    "Explore HarborLine Mobile’s retention decision, learn the April churn definition, and plan a portfolio project.",
  preparation:
    "Profile and clean a telecom export with Power Query and SQLite, then reconcile a one-row-per-customer cohort.",
  analysis:
    "Reconcile churn metrics across Excel and SQLite, compare customer segments, and write evidence-supported findings.",
  dashboard:
    "Build a Power BI retention report and use it to design an experiment and write an executive brief.",
};
const sha = (value) => createHash("sha256").update(value).digest("hex");
const read = (path) => readFileSync(root + "/" + path);
const parse = (path) => JSON.parse(read(path));
const first = async (db, query, args = []) =>
  (await db.query(query, args)).rows[0];

export function churnReleaseFiles() {
  const manifest = parse("manifest.json");
  const integrity = parse("integrity.json");
  assert.equal(integrity.release, "1.0.0");
  assert.equal(manifest.version, integrity.release);
  assert.equal(manifest.resources.length, 23);
  for (const [path, expected] of Object.entries(integrity.sha256)) {
    assert.match(path, /^(?:[a-zA-Z0-9.-]+\/)*[a-zA-Z0-9.-]+$/);
    assert.ok(!path.split("/").includes(".."));
    assert.equal(sha(read(path)), expected, path + " checksum");
  }
  assert.equal(sha(read("manifest.json")), integrity.sha256["manifest.json"]);
  const answers = parse("data/answers.json");
  assert.deepEqual(
    [
      answers.totals.customers,
      answers.totals.churned,
      answers.totals.churn_rate,
      parse("data/defects.json").raw_records,
    ],
    [1000, 225, 0.225, 1025],
  );
  const count = (file) =>
    read(file).toString("utf8").trimEnd().split(/\r?\n/).length - 1;
  assert.deepEqual(
    [count("data/raw.csv"), count("data/clean.csv")],
    [1025, 1000],
  );
  const assets = [];
  const add = (file, key, checkpoint, type) => {
    const payload = read(file);
    assert.equal(sha(payload), integrity.sha256[file], file + " is not sealed");
    assets.push({
      file,
      key,
      checkpointId: checkpoint.id,
      checkpoint: checkpoint.key,
      type,
      payload,
      hash: integrity.sha256[file],
    });
  };
  for (const resource of manifest.resources) {
    if (resource.id === "preview-data") {
      assert.deepEqual(resource.checkpoints, ["preview"]);
      add(
        resource.file,
        prefix + "/preview/preview.csv",
        manifest.checkpoints[0],
        mime.csv,
      );
    } else
      for (const [checkpoint, key] of Object.entries(resource.storageKeys)) {
        assert.ok(
          resource.checkpoints.includes(checkpoint) && checkpoint !== "preview",
        );
        assert.equal(
          key,
          prefix + "/" + checkpoint + "/" + resource.file.split("/").at(-1),
        );
        add(
          resource.file,
          key,
          manifest.checkpoints.find((entry) => entry.key === checkpoint),
          mime[resource.format],
        );
      }
  }
  let lessons = 0;
  for (const checkpoint of manifest.checkpoints) {
    const file = "lessons/" + checkpoint.key + ".json";
    lessons += parse(file).length;
    add(
      file,
      prefix + "/" + checkpoint.key + "/lessons.json",
      checkpoint,
      mime.json,
    );
  }
  assert.equal(lessons, 10);
  assert.equal(new Set(assets.map((entry) => entry.key)).size, assets.length);
  return { manifest, integrity, answers, assets, lessons };
}

function requireClosed(web) {
  for (const env of [process.env, web]) {
    assert.notEqual(env.LESSONLATCH_PUDGE_ADMISSION, "1");
    assert.notEqual(env.LESSONLATCH_PUDGE_EXECUTE, "1");
  }
  for (const phase of ["4d", "4e"]) {
    const file = ".env.phase" + phase + "-browser-window.local/admission";
    if (existsSync(file))
      assert.equal(readFileSync(file, "utf8").trim(), "closed");
  }
}

async function snapshot(db, manifest) {
  const finance = await verifyUpgradeBaseline(db);
  await verifyUpgradeConfiguration(db);
  const scope = await first(db, SCOPE_SQL, [
    manifest.course.id,
    manifest.course.slug,
    legacyKey,
  ]);
  assert.equal(
    scope.compatible,
    true,
    "Existing catalogue or Storage policy differs",
  );
  assert.deepEqual(
    scope.checkpoints.map((k) => k.id),
    manifest.checkpoints.map((k) => k.id),
  );
  assert.ok(
    scope.history?.id &&
      scope.history.published &&
      scope.history.checkpoint_id === manifest.checkpoints[1].id,
  );
  return { finance, scope };
}

async function verifyObject(bucket, key, hash, length) {
  const result = await bucket.download(key);
  assert.ok(
    !result.error && result.data,
    "Could not verify private object " + key,
  );
  const bytes = Buffer.from(await result.data.arrayBuffer());
  assert.equal(sha(bytes), hash, key + " remote SHA-256");
  assert.equal(bytes.length, length, key + " remote bytes");
}

export async function publishCustomerChurn({ db, browser, privileged, web }) {
  requireClosed(web);
  const release = churnReleaseFiles();
  const { manifest, assets } = release;
  const bucket = privileged.storage.from(bucketName);
  const evidenceHash = sha(readFileSync("docs/PHASE4_PAYMENT_EVIDENCE.json"));
  const before = await snapshot(db, manifest);
  await verifyObject(bucket, legacyKey, legacyHash, 220);
  console.log(
    JSON.stringify({
      preflight: "passed",
      sealedFiles: Object.keys(release.integrity.sha256).length,
      resources: manifest.resources.length,
      lessons: release.lessons,
      objects: assets.length,
      canonical: 1000,
      churned: 225,
      raw: 1025,
      financialFingerprint: before.finance.fingerprint,
      legacyCsvSha256: legacyHash,
      phase4dEvidenceSha256: evidenceHash,
      recovery:
        "Before commit, private uploads have no new published link. Retry only byte-identical objects. SQL rollback preserves existing labels and links. Post-commit recovery can unpublish only this release and restore its previous catalogue text.",
    }),
  );
  for (let i = 0; i < assets.length; i += 4) {
    const pending = assets.slice(i, i + 4);
    const results = await Promise.allSettled(
      pending.map(async (entry) => {
        assert.ok(entry.type);
        // A failed upload may indicate an existing immutable object. Only byte-identical content can continue.
        await bucket.upload(entry.key, entry.payload, {
          contentType: entry.type,
          upsert: false,
        });
        await verifyObject(bucket, entry.key, entry.hash, entry.payload.length);
      }),
    );
    const failed = results.find((result) => result.status === "rejected");
    if (failed) throw failed.reason;
  }
  const existing = await snapshot(db, manifest);
  assert.deepEqual(existing, before);
  await db.query("begin");
  let published;
  try {
    await db.query("select pg_advisory_xact_lock(60421301)");
    requireClosed(web);
    assert.deepEqual(await snapshot(db, manifest), before);
    const objects = (
      await db.query(
        "select name,metadata->>'mimetype' as mime,(metadata->>'size')::int as size from storage.objects where bucket_id=$1 and name=any($2::text[])",
        [bucketName, assets.map((item) => item.key)],
      )
    ).rows;
    assert.equal(objects.length, assets.length);
    for (const a of assets) {
      const object = objects.find(({ name }) => name === a.key);
      assert.equal(object?.mime, a.type, a.key + " MIME type");
      assert.equal(object?.size, a.payload.length, a.key + " object size");
      await db.query(
        "insert into lessonlatch.assets(checkpoint_id,object_key,published) values($1,$2,false) on conflict(object_key) do nothing",
        [a.checkpointId, a.key],
      );
      const linked = await first(
        db,
        "select checkpoint_id from lessonlatch.assets where object_key=$1",
        [a.key],
      );
      assert.equal(
        linked?.checkpoint_id,
        a.checkpointId,
        a.key + " checkpoint mismatch",
      );
    }
    await db.query(
      "update lessonlatch.assets set published=true where object_key=any($1::text[])",
      [assets.map((item) => item.key)],
    );
    await db.query("update lessonlatch.courses set summary=$2 where id=$1", [
      manifest.course.id,
      churnCatalogueCopy.summary,
    ]);
    for (const checkpoint of manifest.checkpoints) {
      await db.query(
        "update lessonlatch.checkpoints set summary=$3 where id=$1 and course_id=$2",
        [checkpoint.id, manifest.course.id, churnCatalogueCopy[checkpoint.key]],
      );
    }
    published = (
      await db.query(
        "select id,object_key,checkpoint_id,published from lessonlatch.assets where object_key=any($1::text[]) order by object_key",
        [assets.map((item) => item.key)],
      )
    ).rows;
    assert.equal(published.length, assets.length);
    assert.ok(published.every((a) => a.published));
    const after = await snapshot(db, manifest);
    assert.deepEqual(after.finance, before.finance);
    assert.deepEqual(after.scope.history, before.scope.history);
    assert.deepEqual(after.scope.identity, before.scope.identity);
    assert.equal(after.scope.oldAssets, before.scope.oldAssets);
    assert.equal(after.scope.summary, churnCatalogueCopy.summary);
    assert.deepEqual(
      after.scope.checkpoints.map((c) => c.summary),
      manifest.checkpoints.map((c) => copy[c.key]),
    );
    await db.query("commit");
  } catch (error) {
    await db.query("rollback").catch(() => {});
    throw error;
  }
  const final = await snapshot(db, manifest);
  assert.deepEqual(final.finance, before.finance);
  assert.deepEqual(final.scope.history, before.scope.history);
  assert.equal(final.scope.oldAssets, before.scope.oldAssets);
  await verifyObject(bucket, legacyKey, legacyHash, 220);
  assert.equal(
    sha(readFileSync("docs/PHASE4_PAYMENT_EVIDENCE.json")),
    evidenceHash,
  );
  const catalogue = await browser.rpc("demo_catalog");
  assert.ok(!catalogue.error);
  const publicCourse = catalogue.data.find(
    (course) => course.id === manifest.course.id,
  );
  assert.equal(publicCourse?.summary, churnCatalogueCopy.summary);
  assert.ok(!JSON.stringify(publicCourse).includes(prefix));
  const report = {
    release: manifest.version,
    verified_at_utc: new Date().toISOString(),
    lessons: release.lessons,
    resources: manifest.resources.length,
    objects: assets.length,
    fingerprint: before.finance.fingerprint,
    legacyCsvSha256: legacyHash,
    phase4dEvidenceSha256: evidenceHash,
    counts: Object.fromEntries(
      manifest.checkpoints.map((c) => [
        c.key,
        assets.filter((a) => a.checkpoint === c.key).length,
      ]),
    ),
    files: published.map((row) => {
      const asset = assets.find((a) => a.key === row.object_key);
      return {
        key: row.object_key,
        checkpoint_id: row.checkpoint_id,
        asset_id: row.id,
        sha256: asset.hash,
        mime: asset.type,
        bytes: asset.payload.length,
      };
    }),
    previousCatalogue: {
      summary: before.scope.summary,
      checkpoints: before.scope.checkpoints,
    },
  };
  mkdirSync(".env.course-publication.local", { recursive: true });
  writeFileSync(
    ".env.course-publication.local/v1.0.0.json",
    JSON.stringify(report, null, 2) + "\n",
    "utf8",
  );
  console.log(
    JSON.stringify({
      published: report.release,
      resources: report.resources,
      lessons: report.lessons,
      checksumVerifiedObjects: report.objects,
      counts: report.counts,
      fingerprint: report.fingerprint,
      migrationRequired: false,
    }),
  );
}

const SCOPE_SQL =
  "select c.summary, jsonb_build_object('id',c.id,'slug',c.slug,'title',c.title,'educator',c.educator_id,'published',c.published) as identity, " +
  "(select jsonb_agg(jsonb_build_object('id',k.id,'summary',k.summary) order by k.ordinal) from lessonlatch.checkpoints k where k.course_id=c.id) as checkpoints, " +
  "(select to_jsonb(a) from lessonlatch.assets a where a.object_key=$3) as history, " +
  "(select md5(jsonb_agg(to_jsonb(a) order by a.id)::text) from lessonlatch.assets a join lessonlatch.checkpoints k on k.id=a.checkpoint_id where k.course_id=c.id and a.object_key not like 'customer-churn/v1.0.0/%') as \"oldAssets\", " +
  "c.published and c.slug=$2 and exists(select 1 from storage.buckets b where b.id='lessonlatch-content' and not b.public) " +
  "and exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='lessonlatch_paid_asset_reads') as compatible " +
  "from lessonlatch.courses c where c.id=$1";
