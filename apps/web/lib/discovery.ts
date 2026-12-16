import { cache } from "react";
import { readMarketCourse } from "./marketplace";
import { readCatalog } from "./catalog";
import { readCourseRelease, readCurriculum } from "./course-release";
import type { CourseProfile } from "./course-package";

type CatalogueCourse = Awaited<
  ReturnType<typeof readCatalog>
>["courses"][number];
export type DiscoveryCourse = CatalogueCourse & {
  displayTitle: string;
  tools?: readonly string[];
  category?: string;
  minutes?: number;
  lessons?: number;
  lessonCounts?: Record<string, number>;
  cover?: string;
  artworkVariant?: CourseProfile["artwork"]["variant"];
  previewHref?: string;
  keywords: string[];
};

export const readDiscovery = cache(async () => {
  const { courses, source } = await readCatalog();
  return {
    source,
    courses:
      source === "database"
        ? await Promise.all(
            courses.map(async (course): Promise<DiscoveryCourse> => {
              const release = await readCourseRelease(course.slug);
              const curriculum =
                release?.course.id === course.id
                  ? await readCurriculum(release)
                  : null;
              const profile = curriculum?.profile;
              const market = !release
                ? await readMarketCourse(course.slug)
                : undefined;
              return {
                ...course,
                ...(market && {
                  category: market.category,
                  cover: market.cover
                    ? "/api/v1/marketplace/files/" + market.cover
                    : undefined,
                  previewHref: "/courses/" + course.slug + "/preview",
                }),
                displayTitle: curriculum?.course.title ?? course.title,
                ...(profile && curriculum
                  ? {
                      tools: profile.tools,
                      category: profile.category,
                      minutes: curriculum.parts.reduce(
                        (sum, part) => sum + part.minutes,
                        0,
                      ),
                      lessons: curriculum.parts.reduce(
                        (sum, part) => sum + part.lessons.length,
                        0,
                      ),
                      lessonCounts: Object.fromEntries(
                        curriculum.parts.map((part) => [
                          part.id,
                          part.lessons.length,
                        ]),
                      ),
                      cover: profile.artwork.source,
                      artworkVariant: profile.artwork.variant,
                      previewHref: curriculum.previewHref,
                    }
                  : {}),
                keywords: [
                  course.title,
                  course.summary,
                  course.educator,
                  ...(market ? [market.category, market.difficulty] : []),
                  ...course.checkpoints.map((part) => part.title),
                  ...(profile && curriculum
                    ? [
                        curriculum.course.title,
                        profile.category,
                        ...profile.keywords,
                      ]
                    : []),
                ],
              };
            }),
          )
        : [],
  };
});
