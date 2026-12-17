import { FragmentLink as Link } from "../../fragment-link";
import { notFound, redirect } from "next/navigation";
import {
  educatorView,
  marketClient,
  readMarketCourse,
} from "../../../lib/marketplace";
import { PendingSubmit } from "../../pending-submit";
import { CourseArtwork } from "../../course-artwork";
import { manageCourse } from "./actions";

export const dynamic = "force-dynamic";
export default async function Courses({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; view?: string }>;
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
  const query = await searchParams;
  const { status } = query;
  const profile = query.view === "profile";
  return (
    <section className="stack">
      <header className="stack">
        <Link className="inline-link" href="/educator">
          Educator dashboard
        </Link>
        <h1>{profile ? "My profile" : "Manage courses"}</h1>
        {status && (
          <p role="status">
            {status === "saved"
              ? "Changes saved."
              : "The requested change could not be saved."}
          </p>
        )}
      </header>
      {profile ? (
        <section className="panel stack">
          <h2>Your public educator profile</h2>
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
                placeholder="Describe your teaching experience and the topics you cover."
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
              <PendingSubmit className="btn alt" busy="Saving profile…">
                Save profile
              </PendingSubmit>
            </div>
          </form>
        </section>
      ) : (
        <section className="panel stack">
          <h2>Your courses</h2>
          <form action={manageCourse}>
            <input type="hidden" name="op" value="new" />
            <PendingSubmit busy="Creating course…">
              Create course draft
            </PendingSubmit>
          </form>
          {!view.drafts.length && (
            <p>
              Create a draft to add lessons, prices and resources before
              submitting it for review.
            </p>
          )}
          {await Promise.all(
            view.drafts.map(async (d) => {
              const course =
                d.slug && d.listed ? await readMarketCourse(d.slug) : null;
              return (
                <article key={d.id} className="panel stack educator-course-row">
                  <div className="educator-course-cover">
                    <CourseArtwork
                      source={
                        course?.cover
                          ? "/api/v1/marketplace/files/" + course.cover
                          : undefined
                      }
                    />
                  </div>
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
                  <Link className="btn alt" href={"/educator/courses/" + d.id}>
                    {d.stage === "draft" || d.stage === "rejected"
                      ? "Edit course"
                      : "View course details"}
                  </Link>
                  {d.stage === "published" && d.listed && (
                    <>
                      <Link href={"/courses/" + d.slug}>
                        View published course
                      </Link>
                      <form action={manageCourse}>
                        <input type="hidden" name="op" value="revise" />
                        <input type="hidden" name="id" value={d.id} />
                        <input
                          type="hidden"
                          name="revision"
                          value={d.revision}
                        />
                        <PendingSubmit
                          className="btn alt"
                          busy="Creating edition…"
                        >
                          Start a new edition
                        </PendingSubmit>
                      </form>
                    </>
                  )}
                </article>
              );
            }),
          )}
        </section>
      )}
    </section>
  );
}
