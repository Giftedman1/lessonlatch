import { SimulatedCheckout } from "../simulated-checkout";
import { LessonProgress } from "../lesson-progress";
import { readLessonProgress } from "../../lib/lesson-progress";
import { FragmentLink as Link } from "../fragment-link";
import { notFound, redirect } from "next/navigation";
import { CourseArtwork } from "../course-artwork";
import { ckb, dollars } from "../../lib/catalog";
import {
  marketClient,
  marketPart,
  readMarketCourse,
} from "../../lib/marketplace";

export async function MarketCourseOverview({
  slug,
  account,
  learner,
  email,
  sponsored,
}: {
  slug: string;
  account: readonly string[];
  learner?: string;
  email?: string;
  sponsored?: boolean;
}) {
  const course = await readMarketCourse(slug);
  if (!course) return null;
  const cents = course.parts.reduce((sum, p) => sum + BigInt(p.cents), 0n);
  const shannons = course.parts.reduce(
    (sum, p) => sum + BigInt(p.shannons),
    0n,
  );
  const offer = {
    title: course.title,
    checkpoints: course.parts
      .filter((p) => !p.preview)
      .map((p) => ({
        id: p.id,
        title: p.title,
        owned: account.includes(p.id),
        lessons: [],
      })),
  };
  const checkout =
    learner && sponsored
      ? {
          learnerId: learner,
          sponsored,
          courseId: course.id,
          course: offer,
          email,
          available: "0",
          returnTo: "/courses/" + slug,
        }
      : null;
  return (
    <section className="stack">
      <header className="panel stack">
        <p className="eyebrow">
          {course.category} · {course.difficulty}
        </p>
        <h1>{course.title}</h1>
        <p>{course.summary}</p>
        <p>By {course.educator}</p>
        <CourseArtwork
          source={
            course.cover
              ? "/api/v1/marketplace/files/" + course.cover
              : undefined
          }
        />
        <div className="row">
          <Link className="btn" href={"/courses/" + slug + "/preview"}>
            Read the free preview
          </Link>
        </div>
      </header>
      <section className="panel stack">
        <h2>Learning objectives</h2>
        <p className="market-prose">{course.objectives}</p>
        {course.bio && (
          <>
            <h3>About {course.educator}</h3>
            <p>{course.bio}</p>
          </>
        )}
        {course.expertise && <p>{course.expertise}</p>}
      </section>
      <section className="panel stack">
        <h2>Curriculum</h2>
        <p>
          Full course · {dollars(cents.toString())} reference price ·{" "}
          {ckb(shannons.toString())} sponsored Testnet principal
        </p>
        {checkout ? (
          offer.checkpoints.some((p) => !p.owned) && (
            <SimulatedCheckout {...checkout} upgrade={account.length > 0} />
          )
        ) : (
          <p role="status">
            {course.salesSuspended
              ? "New purchases are suspended for this course."
              : "Sponsored Testnet checkout is currently unavailable."}
          </p>
        )}
        {course.parts.map((p) => (
          <article className="stack" key={p.id}>
            <h3>{p.title}</h3>
            <p>{p.summary}</p>
            {p.preview ? (
              <Link href={"/courses/" + slug + "/preview"}>
                Read free preview
              </Link>
            ) : account.includes(p.id) ? (
              <Link href={"/courses/" + slug + "/learn/" + p.id}>
                Open purchased checkpoint
              </Link>
            ) : (
              <p>
                {dollars(p.cents)} reference price · {ckb(p.shannons)} sponsored
                Testnet principal
              </p>
            )}
            {checkout && !p.preview && !account.includes(p.id) && (
              <SimulatedCheckout {...checkout} checkpointId={p.id} />
            )}
          </article>
        ))}
      </section>
    </section>
  );
}

export async function MarketLesson({
  slug,
  checkpoint,
}: {
  slug: string;
  checkpoint?: string;
}) {
  const client = await marketClient();
  if (!client) notFound();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (
    checkpoint &&
    !user &&
    (!error || error.name === "AuthSessionMissingError")
  ) {
    const course = await readMarketCourse(slug);
    if (!course?.parts.some((part) => part.id === checkpoint && !part.preview))
      notFound();
    redirect(
      "/sign-in?next=" +
        encodeURIComponent("/courses/" + slug + "/learn/" + checkpoint),
    );
  }
  const partId =
    checkpoint ??
    (await readMarketCourse(slug))?.parts.find((p) => p.preview)?.id;
  if (!partId) notFound();
  const reply = await client.rpc("market_content", { slug, part: partId });
  const part = marketPart.safeParse(reply.data).data;
  if (reply.error || !part) notFound();
  const progress = user ? await readLessonProgress(partId) : null;
  return (
    <section className="stack">
      <header className="panel stack">
        <p className="eyebrow">
          {part.preview ? "Free preview" : "Purchased checkpoint"}
        </p>
        <h1>{part.partTitle}</h1>
        <p>{part.title}</p>
        <Link href={part.preview ? "/courses/" + slug : "/account"}>
          {part.preview ? "Course overview" : "My learning"}
        </Link>
      </header>
      {part.lessons.map((lesson, i) => (
        <article id={"lesson-" + (i + 1)} className="panel stack" key={i}>
          <h2>{lesson.title}</h2>
          <p className="market-prose">{lesson.body}</p>
          {progress && (
            <LessonProgress
              checkpoint={partId}
              lesson={"lesson-" + (i + 1)}
              completed={progress.some(
                (row) => row.lesson === "lesson-" + (i + 1) && row.completed,
              )}
            />
          )}
        </article>
      ))}
      {part.files.length > 0 && (
        <section className="panel stack">
          <h2>Downloads</h2>
          {part.files.map((f) => (
            <a key={f.id} href={"/api/v1/marketplace/files/" + f.id}>
              {f.name}
            </a>
          ))}
        </section>
      )}
    </section>
  );
}
