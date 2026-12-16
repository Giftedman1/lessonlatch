import { readLessonProgress } from "../../lib/lesson-progress";
import Link from "next/link";
import { redirect } from "next/navigation";
import { accountData } from "../../lib/account-data";
import { readCatalog } from "../../lib/catalog";
import { readReleaseById, readCurriculum } from "../../lib/course-release";
import { LearningLibrary } from "./learning-library";
import { PurchaseHistory } from "./purchase-history";
import { SpendingBudget } from "./spending-budget";
import { receiptSchema } from "../../lib/library";
import { serverSupabase } from "../../lib/supabase";
import { accountWritesEnabled } from "../../lib/config";
import { marketClient, marketRole, ownedRoutes } from "../../lib/marketplace";
import { publicAuthEnabled } from "../../lib/public-auth";
import { authorizeBudget, completeOwnedCheckpoint, signOut } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "My learning" };
export default async function Account({
  searchParams,
}: {
  searchParams: Promise<{ budget?: string; progress?: string; next?: string }>;
}) {
  const [account, { courses }, query] = await Promise.all([
    accountData(true),
    readCatalog(),
    searchParams,
  ]);
  if (!account) redirect("/sign-in");
  const { library, activity, earnings, pudgeEarnings } = account;
  const marketplace = await marketClient();
  const role = marketRole.safeParse(
    (await marketplace?.rpc("market_workspace", { kind: "role" }))?.data,
  ).data;
  if (marketplace && !role)
    return (
      <section className="panel">
        <h1>Account access unavailable</h1>
        <p>This account is suspended or could not be verified.</p>
        <form action={signOut}>
          <button className="btn">Sign out</button>
        </form>
      </section>
    );
  const authored =
    ownedRoutes.safeParse((await marketplace?.rpc("market_owned_routes"))?.data)
      .data ?? [];
  const lessonProgress = await readLessonProgress();
  const canUpdateAccount = !marketplace && accountWritesEnabled();
  const previews = courses.flatMap((course) =>
    course.checkpoints
      .filter((part) => part.preview)
      .map((part) => ({ course, part })),
  );
  const curricula = (
    await Promise.all(
      (library ?? []).map(async ({ courseId }) => {
        const release = await readReleaseById(courseId);
        return release ? readCurriculum(release) : null;
      }),
    )
  ).filter((value) => value !== null);
  const last = library?.[0];
  const featured = courses.find((course) => course.id === last?.courseId);
  const kinds: Record<string, "checkpoint" | "full_course" | "upgrade"> = {};
  const courseReceipts = (activity ?? []).flatMap((order) =>
    !order.checkpointId && order.receiptId ? [order.receiptId] : [],
  );
  if (courseReceipts.length) {
    const client = await serverSupabase();
    if (client) {
      for (let index = 0; index < courseReceipts.length; index += 8)
        await Promise.all(
          courseReceipts.slice(index, index + 8).map(async (receipt) => {
            const response = await client.rpc(
              marketplace ? "market_receipt" : "my_purchase_receipt",
              {
                receipt,
              },
            );
            const parsed = receiptSchema.safeParse(response.data);
            if (!response.error && parsed.success)
              kinds[receipt] = parsed.data.kind;
          }),
        );
    }
  }
  return (
    <div className="stack learner-dashboard">
      <header className="stack learner-heading">
        <h1>My learning</h1>
        <p className="muted">
          Welcome back.
          {account.email && (
            <>
              {" "}
              Signed in as <strong>{account.email}</strong>.
            </>
          )}
        </p>
        <nav className="row learner-links" aria-label="Account sections">
          {publicAuthEnabled() && (
            <Link href="/account/security">Change password</Link>
          )}
          {role?.admin && <Link href="/admin">Administration</Link>}
          {publicAuthEnabled() && (
            <Link className="inline-link" href="/educator">
              Educator workspace
            </Link>
          )}
          <Link className="inline-link" href="#library">
            Courses
          </Link>
          <Link className="inline-link" href="#history">
            Purchase history
          </Link>
          {!marketplace && (
            <Link className="inline-link" href="#budget">
              Learning budget
            </Link>
          )}
          {(earnings || pudgeEarnings) && (
            <Link className="inline-link" href="/educator">
              Educator workspace
            </Link>
          )}
          <Link className="inline-link" href="#settings">
            Account settings
          </Link>
        </nav>
      </header>
      {lessonProgress?.length ? (
        <section className="panel stack">
          <h2>Resume learning</h2>
          <Link href={lessonProgress[0]!.href}>
            {lessonProgress[0]!.title} · {lessonProgress[0]!.checkpointTitle}
          </Link>
          <p>
            {lessonProgress.filter((row) => row.completed).length} lessons
            completed
          </p>
          <ul>
            {lessonProgress
              .filter((row) => row.completed)
              .map((row) => (
                <li key={row.href}>
                  <Link href={row.href}>
                    {row.checkpointTitle} · {row.lesson}
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ) : null}
      <LearningLibrary
        account={account}
        courses={courses}
        curricula={curricula}
        authored={authored}
      />
      <PurchaseHistory orders={activity} kinds={kinds} />
      <div className={marketplace ? "section" : "split two section"}>
        {!marketplace && (
          <SpendingBudget
            account={account}
            authorize={
              canUpdateAccount || account.canUseSandbox
                ? authorizeBudget
                : undefined
            }
            next={query.next}
            result={query.budget}
            courseHref={featured && "/courses/" + featured.slug}
          />
        )}
        <section id="progress" className="panel stack">
          <h2>Learning progress</h2>
          <p className="muted">
            Track the preview exercise separately from purchases.
          </p>
          {!account.progress ? (
            <p role="status" className="notice">
              Progress is unavailable.
            </p>
          ) : (
            previews.map(({ course, part }) => (
              <div className="stack" key={part.id}>
                {previews.length > 1 && <p>{course.title}</p>}
                {account.progress?.some(
                  (entry) => entry.checkpointId === part.id && entry.completed,
                ) ? (
                  <p className="tag">✓ Free preview completed</p>
                ) : canUpdateAccount ? (
                  <form action={completeOwnedCheckpoint}>
                    <input type="hidden" name="course" value={course.slug} />
                    <input type="hidden" name="checkpoint" value={part.id} />
                    <input type="hidden" name="preview" value="yes" />
                    <button className="btn alt" type="submit">
                      Mark free preview complete
                    </button>
                  </form>
                ) : (
                  <p className="muted">Free preview completion is read-only.</p>
                )}
              </div>
            ))
          )}
          {query.progress === "closed" && (
            <p className="notice" role="status">
              Progress updates are closed.
            </p>
          )}
          {query.progress === "rejected" && (
            <p className="notice error" role="alert">
              Progress could not be saved.
            </p>
          )}
        </section>
      </div>
      {(earnings || pudgeEarnings) && (
        <section id="earnings" className="section panel stack">
          <h2>Educator workspace</h2>
          <p id="testnet-earnings" className="muted">
            {pudgeEarnings
              ? "Review published courses and separate reports for Fiber Testnet and simulated sales."
              : "Review published courses and simulated sales."}
          </p>
          <div>
            <Link className="btn alt" href="/educator">
              Open educator workspace
            </Link>
          </div>
        </section>
      )}
      <section id="settings" className="section panel stack">
        <h2>Account settings</h2>
        {account.email && (
          <p className="muted">
            Signed in as <strong>{account.email}</strong>.
          </p>
        )}
        <nav className="row" aria-label="Settings links">
          <Link className="inline-link" href="#library">
            My learning
          </Link>
          <Link className="inline-link" href="#history">
            Purchase history
          </Link>
          {!marketplace && (
            <Link className="inline-link" href="#budget">
              Learning budget
            </Link>
          )}
        </nav>
        <form action={signOut}>
          <button type="submit" className="btn alt">
            Sign out
          </button>
        </form>
      </section>
    </div>
  );
}
