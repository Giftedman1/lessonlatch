import { marketplaceEnabled } from "../../../../../lib/public-auth";
import { marketClient } from "../../../../../lib/marketplace";
import { json } from "../../../../../lib/simulation";
import { z } from "zod";
import { browserSimulation } from "../../../../../lib/simulation";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ purchaseId: string }> },
) {
  if (marketplaceEnabled()) {
    const client = await marketClient();
    const id = z.uuid().safeParse((await params).purchaseId).data;
    if (!id || !client || !(await client.auth.getUser()).data.user)
      return json({ error: { code: "purchase_not_found" } }, 404);
    const result = await client.rpc("market_purchase_status", { purchase: id });
    return result.data
      ? json(result.data)
      : json(
          { error: { code: "purchase_not_found" } },
          result.error ? 503 : 404,
        );
  }
  return browserSimulation(request, "purchase", (await params).purchaseId);
}
