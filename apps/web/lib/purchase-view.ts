import { z } from "zod";
import { shannons } from "@lessonlatch/validation";
export const purchaseStatus = z.object({
  purchaseId: z.uuid(),
  courseId: z.uuid(),
  status: z.enum(["pending", "fulfilled", "closed_unpaid"]),
  pendingReason: z.string().nullable(),
  feeState: z.enum(["not_yet_known", "pending", "final"]),
  feeShannons: shannons.nullable(),
  receiptId: z.uuid().nullable(),
  createdAt: z.string(),
  principalShannons: shannons,
  referencePriceCents: shannons,
  mode: z.enum(["simulation", "pudge"]),
});
export type Purchase = z.infer<typeof purchaseStatus>;
