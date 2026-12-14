import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { parseEnv } from "node:util";

const web = parseEnv(readFileSync("apps/web/.env.local", "utf8"));
const test = parseEnv(readFileSync(".env.supabase-test.local", "utf8"));
const supabase = "https://jrnwogugiyeofmuzmwtx.supabase.co";
assert.equal(web.NEXT_PUBLIC_SUPABASE_URL, supabase);
const base = "http://127.0.0.1:3218";
const dir = "content/customer-churn/v1.0.0";
const manifest = JSON.parse(readFileSync(dir + "/manifest.json", "utf8"));
const seal = JSON.parse(readFileSync(dir + "/integrity.json", "utf8")).sha256;
const course = "/courses/" + manifest.course.slug;
const resourceRoute = "/api/v1/course-resources/";
const hash = (value) => createHash("sha256").update(value).digest("hex");
const legacyHash =
  "3a81d012e39a165d27e434ea3dd30dce030d62c57a9617cdea3fb40f0525e860";

async function auth(name) {
  const jar = new Map();
  const client = createServerClient(
    supabase,
    web.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
        setAll: (cookies) =>
          cookies.forEach(({ name, value }) => jar.set(name, value)),
      },
    },
  );
  const { data, error } = await client.auth.signInWithPassword({
    email: test["LESSONLATCH_TEST_" + name + "_EMAIL"],
    password: test["LESSONLATCH_TEST_" + name + "_PASSWORD"],
  });
  assert.ok(data.user && !error, "Could not open authorized test session");
  return {
    client,
    cookie: Array.from(jar, ([key, value]) => key + "=" + value).join("; "),
  };
}

async function rpc(client, name, args) {
  const r = await client.rpc(name, args);
  assert.ok(!r.error, name);
  return r.data;
}

async function get(path, { user, method = "GET", rsc = false } = {}) {
  return fetch(base + path + (rsc ? "?_rsc" : ""), {
    method,
    headers: {
      cookie: user?.cookie ?? "",
      origin: base,
      ...(rsc ? { RSC: "1" } : {}),
    },
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
}

async function expect(path, status, options) {
  const r = await get(path, options);
  assert.equal(r.status, status, path);
  return r;
}

async function digest(response) {
  assert.equal(response.status, 200);
  return hash(Buffer.from(await response.arrayBuffer()));
}

function privateLocation(response) {
  assert.equal(response.status, 307);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  const url = new URL(response.headers.get("location"));
  assert.equal(url.origin, supabase);
  assert.match(
    url.pathname,
    /^\/storage\/v1\/object\/sign\/lessonlatch-content\//,
  );
  assert.ok(url.searchParams.has("token"));
  return url;
}

const [independent, full, unentitled] = await Promise.all(
  ["PUDGE_INDEPENDENT", "OWNER", "EDUCATOR"].map(auth),
);
const anon = createClient(supabase, web.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const getLedger = (user) =>
  Promise.all([
    rpc(user.client, "my_budget"),
    rpc(user.client, "my_purchase_activity"),
  ]);
const pre = await getLedger(independent);
const simPre = await getLedger(full);
const [ownerLibrary, fullLibrary, learningProgress] = await Promise.all([
  rpc(independent.client, "my_learning_library"),
  rpc(full.client, "my_learning_library"),
  rpc(full.client, "my_learning_progress"),
]);
assert.equal(
  ownerLibrary.find((c) => c.courseId === manifest.course.id)
    .referenceCreditCents,
  "300",
);
assert.equal(
  fullLibrary.find((c) => c.courseId === manifest.course.id).fullCoverage,
  true,
);
assert.deepEqual(
  [pre[0].limit, pre[0].held, pre[0].settled],
  ["15000000", "0", "3000000"],
);

const preview = await (await expect("/preview", 200)).text();
assert.match(preview, /The April retention decision/);
assert.doesNotMatch(
  preview,
  /Resolve records and standardize fields|Business recommendations · instructor/,
);
const overview = await (await expect(course, 200)).text();
assert.match(overview, /From Raw Data to Business Decisions/);
assert.doesNotMatch(overview, /Course material is pending founder approval/);
assert.equal(
  await digest(await expect(resourceRoute + "preview-data", 200)),
  seal["data/preview.csv"],
);

const prepare = await (
  await expect(course + "/learn/preparation", 200, { user: independent })
).text();
assert.ok(
  /Resolve records and standardize fields/.test(prepare),
  "Entitled preparation lesson did not render",
);
assert.match(prepare, /Mark checkpoint complete/);
assert.match(prepare, /<details[^>]*>.*Worked solutions and expected results/s);
assert.match(prepare, /Raw telecom export/);
for (const key of ["analysis", "dashboard"]) {
  const denied = await (
    await expect(course + "/learn/" + key, 200, { user: independent })
  ).text();
  assert.match(denied, /This checkpoint is locked/);
  assert.doesNotMatch(
    denied,
    /Compare customer segments|Build an interactive retention report/,
  );
}
for (const user of [undefined, unentitled]) {
  for (const rsc of [false, true]) {
    const response = await expect(course + "/learn/preparation", 200, {
      user,
      rsc,
    });
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.doesNotMatch(
      await response.text(),
      /Resolve records and standardize fields/,
    );
  }
  await expect(resourceRoute + "raw", user ? 404 : 401, { user });
}
for (const id of ["eda-solutions", "dashboard-image", "recommendations"]) {
  await expect(resourceRoute + id, 404, { user: independent });
}
const rawPath = manifest.resources.find((item) => item.id === "raw").storageKeys
  .preparation;
for (const client of [anon, unentitled.client]) {
  const denial = await client.storage
    .from("lessonlatch-content")
    .download(rawPath);
  assert.ok(denial.error && !denial.data);
}
const expired = privateLocation(
  await expect(resourceRoute + "raw", 307, { user: independent }),
);
const expiryTime = Date.now() + 65_000;
const readSigned = (url) =>
  fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
assert.equal(await digest(await readSigned(expired)), seal["data/raw.csv"]);
const old = await (
  await expect(
    "/api/v1/content/2912c174-694c-4362-9505-795b74f1ac47/access",
    200,
    { user: independent, method: "POST" },
  )
).json();
assert.equal(old.expiresInSeconds, 60);
assert.equal(await digest(await readSigned(old.url)), legacyHash);

for (const [key, label] of [
  ["preparation", "Reconcile and sign off"],
  ["analysis", "Compare customer segments"],
  ["dashboard", "DAX example"],
]) {
  const content = await (
    await expect(course + "/learn/" + key, 200, { user: full })
  ).text();
  assert.ok(
    content.replaceAll("<!-- -->", "").includes(label),
    key + " lesson did not render its expected text",
  );
  assert.match(content, /<pre/);
  const required = manifest.resources.filter((r) =>
    r.checkpoints.includes(key),
  );
  assert.ok(
    required.every((r) => content.includes(r.label)),
    key + " missing resource label",
  );
}
const protectedResources = manifest.resources.filter(
  (r) => !r.checkpoints.includes("preview"),
);
const publishedDownloads = [];
for (let start = 0; start < protectedResources.length; start += 4) {
  const entries = await Promise.all(
    protectedResources.slice(start, start + 4).map(async (item) => {
      const url = privateLocation(
        await expect(resourceRoute + item.id, 307, { user: full }),
      );
      const response = await readSigned(url);
      const mime = response.headers.get("content-type")?.split(";")[0];
      const expected = {
        csv: "text/csv",
        md: "text/markdown",
        sql: "text/plain",
        json: "application/json",
        xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        dax: "text/plain",
        png: "image/png",
        txt: "text/plain",
      }[item.format];
      assert.equal(mime, expected, item.id + " MIME");
      assert.equal(
        await digest(response),
        seal[item.file],
        item.id + " hosted bytes",
      );
      return item.id;
    }),
  );
  publishedDownloads.push(...entries);
}
assert.equal(
  await getLedger(independent).then(JSON.stringify),
  JSON.stringify(pre),
);
assert.equal(
  await getLedger(full).then(JSON.stringify),
  JSON.stringify(simPre),
);
const realCompletion = learningProgress.filter(
  (p) =>
    p.completed && manifest.checkpoints.some((c) => c.id === p.checkpointId),
);
assert.deepEqual(
  await rpc(full.client, "my_learning_progress"),
  learningProgress,
);
console.log(
  JSON.stringify({
    publicPreview: true,
    ownerProtectedDownloads: publishedDownloads.length,
    anonymousAndNonOwnerDenied: true,
    directStorageDenied: true,
    independentLearnerLaterCheckpointsLocked: true,
    priorCsvPreserved: true,
    progressCompleted: realCompletion.length,
    financeUnchanged: true,
    awaitingSameLinkExpiry: true,
  }),
);
await sleep(Math.max(0, expiryTime - Date.now()));
const stale = await readSigned(expired);
assert.ok(
  [400, 401, 403, 404].includes(stale.status),
  "Signed URL remained usable beyond 65 seconds",
);
await stale.body?.cancel();
const report = {
  publicPreview: true,
  protectedResourceLabels: true,
  separateSolutions: true,
  hostedProtectedDownloads: publishedDownloads.length,
  sameSignedLinkExpired: true,
  expiryObservedHttpStatus: stale.status,
  deniedHtmlAndRsc: true,
  deniedDirectPrivateStorage: true,
  independentLocked: ["analysis", "dashboard"],
  independentLegacyCSV: true,
  independentSettledBudget: pre[0].settled,
  fullOwnerCompleted: realCompletion.map((row) => row.checkpointId),
  financialReadsUnchanged: true,
};
writeFileSync(
  ".env.course-publication.local/hosted-acceptance.json",
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify(report));
