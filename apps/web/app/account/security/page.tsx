import { FragmentLink as Link } from "../../fragment-link";
import { notFound, redirect } from "next/navigation";
import {
  authEmailWorkflows,
  publicAuthEnabled,
} from "../../../lib/public-auth";
import { serverSupabase } from "../../../lib/supabase";
import { changePassword } from "../../auth/actions";

export const dynamic = "force-dynamic";
export default async function AccountSecurity({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  if (!publicAuthEnabled()) notFound();
  const client = await serverSupabase();
  const auth = await client?.auth.getUser();
  if (!auth?.data.user || auth.data.user.is_anonymous) redirect("/sign-in");
  return (
    <section className="panel stack">
      <Link href="/account">My learning</Link>
      <h1>Change your password</h1>
      {!authEmailWorkflows() && (
        <p>
          Email-based account recovery is unavailable. Keep your password
          somewhere secure.
        </p>
      )}
      {(await searchParams).status === "invalid" && (
        <p role="alert">
          The password could not be changed. Check your current password and
          enter matching new passwords.
        </p>
      )}
      <form className="stack" action={changePassword}>
        <label>
          Current password
          <input
            name="current"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        <label>
          New password
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={72}
            required
          />
        </label>
        <label>
          Repeat new password
          <input
            name="repeat"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={72}
            required
          />
        </label>
        <button className="btn">Change password</button>
      </form>
    </section>
  );
}
