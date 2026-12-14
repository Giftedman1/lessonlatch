import { z } from "zod";
import { paymentHash, shannons } from "@lessonlatch/validation";

const checkpoint = z.object({
  id: z.uuid(),
  title: z.string(),
  assetIds: z.array(z.uuid()),
});
export const librarySchema = z.array(
  z.object({
    courseId: z.uuid(),
    title: z.string(),
    catalogVersionId: z.uuid(),
    fullCents: shannons.optional(),
    fullShannons: shannons.optional(),
    referenceCreditCents: shannons,
    settlementCreditShannons: shannons,
    fullCoverage: z.boolean(),
    checkpoints: z.array(checkpoint),
    receipts: z.array(z.uuid()),
  }),
);
export const receiptSchema = z.object({
  receiptId: z.uuid(),
  purchaseId: z.uuid(),
  courseId: z.uuid(),
  title: z.string(),
  settledAt: z.string(),
  mode: z.enum(["simulation", "pudge"]),
  currency: z.literal("Fibt"),
  kind: z.enum(["checkpoint", "full_course", "upgrade"]),
  referencePriceCents: shannons,
  principalShannons: shannons,
  paymentHash,
  commissionReferenceCents: shannons,
  commissionShannons: shannons,
  feeState: z.enum(["pending", "final"]),
  feeShannons: shannons.nullable(),
});

export const receiptKinds = {
  checkpoint: "Checkpoint purchase",
  full_course: "Full course purchase",
  upgrade: "Learn-to-Own upgrade",
} as const;
