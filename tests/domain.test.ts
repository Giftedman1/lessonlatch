import assert from "node:assert/strict";
import test from "node:test";
import {
  budgetAvailable,
  checkChannelLiquidity,
  demoPolicy,
  illustrativeCommission,
  isVerifiedMerchantSettlement,
  priceCoverage,
  reserveSpend,
  sumCredits,
  transition,
} from "@lessonlatch/domain";

const prices = {
  id: "version-one",
  full: { cents: 1200n, shannons: 12_000_000n },
  checkpoints: {
    preparation: { cents: 300n, shannons: 3_000_000n },
    exploration: { cents: 400n, shannons: 4_000_000n },
    dashboard: { cents: 500n, shannons: 5_000_000n },
  },
};

test("independent checkpoint and full course retain their fixed price pairs", () => {
  assert.deepEqual(
    priceCoverage(
      prices,
      [],
      { kind: "checkpoint", checkpointId: "dashboard" },
      { cents: 0n, shannons: 0n },
    ),
    {
      kind: "checkpoint",
      price: prices.checkpoints.dashboard,
      coverage: ["dashboard"],
    },
  );
  assert.deepEqual(
    priceCoverage(
      prices,
      [],
      { kind: "course_access" },
      { cents: 0n, shannons: 0n },
    ).price,
    prices.full,
  );
  assert.throws(() =>
    priceCoverage(
      prices,
      [],
      { kind: "checkpoint", checkpointId: "toString" },
      { cents: 0n, shannons: 0n },
    ),
  );
});

test("settled credit covers only the pinned version and reconciles with uncovered prices", () => {
  const credit = sumCredits(
    [
      {
        receiptId: "a",
        priceVersionId: prices.id,
        ...prices.checkpoints.preparation,
      },
      {
        receiptId: "b",
        priceVersionId: prices.id,
        ...prices.checkpoints.exploration,
      },
      {
        receiptId: "c",
        priceVersionId: "other",
        cents: 900n,
        shannons: 9_000_000n,
      },
    ],
    prices.id,
  );
  const upgrade = priceCoverage(
    prices,
    ["preparation", "exploration"],
    { kind: "course_access" },
    credit,
  );
  assert.deepEqual(upgrade, {
    kind: "upgrade",
    price: prices.checkpoints.dashboard,
    coverage: ["dashboard"],
  });
  assert.throws(
    () =>
      priceCoverage(prices, ["preparation"], { kind: "course_access" }, credit),
    /require review/,
  );
  const row = {
    receiptId: "a",
    priceVersionId: prices.id,
    ...prices.checkpoints.preparation,
  };
  assert.throws(() => sumCredits([row, row], prices.id), /Duplicate/);
});

test("illustrative commission floors each unit without reducing credit", () => {
  const original = { cents: 123n, shannons: 10_009n };
  assert.deepEqual(illustrativeCommission(original), {
    cents: 14n,
    shannons: 1201n,
  });
  assert.deepEqual(original, { cents: 123n, shannons: 10_009n });
});

test("unauthorized suggested budget is zero and both limits include fee reservations", () => {
  const learner = {
    authorized: false,
    limit: demoPolicy.suggestedBudget,
    settled: 0n,
    held: 0n,
  };
  const program = {
    authorized: true,
    limit: demoPolicy.globalCap,
    settled: 0n,
    held: 0n,
  };
  assert.equal(budgetAvailable(learner), 0n);
  assert.throws(() =>
    reserveSpend(12_000_000n, demoPolicy.feeCap, learner, program),
  );
  const authorized = { ...learner, authorized: true };
  assert.equal(
    reserveSpend(12_000_000n, demoPolicy.feeCap, authorized, program),
    12_001_000n,
  );
  assert.throws(() =>
    reserveSpend(12_000_000n, demoPolicy.feeCap, authorized, {
      ...program,
      settled: 988_000_000n,
    }),
  );
  assert.equal(
    checkChannelLiquidity(503_001_000n, 3_001_000n, demoPolicy.liquidityFloor),
    true,
  );
  assert.equal(
    checkChannelLiquidity(503_000_999n, 3_001_000n, demoPolicy.liquidityFloor),
    false,
  );
  assert.throws(() => budgetAvailable({ ...authorized, held: -1n }));
});

test("ambiguous and terminal attempts cannot restart issue or send", () => {
  const uncertain = transition("dispatching", "submission_uncertain");
  assert.equal(uncertain, "reconciling");
  assert.throws(() => transition(uncertain, "permit_send"), /Invalid/);
  assert.throws(() => transition("issuance_unknown", "permit_issue"));
  assert.throws(() => transition("settled", "permit_send"));
  assert.throws(() => transition("reserved", "merchant_paid"));
  assert.equal(transition(uncertain, "merchant_paid"), "settled");
});

test("merchant verification binds hash, price, asset, network, and node", () => {
  const expected = {
    hash: "hash",
    principal: 3_000_000n,
    merchantIdentity: "merchant",
    genesis: "pudge",
  };
  const observation = {
    hash: "hash",
    amount: 3_000_000n,
    merchantIdentity: "merchant",
    genesis: "pudge",
    currency: "Fibt",
    nativeCkb: true,
    status: "Paid",
  } as const;
  assert.equal(isVerifiedMerchantSettlement(expected, observation), true);
  for (const mismatch of [
    { hash: "other" },
    { amount: 1n },
    { merchantIdentity: "other" },
    { genesis: "other" },
    { currency: "Fibb" },
    { nativeCkb: false },
    { status: "Received" as const },
  ]) {
    assert.equal(
      isVerifiedMerchantSettlement(expected, { ...observation, ...mismatch }),
      false,
    );
  }
});
