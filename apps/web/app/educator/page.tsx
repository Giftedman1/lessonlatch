import { FragmentLink as Link } from "../fragment-link";
import { FragmentLink } from "../fragment-link";
import { checkoutSandbox } from "@lessonlatch/database/checkout-sandbox";
import { redirect } from "next/navigation";
import { readDiscovery } from "../../lib/discovery";
import { marketplaceEnabled, publicAuthEnabled } from "../../lib/public-auth";
import { PendingSubmit } from "../pending-submit";
import { manageCourse } from "./courses/actions";
import { educatorView, marketClient } from "../../lib/marketplace";
import { dollars } from "../../lib/money";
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
  const market = await marketClient();
  const view = educatorView.safeParse(
    (await market?.rpc("market_workspace", { kind: "educator" }))?.data,
  ).data;
  return (
    <div className="stack">
      {view && (
        <section className="panel stack" aria-label="Educator overview">
          <h2>{view.profile.name}</h2>
          <div className="educator-overview">
            <div className="panel">
              Total courses <strong>{view.drafts.length}</strong>
            </div>
            <div className="panel">
              Published{" "}
              <strong>
                {
                  view.drafts.filter((d) => d.stage === "published" && d.listed)
                    .length
                }
              </strong>
            </div>
            <div className="panel">
              Drafts{" "}
              <strong>
                {
                  view.drafts.filter(
                    (d) => d.stage === "draft" || d.stage === "rejected",
                  ).length
                }
              </strong>
            </div>
            {workspace.testnet && (
              <div className="panel">
                Illustrative earnings{" "}
                <strong>
                  {dollars(workspace.testnet.hypotheticalNetCents)}
                </strong>
              </div>
            )}
          </div>
          <div>
            <form action={manageCourse} className="row">
              <input type="hidden" name="op" value="new" />
              <PendingSubmit busy="Creating course…">
                Create course
              </PendingSubmit>
            </form>
            <Link className="inline-link" href="/educator/courses">
              Manage courses
            </Link>
          </div>
        </section>
      )}
      <EducatorDashboard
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
