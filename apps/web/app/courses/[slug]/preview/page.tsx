import { MarketLesson } from "../../market-content";
import { LessonReader } from "../../../lesson-reader";
import { readCourseRelease } from "../../../../lib/course-release";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const release = await readCourseRelease((await params).slug);
  return {
    title: release?.previewKey
      ? `${release.course.title}: free preview`
      : "Free preview",
  };
}

export default async function CoursePreview({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ progress?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const release = await readCourseRelease(slug);
  const checkpoint = release?.checkpoints.find(
    ({ key }) => key === release.previewKey,
  );
  if (!release || !checkpoint) return <MarketLesson slug={slug} />;
  return (
    <LessonReader
      release={release}
      checkpoint={checkpoint}
      result={query.progress}
    />
  );
}
