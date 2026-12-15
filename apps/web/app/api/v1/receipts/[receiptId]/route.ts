import { marketplaceEnabled } from "../../../../../lib/public-auth";
import { z } from "zod";
import { receiptSchema } from "../../../../../lib/library";
import { serverSupabase } from "../../../../../lib/supabase";

const headers = { "Cache-Control": "private, no-store" };
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ receiptId: string }> },
) {
  const { receiptId } = await params;
  if (!z.uuid().safeParse(receiptId).success)
    return Response.json(
      { error: "Receipt not found" },
      { status: 404, headers },
    );
  const supabase = await serverSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) {
    return Response.json(
      { error: "Sign-in required" },
      { status: 401, headers },
    );
  }
  const { data, error } = await supabase.rpc(
    marketplaceEnabled() ? "market_receipt" : "my_purchase_receipt",
    {
      receipt: receiptId,
    },
  );
  if (error)
    return Response.json(
      { error: "Receipt unavailable" },
      { status: 503, headers },
    );
  const result = receiptSchema.safeParse(data);
  return result.success
    ? Response.json(result.data, { headers })
    : Response.json({ error: "Receipt not found" }, { status: 404, headers });
}
