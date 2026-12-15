import "server-only";
import { z } from "zod";
import { learningBudgetShannons } from "./learning-budget";
import { marketClient } from "./marketplace";
import { sameOrigin } from "./config";
import { json } from "./simulation";

const uuid = z.uuid();
const quoteInput = z.strictObject({
  courseId: uuid,
  offer: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("checkpoint"), checkpointId: uuid }),
    z.strictObject({ kind: z.literal("course_access") }),
  ]),
});
const confirmInput = z.strictObject({
  quoteId: uuid,
  accepted: z.literal(true),
});
const budgetInput = z.strictObject({
  limitCkb: z.string().max(32),
  consent: z.literal(true),
});
const errors: Record<string, number> = {
  budget_rejected: 422,
  budget_exceeded: 422,
  already_owned: 409,
  quote_stale: 409,
  coverage_busy: 409,
  checkout_paused: 503,
  worker_unavailable: 503,
  testnet_offer_unavailable: 403,
  rate_limited: 429,
  liquidity_unavailable: 503,
  global_limit: 503,
  request_key_conflict: 409,
  invalid_confirmation: 400,
};

export async function sponsoredCheckout(
  request: Request,
  operation: "budget" | "quote" | "confirm",
) {
  const fail = (code: string, status: number) =>
    json({ error: { code } }, status);
  if (!sameOrigin(request)) return fail("invalid_origin", 403);
  const client = await marketClient();
  if (!client) return fail("checkout_paused", 503);
  if (!(await client.auth.getUser()).data.user)
    return fail("sign_in_required", 401);
  const raw = await request.text().catch(() => "");
  if (raw.length > 8192) return fail("invalid_request", 400);
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return fail("invalid_request", 400);
  }
  let result;
  if (operation === "budget") {
    const input = budgetInput.safeParse(data).data;
    const limit = input && learningBudgetShannons(input.limitCkb);
    if (!limit) return fail("budget_rejected", 422);
    result = await client.rpc("market_authorize_budget", {
      limit_shannons: limit,
      consent: true,
    });
  } else if (operation === "quote") {
    const input = quoteInput.safeParse(data).data;
    if (!input) return fail("invalid_quote_request", 400);
    result = await client.rpc("market_quote", {
      course: input.courseId,
      ...(input.offer.kind === "checkpoint"
        ? { checkpoint: input.offer.checkpointId }
        : {}),
    });
  } else {
    const input = confirmInput.safeParse(data).data;
    const key = uuid.safeParse(request.headers.get("Idempotency-Key")).data;
    if (!input || !key) return fail("invalid_confirmation", 400);
    result = await client.rpc("market_confirm", {
      quote: input.quoteId,
      request_key: key,
      accepted: true,
    });
  }
  if (result.error || !result.data)
    return fail(
      operation === "confirm" ? "confirmation_unknown" : "checkout_paused",
      503,
    );
  const code = z.object({ error: z.string() }).safeParse(result.data)
    .data?.error;
  if (code && Object.hasOwn(errors, code)) return fail(code, errors[code]!);
  if (code) return fail("checkout_paused", 503);
  return json(
    result.data,
    operation === "confirm" ? 202 : operation === "quote" ? 201 : 200,
  );
}
