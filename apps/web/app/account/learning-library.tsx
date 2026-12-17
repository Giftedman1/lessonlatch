import { CourseArtwork } from "../course-artwork";
import { FragmentLink as Link } from "../fragment-link";
import type { accountData } from "../../lib/account-data";
import type { readCatalog } from "../../lib/catalog";
import {
  continuationCheckpoint,
  lessonHref,
  preferredContinuation,
  type Curriculum,
} from "../../lib/course-release";
import { ckb, dollars, remaining } from "../../lib/money";
import { ReplayAsset } from "./replay-asset";
import "./learning-library.css";

type Account = NonNullable<Awaited<ReturnType<typeof accountData>>>;
type Courses = Awaited<ReturnType<typeof readCatalog>>["courses"];

export function LearningLibrary({
  account,
  courses,
  curricula,
  authored,
}: {
  account: Pick<Account, "library" | "progress" | "activity">;
  courses: Courses;
  curricula: Curriculum[];
  authored: { courseId: string; slug: string; checkpointId: string }[];
}) {
  const { library, progress, activity } = account;
  const completed = new Set(
    progress?.filter((item) => item.completed).map((item) => item.checkpointId),
  );
  const items = library?.map((entry) => {
    const course = courses.find((item) => item.id === entry.courseId);
    const curriculum = curricula.find(
      (item) => item.course.id === entry.courseId,
    );
    const profile = curriculum?.profile;
    const first = curriculum
      ? continuationCheckpoint(curriculum, entry.checkpoints, completed)
      : undefined;
    const lesson = first?.lessons[0];
    const ownedRelease = authored.find(
      (route) => route.courseId === entry.courseId,
    );
    const courseHref = ownedRelease
      ? "/courses/" + ownedRelease.slug + "/learn/" + ownedRelease.checkpointId
      : course
        ? "/courses/" + course.slug
        : undefined;
    const href =
      first && curriculum ? lessonHref(curriculum, first.key) : courseHref;
    const done = entry.checkpoints.filter((item) =>
      completed.has(item.id),
    ).length;
    const allComplete = Boolean(
      progress &&
      entry.fullCoverage &&
      done > 0 &&
      done === entry.checkpoints.length,
    );
    const label = !progress
      ? first
        ? "Continue " + first.title
        : "Open course"
      : allComplete || (done === entry.checkpoints.length && done > 0)
        ? "Review lessons"
        : done === 0
          ? "Start learning"
          : first
            ? "Continue " + first.title
            : "Open course";
    return {
      entry,
      course,
      profile,
      curriculum,
      first,
      lesson,
      courseHref,
      href,
      done,
      allComplete,
      label,
      title: curriculum?.course.title ?? entry.title,
    };
  });
  const featured = preferredContinuation(items ?? [], completed);
  const pending = activity?.filter((order) => order.status === "pending");

  return (
    <section
      id="library"
      className="learner-library stack"
      aria-labelledby="library-title"
    >
      <h2 id="library-title">My learning library</h2>
      {!items ? (
        <p className="notice" role="status">
          Your course library is temporarily unavailable. You can still open the
          catalogue.
        </p>
      ) : featured ? (
        <article className="learner-feature learner-continuation">
          <div className="stack">
            <p className="eyebrow">
              {featured.allComplete
                ? "Revisit your course"
                : "Continue learning"}
            </p>
            <h3>{featured.title}</h3>
            {featured.first && (
              <p>
                {featured.first.title}
                {featured.lesson && (
                  <span className="muted"> · {featured.lesson.title}</span>
                )}
              </p>
            )}
            <div>
              <Link className="btn" href={featured.href!}>
                {featured.label}
              </Link>
            </div>
          </div>
        </article>
      ) : (
        items.length === 0 && (
          <article className="learner-feature learner-empty">
            <div className="stack">
              <h3>
                {pending?.length
                  ? "Your course access is being verified"
                  : "Find something you’d like to learn"}
              </h3>
              <p className="muted">
                {pending?.length
                  ? "You can read the free preview while we verify your purchase."
                  : "Start with a free preview. Purchased checkpoints will appear in your library."}
              </p>
              <div className="row">
                <Link className="btn" href="/catalogue">
                  Explore courses
                </Link>
                {courses.length > 0 && (
                  <Link className="btn alt" href="/catalogue?preview=free">
                    Find a free preview
                  </Link>
                )}
              </div>
            </div>
          </article>
        )
      )}
      {!items && (
        <Link className="inline-link" href="/catalogue">
          Explore courses
        </Link>
      )}
      {(Boolean(items?.length) || Boolean(pending?.length)) && (
        <section className="stack" aria-labelledby="my-courses-title">
          <h2 id="my-courses-title">My courses</h2>
          {items?.map(
            ({
              entry,
              course,
              profile,
              curriculum,
              courseHref,
              done,
              allComplete,
              title,
            }) => (
              <article className="panel learner-course" key={entry.courseId}>
                {profile && (
                  <CourseArtwork
                    source={profile.artwork.source}
                    variant={profile.artwork.variant}
                    compact
                  />
                )}
                <div className="stack">
                  <h3>{title}</h3>
                  {authored
                    .filter((route) => route.courseId === entry.courseId)
                    .map((route) => (
                      <Link
                        key={route.checkpointId}
                        href={
                          "/courses/" +
                          route.slug +
                          "/learn/" +
                          route.checkpointId
                        }
                      >
                        {entry.checkpoints.find(
                          (cp) => cp.id === route.checkpointId,
                        )?.title ?? "Open purchased checkpoint"}
                      </Link>
                    ))}
                  <div className="row">
                    <span className="tag owned">
                      {entry.fullCoverage
                        ? "All paid checkpoints unlocked"
                        : `${entry.checkpoints.length} purchased ${entry.checkpoints.length === 1 ? "checkpoint" : "checkpoints"}`}
                    </span>
                    {allComplete && (
                      <span className="tag">
                        All paid checkpoints marked complete
                      </span>
                    )}
                  </div>
                  {progress && (
                    <div className="learner-progress">
                      <p>
                        {done} of {entry.checkpoints.length} purchased
                        checkpoints completed
                      </p>
                      {entry.checkpoints.length > 0 && (
                        <progress
                          className="editorial-progress"
                          aria-label="Completed purchased checkpoints"
                          max={entry.checkpoints.length}
                          value={done}
                        />
                      )}
                    </div>
                  )}
                  <p className="micro muted">
                    {dollars(entry.referenceCreditCents)} credit toward the full
                    course
                    {!entry.fullCoverage &&
                      (entry.fullCents ?? course?.fullCents) && (
                        <>
                          {" "}
                          ·{" "}
                          {dollars(
                            remaining(
                              (entry.fullCents ?? course?.fullCents)!,
                              entry.referenceCreditCents,
                            ),
                          )}{" "}
                          remaining reference price
                          {(entry.fullShannons ?? course?.fullShannons) && (
                            <>
                              {" "}
                              ·{" "}
                              {ckb(
                                remaining(
                                  (entry.fullShannons ?? course?.fullShannons)!,
                                  entry.settlementCreditShannons,
                                ),
                              )}{" "}
                              Testnet
                            </>
                          )}
                        </>
                      )}
                  </p>
                  <ul className="learner-checkpoints">
                    {entry.checkpoints.map((cp) => {
                      const part =
                        curriculum?.course.id === entry.courseId
                          ? curriculum.parts.find((item) => item.id === cp.id)
                          : undefined;
                      return (
                        <li key={cp.id}>
                          {part && curriculum ? (
                            <Link
                              className="inline-link"
                              href={lessonHref(curriculum, part.key)}
                            >
                              {cp.title}
                            </Link>
                          ) : (
                            cp.title
                          )}
                          {progress && (
                            <span className="muted micro">
                              {" "}
                              ·{" "}
                              {completed.has(cp.id)
                                ? "Complete"
                                : "Available to study"}
                            </span>
                          )}
                          {cp.assetIds
                            .filter(
                              (asset) =>
                                !part ||
                                asset ===
                                  "2912c174-694c-4362-9505-795b74f1ac47",
                            )
                            .map((asset) => (
                              <ReplayAsset key={asset} assetId={asset} />
                            ))}
                        </li>
                      );
                    })}
                  </ul>
                  <div className="row">
                    {courseHref && (
                      <Link className="inline-link" href={courseHref}>
                        {entry.fullCoverage
                          ? "Course overview"
                          : "View remaining checkpoints"}
                      </Link>
                    )}
                    {entry.receipts.map((id, index) => (
                      <Link
                        className="inline-link micro"
                        key={id}
                        href={"/account/receipts/" + id}
                      >
                        View receipt
                        {entry.receipts.length > 1 ? " " + (index + 1) : ""}
                      </Link>
                    ))}
                  </div>
                </div>
              </article>
            ),
          )}
          {pending?.map((order) => (
            <article
              className="panel stack learner-pending"
              key={order.purchaseId}
            >
              <p className="eyebrow">
                {order.pendingReason === "under_review"
                  ? "Purchase under review"
                  : "Purchase pending"}
              </p>
              <h3>{order.title}</h3>
              <p className="muted">
                Access for {order.item} is available after payment is verified.
              </p>
              <Link
                className="inline-link"
                href={"/account/payments/" + order.purchaseId}
              >
                Check payment status
              </Link>
            </article>
          ))}
        </section>
      )}
      {!activity && (
        <p className="notice" role="status">
          Purchase verification status is temporarily unavailable.
        </p>
      )}
    </section>
  );
}
