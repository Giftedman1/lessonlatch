import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { livePudgeAdmission } from "@lessonlatch/validation";
import { independentPudgeRoute } from "../apps/worker/src/pudge";
import {
  acceptanceDeadline,
  acceptanceLease,
  disarmAfterConnectionLoss,
  matchesUpgradeOrder,
  refreshHostedAdmission,
  watchAcceptanceChild,
} from "../scripts/operate-independent-browser-window.mjs";
import {
  fullCoursePurchase,
  matchesFullCourseOrder,
} from "../scripts/phase4f-full-course.mjs";
import { upgradePurchase } from "../scripts/migrate-pudge-upgrade.mjs";

test("slot 2 launcher accepts only the approved learner and pinned upgrade", () => {
  const order = {
    slot: 2,
    learner_id: upgradePurchase.learner,
    course_id: upgradePurchase.course,
    price_version_id: upgradePurchase.price,
    target_checkpoint: null,
    coverage: [...upgradePurchase.coverage],
    principal: "9000000",
    fee_cap: "1000",
    reference_cents: "900",
  };
  assert.equal(matchesUpgradeOrder(order), true);
  const wrong = {
    slot: 1,
    learner_id: upgradePurchase.legacy,
    course_id: upgradePurchase.prior,
    price_version_id: upgradePurchase.prior,
    target_checkpoint: upgradePurchase.coverage[0],
    coverage: [
      "30000000-0000-4000-8000-000000000002",
      upgradePurchase.coverage[1],
    ],
    principal: "12000000",
    fee_cap: "1001",
    reference_cents: "1200",
  };
  for (const [key, value] of Object.entries(wrong))
    assert.equal(matchesUpgradeOrder({ ...order, [key]: value }), false, key);
  assert.equal(
    matchesUpgradeOrder({ ...order, coverage: [upgradePurchase.coverage[0]] }),
    false,
  );
  assert.equal(matchesUpgradeOrder({ ...order, principal: "3000000" }), false);
});

test("resumed acceptance keeps its original deadline and rejects an expiry or extension", () => {
  const now = Date.parse("2026-12-13T10:15:00.000Z");
  const original = "2026-12-13T10:34:32.106Z";
  assert.equal(acceptanceDeadline(original, now).toISOString(), original);
  assert.equal(+acceptanceDeadline(undefined, now) - now, 25 * 60 * 1000);
  assert.throws(() => acceptanceDeadline(original, Date.parse(original)));
  assert.throws(() => acceptanceDeadline("2026-12-13T10:41:00.000Z", now));
});

test("admission fails closed on a stalled supervisor, revocation or original deadline", () => {
  let now = Date.parse("2026-12-13T10:20:00.000Z");
  let gate;
  const publish = (value) => {
    gate = value;
  };
  const deadline = new Date(now + 6_000);
  const first = acceptanceLease(publish, deadline, () => now);
  first.refresh();
  assert.equal(livePudgeAdmission(gate, now), true);
  assert.equal(livePudgeAdmission("open", now), false);
  now += 5_000;
  assert.equal(livePudgeAdmission(gate, now), false);
  assert.throws(() => first.refresh());
  const second = acceptanceLease(publish, deadline, () => now);
  second.refresh();
  assert.equal(livePudgeAdmission(gate, +deadline), false);
  second.close();
  assert.equal(gate, "closed");
  assert.throws(() => second.refresh());
});

test("database loss disarms through a fresh connection without rearming", async () => {
  const broken = {},
    recovered = {};
  let tries = 0;
  const ops = [];
  const client = await disarmAfterConnectionLoss(
    broken,
    async () => {
      tries++;
      if (tries === 1) throw new Error("connection reset");
      return recovered;
    },
    async (db) => {
      assert.equal(db, recovered);
      ops.push("disarm");
    },
    true,
  );
  assert.equal(tries, 2);
  assert.equal(client, recovered);
  assert.deepEqual(ops, ["disarm"]);
});
test("full-course worker uses the same pinned route with only the exact full-course principal", () => {
  const upgrade = independentPudgeRoute("test-fixture", "upgrade");
  const full = independentPudgeRoute("test-fixture", "full-course");
  assert.equal(upgrade.channel, full.channel);
  assert.equal(upgrade.genesis, full.genesis);
  assert.equal(upgrade.payerIdentity, full.payerIdentity);
  assert.equal(upgrade.merchantIdentity, full.merchantIdentity);
  assert.deepEqual(full.amounts, [12_000_000n]);
});

test("slot 3 order matcher binds the independent learner, price, coverage and exact spend", () => {
  const learner = "a1000000-0000-4000-8000-000000000007";
  const order = {
    slot: 3,
    learner_id: learner,
    course_id: fullCoursePurchase.course,
    price_version_id: fullCoursePurchase.price,
    target_checkpoint: null,
    reference_cents: "1200",
    coverage: fullCoursePurchase.coverage,
    principal: "12000000",
    fee_cap: "1000",
  };
  assert.ok(matchesFullCourseOrder(order, learner));
  for (const incorrect of [
    { slot: 2 },
    { learner_id: upgradePurchase.learner },
    { price_version_id: upgradePurchase.prior },
    { course_id: upgradePurchase.prior },
    { target_checkpoint: order.coverage[0] },
    { coverage: upgradePurchase.coverage },
    { principal: "9000000" },
    { reference_cents: "900" },
    { fee_cap: "1001" },
  ])
    assert.equal(
      matchesFullCourseOrder({ ...order, ...incorrect }, learner),
      false,
    );
});

test("loss of verified hosted state and a changed deadline revoke admission", () => {
  const now = Date.parse("2026-12-13T10:20:00.000Z");
  const deadline = new Date(now + 20_000);
  for (const bad of [
    null,
    { checkout_enabled: false, armed_until: deadline },
    { checkout_enabled: true, armed_until: new Date(+deadline + 1000) },
    { checkout_enabled: true, armed_until: new Date(now - 1) },
  ]) {
    let gate;
    const admission = acceptanceLease(
      (value) => {
        gate = value;
      },
      deadline,
      () => now,
    );
    refreshHostedAdmission(
      admission,
      { checkout_enabled: true, armed_until: deadline },
      deadline,
    );
    assert.ok(livePudgeAdmission(gate, now));
    assert.throws(
      () => refreshHostedAdmission(admission, bad, deadline),
      /uncertain/,
    );
    assert.equal(gate, "closed");
    assert.throws(() => admission.refresh(), /revoked/);
  }
});

test("a forcibly interrupted supervisor cannot keep its published lease alive", async () => {
  const moduleUrl = new URL(
    "../scripts/operate-independent-browser-window.mjs",
    import.meta.url,
  ).href;
  const child = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      "--input-type=module",
      "--eval",
      "import {acceptanceLease} from " +
        JSON.stringify(moduleUrl) +
        "; acceptanceLease(value=>console.log(value),new Date(Date.now()+25000)).refresh(); setInterval(()=>{},1000);",
    ],
    { stdio: ["ignore", "pipe", "ignore"], windowsHide: true },
  );
  const exited = once(child, "exit");
  const [first] = await once(child.stdout, "data");
  const gate = first.toString().trim();
  const expiry = Number(gate.split(":")[1]);
  assert.ok(livePudgeAdmission(gate, expiry - 1));
  child.kill();
  await exited;
  assert.equal(livePudgeAdmission(gate, expiry), false);
});

test("an interrupted execution worker immediately revokes the local admission lease", async () => {
  const now = Date.parse("2026-12-13T10:20:00.000Z");
  let gate;
  const lease = acceptanceLease(
    (value) => {
      gate = value;
    },
    new Date(now + 15_000),
    () => now,
  );
  lease.refresh();
  const worker = spawn(
    process.execPath,
    ["--eval", "setInterval(()=>{},1000)"],
    { stdio: "ignore", windowsHide: true },
  );
  watchAcceptanceChild(worker, () => lease.close());
  const exited = once(worker, "exit");
  worker.kill();
  await exited;
  assert.equal(gate, "closed");
  assert.equal(livePudgeAdmission(gate, now), false);
  assert.throws(() => lease.refresh(), /revoked/);
});
