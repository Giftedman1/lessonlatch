import Link from "next/link";
import { FragmentLink } from "../fragment-link";
import { checkoutSandbox } from "@lessonlatch/database/checkout-sandbox";
import { redirect } from "next/navigation";
import { readDiscovery } from "../../lib/discovery";
import { marketplaceEnabled, publicAuthEnabled } from "../../lib/public-auth";
import { educatorWorkspace } from "../../lib/educator";
import { EducatorDashboard } from "./dashboard";
import "./educator.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Educator workspace",
  robots: { index: false, follow: false },
};

export default async function EducatorPage() {
  const workspace = await educatorWorkspace();
  if (workspace.status === "sign_in") redirect("/sign-in?next=%2Feducator");
  if (workspace.status !== "allowed")
    return (
      <section className="panel stack educator-access">
        <h1>
          {workspace.status === "denied"
            ? "Educator access required"
            : "Educator workspace temporarily unavailable"}
        </h1>
        <p className="muted">
          {workspace.status === "denied"
            ? "Use an account already linked to an educator profile to open this workspace."
            : "Please check back when reporting is available."}
        </p>
        <div className="row">
          <Link className="btn alt" href="/account">
            My learning
          </Link>
          {workspace.status === "denied" && publicAuthEnabled() && (
            <Link className="btn" href="/educator/onboarding">
              Create an educator profile
            </Link>
          )}
          <FragmentLink className="inline-link" href="/#educators">
            For educators
          </FragmentLink>
        </div>
      </section>
    );

  const catalogue = await readDiscovery();
  return (
    <div className="stack">
      {marketplaceEnabled() && (
        <div>
          <Link className="btn" href="/educator/courses">
            Manage courses
          </Link>
        </div>
      )}
      <EducatorDashboard
        email={workspace.email}
        catalogue={
          catalogue.source === "database" ? catalogue.courses : undefined
        }
        modes={[
          ...(checkoutSandbox().mode === "sandbox"
            ? []
            : [{ kind: "testnet" as const, totals: workspace.testnet }]),
          ...(!marketplaceEnabled()
            ? [{ kind: "simulated" as const, totals: workspace.simulated }]
            : []),
        ]}
      />
    </div>
  );
}
