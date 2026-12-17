import { LessonProgress } from "./lesson-progress";
import { FragmentLink as Link } from "./fragment-link";
import type { ReactNode } from "react";
import type { accountData } from "../lib/account-data";
import type { readCatalog } from "../lib/catalog";
import {
  lessonHref,
  type CourseCheckpoint,
  type Curriculum,
  type CourseResource,
  type PublishedLesson,
} from "../lib/course-release";
import { dollars } from "../lib/money";
import { WorkspaceCurriculum } from "./workspace-curriculum";
import "./lesson-reader.css";

type Account = Awaited<ReturnType<typeof accountData>>;
type Course = Awaited<ReturnType<typeof readCatalog>>["courses"][number];

function ResourceList({
  assets,
  slug,
}: {
  assets: CourseResource[];
  slug: string;
}) {
  return (
    <ul className="lesson-resources">
      {assets.map((entry) => (
        <li key={entry.id}>
          <div>
            <a href={`/api/v1/courses/${slug}/resources/${entry.id}`}>
              {entry.label}
            </a>
            {entry.description && (
              <p className="muted micro">{entry.description}</p>
            )}
          </div>
          <span>{entry.format.toUpperCase()}</span>
        </li>
      ))}
    </ul>
  );
}

export function LearningWorkspace({
  curriculum,
  checkpoint,
  course,
  lessons,
  resources,
  access,
  account,
  result,
  complete,
  lessonProgress,
  supplement,
}: {
  curriculum: Curriculum;
  checkpoint: CourseCheckpoint;
  course?: Course;
  lessons: PublishedLesson[] | null;
  resources: CourseResource[];
  access: "allowed" | "unavailable" | "locked" | "sign_in";
  account: Account;
  result?: string;
  complete?: (form: FormData) => Promise<void>;
  lessonProgress?: string[];
  supplement?: (id: string) => ReactNode;
}) {
  const preview = checkpoint.key === curriculum.previewKey;
  const overview = "/courses/" + curriculum.course.slug;
  const current = lessonHref(curriculum, checkpoint.key);
  const owned = account?.library?.find(
    (entry) => entry.courseId === curriculum.course.id,
  );
  const pending = account?.activity?.find(
    (item) =>
      item.courseId === curriculum.course.id && item.status === "pending",
  );
  const completed = new Set(
    account?.progress
      ?.filter((item) => item.completed)
      .map((item) => item.checkpointId),
  );
  const isComplete = completed.has(checkpoint.id);
  const publicCheckpoint = course?.checkpoints.find(
    (item) => item.id === checkpoint.id,
  );
  const eligible = curriculum.parts.filter(
    (part) =>
      part.key === curriculum.previewKey ||
      owned?.checkpoints.some((item) => item.id === part.id),
  );
  const position = eligible.findIndex((part) => part.id === checkpoint.id);
  const previous = position > 0 ? eligible[position - 1] : undefined;
  const next = position >= 0 ? eligible[position + 1] : undefined;
  const sections = curriculum.parts.map((part) => {
    const active = part.id === checkpoint.id;
    const isOwned = owned?.checkpoints.some((item) => item.id === part.id);
    const isFree = part.key === curriculum.previewKey;
    return {
      id: part.id,
      title: part.title,
      href: lessonHref(curriculum, part.key),
      status: completed.has(part.id)
        ? "Checkpoint complete"
        : isFree
          ? "Free access"
          : isOwned
            ? account?.progress
              ? "Access granted · Not marked complete"
              : "Access granted · Progress unavailable"
            : account && !account.library
              ? "Access unavailable"
              : "Locked",
      active,
      lessons: active
        ? (lessons ?? []).map(({ id, title }) => ({ id, title }))
        : [],
    };
  });
  const solutions = resources.filter((item) => item.solution);
  const isVerifiedPending = pending?.pendingReason === "under_review";

  return (
    <div className="lesson-shell">
      <header className="workspace-heading stack">
        <nav className="row" aria-label="Learning navigation">
          <Link className="inline-link" href="/account">
            My learning
          </Link>
          <Link className="inline-link" href={overview}>
            Course overview
          </Link>
        </nav>
        <p className="muted workspace-course-title">
          {course?.title ?? curriculum.course.title}
        </p>
        <h1>{checkpoint.title}</h1>
        <p className="row workspace-meta">
          <span>{checkpoint.minutes} min</span>
          <span>
            {curriculum.parts.find((part) => part.id === checkpoint.id)?.lessons
              .length ?? 0}{" "}
            {curriculum.parts.find((part) => part.id === checkpoint.id)?.lessons
              .length === 1
              ? "lesson"
              : "lessons"}
          </span>
          {preview ? (
            <span className="tag">Free access</span>
          ) : owned?.fullCoverage ? (
            <span className="tag owned">All paid checkpoints unlocked</span>
          ) : (
            access === "allowed" && (
              <span className="tag owned">Access granted</span>
            )
          )}
          {isComplete && <span className="tag">Checkpoint complete</span>}
        </p>
      </header>
      <div className="lesson-grid">
        <WorkspaceCurriculum sections={sections} />
        {!lessons ? (
          <section className="panel lesson-article stack">
            <h2>
              {access === "locked"
                ? "This checkpoint is locked"
                : access === "sign_in"
                  ? "Sign in to read this checkpoint"
                  : "Lesson access is temporarily unavailable"}
            </h2>
            {publicCheckpoint && <p>{publicCheckpoint.summary}</p>}
            <ul>
              {curriculum.parts
                .find((part) => part.id === checkpoint.id)
                ?.lessons.map((lesson) => (
                  <li key={lesson.id}>{lesson.title}</li>
                ))}
            </ul>
            {publicCheckpoint && !publicCheckpoint.preview && (
              <p>{dollars(publicCheckpoint.cents)} reference price</p>
            )}
            {pending ? (
              <div className="notice">
                <strong>
                  {isVerifiedPending
                    ? "Purchase under review"
                    : "Purchase pending"}
                </strong>
                <p>Access is available once payment is verified.</p>
                <Link
                  className="inline-link"
                  href={"/account/payments/" + pending.purchaseId}
                >
                  Check payment status
                </Link>
              </div>
            ) : (
              <div className="row">
                {access === "sign_in" && (
                  <Link
                    className="btn"
                    href={"/sign-in?next=" + encodeURIComponent(current)}
                  >
                    Sign in
                  </Link>
                )}
                <Link className="btn alt" href={overview + "#" + checkpoint.id}>
                  {access === "locked"
                    ? "View checkpoint options"
                    : "Course overview"}
                </Link>
                {curriculum.previewHref && (
                  <Link className="inline-link" href={curriculum.previewHref}>
                    Open free preview
                  </Link>
                )}
              </div>
            )}
          </section>
        ) : (
          <div className="workspace-reading stack">
            {lessons.map((lesson, index) => (
              <section
                key={lesson.id}
                className="panel lesson-article stack"
                id={lesson.id}
                tabIndex={-1}
              >
                <p className="eyebrow">
                  Lesson {index + 1} of {lessons.length} · {lesson.minutes} min
                </p>
                <h2>{lesson.title}</h2>
                <div className="lesson-objectives">
                  <h3>Learning objectives</h3>
                  <ul>
                    {lesson.objectives.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                {lesson.explanation.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {lessonProgress && (
                  <LessonProgress
                    checkpoint={checkpoint.id}
                    lesson={lesson.id}
                    completed={lessonProgress.includes(lesson.id)}
                  />
                )}
                {supplement?.(lesson.id)}
                <div className="lesson-exercise">
                  <h3>Practical exercise</h3>
                  <ol>
                    {lesson.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
                <p>
                  <strong>Expected outcome.</strong> {lesson.outcome}
                </p>
                <p className="lesson-mistake">
                  <strong>Common mistake.</strong> {lesson.mistake}
                </p>
                <nav
                  className="workspace-step row"
                  aria-label={"Lesson " + (index + 1) + " navigation"}
                >
                  {index > 0 ? (
                    <a
                      className="inline-link"
                      href={"#" + lessons[index - 1]?.id}
                    >
                      Previous lesson
                    </a>
                  ) : (
                    previous && (
                      <Link
                        className="inline-link"
                        href={lessonHref(curriculum, previous.key)}
                      >
                        Previous checkpoint
                      </Link>
                    )
                  )}
                  {index < lessons.length - 1 ? (
                    <a className="btn alt" href={"#" + lessons[index + 1]?.id}>
                      Next lesson
                    </a>
                  ) : (
                    <a className="btn alt" href="#resources">
                      Resources and next steps
                    </a>
                  )}
                </nav>
              </section>
            ))}
            <section
              className="panel stack lesson-article"
              id="resources"
              tabIndex={-1}
            >
              <h2>Resources</h2>
              {resources.length > 0 ? (
                <ResourceList
                  slug={curriculum.course.slug}
                  assets={resources.filter((item) => !item.solution)}
                />
              ) : (
                <p className="muted">This checkpoint has no downloads.</p>
              )}
              {solutions.length > 0 && (
                <details className="lesson-solutions">
                  <summary>
                    Check your work: worked solutions and expected results
                  </summary>
                  <ResourceList
                    assets={solutions}
                    slug={curriculum.course.slug}
                  />
                </details>
              )}
            </section>
            <section
              className="panel stack lesson-article"
              id="completion"
              aria-labelledby="completion-title"
            >
              <h2 id="completion-title">Checkpoint progress</h2>
              {isComplete ? (
                <p className="tag">Checkpoint complete</p>
              ) : (
                <p className="muted">
                  {complete
                    ? "Mark the checkpoint complete after finishing its lessons and exercises."
                    : "Checkpoint progress is read-only."}
                </p>
              )}
              {result === "rejected" && (
                <p className="notice error" role="alert">
                  Progress could not be saved.
                </p>
              )}
              {result === "saved" && isComplete && (
                <p className="notice success" role="status">
                  Checkpoint progress saved.
                </p>
              )}
              <div className="row">
                {isComplete && lessons[0] && (
                  <a className="btn alt" href={"#" + lessons[0].id}>
                    Replay lessons
                  </a>
                )}
                {complete && !isComplete && !account && preview && (
                  <Link className="inline-link" href="/account#progress">
                    Sign in to save preview completion
                  </Link>
                )}
                {complete && !isComplete && account?.progress && (
                  <form action={complete}>
                    <input
                      type="hidden"
                      name="course"
                      value={curriculum.course.slug}
                    />
                    <input
                      type="hidden"
                      name="checkpoint"
                      value={checkpoint.id}
                    />
                    <input type="hidden" name="workspace" value="yes" />
                    <button className="btn" type="submit">
                      Mark checkpoint complete
                    </button>
                  </form>
                )}
                {account && !account.progress && (
                  <p className="muted">Progress is temporarily unavailable.</p>
                )}
                {next ? (
                  <Link
                    className="btn alt"
                    href={lessonHref(curriculum, next.key)}
                  >
                    Next checkpoint
                  </Link>
                ) : (
                  <Link className="inline-link" href={overview}>
                    {preview
                      ? "Explore the remaining checkpoints"
                      : "Return to course overview"}
                  </Link>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
