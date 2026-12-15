import { checkoutSandbox } from "@lessonlatch/database/checkout-sandbox";
import { CourseArtwork } from "../course-artwork";
import Link from "next/link";
import { courseDuration } from "../../lib/course-profile";
import type { DiscoveryCourse } from "../../lib/discovery";
import type { EducatorEarnings } from "../../lib/educator";
import { ckb, dollars } from "../../lib/money";
import { signOut } from "../account/actions";
import "./educator.css";

type Report = { kind: "testnet" | "simulated"; totals?: EducatorEarnings };
const reportName = {
  testnet: "Fiber Testnet settlements",
  simulated:
    checkoutSandbox().mode === "sandbox"
      ? "Simulated demo sales"
      : "Historical simulated sales",
} as const;
const purchaseTypes = [
  ["Checkpoint purchases", "checkpointPurchases"],
  ["Learn-to-Own upgrades", "upgrades"],
  ["Direct full-course purchases", "fullCoursePurchases"],
] as const;

function RevenueSummary({ report }: { report: Report }) {
  const { kind, totals } = report;
  return (
    <article
      className="panel stack educator-revenue"
      id={kind}
      aria-labelledby={kind + "-title"}
    >
      <header className="stack">
        <h3 id={kind + "-title"}>{reportName[kind]}</h3>
        <p className="muted">
          {kind === "testnet"
            ? "Verified settlements on the demonstration network."
            : "Simulated settlements. No funds moved."}
        </p>
      </header>
      {!totals ? (
        <p className="notice" role="status">
          This sales report is temporarily unavailable.
        </p>
      ) : (
        <>
          {totals.settlements === 0 && (
            <p className="muted">No verified purchases in this mode yet.</p>
          )}
          <dl className="educator-counts">
            <div>
              <dt>Purchasing learners</dt>
              <dd>{totals.uniqueLearners}</dd>
            </div>
            <div>
              <dt>Verified purchases</dt>
              <dd>{totals.settlements}</dd>
            </div>
          </dl>
          <table className="educator-revenue-table" role="table">
            <caption className="sr-only">
              {reportName[kind]} revenue attribution
            </caption>
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">
                  Attribution
                </th>
                <th scope="col" role="columnheader">
                  USD reference
                </th>
                <th scope="col" role="columnheader">
                  {kind === "testnet" ? "Testnet CKB" : "Simulated CKB"}
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              <tr role="row">
                <th scope="row" role="rowheader">
                  Gross recorded sales
                </th>
                <td role="cell">
                  <span className="educator-unit" aria-hidden="true">
                    USD reference
                  </span>
                  {dollars(totals.grossCents)}
                </td>
                <td role="cell">
                  <span className="educator-unit" aria-hidden="true">
                    {kind === "testnet" ? "Testnet" : "Simulated"}
                  </span>
                  {ckb(totals.grossShannons)}
                </td>
              </tr>
              <tr role="row">
                <th scope="row" role="rowheader">
                  Illustrative platform share{" "}
                  <span className="muted">(12%)</span>
                </th>
                <td role="cell">
                  <span className="educator-unit" aria-hidden="true">
                    USD reference
                  </span>
                  {dollars(totals.illustrativeCommissionCents)}
                </td>
                <td role="cell">
                  <span className="educator-unit" aria-hidden="true">
                    {kind === "testnet" ? "Testnet" : "Simulated"}
                  </span>
                  {ckb(totals.illustrativeCommissionShannons)}
                </td>
              </tr>
              <tr role="row">
                <th scope="row" role="rowheader">
                  Illustrative educator share{" "}
                  <span className="muted">(88%)</span>
                </th>
                <td role="cell">
                  <span className="educator-unit" aria-hidden="true">
                    USD reference
                  </span>
                  {dollars(totals.hypotheticalNetCents)}
                </td>
                <td role="cell">
                  <span className="educator-unit" aria-hidden="true">
                    {kind === "testnet" ? "Testnet" : "Simulated"}
                  </span>
                  {ckb(totals.hypotheticalNetShannons)}
                </td>
              </tr>
            </tbody>
          </table>
        </>
      )}
    </article>
  );
}

function PublishedCourses({
  owned,
  catalogue,
}: {
  owned: EducatorEarnings["courses"];
  catalogue?: DiscoveryCourse[];
}) {
  if (!owned.length)
    return <p className="panel muted">No published courses yet.</p>;
  return (
    <div className="stack">
      {owned.map(({ slug, title }) => {
        const course = catalogue?.find((entry) => entry.slug === slug);
        const paid = course?.checkpoints.filter((part) => !part.preview);
        return (
          <article className="panel stack educator-course" key={slug}>
            <header className="educator-course-header">
              {course?.cover && (
                <CourseArtwork
                  source={course.cover}
                  variant={course.artworkVariant}
                  compact
                />
              )}
              <div className="stack">
                <span className="tag owned">Published</span>
                <h3>{course?.displayTitle ?? title}</h3>
                {course && (
                  <p className="muted">
                    {[
                      course.minutes && courseDuration(course.minutes),
                      course.lessons && course.lessons + " lessons",
                      paid && paid.length + " paid checkpoints",
                      course.previewHref && "Free preview available",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
                <div className="row">
                  {course && (
                    <Link className="inline-link" href={"/courses/" + slug}>
                      View course page
                    </Link>
                  )}
                  {course?.previewHref && (
                    <Link className="inline-link" href={course.previewHref}>
                      Open free preview
                    </Link>
                  )}
                </div>
              </div>
            </header>
            {course ? (
              <div className="stack">
                <h4>Checkpoint structure</h4>
                <table>
                  <caption className="sr-only">
                    {course.displayTitle} checkpoint prices
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Checkpoint</th>
                      <th scope="col">Lessons</th>
                      <th scope="col">Reference price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {course.checkpoints.map((part) => (
                      <tr key={part.id}>
                        <th scope="row">{part.title}</th>
                        <td>{course.lessonCounts?.[part.id] ?? "—"}</td>
                        <td>{part.preview ? "Free" : dollars(part.cents)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" colSpan={2}>
                        Full course
                      </th>
                      <td>{dollars(course.fullCents)}</td>
                    </tr>
                  </tfoot>
                </table>
                {course.learnToOwn && (
                  <p className="micro muted">
                    Learners can buy checkpoints independently. Eligible
                    purchases earn credit toward the price of the full course.
                  </p>
                )}
              </div>
            ) : (
              <p className="notice" role="status">
                Course details are temporarily unavailable.
              </p>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function EducatorDashboard({
  email,
  catalogue,
  modes,
}: {
  email?: string;
  catalogue?: DiscoveryCourse[];
  modes: Report[];
}) {
  const available = modes.some(({ totals }) => totals !== undefined);
  const owned = [
    ...new Map(
      modes
        .flatMap(({ totals }) => totals?.courses ?? [])
        .map((course) => [course.slug, course]),
    ).values(),
  ];
  return (
    <div className="educator-shell stack">
      <header className="educator-header stack">
        <h1>Educator workspace</h1>
        {email && (
          <p className="muted educator-identity">
            Signed in as <strong>{email}</strong>.
          </p>
        )}
        <nav
          className="row educator-nav"
          aria-label="Educator workspace sections"
        >
          <Link className="inline-link" href="#courses">
            Published courses
          </Link>
          <Link className="inline-link" href="#revenue">
            Revenue attribution
          </Link>
          <Link className="inline-link" href="#sales">
            Settled purchases by type
          </Link>
          <Link className="inline-link" href="/account">
            My learning
          </Link>
          <form action={signOut}>
            <button className="inline-link" type="submit">
              Sign out
            </button>
          </form>
        </nav>
      </header>
      <section id="revenue" className="stack" aria-labelledby="revenue-title">
        <h2 id="revenue-title">Revenue attribution</h2>
        <p className="muted">
          The reports use recorded receipt values. The 12% platform share and
          88% educator share are illustrative. USD figures are reference prices.
          The demo does not pay out to educators or transfer platform fees.
        </p>
        {available && (
          <div className="educator-reports">
            {modes.map((report) => (
              <RevenueSummary key={report.kind} report={report} />
            ))}
          </div>
        )}
      </section>
      <section id="courses" className="stack" aria-labelledby="courses-title">
        <h2 id="courses-title">Published courses</h2>
        {available && <PublishedCourses owned={owned} catalogue={catalogue} />}
      </section>
      <section id="sales" className="stack" aria-labelledby="sales-title">
        <h2 id="sales-title">Settled purchases by type</h2>
        {!available ? (
          <p className="notice" role="status">
            Purchase reporting is temporarily unavailable.
          </p>
        ) : (
          <>
            <p className="muted">
              Counts are totals for each reporting mode. Each upgrade counts
              once, even when it unlocks several checkpoints.
            </p>
            <div className="panel">
              <table>
                <caption className="sr-only">
                  Settled purchases by type and mode
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Purchase type</th>
                    {modes.map(({ kind }) => (
                      <th scope="col" key={kind}>
                        {reportName[kind]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {purchaseTypes.map(([title, count]) => (
                    <tr key={count}>
                      <th scope="row">{title}</th>
                      {modes.map(({ kind, totals }) => (
                        <td key={kind}>{totals?.[count] ?? "Unavailable"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {modes.every(({ totals }) => totals?.settlements === 0) && (
              <p className="muted">No verified sales yet.</p>
            )}
            <p className="micro muted">
              Individual sale dates and checkpoint attribution are unavailable
              in educator reporting. The totals cover all courses attributed to
              this account.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
