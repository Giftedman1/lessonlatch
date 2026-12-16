import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { adminView, marketClient } from "../../lib/marketplace";
import { moderate } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Marketplace administration",
  robots: { index: false, follow: false },
};

function Decision({
  target,
  revision,
  operations,
}: {
  target?: string;
  revision?: number;
  operations: [string, string][];
}) {
  return (
    <form action={moderate} className="stack">
      {target && <input type="hidden" name="target" value={target} />}
      {revision && <input type="hidden" name="revision" value={revision} />}
      <label>
        Reason or feedback
        <textarea name="reason" minLength={4} maxLength={2000} required />
      </label>
      <div className="row">
        {operations.map(([value, label]) => (
          <button
            key={value}
            name="operation"
            value={value}
            className="btn alt"
          >
            {label}
          </button>
        ))}
      </div>
    </form>
  );
}

export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const client = await marketClient();
  if (!client) notFound();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (!user && (!error || error.name === "AuthSessionMissingError"))
    redirect("/sign-in?next=%2Fadmin");
  if (!user) notFound();
  const result = await client.rpc("market_workspace", { kind: "admin" });
  const view = adminView.safeParse(result.data).data;
  if (result.error || !view) notFound();
  const status = (await searchParams).status;
  return (
    <section className="stack">
      <header className="stack">
        <h1>Marketplace administration</h1>
        {status && (
          <p role="status">
            {status === "saved"
              ? "Action recorded."
              : status === "stale"
                ? "The revision changed. Open the current submission before reviewing it."
                : "The action was rejected."}
          </p>
        )}
      </header>
      <section className="panel stack">
        <h2>Course review</h2>
        {!view.queue.length && <p>No courses are waiting for review.</p>}
        {view.queue.map((d) => (
          <article key={d.id} className="stack">
            <h3>{d.title}</h3>
            <p>
              {d.educator} · revision {d.revision}
            </p>
            <Link href={"/educator/courses/" + d.id + "?preview=1"}>
              Inspect submitted content
            </Link>
            <Decision
              target={d.id}
              revision={d.revision}
              operations={[
                ["approve", "Approve and publish"],
                ["reject", "Request changes"],
              ]}
            />
          </article>
        ))}
      </section>
      <section className="panel stack">
        <h2>Published releases</h2>
        {!view.releases.length && (
          <p>No marketplace courses have been published.</p>
        )}
        {view.releases.map((d) => (
          <article key={d.id} className="stack">
            <h3>{d.title}</h3>
            <p>
              {d.listed
                ? d.salesSuspended
                  ? "Listed · sales suspended"
                  : "Listed"
                : "Delisted"}
            </p>
            {d.listed && (
              <Decision
                target={d.id}
                operations={
                  d.salesSuspended
                    ? [["delist", "Delist"]]
                    : [
                        ["suspend_sales", "Suspend sales"],
                        ["delist", "Delist"],
                      ]
                }
              />
            )}
          </article>
        ))}
      </section>
      <section className="panel stack">
        <h2>Accounts</h2>
        {view.accounts.map((a) => (
          <article key={a.id} className="stack">
            <h3>{a.email || a.id}</h3>
            <p>
              {a.admin ? "Administrator" : a.suspended ? "Suspended" : "Active"}
            </p>
            {!a.admin && !a.suspended && (
              <details>
                <summary>Account actions</summary>
                <Decision
                  target={a.id}
                  operations={[["suspend_account", "Suspend account"]]}
                />
              </details>
            )}
          </article>
        ))}
      </section>
      <section className="panel stack">
        <h2>Payment operations</h2>
        <p>New payment admission is {view.paymentOpen ? "open" : "closed"}.</p>
        {view.paymentOpen && (
          <Decision operations={[["stop_payments", "Stop new payments"]]} />
        )}
        <h3>Unresolved purchases</h3>
        {!view.exceptions.length ? (
          <p>No unresolved purchases in the marketplace payment program.</p>
        ) : (
          <ul>
            {view.exceptions.map((i) => (
              <li key={i.id}>
                {i.course} · {i.status} · {i.principal} shannons plus up to{" "}
                {i.feeCap} fee shannons · {i.id}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
