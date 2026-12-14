import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createServerClient } from "@supabase/ssr";

const port = process.env.LESSONLATCH_COURSE_REVIEW_PORT ?? "3217";
const base = "http://127.0.0.1:" + port;
const web = parseEnv(readFileSync("apps/web/.env.local", "utf8"));
const accounts = parseEnv(readFileSync(".env.supabase-test.local", "utf8"));
assert.equal(
  web.NEXT_PUBLIC_SUPABASE_URL,
  "https://jrnwogugiyeofmuzmwtx.supabase.co",
);
const course = "/courses/customer-churn-analysis";
const checkpoint = course + "/learn/";
const asset = "/api/v1/course-resources/";
const oldAsset = "/api/v1/content/2912c174-694c-4362-9505-795b74f1ac47/access";
async function signIn(testAccount) {
  const cookies = new Map();
  const client = createServerClient(
    web.NEXT_PUBLIC_SUPABASE_URL,
    web.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => Array.from(cookies, ([name, value]) => ({ name, value })),
        setAll: (all) =>
          all.forEach(({ name, value }) => cookies.set(name, value)),
      },
    },
  );
  const { data, error } = await client.auth.signInWithPassword({
    email: accounts["LESSONLATCH_TEST_" + testAccount + "_EMAIL"],
    password: accounts["LESSONLATCH_TEST_" + testAccount + "_PASSWORD"],
  });
  assert.ok(data.user && !error, "Fixture login");
  const library = await client.rpc("my_learning_library");
  assert.ok(!library.error);
  return {
    library: library.data,
    cookie: Array.from(cookies, ([name, value]) => name + "=" + value).join(
      "; ",
    ),
  };
}
async function request(path, { user, method = "GET", rsc = false } = {}) {
  return fetch(base + path + (rsc ? "?_rsc" : ""), {
    method,
    headers: {
      Cookie: user?.cookie ?? "",
      Origin: base,
      ...(rsc ? { RSC: "1" } : {}),
    },
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
}
async function expect(path, status, options) {
  const response = await request(path, options);
  assert.equal(response.status, status, path);
  return response;
}
const [owner, educator, simulationOwner] = await Promise.all([
  signIn("PUDGE_INDEPENDENT"),
  signIn("EDUCATOR"),
  signIn("OWNER"),
]);
let html = await (await expect("/preview", 200)).text();
assert.match(html, /The April retention decision/);
assert.doesNotMatch(
  html,
  /Resolve records and standardize fields|edo-solutions|eda-solutions/,
);
assert.equal(
  (await (await expect(asset + "preview-data", 200)).text()).trim().split("\n")
    .length,
  6,
);
for (const user of [undefined, educator]) {
  for (const rsc of [false, true]) {
    const denied = await request(checkpoint + "preparation", { user, rsc });
    if (!user && [307, 308].includes(denied.status)) {
      const redirect = new URL(denied.headers.get("location"), base);
      assert.equal(redirect.pathname, "/sign-in");
    } else assert.equal(denied.status, 200);
    if (denied.status === 200)
      assert.match(
        denied.headers.get("cache-control") ?? "",
        /private|no-store/,
      );
    assert.doesNotMatch(
      await denied.text(),
      /Resolve records and standardize fields|Record a staging profile/,
    );
  }
  await expect(asset + "raw", user ? 404 : 401, { user });
  await expect(asset + "prep-solution", user ? 404 : 401, { user });
}
html = await (
  await expect(checkpoint + "preparation", 200, { user: owner })
).text();
assert.match(html, /Resolve records and standardize fields/);
assert.match(html, /Mark checkpoint complete/);
assert.doesNotMatch(
  await (await expect(checkpoint + "analysis", 200, { user: owner })).text(),
  /Compare customer segments/,
);
await expect(asset + "eda-solutions", 404, { user: owner });
const response = await expect(asset + "raw", 200, { user: owner });
assert.match(response.headers.get("cache-control") ?? "", /no-store/);
assert.equal(
  await response.text(),
  readFileSync("content/customer-churn/v1.0.0/data/raw.csv", "utf8"),
);
await expect(asset + "power-query", 200, { user: owner });
const prior = await (
  await expect(oldAsset, 200, { user: owner, method: "POST" })
).json();
assert.equal(prior.expiresInSeconds, 60);
assert.equal(new URL(prior.url).origin, web.NEXT_PUBLIC_SUPABASE_URL);
const old = await fetch(prior.url, { signal: AbortSignal.timeout(12000) });
assert.equal(
  await old.text(),
  readFileSync("content/customer-churn/synthetic-sample.csv", "utf8"),
);
assert.ok(
  simulationOwner.library.find(
    (c) => c.courseId === "20000000-0000-4000-8000-000000000001",
  )?.fullCoverage,
  "Existing full owner fixture",
);
for (const [key, marker] of [
  ["analysis", "Compare customer segments"],
  ["dashboard", "Build an interactive retention report"],
]) {
  assert.match(
    await (
      await expect(checkpoint + key, 200, { user: simulationOwner })
    ).text(),
    new RegExp(marker),
  );
}
for (const resource of ["workbook", "dashboard-image", "recommendations"])
  await expect(asset + resource, 200, { user: simulationOwner });
console.log(
  "Passed public preview, anonymous/non-owner HTML and RSC privacy, checkpoint-scoped resources, historical protected CSV, and existing full-course owner access.",
);
