import type { Metadata } from "next";
import { FragmentLink as Link } from "./fragment-link";
import Image from "next/image";
import { flagshipCourse } from "../lib/course-registry";
import { readDiscovery } from "../lib/discovery";
import { DiscoveryCourseCard } from "./discovery-course-card";
import { OwnershipDemo } from "./ownership-demo";

const description =
  "Explore courses, try a free lesson, and use eligible checkpoint purchases as credit toward the full course.";
import { serverSupabase } from "../lib/supabase";
import { publicRegistrationEnabled } from "../lib/public-auth";

export const metadata: Metadata = {
  title: { absolute: "LessonLatch — Unlock knowledge. Pay as you progress." },
  description,
  openGraph: {
    type: "website",
    siteName: "LessonLatch",
    title: "Unlock knowledge. Pay as you progress.",
    description,
  },
};
export const dynamic = "force-dynamic";

const benefits = [
  "Free previews",
  "Buy checkpoints separately",
  "Keep access to what you buy",
];
const steps = [
  ["Preview for free", "See what a course teaches and try its opening lesson."],
  [
    "Choose a checkpoint",
    "Purchase the part that fits what you want to learn now.",
  ],
  [
    "Learn and revisit",
    "Return to purchased lessons and resources as often as you need.",
  ],
  [
    "Unlock the remaining checkpoints",
    "Eligible checkpoint purchases reduce the remaining course price.",
  ],
];
const questions = [
  [
    "Can I preview a course for free?",
    "Yes. When a free preview is available, you can try it before buying any checkpoints.",
  ],
  [
    "Can I buy just one checkpoint?",
    "Yes. Each paid checkpoint has its own price. Choose the part of a course you need.",
  ],
  [
    "Do I keep access to purchased content?",
    "Yes. Purchased checkpoints stay in your learning library and can be revisited without paying again.",
  ],
  [
    "How does a Learn-to-Own upgrade work?",
    "An upgrade unlocks the remaining checkpoints. Eligible purchases reduce the course price. Checkout shows the maximum routing fee separately.",
  ],
  [
    "What does purchase confirmation authorize?",
    "You confirm the specific checkpoint, upgrade, or full course at the price shown. Testnet sponsorship is subject to eligibility and availability.",
  ],
  [
    "Are the payments and USD prices real money?",
    "Eligible purchases use sponsored CKB Testnet payments when checkout is available. USD amounts are illustrative reference prices. You do not need an external wallet or real money.",
  ],
  [
    "How is educator revenue reported?",
    "The report shows an illustrative split of 88% for the educator and 12% for LessonLatch. Testnet earnings and commission are illustrative. Educator payouts are unavailable.",
  ],
];
const timing = [
  ["Checkpoint", "276 ms", "16.404 s"],
  ["Learn-to-Own upgrade", "215 ms", "15.346 s"],
  ["Full course", "161 ms", "16.824 s"],
];

export default async function Landing() {
  const signedIn = Boolean(
    (await (await serverSupabase())?.auth.getUser())?.data.user,
  );
  const { courses, source } = await readDiscovery();
  const featured = courses.find(
    (course) => course.slug === flagshipCourse.slug,
  );
  const paid = featured?.checkpoints.filter((cp) => !cp.preview) ?? [];
  return (
    <div className="landing">
      <section className="landing-hero" aria-labelledby="landing-heading">
        <div className="landing-intro">
          <h1 id="landing-heading">
            Unlock knowledge.<span>Pay as you progress.</span>
          </h1>
          <p>
            Start with a free lesson. Buy checkpoints, groups of lessons you can
            take one at a time. Keep access and apply eligible purchases toward
            the full course price.
          </p>
          <div className="row">
            <Link className="btn" href="/catalogue">
              Explore courses
            </Link>
            <a className="btn alt" href="#learn-to-own">
              How it works
            </a>
            {!signedIn && publicRegistrationEnabled() && (
              <Link className="btn alt" href="/register">
                Create a learner account
              </Link>
            )}
          </div>
        </div>
        <picture className="landing-brand-panel">
          <source
            type="image/avif"
            srcSet="/ledger/open-folios-480.avif 480w, /ledger/open-folios-768.avif 768w, /ledger/open-folios-1152.avif 1152w"
            sizes="(max-width: 767px) calc(100vw - 40px), (max-width: 1199px) 42vw, 486px"
          />
          <source
            type="image/webp"
            srcSet="/ledger/open-folios-480.webp 480w, /ledger/open-folios-768.webp 768w, /ledger/open-folios-1152.webp 1152w"
            sizes="(max-width: 767px) calc(100vw - 40px), (max-width: 1199px) 42vw, 486px"
          />
          <img
            src="/ledger/open-folios-768.webp"
            width={768}
            height={512}
            fetchPriority="high"
            decoding="async"
            alt=""
          />
        </picture>
      </section>

      <ul className="landing-benefits" aria-label="Benefits">
        {benefits.map((label) => (
          <li key={label}>
            <span aria-hidden="true">✓</span>
            {label}
          </li>
        ))}
      </ul>

      <section className="landing-section landing-courses" id="courses">
        <div className="landing-section-heading">
          <h2>
            {courses.length === 1 ? "Featured course" : "Featured courses"}
          </h2>
          {courses.length > 0 && (
            <Link href="/catalogue" className="inline-link">
              View catalogue <span aria-hidden="true">↗</span>
            </Link>
          )}
        </div>
        {source !== "database" ? (
          <p className="notice" role="status">
            The catalogue is temporarily unavailable.
          </p>
        ) : courses.length ? (
          <div className="discovery-list">
            {courses.map((course) => (
              <DiscoveryCourseCard key={course.id} course={course} />
            ))}
          </div>
        ) : (
          <p className="notice" role="status">
            No published courses are available yet.
          </p>
        )}
      </section>

      <section id="learn-to-own" className="landing-section landing-rules">
        <h2>How Learn-to-Own works</h2>
        <ol className="landing-steps">
          {steps.map(([title, copy], index) => (
            <li key={title}>
              <span className="landing-step-number" aria-hidden="true">
                {index + 1}
              </span>
              <div>
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {featured && paid.length > 0 && (
        <section className="landing-section landing-demo" id="ownership-demo">
          <div className="landing-section-heading">
            <div>
              <p className="landing-eyebrow">Interactive simulation</p>
              <h2>Try Learn-to-Own</h2>
            </div>
            <p>
              Explore the reference prices for {featured.title}. This demo makes
              no purchases.
            </p>
          </div>
          <OwnershipDemo
            checkpoints={paid}
            fullCents={featured.fullCents}
            fullShannons={featured.fullShannons}
          />
        </section>
      )}

      {featured?.previewHref && (
        <section
          className="landing-section landing-workspace"
          id="learning-experience"
        >
          <div className="landing-section-heading">
            <div>
              <p className="landing-eyebrow">Inside the featured course</p>
              <h2>From raw data to business decisions</h2>
            </div>
          </div>
          <div className="landing-workspace-grid">
            <figure>
              <Image
                src="/ledger/churn-preview-workspace.jpg"
                width={1265}
                height={712}
                sizes="(max-width: 767px) 100vw, 55vw"
                alt="Customer Churn Analysis learning workspace with the public preview lesson and checkpoint navigation"
              />
              <figcaption>
                The public lesson workspace · The April retention decision
              </figcaption>
            </figure>
            <div className="landing-project">
              <ol
                className="landing-access-path"
                aria-label="How course access grows"
              >
                <li>
                  <strong>Preview</strong>
                  <span>Try the opening lesson.</span>
                </li>
                <li>
                  <strong>Keep</strong>
                  <span>Keep access to purchased checkpoints.</span>
                </li>
                <li>
                  <strong>Build</strong>
                  <span>
                    Use eligible purchases as credit toward the full course.
                  </span>
                </li>
              </ol>
              <p>
                Work through a fictional telecom retention case. Start with a
                public sample, then build a portfolio project in Excel, SQL and
                Power BI.
              </p>
              <p className="landing-preview-example">
                In the public sample, two Starter customers each contacted
                support three times. One left and one stayed. What other
                information would help explain the difference?
              </p>
              <dl>
                <div>
                  <dt>Prepare the data</dt>
                  <dd>Clean the export and document quality checks.</dd>
                </div>
                <div>
                  <dt>Explore patterns</dt>
                  <dd>
                    Compare customer groups using SQL and an Excel PivotTable.
                  </dd>
                </div>
                <div>
                  <dt>Build a dashboard</dt>
                  <dd>Create a Power BI report for the retention team.</dd>
                </div>
                <div>
                  <dt>Make a recommendation</dt>
                  <dd>
                    Propose a retention experiment and write an executive brief.
                  </dd>
                </div>
              </dl>
              <Link className="inline-link" href={featured.previewHref}>
                Open the free preview <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </section>
      )}

      <section className="landing-section landing-educators" id="educators">
        <div>
          <p className="landing-eyebrow">For educators</p>
          <h2>Sell your course one checkpoint at a time</h2>
          <p>
            Build a course with a free preview and paid checkpoints, then submit
            it for review. Learners can buy individual checkpoints and apply
            those purchases toward full ownership. Your educator workspace shows
            sales and your share of each settled purchase.
          </p>
          {!signedIn && (
            <Link className="inline-link" href="/sign-in?next=%2Feducator">
              Already registered? Sign in
            </Link>
          )}
          {!signedIn &&
            (publicRegistrationEnabled() ? (
              <p>
                <Link className="inline-link" href="/register?as=educator">
                  Register as an educator
                </Link>
              </p>
            ) : (
              <p className="micro muted">
                The workspace is available to existing educators. Public
                educator registration is closed.
              </p>
            ))}
        </div>
        <div className="landing-educator-share">
          <dl>
            <div>
              <dt>Educator</dt>
              <dd>88%</dd>
            </div>
            <div>
              <dt>LessonLatch</dt>
              <dd>12%</dd>
            </div>
          </dl>
          <p>
            Illustrative revenue split. Automatic educator payouts are not
            available.
          </p>
        </div>
      </section>

      <section
        className="landing-section landing-fiber"
        aria-labelledby="fiber-heading"
      >
        <div>
          <h2 id="fiber-heading">How sponsored Testnet checkout works</h2>
          <p>
            LessonLatch sponsors eligible Fiber payments on CKB Testnet. Each
            learner has a 0.15 CKB allowance across courses, within a shared 10
            CKB sponsorship limit. LessonLatch verifies that the merchant
            received payment before unlocking access.
          </p>
          <p className="micro">
            These three payments used one private Pudge Testnet channel and had
            zero routing fees. The node session and the application’s
            verification measure different stages. Fees and timings can vary.
          </p>
        </div>
        <table>
          <caption>Observed Testnet payment timings</caption>
          <thead>
            <tr>
              <th scope="col">Purchase</th>
              <th scope="col">Fiber node payment session</th>
              <th scope="col">Confirmation to verified merchant payment</th>
            </tr>
          </thead>
          <tbody>
            {timing.map(([name, payer, merchant]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{payer}</td>
                <td>{merchant}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="landing-section landing-faq" id="faq">
        <h2>Frequently asked questions</h2>
        <div>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="landing-section landing-final">
        <div>
          <h2>Start with a free preview</h2>
          <p>Try a lesson before choosing what to buy.</p>
        </div>
        <Link className="btn" href="/catalogue">
          Explore courses
        </Link>
      </section>
    </div>
  );
}
