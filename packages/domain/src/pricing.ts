export interface Price {
  cents: bigint;
  shannons: bigint;
}

export const demoPolicy = {
  suggestedBudget: 15_000_000n,
  maximumBudget: 50_000_000n,
  globalCap: 1_000_000_000n,
  liquidityFloor: 500_000_000n,
  feeCap: 1_000n,
  quoteSeconds: 120,
  invoiceSeconds: 600,
  manualReviewSeconds: 300,
  liveSpending: false,
} as const;

export function illustrativeCommission(
  price: Price,
  basisPoints = 1200n,
): Price {
  validatePrice(price);
  if (basisPoints < 0n || basisPoints > 10_000n) {
    throw new RangeError("Commission rate is out of bounds");
  }
  return {
    cents: (price.cents * basisPoints) / 10_000n,
    shannons: (price.shannons * basisPoints) / 10_000n,
  };
}

function validatePrice(price: Price) {
  if (price.cents < 0n || price.shannons < 0n) {
    throw new RangeError("A price cannot be negative");
  }
}

interface CreditEntry extends Price {
  receiptId: string;
  priceVersionId: string;
}

export function sumCredits(
  entries: readonly CreditEntry[],
  priceVersionId: string,
): Price {
  const receipts = new Set<string>();
  const result: Price = { cents: 0n, shannons: 0n };
  for (const entry of entries) {
    if (entry.priceVersionId !== priceVersionId) continue;
    validatePrice(entry);
    if (receipts.has(entry.receiptId))
      throw new Error("Duplicate credit receipt");
    receipts.add(entry.receiptId);
    result.cents += entry.cents;
    result.shannons += entry.shannons;
  }
  return result;
}

export interface CoursePriceVersion {
  id: string;
  full: Price;
  checkpoints: Readonly<Record<string, Price>>;
}

export function priceCoverage(
  version: CoursePriceVersion,
  ownedCheckpointIds: readonly string[],
  offer:
    { kind: "checkpoint"; checkpointId: string } | { kind: "course_access" },
  credit: Price,
): {
  kind: "checkpoint" | "full_course" | "upgrade";
  price: Price;
  coverage: string[];
} {
  validatePrice(credit);
  const owned = new Set(ownedCheckpointIds);
  if (offer.kind === "checkpoint") {
    if (owned.has(offer.checkpointId))
      throw new Error("Checkpoint already owned");
    const price = Object.hasOwn(version.checkpoints, offer.checkpointId)
      ? version.checkpoints[offer.checkpointId]
      : undefined;
    if (!price || price.cents <= 0n || price.shannons <= 0n)
      throw new Error("Unknown paid checkpoint");
    return { kind: "checkpoint", price, coverage: [offer.checkpointId] };
  }

  const coverage = Object.keys(version.checkpoints)
    .filter((id) => !owned.has(id))
    .sort();
  if (!coverage.length) throw new Error("Full course already owned");
  const price = {
    cents: version.full.cents - credit.cents,
    shannons: version.full.shannons - credit.shannons,
  };
  const uncovered = coverage.reduce<Price>(
    (total, id) => {
      const item = version.checkpoints[id];
      if (!item) throw new Error("Incomplete pinned prices");
      return {
        cents: total.cents + item.cents,
        shannons: total.shannons + item.shannons,
      };
    },
    { cents: 0n, shannons: 0n },
  );
  if (
    price.cents <= 0n ||
    price.shannons <= 0n ||
    price.cents !== uncovered.cents ||
    price.shannons !== uncovered.shannons
  ) {
    throw new Error("Pinned credit and uncovered prices require review");
  }
  return {
    kind:
      coverage.length === Object.keys(version.checkpoints).length
        ? "full_course"
        : "upgrade",
    price,
    coverage,
  };
}

export interface Budget {
  authorized: boolean;
  limit: bigint;
  settled: bigint;
  held: bigint;
}

export function budgetAvailable(budget: Budget): bigint {
  if (
    [budget.limit, budget.settled, budget.held].some((amount) => amount < 0n)
  ) {
    throw new RangeError("Budget amounts cannot be negative");
  }
  if (!budget.authorized) return 0n;
  const available = budget.limit - budget.settled - budget.held;
  return available > 0n ? available : 0n;
}

export function reserveSpend(
  principal: bigint,
  feeCap: bigint,
  learner: Budget,
  program: Budget,
): bigint {
  if (principal <= 0n || feeCap < 0n) throw new RangeError("Invalid debit");
  const liability = principal + feeCap;
  if (
    liability > budgetAvailable(learner) ||
    liability > budgetAvailable(program)
  ) {
    throw new Error(
      "Explicit budget authorization or available budget required",
    );
  }
  return liability;
}

export function checkChannelLiquidity(
  local: bigint,
  liability: bigint,
  floor: bigint,
): boolean {
  return (
    local >= 0n && liability > 0n && floor >= 0n && local - liability >= floor
  );
}
