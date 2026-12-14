import "server-only";
import { cache } from "react";
import { librarySchema } from "./library";
import { serverSupabase } from "./supabase";
import {
  fiberCourse,
  loadRegisteredCourse,
  registeredSlug,
} from "./course-registry";
import { readCatalog } from "./catalog";
import {
  entitledCheckpoint,
  parseLessons,
  readPackageCurriculum,
  readVerifiedFile,
  storageKey,
  verifyBytes,
  type CourseCheckpoint,
  type CourseRelease,
  type Curriculum,
} from "./course-package";
export {
  lessonHref,
  preferredContinuation,
  continuationCheckpoint,
  courseCheckpoint,
} from "./course-package";
export type {
  CourseCheckpoint,
  CourseRelease,
  CourseResource,
  Curriculum,
  PublishedLesson,
} from "./course-package";

const hosted = () => process.env.LESSONLATCH_HOSTED_COURSE_RELEASE === "1";

export const readCourseRelease = cache(async (slug: string) => {
  if (!hosted() && process.env.LESSONLATCH_LOCAL_COURSE_RELEASE !== "1")
    return null;
  try {
    const release = await loadRegisteredCourse(slug);
    if (release?.course.id === fiberCourse.id) {
      // A staged bundle must never make an unpublished catalogue entry public.
      const catalogue = await readCatalog();
      if (
        catalogue.source !== "database" ||
        !catalogue.courses.some(
          (course) => course.id === release.course.id && course.slug === slug,
        )
      )
        return null;
    }
    return release;
  } catch {
    console.warn("Registered course release is unavailable");
    return null;
  }
});

export async function readReleaseById(id: string) {
  const slug = registeredSlug(id);
  return slug ? readCourseRelease(slug) : null;
}

// Only titles and lesson IDs go into the course outline.
export const readCurriculum = cache(
  async (release: CourseRelease): Promise<Curriculum | null> => {
    try {
      return await readPackageCurriculum(release);
    } catch {
      console.warn("Registered course curriculum is unavailable");
      return null;
    }
  },
);

const libraryAccess = cache(async () => {
  const supabase = await serverSupabase();
  if (!supabase) return { status: "unavailable" as const };
  const auth = await supabase.auth.getUser();
  if (!auth.data.user) return { status: "sign_in" as const };
  const library = await supabase.rpc("my_learning_library");
  const parsed = librarySchema.safeParse(library.data);
  return library.error || !parsed.success
    ? { status: "unavailable" as const }
    : { status: "allowed" as const, supabase, library: parsed.data };
});

async function courseAccess(release: CourseRelease, keys: readonly string[]) {
  if (keys.length === 1 && keys[0] === release.previewKey)
    return { status: "preview" as const };
  const access = await libraryAccess();
  if (access.status !== "allowed") return access;
  const part = entitledCheckpoint(release, keys, access.library);
  return part
    ? {
        status: "allowed" as const,
        checkpoint: part.key,
        supabase: access.supabase,
      }
    : { status: "locked" as const };
}

type StorageClient = NonNullable<Awaited<ReturnType<typeof serverSupabase>>>;
async function verifiedObject(
  release: CourseRelease,
  supabase: StorageClient,
  key: string,
  file: string,
  download?: string,
) {
  const signed = await supabase.storage
    .from("lessonlatch-content")
    .createSignedUrl(key, 60, download ? { download } : undefined);
  if (signed.error || !signed.data?.signedUrl)
    throw new Error("Course object unavailable");
  const location = new URL(signed.data.signedUrl);
  if (
    location.origin !== process.env.NEXT_PUBLIC_SUPABASE_URL ||
    location.pathname !== "/storage/v1/object/sign/lessonlatch-content/" + key
  )
    throw new Error("Unexpected course object URL");
  const response = await fetch(location, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Course object unavailable");
  const bytes = Buffer.from(await response.arrayBuffer());
  verifyBytes(release, file, bytes);
  return { bytes, location: location.href };
}

export async function readLessons(
  release: CourseRelease,
  checkpoint: CourseCheckpoint,
) {
  const part = release.checkpoints.find(
    (entry) => entry.id === checkpoint.id && entry.key === checkpoint.key,
  );
  if (!part) return { access: "unavailable" as const, lessons: null };
  const access = await courseAccess(release, [part.key]);
  const file = `lessons/${part.key}.json`;
  if (access.status !== "preview" && access.status !== "allowed")
    return { access: access.status, lessons: null };
  try {
    const bytes =
      access.status === "allowed" && hosted()
        ? (
            await verifiedObject(
              release,
              access.supabase,
              storageKey(release, part.key, "lessons.json"),
              file,
            )
          ).bytes
        : await readVerifiedFile(release, file);
    return { access: "allowed" as const, lessons: parseLessons(bytes, part) };
  } catch {
    return { access: "unavailable" as const, lessons: null };
  }
}

export async function readCourseResource(release: CourseRelease, id: string) {
  const resource = release.resources.find((entry) => entry.id === id);
  if (!resource) return { status: 404 as const };
  const access = await courseAccess(release, resource.checkpoints);
  if (access.status === "sign_in") return { status: 401 as const };
  if (access.status === "unavailable") return { status: 503 as const };
  if (access.status === "locked") return { status: 404 as const };
  try {
    if (access.status === "allowed" && hosted()) {
      const key = resource.storageKeys[access.checkpoint];
      if (!key) return { status: 404 as const };
      const filename = resource.file.split("/").at(-1);
      const { location } = await verifiedObject(
        release,
        access.supabase,
        key,
        resource.file,
        resource.format === "png" ? undefined : filename,
      );
      return { status: 307 as const, location };
    }
    return {
      status: 200 as const,
      resource,
      bytes: new Uint8Array(await readVerifiedFile(release, resource.file)),
    };
  } catch {
    return { status: 503 as const };
  }
}
