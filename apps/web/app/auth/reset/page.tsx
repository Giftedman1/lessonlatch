import Link from "next/link";
import { notFound } from "next/navigation";
import { authEmailWorkflows } from "../../../lib/public-auth";
import { EmailTokenForm } from "../email-token-form";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Choose a new password",
  referrer: "no-referrer" as const,
  robots: { index: false, follow: false },
};

export default function Reset() {
  if (!authEmailWorkflows()) notFound();
  return (
    <section className="panel stack auth-layout">
      <h1>Choose a new password</h1>
      <EmailTokenForm recovery />
      <Link href="/auth/recovery">Request another reset link</Link>
    </section>
  );
}
