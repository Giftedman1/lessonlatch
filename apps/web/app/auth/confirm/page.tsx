import Link from "next/link";
import { notFound } from "next/navigation";
import { authEmailWorkflows } from "../../../lib/public-auth";
import { EmailTokenForm } from "../email-token-form";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Confirm your email",
  referrer: "no-referrer" as const,
  robots: { index: false, follow: false },
};

export default async function Confirm({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  if (!authEmailWorkflows()) notFound();
  return (
    <section className="panel stack auth-layout">
      <h1>Confirm your email</h1>
      {(await searchParams).status === "invalid" ? (
        <p role="alert">The confirmation link is invalid or expired.</p>
      ) : (
        <EmailTokenForm />
      )}
      <Link href="/register">Return to registration</Link>
    </section>
  );
}
