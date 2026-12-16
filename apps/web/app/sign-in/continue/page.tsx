import { redirect } from "next/navigation";
import { educatorReports } from "../../../lib/educator";
import { marketRole } from "../../../lib/marketplace";
import { marketplaceEnabled } from "../../../lib/public-auth";
import {
  authorizedSignInDestination,
  requestedSignInDestination,
} from "../../../lib/sign-in-destination";
import { serverSupabase } from "../../../lib/supabase";

export const dynamic = "force-dynamic";

export default async function ContinueSignIn({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = requestedSignInDestination((await searchParams).next);
  const client = await serverSupabase();
  if (!client || !(await client.auth.getUser()).data.user)
    redirect("/sign-in" + (next ? "?next=" + encodeURIComponent(next) : ""));

  if (marketplaceEnabled()) {
    const result = await client.rpc("market_workspace", { kind: "role" });
    redirect(
      authorizedSignInDestination(
        next,
        marketRole.safeParse(result.data).data ?? {
          admin: false,
          educator: false,
        },
      ),
    );
  }
  const educator = (await educatorReports(client)).status === "allowed";
  redirect(authorizedSignInDestination(next, { admin: false, educator }));
}
