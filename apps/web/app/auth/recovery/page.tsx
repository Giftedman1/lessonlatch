import Link from "next/link";
import { notFound } from "next/navigation";
import { authEmailWorkflows } from "../../../lib/public-auth";
import { requestRecovery } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Reset your password",
  referrer: "no-referrer" as const,
  robots: { index: false, follow: false },
};

export default async function Recovery({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  if (!authEmailWorkflows()) notFound();
  const { status } = await searchParams;
  return (
    <section className="panel stack auth-layout">
      <h1>Reset your password</h1>
      {status === "check-email" && (
        <p role="status">
          If the address can receive a reset link, check your email for
          instructions.
        </p>
      )}
      {status === "invalid" && (
        <p role="alert">
          The link or password could not be accepted. You can request a new link
          below.
        </p>
      )}
      <form action={requestRecovery} className="stack">
        <label htmlFor="recovery-email">Email</label>
        <input
          id="recovery-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
        />
        <div>
          <button className="btn">Send reset link</button>
        </div>
      </form>
      <Link href="/sign-in">Back to sign in</Link>
    </section>
  );
}
