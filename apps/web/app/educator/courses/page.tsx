import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { educatorView, marketClient } from "../../../lib/marketplace";
import { manageCourse } from "./actions";

export const dynamic = "force-dynamic";
export default async function Courses({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const client = await marketClient();
  if (!client) notFound();
  if (!(await client.auth.getUser()).data.user)
    redirect("/sign-in?next=%2Feducator");
  const result = await client.rpc("market_workspace", { kind: "educator" });
  const view = educatorView.safeParse(result.data).data;
  if (!view)
    return (
      <section className="panel stack">
        <h1>Course workspace</h1>
        <p>Use an active educator account to manage your courses.</p>
        <Link href="/educator/onboarding">Create an educator profile</Link>
      </section>
    );
  const status = (await searchParams).status;
  return (
    <section className="stack">
      <header className="stack">
        <Link href="/educator">Sales and earnings</Link>
        <h1>Manage courses</h1>
        {status && (
          <p role="status">
            {status === "saved"
              ? "Changes saved."
              : "The requested change could not be saved."}
          </p>
        )}
      </header>
      <section className="panel stack">
        <h2>Educator profile</h2>
        <form action={manageCourse} className="stack">
          <input type="hidden" name="op" value="profile" />
          <label>
            Display name
            <input
              name="name"
              defaultValue={view.profile.name}
              required
              maxLength={100}
            />
          </label>
          <label>
            Biography
            <textarea
              name="bio"
              defaultValue={view.profile.bio}
              maxLength={2000}
            />
          </label>
          <label>
            Areas of expertise
            <input
              name="expertise"
              defaultValue={view.profile.expertise}
              maxLength={300}
            />
          </label>
          <div>
            <button className="btn alt">Save profile</button>
          </div>
        </form>
      </section>
      <section className="panel stack">
        <h2>Your courses</h2>
        {!view.drafts.length && (
          <p>
            Create a draft to add lessons, prices and resources before
            submitting it for review.
          </p>
        )}
        {view.drafts.map((d) => (
          <article key={d.id} className="stack">
            <h3>
              <Link href={"/educator/courses/" + d.id}>
                {d.title || "Untitled draft"}
              </Link>
            </h3>
            <p>
              {d.stage === "published"
                ? d.listed
                  ? d.salesSuspended
                    ? "Published · sales suspended"
                    : "Published"
                  : "Delisted"
                : d.stage === "submitted"
                  ? "In review"
                  : d.stage === "rejected"
                    ? "Changes requested"
                    : "Draft"}
            </p>
            {d.stage === "published" && d.listed && (
              <>
                <Link href={"/courses/" + d.slug}>View published course</Link>
                <form action={manageCourse}>
                  <input type="hidden" name="op" value="revise" />
                  <input type="hidden" name="id" value={d.id} />
                  <input type="hidden" name="revision" value={d.revision} />
                  <button className="btn alt">Start a new edition</button>
                </form>
              </>
            )}
          </article>
        ))}
        <form action={manageCourse}>
          <input type="hidden" name="op" value="new" />
          <button className="btn">Create course draft</button>
        </form>
      </section>
    </section>
  );
}
