import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { parseEnv } from "node:util";
import { createServerClient } from "@supabase/ssr";
import { checkoutSandbox } from "../packages/database/src/checkout-sandbox.ts";

const ref = process.argv[2];
const verifyRetained = process.argv.includes("--verify-retained");
assert.match(ref ?? "", /^[a-z0-9]{20}$/);
const setup = parseEnv(readFileSync(".env.phase6c-sandbox.local", "utf8"));
const people = parseEnv(
  readFileSync(".env.phase6c-sandbox-accounts.local", "utf8"),
);
assert.equal(people.LESSONLATCH_SANDBOX_PROJECT_REF, ref);
const database = new URL(setup.LESSONLATCH_SANDBOX_ADMIN_DATABASE_URL);
assert.equal(database.username, "postgres." + ref);
database.username = "lessonlatch_demo." + ref;
database.password = people.LESSONLATCH_SANDBOX_ROLE_PASSWORD;
const project = "https://" + ref + ".supabase.co";
const env = {
  ...process.env,
  LESSONLATCH_SANDBOX_PROJECT_REF: ref,
  NEXT_PUBLIC_SUPABASE_URL: project,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
    setup.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  LESSONLATCH_DATABASE_URL: database.href,
  LESSONLATCH_HOSTED_READ_ONLY: "1",
  LESSONLATCH_HOSTED_COURSE_RELEASE: "1",
  LESSONLATCH_FIBER_RELEASE_SEAL:
    "9c2fcb333abfb1e52a6033b9e33196b6fa997bcfc39d21cc644bc3ec1c88521b",
  LESSONLATCH_SIMULATION_ENABLED: verifyRetained ? "0" : "1",
  LESSONLATCH_PUDGE_ADMISSION: "0",
  LESSONLATCH_PUDGE_EXECUTE: "0",
  LESSONLATCH_PUDGE_WORKER_TOKEN: "",
  LESSONLATCH_INDEPENDENT_PUDGE_WORKER_TOKEN: "",
  LESSONLATCH_LOCAL_DB_TEST: "0",
  LESSONLATCH_WORKER_ID: "83000000-0000-4000-8000-000000000061",
  LESSONLATCH_WORKER_TOKEN: people.LESSONLATCH_WORKER_TOKEN,
};
assert.equal(checkoutSandbox(env).mode, "sandbox");

const network = createServer();
await new Promise((done, fail) =>
  network.once("error", fail).listen(0, "127.0.0.1", done),
);
const port = network.address().port;
await new Promise((done, fail) =>
  network.close((error) => (error ? fail(error) : done())),
);
const base = "http://127.0.0.1:" + port;
const children = [];
function launch(args, cwd, childEnv) {
  const child = spawn(process.execPath, args, {
    cwd,
    env: childEnv,
    windowsHide: true,
    stdio: "ignore",
  });
  children.push(child);
  return child;
}

async function login(label) {
  const cookies = new Map();
  const client = createServerClient(
    project,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => Array.from(cookies, ([name, value]) => ({ name, value })),
        setAll: (values) => {
          for (const { name, value } of values) cookies.set(name, value);
        },
      },
    },
  );
  const session = await client.auth.signInWithPassword({
    email: people[label + "_EMAIL"],
    password: people[label + "_PASSWORD"],
  });
  assert.ok(session.data.user && !session.error, "Sandbox sign-in failed");
  return {
    client,
    cookie: () =>
      Array.from(cookies, ([key, value]) => key + "=" + value).join("; "),
  };
}

async function http(user, path, status, { body, key } = {}) {
  if (verifyRetained && body !== undefined)
    throw Error("Retained verification allows only GET requests to the app");
  const r = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    redirect: "manual",
    headers: {
      Origin: base,
      Cookie: user?.cookie() ?? "",
      ...(key ? { "Idempotency-Key": key } : {}),
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body:
      body instanceof FormData
        ? body
        : body === undefined
          ? undefined
          : JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  if (r.status !== status) {
    const detail = await r
      .json()
      .then((v) => v.error?.code)
      .catch(() => null);
    throw Error(
      path.split("/").slice(0, 4).join("/") +
        " expected HTTP " +
        status +
        ", received " +
        r.status +
        (/^[a-z_]+$/.test(detail ?? "") ? " (" + detail + ")" : ""),
    );
  }
  return r;
}

async function budget(user, limit, expected) {
  const html = await (await http(user, "/account", 200)).text();
  const section = html.match(
    /<section id="budget"[^>]*>[\s\S]*?<\/section>/,
  )?.[0];
  const action = section?.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  assert.ok(action, "No sandbox budget action found");
  assert.ok(
    !html.includes("Mark free preview complete"),
    "Progress controls must stay closed",
  );
  const form = new FormData();
  form.set(action, "");
  form.set("authorized", "yes");
  const [whole, fraction] = [
    Math.trunc(limit / 100_000_000),
    limit % 100_000_000,
  ];
  form.set("limitCkb", whole + "." + String(fraction).padStart(8, "0"));
  const response = await http(user, "/account", 303, { body: form });
  assert.equal(
    new URL(response.headers.get("location"), base).searchParams.get("budget"),
    expected,
  );
  return form;
}

async function rpc(user, name, args) {
  const result = await user.client.rpc(name, args);
  assert.ok(!result.error, name + " denied unexpectedly");
  return result.data;
}

const courses = [
  {
    id: "20000000-0000-4000-8000-000000000001",
    checkpoint: "30000000-0000-4000-8000-000000000002",
    price: 1200,
    first: 300,
    parts: 3,
    slug: "customer-churn-analysis",
    resource: "raw",
    file: "content/customer-churn/v1.0.0/data/raw.csv",
  },
  {
    id: "3d95fdd4-1357-483e-b307-4b737bbb662d",
    checkpoint: "70388228-18b1-44df-960b-a75e34478e38",
    price: 1400,
    first: 200,
    parts: 4,
    slug: "fiber-micropayments",
    resource: "glossary",
    file: "content/fiber-micropayments/v1.0.0/resources/glossary.md",
  },
];
const quotePath = "/api/v1/purchase-quotes";
const orderPath = "/api/v1/purchases";

async function quote(user, course, kind, cents, credit) {
  const offer =
    kind === "checkpoint"
      ? { kind, checkpointId: course.checkpoint }
      : { kind: "course_access" };
  const value = await (
    await http(user, quotePath, 201, { body: { courseId: course.id, offer } })
  ).json();
  assert.deepEqual(
    [
      value.mode,
      value.kind,
      value.referencePriceCents,
      value.referenceCreditCents,
      value.principalShannons,
      value.feeCapShannons,
    ],
    [
      "simulation",
      kind,
      String(cents),
      String(credit),
      String(cents * 10000),
      "1000",
    ],
  );
  return value;
}

async function purchase(user, outsider, course, kind, cents, credit) {
  const value = await quote(user, course, kind, cents, credit);
  const request = {
    body: { quoteId: value.quoteId, accepted: true },
    key: randomUUID(),
  };
  const [a, b] = await Promise.all(
    [0, 1].map(async () => (await http(user, orderPath, 202, request)).json()),
  );
  assert.ok(
    a.purchaseId && a.purchaseId === b.purchaseId,
    "Duplicate confirmation created more than one order",
  );
  for (let poll = 0; poll < 45; poll++) {
    const status = await (
      await http(user, orderPath + "/" + a.purchaseId, 200)
    ).json();
    if (status.status === "fulfilled" && status.feeState === "final") {
      assert.equal(status.mode, "simulation");
      assert.equal(status.feeShannons, "0");
      const path = "/api/v1/receipts/" + status.receiptId;
      const receipt = await (await http(user, path, 200)).json();
      assert.deepEqual(
        [receipt.mode, receipt.kind, receipt.referencePriceCents],
        ["simulation", kind, String(cents)],
      );
      await http(outsider, path, 404);
      return;
    }
    await pause(1000);
  }
  throw Error("The simulator did not settle the isolated order");
}

const access = (course) => "/api/v1/me/courses/" + course.id + "/access";
const resource = (course) =>
  "/api/v1/courses/" + course.slug + "/resources/" + course.resource;
const work = resolve(".env.phase6c-worker.local");
mkdirSync(work, { recursive: true });
let stage = "startup";
try {
  const web = launch(
    [
      resolve("node_modules/next/dist/bin/next"),
      "dev",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    resolve("apps/web"),
    env,
  );
  let ready = false;
  for (let attempt = 0; attempt < 60 && web.exitCode === null; attempt++) {
    try {
      await http(null, "/sign-in", 200);
      ready = true;
      break;
    } catch {
      await pause(1000);
    }
  }
  assert.ok(ready, "Local sandbox web server did not start");
  stage = "authorization";
  const a = await login("LEARNER_A");
  const b = await login("LEARNER_B");
  const outsider = await login("INELIGIBLE");
  const educator = await login("EDUCATOR");
  if (verifyRetained) {
    stage = "read-only receipt and resource verification";
    for (const [user, kinds, stranger] of [
      [a, ["checkpoint", "upgrade"], b],
      [b, ["full_course"], a],
    ]) {
      const history = await rpc(user, "my_purchase_activity");
      for (const course of courses) {
        const orders = history.filter((item) => item.slug === course.slug);
        assert.equal(orders.length, kinds.length);
        const seen = [];
        for (const order of orders) {
          assert.deepEqual(
            [order.mode, order.status, order.feeShannons],
            ["simulation", "fulfilled", "0"],
          );
          const path = "/api/v1/receipts/" + order.receiptId;
          const receipt = await (await http(user, path, 200)).json();
          assert.deepEqual(
            [receipt.mode, receipt.feeState, receipt.feeShannons],
            ["simulation", "final", "0"],
          );
          await http(stranger, path, 404);
          seen.push(receipt.kind);
        }
        assert.deepEqual(seen.sort(), [...kinds].sort());
        const owned = await (await http(user, access(course), 200)).json();
        assert.deepEqual(
          [
            owned.fullCoverage,
            owned.ownedCheckpointIds.length,
            owned.referenceCreditCents,
          ],
          [true, course.parts, String(course.price)],
        );
        const download = await http(user, resource(course), 307);
        const location = new URL(download.headers.get("location"));
        assert.equal(location.origin, project);
        const file = await fetch(location);
        assert.ok(file.ok);
        const hash = (bytes) =>
          createHash("sha256").update(bytes).digest("hex");
        assert.equal(
          hash(Buffer.from(await file.arrayBuffer())),
          hash(readFileSync(course.file)),
        );
        await http(outsider, resource(course), 404);
      }
    }
  } else {
    for (const user of [a, b])
      assert.deepEqual(
        await rpc(user, "my_purchase_activity"),
        [],
        "Acceptance requires fresh demo learners",
      );
    const body = { courseId: courses[0].id, offer: { kind: "course_access" } };
    await http(null, quotePath, 401, { body });
    await http(outsider, quotePath, 403, { body });
    await http(outsider, resource(courses[1]), 404);
    const consent = await budget(a, 3_000_999, "saved");
    const blocked = await http(outsider, "/account", 303, { body: consent });
    assert.equal(
      new URL(blocked.headers.get("location"), base).searchParams.get("budget"),
      "closed",
    );
    assert.ok(
      (await outsider.client.rpc("authorize_budget", { requested: 30_000_000 }))
        .error,
    );
    stage = "worker startup";
    const worker = launch(
      ["--import", "tsx", resolve("apps/worker/src/connected.ts")],
      work,
      {
        ...env,
        LESSONLATCH_WORKER_API_URL: base,
        LESSONLATCH_WORKER_LOCAL_SIMULATION: "1",
      },
    );
    const paid = await quote(a, courses[0], "checkpoint", 300, 0);
    let capped = false;
    for (let i = 0; i < 20 && worker.exitCode === null; i++) {
      try {
        await http(a, orderPath, 422, {
          body: { quoteId: paid.quoteId, accepted: true },
          key: randomUUID(),
        });
        capped = true;
        break;
      } catch (error) {
        if (!String(error).includes("worker_unavailable")) throw error;
        await pause(1000);
      }
    }
    assert.ok(capped, "Simulator heartbeat not available");
    assert.equal((await rpc(a, "my_budget")).held, "0");
    await budget(a, 30_000_000, "saved");
    await budget(b, 30_000_000, "saved");
    for (const [index, course] of courses.entries()) {
      stage = course.slug;
      await purchase(a, outsider, course, "checkpoint", course.first, 0);
      if (index === 0) {
        await http(a, access(courses[1]), 404);
        await http(a, resource(courses[1]), 404);
      }
      const download = await http(a, resource(course), 307);
      const signed = new URL(download.headers.get("location"));
      assert.equal(signed.origin, project);
      const file = await fetch(signed);
      assert.ok(file.ok);
      const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
      assert.equal(
        hash(Buffer.from(await file.arrayBuffer())),
        hash(readFileSync(course.file)),
      );
      await purchase(
        a,
        outsider,
        course,
        "upgrade",
        course.price - course.first,
        course.first,
      );
      await purchase(b, a, course, "full_course", course.price, 0);
      for (const user of [a, b]) {
        const owned = await (await http(user, access(course), 200)).json();
        assert.equal(owned.fullCoverage, true);
        assert.equal(owned.ownedCheckpointIds.length, course.parts);
        assert.equal(owned.referenceCreditCents, String(course.price));
      }
    }
  }
  stage = "retained ownership and educator reporting";
  const retained = await login("LEARNER_A");
  assert.equal((await rpc(retained, "my_purchase_activity")).length, 4);
  assert.equal((await rpc(retained, "my_budget")).settled, "26000000");
  assert.equal((await rpc(retained, "my_budget")).held, "0");
  const report = await rpc(educator, "my_educator_earnings");
  assert.deepEqual(
    [
      report.uniqueLearners,
      report.settlements,
      report.checkpointPurchases,
      report.upgrades,
      report.fullCoursePurchases,
      report.grossCents,
    ],
    [2, 6, 2, 2, 2, "5200"],
  );
  assert.ok((await outsider.client.rpc("my_educator_earnings")).error);
  console.log(
    JSON.stringify({
      verified: true,
      courses: 2,
      simulatedPurchases: 6,
      syntheticPrincipal: 52_000_000,
      noActualSpend: true,
    }),
  );
} catch (error) {
  console.error(
    "Sandbox acceptance stopped during " + stage + ":",
    error.message.split("\n")[0],
    error.stack?.match(/accept-phase6c-sandbox\.mjs:\d+:\d+/)?.[0],
  );
  process.exitCode = 1;
} finally {
  for (const child of children.reverse()) {
    if (child.exitCode === null) child.kill();
  }
}
