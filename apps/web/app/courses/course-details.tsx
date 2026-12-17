import { accountWritesEnabled } from "../../lib/config";
import { budgetAccountHref } from "../../lib/learning-budget";
import { marketplaceEnabled } from "../../lib/public-auth";
import { CourseArtwork } from "../course-artwork";
import { FragmentLink as Link } from "../fragment-link";
import type { accountData } from "../../lib/account-data";
import type { readCatalog } from "../../lib/catalog";
import { courseDuration } from "../../lib/course-profile";
import type { CourseCheckout } from "../../lib/course-checkout";
import {
  lessonHref,
  type CourseRelease,
  type Curriculum,
} from "../../lib/course-release";
import { CourseOwnership } from "../course-ownership";
import { Price } from "../ledger";
import { ReplayAsset } from "../account/replay-asset";
import { completeOwnedCheckpoint } from "../account/actions";
import { SimulatedCheckout } from "../simulated-checkout";

type Course = Awaited<ReturnType<typeof readCatalog>>["courses"][number];

export function CourseDetails({
  course,
  account,
  release,
  curriculum,
  checkout,
  published,
  progress,
  budgetSaved,
  sponsored,
}: {
  course: Course;
  account: Awaited<ReturnType<typeof accountData>>;
  release: CourseRelease | null;
  curriculum?: Curriculum | null;
  checkout: CourseCheckout;
  published: boolean;
  progress?: string;
  budgetSaved?: boolean;
  sponsored?: boolean;
}) {
  const profile = curriculum?.profile;
  const title = curriculum?.course.title ?? course.title;
  const entry = account?.library?.find((item) => item.courseId === course.id);
  const paid = course.checkpoints.filter((cp) => !cp.preview);
  const offerCourse = {
    title,
    cover: profile?.artwork.source,
    checkpoints: paid.map((cp) => ({
      id: cp.id,
      title: cp.title,
      owned: entry?.checkpoints.some((item) => item.id === cp.id) ?? false,
      lessons:
        curriculum?.parts
          .find((part) => part.id === cp.id)
          ?.lessons.map((lesson) => lesson.title) ?? [],
    })),
  };
  const previewHref = curriculum?.previewHref;
  const hasPreview = Boolean(
    previewHref && course.checkpoints.some((cp) => cp.preview),
  );
  const pending = account?.activity?.find(
    (order) => order.courseId === course.id && order.status === "pending",
  );
  const statusReady = Boolean(account?.activity && account.library);
  const known = !account || Boolean(account.library);
  const checkoutAvailable = checkout === "simulation" || checkout === "pudge";
  const canPurchase = Boolean(
    account && checkoutAvailable && statusReady && !pending,
  );
  const returnTo = "/courses/" + course.slug;
  const signIn = "/sign-in?next=" + encodeURIComponent(returnTo);
  const completion = new Set(
    account?.progress
      ?.filter((item) => item.completed)
      .map((item) => item.checkpointId),
  );
  const publishedLessons =
    release?.course.id === course.id ? release.checkpoints : [];
  const ownedLessons = publishedLessons.filter((lesson) =>
    entry?.checkpoints.some((cp) => cp.id === lesson.id),
  );
  const nextLesson =
    ownedLessons.find((lesson) => !completion.has(lesson.id)) ??
    ownedLessons[0];

  return (
    <div className="course-details">
      <nav aria-label="Breadcrumb" className="course-breadcrumb">
        <Link href="/catalogue" className="inline-link">
          ← Explore courses
        </Link>
      </nav>
      <section
        className={
          "course-detail-hero" + (profile ? "" : " course-detail-hero-text")
        }
      >
        <div className="course-detail-intro">
          <p className="course-educator">By {course.educator}</p>
          <h1>{title}</h1>
          <p className="course-lede">{course.summary}</p>
          <ul className="course-facts" aria-label="Course information">
            {profile && (
              <>
                <li>
                  {courseDuration(
                    curriculum!.parts.reduce(
                      (sum, part) => sum + part.minutes,
                      0,
                    ),
                  )}
                  {profile.study && " guided learning"}
                </li>
                <li>
                  {curriculum!.parts.reduce(
                    (sum, part) => sum + part.lessons.length,
                    0,
                  )}{" "}
                  lessons
                </li>
              </>
            )}
            {hasPreview && <li>Free preview</li>}
            <li>
              {paid.length} paid{" "}
              {paid.length === 1 ? "checkpoint" : "checkpoints"}
            </li>
          </ul>
          {profile?.study && (
            <p className="micro muted">
              {profile.study.overview} {profile.study.independentWork}
            </p>
          )}
          {profile && (
            <p className="micro muted">{profile.tools.join(" · ")}</p>
          )}
          <div className="row">
            {nextLesson && (
              <Link className="btn" href={lessonHref(release!, nextLesson.key)}>
                Continue learning
              </Link>
            )}
            {hasPreview && (
              <Link
                className={nextLesson ? "btn alt" : "btn"}
                href={previewHref!}
              >
                Open free preview
              </Link>
            )}
            <a href="#curriculum" className="inline-link">
              View curriculum
            </a>
          </div>
        </div>
        {profile && (
          <figure className="course-hero-visual">
            <CourseArtwork
              source={profile.artwork.source}
              variant={profile.artwork.variant}
            />
            {profile.artwork.caption && (
              <figcaption>{profile.artwork.caption}</figcaption>
            )}
          </figure>
        )}
      </section>

      {progress === "saved" && (
        <p className="notice success" role="status">
          Checkpoint progress saved.
        </p>
      )}
      {progress === "rejected" && (
        <p className="notice error" role="alert">
          Checkpoint progress could not be saved.
        </p>
      )}
      {account && !statusReady && (
        <p className="notice warning" role="status">
          Ownership or payment status is temporarily unavailable.
        </p>
      )}
      {pending && (
        <aside
          className="notice warning course-pending"
          aria-label="Current purchase status"
        >
          <strong>
            {pending.pendingReason === "under_review"
              ? "Purchase under review"
              : "Purchase pending"}
          </strong>
          <p>
            A purchase for this course is still being verified. Please wait
            before making another purchase.
          </p>
          <Link
            href={"/account/payments/" + pending.purchaseId}
            className="inline-link"
          >
            Check payment status
          </Link>
        </aside>
      )}

      <div className="course-detail-grid">
        <aside
          className="course-detail-aside"
          aria-label="Course access and pricing"
        >
          {canPurchase && !entry?.fullCoverage && (
            <p className="micro muted">
              {checkout === "simulation"
                ? "Simulated checkout. No Testnet payment is sent."
                : "Actual Fiber Testnet checkout."}
            </p>
          )}
          {course.learnToOwn && (
            <CourseOwnership
              checkpoints={paid.map((cp) => ({
                ...cp,
                owned: entry?.checkpoints.some((item) => item.id === cp.id),
              }))}
              fullCents={entry?.fullCents ?? course.fullCents}
              fullShannons={entry?.fullShannons ?? course.fullShannons}
              creditCents={entry?.referenceCreditCents}
              creditShannons={entry?.settlementCreditShannons}
              known={known}
              full={entry?.fullCoverage}
              action={
                entry?.fullCoverage ? undefined : !account && published ? (
                  <div>
                    <Link href={signIn} className="btn dark">
                      Sign in to check eligibility
                    </Link>
                  </div>
                ) : canPurchase && account ? (
                  <SimulatedCheckout
                    sponsored={sponsored}
                    courseId={course.id}
                    learnerId={account.userId}
                    course={offerCourse}
                    email={account.email}
                    authorized={
                      account.budget ? account.budget.authorized : undefined
                    }
                    available={account.available}
                    returnTo={returnTo}
                    upgrade={Boolean(entry)}
                  />
                ) : undefined
              }
            />
          )}
          {account &&
            !marketplaceEnabled() &&
            !entry?.fullCoverage &&
            !pending && (
              <Link className="inline-link" href={budgetAccountHref(returnTo)}>
                Manage learning budget
              </Link>
            )}
          {account &&
            !checkoutAvailable &&
            !pending &&
            !entry?.fullCoverage && (
              <p className="course-paused micro muted">
                {checkout === "actual-out-of-scope"
                  ? "Actual Fiber checkout is unavailable for this course."
                  : checkout === "ineligible"
                    ? "Checkout is unavailable for this account."
                    : account.checkoutMode === "simulation"
                      ? "Simulated checkout is paused."
                      : "Testnet checkout is paused."}{" "}
                You can still open free previews and lessons you own.
              </p>
            )}
        </aside>

        <div className="course-detail-main">
          {profile && (
            <>
              <section
                className="course-outcomes"
                aria-labelledby="course-outcomes"
              >
                <h2 id="course-outcomes">What you’ll learn</h2>
                <ul>
                  {profile.outcomes.map((outcome) => (
                    <li key={outcome}>{outcome}</li>
                  ))}
                </ul>
              </section>
              <section
                className="course-fit"
                aria-label="Who the course is for and prerequisites"
              >
                <div>
                  <h2>Who this course is for</h2>
                  <p>{profile.audience}</p>
                </div>
                <div>
                  <h2>Prerequisites</h2>
                  <p>{profile.prerequisites}</p>
                </div>
              </section>
            </>
          )}

          <section
            id="curriculum"
            className="course-curriculum"
            aria-labelledby="curriculum-heading"
          >
            <h2 id="curriculum-heading">Course curriculum</h2>
            {budgetSaved && account && (
              <p role="status" className="notice success">
                Learning budget saved. Review a fresh quote before confirming
                your purchase.
              </p>
            )}
            <p className="muted">
              Preview the opening lesson and explore the paid checkpoints.
              Purchases unlock lessons. Learning progress is tracked separately.
            </p>
            <ol>
              {course.checkpoints.map((cp) => {
                const owned = entry?.checkpoints.find(
                  (item) => item.id === cp.id,
                );
                const lesson = publishedLessons.find(
                  (item) => item.id === cp.id,
                );
                const timing = curriculum?.parts.find(
                  (item) => item.id === cp.id,
                );
                return (
                  <li key={cp.id}>
                    <article className="course-curriculum-item" id={cp.id}>
                      <div className="course-curriculum-copy">
                        <div className="row course-status-tags">
                          <span className={owned ? "tag owned" : "tag"}>
                            {owned
                              ? "✓ Owned"
                              : cp.preview
                                ? "Free preview"
                                : !known
                                  ? "Ownership unavailable"
                                  : "Available checkpoint"}
                          </span>
                          {completion.has(cp.id) && (
                            <span className="tag course-completed">
                              ✓{" "}
                              {cp.preview
                                ? "Preview complete"
                                : "Checkpoint complete"}
                            </span>
                          )}
                        </div>
                        <h3>{cp.title}</h3>
                        {timing && (
                          <p className="micro muted">
                            {courseDuration(timing.minutes)} ·{" "}
                            {timing.lessons.length}{" "}
                            {timing.lessons.length === 1 ? "lesson" : "lessons"}
                          </p>
                        )}
                        <p>{cp.summary}</p>
                        {cp.guidance.map((note) => (
                          <p className="micro muted" key={note}>
                            {note}
                          </p>
                        ))}
                      </div>
                      <div className="course-curriculum-actions">
                        {cp.preview ? (
                          hasPreview && (
                            <Link href={previewHref!} className="btn alt">
                              Try the preview
                            </Link>
                          )
                        ) : owned ? (
                          <>
                            {lesson && (
                              <Link
                                className="btn alt"
                                href={lessonHref(release!, lesson.key)}
                              >
                                {completion.has(cp.id)
                                  ? "Replay lessons"
                                  : "Open lessons"}
                              </Link>
                            )}
                            {owned.assetIds
                              .filter(
                                (asset) =>
                                  !lesson ||
                                  asset ===
                                    "2912c174-694c-4362-9505-795b74f1ac47",
                              )
                              .map((id) => (
                                <ReplayAsset assetId={id} key={id} />
                              ))}
                            {accountWritesEnabled() &&
                              !completion.has(cp.id) && (
                                <>
                                  <form action={completeOwnedCheckpoint}>
                                    <input
                                      type="hidden"
                                      name="checkpoint"
                                      value={cp.id}
                                    />
                                    <input
                                      type="hidden"
                                      name="course"
                                      value={course.slug}
                                    />
                                    <button
                                      className="inline-link"
                                      type="submit"
                                    >
                                      Mark checkpoint complete
                                    </button>
                                  </form>
                                </>
                              )}
                          </>
                        ) : (
                          <>
                            <Price cents={cp.cents} shannons={cp.shannons} />
                            {canPurchase && account && (
                              <SimulatedCheckout
                                sponsored={sponsored}
                                courseId={course.id}
                                learnerId={account.userId}
                                checkpointId={cp.id}
                                course={offerCourse}
                                email={account.email}
                                authorized={
                                  account.budget
                                    ? account.budget.authorized
                                    : undefined
                                }
                                available={account.available}
                                returnTo={returnTo}
                              />
                            )}
                          </>
                        )}
                      </div>
                    </article>
                  </li>
                );
              })}
            </ol>
          </section>

          {profile && (
            <section
              className="panel course-project"
              aria-labelledby="course-project"
            >
              <h2 id="course-project">Build a portfolio project</h2>
              <p>{profile.project}</p>
              <ol
                className="course-deliverables"
                aria-label="Project deliverables"
              >
                {profile.deliverables.map((deliverable) => (
                  <li key={deliverable.label}>
                    <strong>{deliverable.label}</strong>
                    <p>{deliverable.text}</p>
                  </li>
                ))}
              </ol>
              <h3>Learning resources</h3>
              <p>{profile.resources}</p>
              {hasPreview && (
                <Link href={previewHref!} className="inline-link">
                  Explore the free preview
                </Link>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
