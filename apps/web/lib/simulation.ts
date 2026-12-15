import { readFileSync } from "node:fs";
import { authenticatedWorker } from "./worker-auth";
import { z } from "zod";
import { checkoutSandbox } from "@lessonlatch/database/checkout-sandbox";
import { simulationQuery } from "@lessonlatch/database/connection";
import {
  fiberDiagnostic,
  livePudgeAdmission,
  paymentHash,
  shannons,
  mutationPermit,
  workerJob,
} from "@lessonlatch/validation";
import { sameOrigin } from "./config";
import { serverSupabase } from "./supabase";

export const simulationEnabled = () =>
  checkoutSandbox().mode !== "invalid" &&
  process.env.LESSONLATCH_SIMULATION_ENABLED === "1" &&
  Boolean(process.env.LESSONLATCH_DATABASE_URL);
export const pudgeEnabled = () => {
  if (checkoutSandbox().mode !== "standard") return false;
  if (process.env.LESSONLATCH_PUDGE_ADMISSION !== "1") return false;
  const gate = process.env.LESSONLATCH_PUDGE_ADMISSION_GATE;
  if (!gate) return false;
  try {
    return livePudgeAdmission(readFileSync(gate, "utf8"));
  } catch {
    return false;
  }
};
const headers = { "Cache-Control": "private, no-store" };
export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers });
const fail = (code: string, status: number) =>
  json({ error: { code } }, status);
const uuid = z.uuid();
const quoteBody = z.strictObject({
  courseId: uuid,
  offer: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("course_access") }),
    z.strictObject({ kind: z.literal("checkpoint"), checkpointId: uuid }),
  ]),
});
const confirmBody = z.strictObject({
  quoteId: uuid,
  accepted: z.literal(true),
});

async function body(request: Request) {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > 8192) return null;
  const value = await request.text();
  if (value.length > 8192) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function databaseError(error: unknown) {
  if (error instanceof Error) {
    if (error.message === "Authorized budget unavailable")
      return fail("budget_exceeded", 422);
    if (error.message === "No unowned paid coverage")
      return fail("already_owned", 409);
    if (error.message === "Quote expired or changed")
      return fail("quote_stale", 409);
    if (error.message === "Checkout disabled")
      return fail("checkout_paused", 503);
    if (error.message === "Idempotency key conflicts")
      return fail("request_key_conflict", 409);
    if (
      error.message === "Simulation worker offline" ||
      error.message === "Worker offline"
    )
      return fail("worker_unavailable", 503);
    if (error.message === "Stale worker lease") return fail("stale_lease", 409);
    if ("code" in error && error.code === "23505")
      return fail("coverage_busy", 409);
  }
  return fail("simulation_unavailable", 503);
}

export async function sandboxMember(userId: string) {
  if (checkoutSandbox().mode !== "sandbox" || !simulationEnabled())
    return false;
  try {
    return (await simulationQuery("demoMember", [userId])) === true;
  } catch {
    return false;
  }
}

async function learner() {
  const supabase = await serverSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const mode = await supabase.rpc("my_checkout_mode");
  if (mode.error || (mode.data !== "pudge" && mode.data !== "simulation"))
    throw new Error("Checkout scope unavailable");
  return { id: data.user.id, mode: mode.data };
}

export async function browserSimulation(
  request: Request,
  action: "quote" | "confirm" | "purchase",
  id?: string,
) {
  if (!process.env.LESSONLATCH_DATABASE_URL)
    return fail("checkout_paused", 503);
  if (action !== "purchase" && !simulationEnabled() && !pudgeEnabled())
    return fail("checkout_paused", 503);
  if (request.method === "POST" && !sameOrigin(request)) {
    return fail("invalid_origin", 403);
  }
  try {
    const account = await learner();
    if (!account) return fail("sign_in_required", 401);
    const user = account.id;
    const real = account.mode === "pudge";
    if (
      checkoutSandbox().mode === "sandbox" &&
      (real || (action !== "purchase" && !(await sandboxMember(user))))
    )
      return fail("simulation_not_available_for_account", 403);
    if (action !== "purchase" && !(real ? pudgeEnabled() : simulationEnabled()))
      return fail("checkout_paused", 503);
    if (action === "purchase") {
      if (!uuid.safeParse(id).success) return fail("purchase_not_found", 404);
      const status = await simulationQuery("purchase", [user, id ?? null]);
      return status ? json(status) : fail("purchase_not_found", 404);
    }
    const input = await body(request);
    if (action === "quote") {
      const parsed = quoteBody.safeParse(input);
      if (!parsed.success) return fail("invalid_quote_request", 400);
      const { courseId, offer } = parsed.data;
      const quote = await simulationQuery(real ? "pudgeQuote" : "quote", [
        user,
        courseId,
        offer.kind === "checkpoint" ? offer.checkpointId : null,
      ]);
      return quote
        ? json(quote, 201)
        : fail(
            real
              ? "testnet_offer_unavailable"
              : "simulation_not_available_for_account",
            403,
          );
    }
    const confirmed = confirmBody.safeParse(input);
    const key = request.headers.get("idempotency-key");
    if (!confirmed.success || !uuid.safeParse(key).success)
      return fail("invalid_confirmation", 400);
    const purchase = await simulationQuery(real ? "pudgeConfirm" : "confirm", [
      user,
      confirmed.data.quoteId,
      key,
    ]);
    return purchase ? json(purchase, 202) : fail("quote_not_found", 404);
  } catch (error) {
    return databaseError(error);
  }
}

const instance = { instanceId: uuid };
const grant = z.strictObject({
  ...instance,
  generation: shannons,
  action: z.enum(["issue", "send"]),
  liquidity: z.strictObject({ local: shannons, fee: shannons }).optional(),
});
const observation = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("invoice"),
    receipt: z.strictObject({
      hash: paymentHash,
      merchantIdentity: z
        .string()
        .regex(/^(simulation-merchant|0[23][0-9a-f]{64})$/),
      genesis: z.string().regex(/^(simulation-network|0x[0-9a-f]{64})$/),
      status: z.enum(["Open", "Received", "Paid", "Expired", "Cancelled"]),
      currency: z.literal("Fibt"),
      nativeCkb: z.literal(true),
      expiresAt: z.int().positive(),
      amountShannons: shannons,
      hashAlgorithm: z.literal("sha256").optional(),
    }),
  }),
  z.strictObject({
    kind: z.literal("payer"),
    hash: paymentHash,
    state: z.enum(["Created", "Inflight", "Success", "Failed"]),
    feeShannons: shannons,
    drained: z.boolean().optional(),
  }),
  z.strictObject({
    kind: z.literal("ambiguous"),
    diagnostic: fiberDiagnostic.optional(),
    candidateHash: paymentHash.optional(),
    action: z.enum(["issue", "send", "observe", "recover_issue"]),
  }),
]);
const event = z.strictObject({
  ...instance,
  generation: shannons,
  eventId: uuid,
  observation,
});

export async function workerSimulation(request: Request, parts: string[]) {
  if (!process.env.LESSONLATCH_DATABASE_URL)
    return fail("checkout_paused", 503);
  const worker = authenticatedWorker(
    request.headers.get("authorization") ?? "",
    process.env,
  );
  if (!worker) return fail("worker_unauthorized", 401);
  const real = worker.real;
  const sandbox = checkoutSandbox().mode;
  if (
    sandbox === "invalid" ||
    (sandbox === "sandbox" && (real || !simulationEnabled()))
  )
    return fail("checkout_paused", 503);
  try {
    const input = await body(request);
    if (parts.length === 1 && parts[0] === "heartbeat") {
      if (!z.strictObject(instance).safeParse(input).success)
        return fail("invalid_heartbeat", 400);
      return (await simulationQuery(real ? "pudgeHeartbeat" : "heartbeat", [
        worker.id,
      ])) === true
        ? json({ available: true })
        : fail("worker_not_registered", 403);
    }
    if (parts.length === 1 && parts[0] === "claim") {
      const claimed = z.strictObject(instance).safeParse(input);
      if (!claimed.success) return fail("invalid_claim", 400);
      const lease = await simulationQuery(real ? "pudgeClaim" : "claim", [
        worker.id,
        claimed.data.instanceId,
      ]);
      return lease
        ? json(workerJob.parse(lease))
        : new Response(null, { status: 204, headers });
    }
    const job = uuid.safeParse(parts[0]);
    if (parts.length !== 2 || !job.success) return fail("job_not_found", 404);
    if (parts[1] === "issue-identity") {
      const parsed = z
        .strictObject({
          ...instance,
          generation: shannons,
          expectedHash: paymentHash,
        })
        .safeParse(input);
      if (!real) return fail("worker_unauthorized", 401);
      if (!parsed.success) return fail("invalid_action", 400);
      if (!pudgeEnabled()) return fail("checkout_paused", 503);
      const stored = await simulationQuery("pudgePrepareIssue", [
        worker.id,
        parsed.data.instanceId,
        job.data,
        parsed.data.generation,
        parsed.data.expectedHash,
      ]);
      return stored === true
        ? json({ recorded: true })
        : fail("identity_conflict", 409);
    }
    if (parts[1] === "actions") {
      const parsed = grant.safeParse(input);
      if (!parsed.success) return fail("invalid_action", 400);
      if (
        real &&
        (!pudgeEnabled() ||
          (parsed.data.action === "send" && !parsed.data.liquidity))
      )
        return fail("checkout_paused", 503);
      if (!real && parsed.data.liquidity) return fail("invalid_action", 400);
      const permit = await simulationQuery(real ? "pudgePermit" : "permit", [
        worker.id,
        parsed.data.instanceId,
        job.data,
        parsed.data.generation,
        parsed.data.action,
        ...(real
          ? [
              parsed.data.liquidity?.local ?? null,
              parsed.data.liquidity?.fee ?? null,
            ]
          : []),
      ]);
      return permit
        ? json(mutationPermit.parse(permit), 201)
        : fail("already_authorized", 409);
    }
    if (parts[1] === "observations") {
      const parsed = event.safeParse(input);
      if (!parsed.success) return fail("invalid_observation", 400);
      const {
        instanceId,
        generation,
        eventId,
        observation: evidence,
      } = parsed.data;
      if (
        !real &&
        ((evidence.kind === "invoice" &&
          (evidence.receipt.genesis !== "simulation-network" ||
            evidence.receipt.hashAlgorithm !== undefined)) ||
          (evidence.kind === "ambiguous" &&
            evidence.action === "recover_issue") ||
          (evidence.kind === "payer" && evidence.drained !== undefined))
      )
        return fail("invalid_observation", 400);
      if (
        evidence.kind === "ambiguous" &&
        evidence.candidateHash &&
        (!real || evidence.action !== "issue")
      )
        return fail("invalid_observation", 400);
      const accepted = await simulationQuery(real ? "pudgeReport" : "report", [
        worker.id,
        instanceId,
        job.data,
        generation,
        eventId,
        JSON.stringify(evidence),
      ]);
      return accepted === true
        ? json({ recorded: true })
        : fail("observation_conflict", 409);
    }
    return fail("job_not_found", 404);
  } catch (error) {
    return databaseError(error);
  }
}
