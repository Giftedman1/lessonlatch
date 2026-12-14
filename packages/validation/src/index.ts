import { z } from "zod";

export const shannons = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,18})$/)
  .refine((value) => BigInt(value) <= 9_223_372_036_854_775_807n);
export const fiberDiagnostic = z.enum([
  "cli_timeout",
  "cli_failed",
  "cli_json",
  "cli_shape",
  "private_rpc",
  "invoice_algorithm",
  "permit_window",
  "issue_terms",
  "invoice_shape",
  "invoice_address",
  "invoice_currency",
  "invoice_hash",
  "invoice_amount",
  "invoice_merchant",
  "invoice_asset",
  "invoice_expiry",
  "invoice_status",
  "channel_identity",
  "channel_shape",
  "channel_liquidity",
]);
export const paymentHash = z.string().regex(/^0x[0-9a-f]{64}$/);
export const pudgeIssueEvidenceId = z.uuid();
const issueEvidenceBase = {
  hash: paymentHash,
  attemptId: pudgeIssueEvidenceId,
  generation: shannons,
  requestedShannons: shannons,
};
export const pudgeIssueEvidence = z.discriminatedUnion("kind", [
  z.strictObject({ ...issueEvidenceBase, kind: z.literal("candidate") }),
  z.strictObject({
    ...issueEvidenceBase,
    kind: z.literal("validated"),
    expiresAt: z.int().positive(),
  }),
]);
export const signInInput = z.strictObject({
  email: z.email().max(254),
  password: z.string().min(1).max(1024),
});

const leaseFields = {
  jobId: z.uuid(),
  attemptId: z.uuid(),
  generation: shannons,
  expiresAt: z.iso.datetime(),
};
export const workerJob = z.discriminatedUnion("action", [
  z.strictObject({
    ...leaseFields,
    action: z.literal("issue"),
    amountShannons: shannons,
    invoiceSeconds: z.int().positive().max(600),
  }),
  z.strictObject({
    ...leaseFields,
    action: z.literal("send"),
    paymentHash,
    amountShannons: shannons,
    feeCapShannons: shannons,
  }),
  z.strictObject({
    ...leaseFields,
    action: z.literal("recover_issue"),
    paymentHash,
    amountShannons: shannons,
    invoiceSeconds: z.int().positive().max(600),
  }),
  z.strictObject({ ...leaseFields, action: z.literal("observe"), paymentHash }),
]);
export type WorkerJob = z.infer<typeof workerJob>;

export const mutationPermit = z.strictObject({
  jobId: z.uuid(),
  attemptId: z.uuid(),
  generation: shannons,
  action: z.enum(["issue", "send"]),
  executeBy: z.iso.datetime(),
});
export type MutationPermit = z.infer<typeof mutationPermit>;

export function livePudgeAdmission(value: string, now = Date.now()) {
  const match = /^open:([0-9]{13})$/.exec(value);
  return match !== null && Number(match[1]) > now;
}
