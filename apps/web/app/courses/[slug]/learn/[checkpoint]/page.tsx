import { notFound } from "next/navigation";
import { MarketLesson } from "../../../market-content";
import { z } from "zod";
import { LessonReader } from "../../../../lesson-reader";
import { readCourseRelease } from "../../../../../lib/course-release";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Course lesson",
  robots: { index: false, follow: false },
};

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; checkpoint: string }>;
  searchParams: Promise<{ progress?: string }>;
}) {
  const [{ slug, checkpoint }, query] = await Promise.all([
    params,
    searchParams,
  ]);
  const release = await readCourseRelease(slug);
  const lesson = release?.checkpoints.find(
    (item) => item.key === checkpoint && item.key !== release.previewKey,
  );
  if (!release && z.uuid().safeParse(checkpoint).success)
    return <MarketLesson slug={slug} checkpoint={checkpoint} />;
  if (!release || slug !== release.course.slug || !lesson) notFound();
  return (
    <LessonReader
      release={release}
      checkpoint={lesson}
      result={query.progress}
    />
  );
}
