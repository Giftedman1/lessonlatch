import { readLessonProgress } from "../lib/lesson-progress";
import { completeOwnedCheckpoint } from "./account/actions";
import { LearningWorkspace } from "./learning-workspace";
import { ChurnLessonSupplement } from "./churn-lesson-supplement";
import { accountWritesEnabled } from "../lib/config";
import { accountData } from "../lib/account-data";
import { readCatalog } from "../lib/catalog";
import {
  readCurriculum,
  readLessons,
  type CourseCheckpoint,
  type CourseRelease,
} from "../lib/course-release";

export async function LessonReader({
  release,
  checkpoint,
  result,
}: {
  release: CourseRelease;
  checkpoint: CourseCheckpoint;
  result?: string;
}) {
  const [{ lessons, access }, curriculum, account, { courses }, progress] =
    await Promise.all([
      readLessons(release, checkpoint),
      readCurriculum(release),
      accountData(),
      readCatalog(),
      readLessonProgress(checkpoint.id),
    ]);
  if (!curriculum)
    return (
      <p role="status" className="notice">
        Lesson access is temporarily unavailable.
      </p>
    );
  return (
    <LearningWorkspace
      curriculum={curriculum}
      course={courses.find((course) => course.id === release.course.id)}
      checkpoint={checkpoint}
      account={account}
      access={access}
      lessons={lessons}
      resources={
        lessons
          ? release.resources.filter((item) =>
              item.checkpoints.includes(checkpoint.key),
            )
          : []
      }
      result={result}
      lessonProgress={
        account && progress
          ? progress.filter((row) => row.completed).map((row) => row.lesson)
          : undefined
      }
      complete={accountWritesEnabled() ? completeOwnedCheckpoint : undefined}
      supplement={(id) => (
        <ChurnLessonSupplement
          courseId={release.course.id}
          version={release.version}
          lessonId={id}
        />
      )}
    />
  );
}
