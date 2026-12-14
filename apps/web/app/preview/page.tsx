import Link from "next/link";
import { readCatalog } from "../../lib/catalog";
import { Art } from "../ledger";
import { LessonReader } from "../lesson-reader";
import { readCourseRelease } from "../../lib/course-release";
import { flagshipCourse } from "../../lib/course-registry";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const release = await readCourseRelease(flagshipCourse.slug);
  const title = release
    ? `${release.course.title}: free preview`
    : "Free course preview";
  const description =
    "Try the opening lesson and explore what the course teaches before choosing a checkpoint.";
  return { title, description, openGraph: { title, description } };
}
export default async function Preview({
  searchParams,
}: {
  searchParams: Promise<{ progress?: string }>;
}) {
  const [release, query] = await Promise.all([
    readCourseRelease(flagshipCourse.slug),
    searchParams,
  ]);
  const preview = release?.checkpoints.find(
    (item) => item.key === release.previewKey,
  );
  if (release && preview)
    return (
      <LessonReader
        release={release}
        checkpoint={preview}
        result={query.progress}
      />
    );
  const { courses } = await readCatalog();
  const course = courses.find((entry) => entry.slug === flagshipCourse.slug);
  return (
    <article className="stack">
      <div className="panel hero">
        <div className="stack">
          <p className="eyebrow">Free preview</p>
          <h1>Customer Churn Analysis</h1>
          <p className="muted">
            Investigate why customers leave using synthetic subscription data.
            Compare patterns before proposing a retention experiment.
          </p>
        </div>
        <Art name="preparation" />
      </div>
      <section className="split two">
        <div className="panel stack">
          <h2>Try the opening exercise</h2>
          <p>
            Compare a short-tenure customer with several support contacts
            against a long-tenure customer with none. List two plausible
            explanations and the additional data needed to test them.
          </p>
          <Link className="inline-link" href="/account#progress">
            Open My learning to save preview completion →
          </Link>
        </div>
        <div className="panel stack sand">
          <h2>Choose your next checkpoint</h2>
          <p className="muted">
            Every paid checkpoint is available separately. Purchases contribute
            to the full course price and can be replayed.
          </p>
          {course && (
            <div>
              <Link className="btn" href={"/courses/" + course.slug}>
                View checkpoints
              </Link>
            </div>
          )}
        </div>
      </section>
    </article>
  );
}
