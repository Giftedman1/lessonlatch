import { marketCheckoutState } from "../../../lib/marketplace";
import { marketplaceEnabled } from "../../../lib/public-auth";
import { notFound } from "next/navigation";
import { cache } from "react";
import { readCatalog } from "../../../lib/catalog";
import { accountData } from "../../../lib/account-data";
import { courseCheckout } from "../../../lib/course-checkout";
import { pudgeEnabled, simulationEnabled } from "../../../lib/simulation";
import { readCourseRelease, readCurriculum } from "../../../lib/course-release";
import { MarketCourseOverview } from "../market-content";
import { CourseDetails } from "../course-details";
import "../../course-discovery.css";

export const dynamic = "force-dynamic";
const readCourseCatalog = cache(readCatalog);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [{ slug }, catalogue] = await Promise.all([
    params,
    readCourseCatalog(),
  ]);
  const course = catalogue.courses.find((item) => item.slug === slug);
  const release = course ? await readCourseRelease(slug) : null;
  const title =
    (release?.course.id === course?.id && release?.course.title) ||
    course?.title ||
    "Course";
  const description = course?.summary;
  return { title, description, openGraph: { title, description } };
}

export default async function CoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ progress?: string; budget?: string }>;
}) {
  const [{ slug }, query, catalogue, account] = await Promise.all([
    params,
    searchParams,
    readCourseCatalog(),
    accountData(),
  ]);
  if (catalogue.source === "unavailable")
    return (
      <p role="status" className="notice">
        The catalogue is temporarily unavailable.
      </p>
    );
  const course = catalogue.courses.find((item) => item.slug === slug);
  if (!course) notFound();
  const inlineBudget = account
    ? await marketCheckoutState(course.id)
    : undefined;
  const authored = await MarketCourseOverview({
    learner: account?.userId,
    email: account?.email,
    inlineBudget,
    slug,
    account:
      account?.library
        ?.find((item) => item.courseId === course.id)
        ?.checkpoints.map((p) => p.id) ?? [],
  });
  if (authored) return authored;
  const resolved = await readCourseRelease(slug);
  const release = resolved?.course.id === course.id ? resolved : null;
  const curriculum = release ? await readCurriculum(release) : null;
  const published = catalogue.source === "database";
  const checkout = marketplaceEnabled()
    ? inlineBudget
      ? "pudge"
      : "paused"
    : courseCheckout({
        courseId: course.id,
        published,
        accountMode: account?.checkoutMode,
        simulationOpen: simulationEnabled(),
        pudgeOpen: pudgeEnabled(),
      });
  return (
    <CourseDetails
      course={course}
      account={account}
      release={release}
      checkout={checkout}
      curriculum={curriculum}
      published={published}
      progress={query.progress}
      budgetSaved={query.budget === "saved"}
      inlineBudget={inlineBudget}
    />
  );
}
