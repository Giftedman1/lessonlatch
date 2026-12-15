import { checkoutSandbox } from "@lessonlatch/database/checkout-sandbox";
import { sandboxMember } from "./simulation";
import { z } from "zod";
import { shannons } from "@lessonlatch/validation";
import { librarySchema } from "./library";
import { remaining } from "./money";
import { serverSupabase } from "./supabase";
import { educatorReports } from "./educator";
import { marketplaceEnabled } from "./public-auth";

import { purchaseStatus } from "./purchase-view";
export const purchaseActivity = z.array(
  purchaseStatus.extend({
    title: z.string(),
    slug: z.string(),
    item: z.string(),
    checkpointId: z.uuid().nullable(),
  }),
);
const budgetSchema = z.object({
  authorized: z.boolean(),
  limit: shannons.nullable(),
  suggested: shannons,
  maximum: shannons,
  held: shannons,
  settled: shannons,
});
const progressSchema = z.array(
  z.object({ checkpointId: z.uuid(), completed: z.boolean() }),
);
export async function accountData(includeEarnings = false) {
  const client = await serverSupabase();
  if (!client) return null;
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return null;
  const marketplace = marketplaceEnabled();
  const [
    budgetResponse,
    libraryResponse,
    progressResponse,
    activityResponse,
    educator,
    modeResponse,
  ] = await Promise.all([
    client.rpc(marketplace ? "market_learning_budget" : "my_budget"),
    client.rpc("my_learning_library"),
    client.rpc("my_learning_progress"),
    client.rpc(
      marketplace ? "market_purchase_activity" : "my_purchase_activity",
    ),
    includeEarnings ? educatorReports(client) : null,
    client.rpc("my_checkout_mode"),
  ]);
  const budget = budgetSchema.safeParse(budgetResponse.data).data;
  const sandbox = checkoutSandbox().mode === "sandbox";
  const canUseSandbox = sandbox && (await sandboxMember(user.id));
  return {
    userId: user.id,
    email: user.email,
    checkoutMode: sandbox
      ? canUseSandbox
        ? ("simulation" as const)
        : undefined
      : z.enum(["simulation", "pudge"]).safeParse(modeResponse.data).data,
    canUseSandbox,
    pudgeEarnings: educator?.testnet,
    budget,
    available:
      budget?.authorized && budget.limit
        ? remaining(budget.limit, budget.settled, budget.held)
        : "0",
    library: librarySchema.safeParse(libraryResponse.data).data,
    progress: progressSchema.safeParse(progressResponse.data).data,
    activity: purchaseActivity.safeParse(activityResponse.data).data,
    earnings: educator?.simulated,
  };
}
