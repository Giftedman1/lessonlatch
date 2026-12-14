import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { parseEnv } from "node:util";
import { createServerClient } from "@supabase/ssr";

const base =
  "http://127.0.0.1:" + (process.env.LESSONLATCH_ACCEPT_PORT ?? "3000");
const readOnly = process.argv.includes("--read-only");
const config = parseEnv(readFileSync("apps/web/.env.local", "utf8"));
const fixture = parseEnv(readFileSync(".env.supabase-test.local", "utf8"));
const courseId = "20000000-0000-4000-8000-000000000001";
const checkpointId = "30000000-0000-4000-8000-000000000002";
const quotePath = "/api/v1/purchase-quotes";
const purchasePath = "/api/v1/purchases";
const accessPath = "/api/v1/me/courses/" + courseId + "/access";
const receiptPath = "/api/v1/receipts/";
const courseOffer = { courseId, offer: { kind: "course_access" } };
const checkpointOffer = {
  courseId,
  offer: { kind: "checkpoint", checkpointId },
};
const bucket = "lessonlatch-content";
const objectKey = "fixture/customer-churn-synthetic.csv";

async function login(slot) {
  const jar = new Map();
  const auth = createServerClient(
    config.NEXT_PUBLIC_SUPABASE_URL,
    config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
        setAll: (values) => {
          for (const { name, value } of values) jar.set(name, value);
        },
      },
    },
  );
  const attempt = await auth.auth.signInWithPassword({
    email: fixture["LESSONLATCH_TEST_" + slot + "_EMAIL"],
    password: fixture["LESSONLATCH_TEST_" + slot + "_PASSWORD"],
  });
  assert.ok(attempt.data.user && !attempt.error, "Password sign-in failed");
  return {
    auth,
    cookie: () =>
      Array.from(jar, ([key, value]) => key + "=" + value).join("; "),
  };
}

function request(
  user,
  path,
  { body, key, origin = base, worker = false } = {},
) {
  return fetch(base + path, {
    redirect: "manual",
    method: body === undefined ? "GET" : "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      Cookie: user?.cookie() ?? "",
      Origin: origin,
      "Content-Type": "application/json",
      ...(key ? { "Idempotency-Key": key } : {}),
      ...(worker ? { Authorization: "Bearer invalid-test-token" } : {}),
    },
    signal: AbortSignal.timeout(30000),
  });
}

async function checked(user, path, status, options) {
  const response = await request(user, path, options);
  if (response.status !== status) {
    const code = await response
      .json()
      .then((value) => value.error?.code)
      .catch(() => null);
    throw new Error(
      path.split("/").slice(0, 4).join("/") +
        " expected " +
        status +
        ", received " +
        response.status +
        (typeof code === "string" && /^[a-z_]{1,60}$/.test(code)
          ? " (" + code + ")"
          : ""),
    );
  }
  return response;
}

async function rpc(user, name, args) {
  const { data, error } = await user.auth.rpc(name, args);
  assert.ok(!error, name + " rejected the request");
  return data;
}

async function budget(user, amount, expected = "saved") {
  const html = await (await checked(user, "/account", 200)).text();
  const panel = html.match(/<section id="budget"[^>]*>[\s\S]*?<\/section>/);
  const serverAction = panel?.[0].match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  assert.ok(serverAction, "The local budget form is unavailable");
  const form = new FormData();
  form.set(serverAction, "");
  form.set("authorized", "yes");
  form.set("limit", String(amount));
  const response = await fetch(base + "/account", {
    method: "POST",
    redirect: "manual",
    headers: { Cookie: user.cookie(), Origin: base },
    body: form,
    signal: AbortSignal.timeout(30000),
  });
  assert.equal(response.status, 303);
  const destination = new URL(response.headers.get("location"), base);
  assert.equal(destination.searchParams.get("budget"), expected);
}

async function quote(user, body, kind, cents, amount, credit) {
  const value = await (await checked(user, quotePath, 201, { body })).json();
  assert.equal(value.mode, "simulation");
  assert.equal(value.kind, kind);
  assert.equal(value.referencePriceCents, String(cents));
  assert.equal(value.referenceCreditCents, String(credit));
  assert.equal(value.principalShannons, String(amount));
  assert.equal(value.feeCapShannons, "1000");
  assert.equal(value.maxDebitShannons, String(amount + 1000));
  return value;
}

async function buy(
  user,
  stranger,
  offer,
  { kind, cents, amount, credit, exerciseBudget = false },
) {
  let value = await quote(user, offer, kind, cents, amount, credit);
  const key = randomUUID();
  const confirm = { body: { quoteId: value.quoteId, accepted: true }, key };
  await checked(user, purchasePath, 400, {
    ...confirm,
    body: { ...confirm.body, accepted: false },
  });
  await checked(user, purchasePath, 403, {
    ...confirm,
    origin: "http://example.invalid",
  });
  if (exerciseBudget) {
    await budget(user, 50000001, "rejected");
    await budget(user, amount + 999);
    await checked(user, purchasePath, 422, confirm);
    const rejected = await rpc(user, "my_budget");
    assert.equal(rejected.held, "0");
    assert.equal(rejected.settled, "0");
  }
  await budget(user, 15000000);
  // Refresh the quote after slow negative-path network calls. Keep the key paired with this quote.
  value = await quote(user, offer, kind, cents, amount, credit);
  confirm.body.quoteId = value.quoteId;
  const [first, retry] = await Promise.all([
    checked(user, purchasePath, 202, confirm).then((response) =>
      response.json(),
    ),
    checked(user, purchasePath, 202, confirm).then((response) =>
      response.json(),
    ),
  ]);
  assert.equal(
    first.purchaseId,
    retry.purchaseId,
    "Duplicate request created another purchase",
  );
  const path = purchasePath + "/" + first.purchaseId;
  await checked(stranger, path, 404);
  for (let attempt = 0; attempt < 25; attempt++) {
    const status = await (await checked(user, path, 200)).json();
    assert.equal(status.mode, "simulation");
    if (status.status === "fulfilled" && status.feeState === "final") {
      assert.equal(status.feeShannons, "0");
      assert.equal(status.receiptId, first.purchaseId);
      const replay = await (
        await checked(user, purchasePath, 202, confirm)
      ).json();
      assert.equal(replay.purchaseId, first.purchaseId);
      return first.purchaseId;
    }
    assert.notEqual(status.status, "closed_unpaid");
    await sleep(1500);
  }
  throw new Error("Simulator did not finalize purchase before timeout");
}

async function library(user) {
  return (await rpc(user, "my_learning_library")).find(
    (item) => item.courseId === courseId,
  );
}

async function verifyReceipt(user, stranger, id, expected) {
  const route = receiptPath + id;
  const response = await checked(user, route, 200);
  assert.match(
    response.headers.get("cache-control") ?? "",
    /private.*no-store/,
  );
  const data = await response.json();
  assert.equal(data.kind, expected.kind);
  assert.equal(data.mode, "simulation");
  assert.equal(data.referencePriceCents, expected.cents);
  assert.equal(data.principalShannons, expected.amount);
  assert.equal(data.feeShannons, "0");
  assert.equal(data.commissionReferenceCents, expected.commission);
  assert.equal(data.commissionShannons, expected.commissionShannons);
  assert.match(data.paymentHash, /^0x[\da-f]{64}$/);
  await checked(stranger, route, 404);
  await checked(null, route, 401);
  await checked(stranger, purchasePath + "/" + id, 404);
  assert.ok(
    (
      await (await checked(user, "/account/receipts/" + id, 200)).text()
    ).includes("Simulated receipt"),
  );
  return data.kind;
}

let stage = "target and sign-in";
try {
  assert.equal(
    config.NEXT_PUBLIC_SUPABASE_URL,
    "https://jrnwogugiyeofmuzmwtx.supabase.co",
  );
  assert.equal(config.LESSONLATCH_SIMULATION_ENABLED, "1");
  const [owner, other, educator] = await Promise.all([
    login("OWNER"),
    login("OTHER"),
    login("EDUCATOR"),
  ]);
  stage = "authenticated pages and worker boundary";
  const educatorPage = await checked(educator, "/account", 200);
  assert.ok(
    (await educatorPage.text()).includes("Educator earnings"),
    "Educator section missing",
  );
  assert.ok((await other.auth.rpc("my_educator_earnings")).error);
  await checked(null, "/account", 307);
  await checked(null, quotePath, 401, { body: courseOffer });
  await checked(null, "/internal/v1/payment-jobs/heartbeat", 401, {
    worker: true,
    body: { instanceId: randomUUID() },
  });
  assert.ok(
    (await educator.auth.storage.from(bucket).createSignedUrl(objectKey, 3))
      .error,
  );
  console.log(
    "Authenticated SSR, educator isolation, worker authentication and pre-entitlement storage denial passed.",
  );

  stage = "checkpoint purchase and Learn-to-Own credit";
  const initialOwner = await library(owner);
  if (!initialOwner) {
    assert.ok(!readOnly, "Read-only run expected a persistent checkpoint");
    await checked(owner, accessPath, 404);
    await buy(owner, other, checkpointOffer, {
      kind: "checkpoint",
      cents: 300,
      amount: 3000000,
      credit: 0,
      exerciseBudget: true,
    });
  }
  const checkpoint = await (await checked(owner, accessPath, 200)).json();
  if (!checkpoint.fullCoverage) {
    assert.deepEqual(checkpoint.ownedCheckpointIds, [checkpointId]);
    assert.equal(checkpoint.referenceCreditCents, "300");
    assert.equal(checkpoint.settlementCreditShannons, "3000000");
    assert.equal(checkpoint.receipts.length, 1);
    assert.ok(!readOnly, "Read-only run expected a persistent upgrade");
    console.log(
      "Checkpoint settlement reserved the fee cap, blocked excess spending, posted 3,000,000 shannons and credited 300 reference cents.",
    );
    stage = "remaining course upgrade";
    await buy(owner, other, courseOffer, {
      kind: "upgrade",
      cents: 900,
      amount: 9000000,
      credit: 300,
    });
    console.log(
      "Learn-to-Own upgrade charged only 9,000,000 simulated shannons and fulfilled the remaining coverage.",
    );
  }

  stage = "unowned course purchase";
  if (!(await library(other))) {
    assert.ok(
      !readOnly,
      "Read-only run expected a persistent full-course purchase",
    );
    await buy(other, owner, courseOffer, {
      kind: "full_course",
      cents: 1200,
      amount: 12000000,
      credit: 0,
      exerciseBudget: true,
    });
    console.log(
      "Second learner independently settled a 12,000,000-shannon full-course purchase.",
    );
  }

  stage = "fresh login, persistence and receipt isolation";
  const [freshOwner, freshOther] = await Promise.all([
    login("OWNER"),
    login("OTHER"),
  ]);
  const fullOwner = await (await checked(freshOwner, accessPath, 200)).json();
  const fullOther = await (await checked(freshOther, accessPath, 200)).json();
  for (const [learner, access] of [
    [freshOwner, fullOwner],
    [freshOther, fullOther],
  ]) {
    assert.equal(access.fullCoverage, true);
    assert.equal(access.ownedCheckpointIds.length, 3);
    assert.equal(access.referenceCreditCents, "1200");
    assert.equal(access.settlementCreditShannons, "12000000");
    const view = await rpc(learner, "my_budget");
    assert.equal(view.limit, "15000000");
    assert.equal(view.held, "0");
    assert.equal(view.settled, "12000000");
    if (!readOnly) {
      await budget(learner, 11999999, "rejected");
      await checked(learner, quotePath, 409, { body: courseOffer });
    }
    const account = await (await checked(learner, "/account", 200)).text();
    assert.ok(
      account.includes("Full course access") &&
        account.includes("View receipt") &&
        !account.includes("Educator earnings"),
    );
    assert.ok(
      !(await rpc(learner, "my_learning_progress")).some(
        (item) => item.checkpointId === checkpointId && item.completed,
      ),
    );
  }
  assert.equal(fullOwner.receipts.length, 2);
  assert.equal(fullOther.receipts.length, 1);
  await verifyReceipt(freshOwner, freshOther, fullOwner.receipts[0], {
    kind: "checkpoint",
    cents: "300",
    amount: "3000000",
    commission: "36",
    commissionShannons: "360000",
  });
  await verifyReceipt(freshOwner, freshOther, fullOwner.receipts[1], {
    kind: "upgrade",
    cents: "900",
    amount: "9000000",
    commission: "108",
    commissionShannons: "1080000",
  });
  await verifyReceipt(freshOther, freshOwner, fullOther.receipts[0], {
    kind: "full_course",
    cents: "1200",
    amount: "12000000",
    commission: "144",
    commissionShannons: "1440000",
  });
  console.log(
    "Both learner histories, three private receipts, separate progress, finalized fees and budgets verified in fresh sessions.",
  );

  stage = "protected asset replay and expiry";
  const [assetId] = fullOwner.checkpoints.find(
    (item) => item.id === checkpointId,
  ).assetIds;
  assert.ok(assetId);
  const path = "/api/v1/content/" + assetId + "/access";
  await checked(educator, path, 404, { body: {} });
  await checked(null, path, 401, { body: {} });
  const signed = await (
    await checked(freshOwner, path, 200, { body: {} })
  ).json();
  assert.equal(signed.expiresInSeconds, 60);
  const downloaded = await fetch(signed.url, { cache: "no-store" });
  assert.ok(downloaded.ok);
  assert.equal(
    await downloaded.text(),
    readFileSync("content/customer-churn/synthetic-sample.csv", "utf8"),
  );
  const shortSigned = await freshOwner.auth.storage
    .from(bucket)
    .createSignedUrl(objectKey, 3);
  assert.ok(shortSigned.data?.signedUrl && !shortSigned.error);
  await sleep(4500);
  const expired = await fetch(shortSigned.data.signedUrl, {
    cache: "no-store",
  });
  assert.ok([400, 401, 403, 404].includes(expired.status));
  await expired.body?.cancel();
  assert.equal((await rpc(freshOwner, "my_budget")).settled, "12000000");
  console.log(
    "Protected replay returned the expected fixture, denied unauthorised requests and left the spend ledger unchanged. Short-lived Storage bearer expired.",
  );

  stage = "educator dashboard and independent ledger totals";
  const totals = await rpc(educator, "my_educator_earnings");
  const knownLearners = [freshOwner, freshOther];
  if (
    fixture.LESSONLATCH_TEST_BROWSER_EMAIL &&
    fixture.LESSONLATCH_TEST_BROWSER_PASSWORD
  )
    knownLearners.push(await login("BROWSER"));
  const receipts = [];
  for (const learner of knownLearners) {
    const access = await library(learner);
    for (const receipt of access?.receipts ?? [])
      receipts.push(await rpc(learner, "my_purchase_receipt", { receipt }));
  }
  const sum = (key) =>
    receipts.reduce((total, receipt) => total + BigInt(receipt[key]), 0n);
  const grossCents = sum("referencePriceCents");
  const commissionCents = sum("commissionReferenceCents");
  const grossShannons = sum("principalShannons");
  const commissionShannons = sum("commissionShannons");
  assert.equal(totals.settlements, receipts.length);
  assert.equal(totals.grossCents, String(grossCents));
  assert.equal(totals.grossShannons, String(grossShannons));
  assert.equal(totals.illustrativeCommissionCents, String(commissionCents));
  assert.equal(
    totals.illustrativeCommissionShannons,
    String(commissionShannons),
  );
  assert.equal(
    totals.hypotheticalNetCents,
    String(grossCents - commissionCents),
  );
  assert.equal(
    totals.hypotheticalNetShannons,
    String(grossShannons - commissionShannons),
  );
  const dashboard = await (await checked(educator, "/account", 200)).text();
  const money = (amount) =>
    "$" + amount / 100n + "." + (amount % 100n).toString().padStart(2, "0");
  for (const label of [
    money(grossCents),
    money(commissionCents),
    money(grossCents - commissionCents),
    "Simulated settlements",
  ])
    assert.ok(dashboard.includes(label), "Dashboard amount or label missing");
  console.log(
    "Educator earnings agree with the known test cohort's " +
      receipts.length +
      " private receipts.",
  );
} catch (error) {
  // Avoid dumping responses, credentials, URLs, cookies or assertion payloads.
  const detail =
    typeof error?.message === "string" &&
    /^\/api\/v1\/[a-z-]+ expected \d+, received \d+(?: \([a-z_]+\))?$/.test(
      error.message,
    )
      ? " " + error.message
      : "";
  console.error("Phase 2 verification stopped during " + stage + "." + detail);
  process.exitCode = 1;
}
