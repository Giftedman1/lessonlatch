import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import { z } from "zod";

const identifier = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(100);
const versionCode = z.string().regex(/^\d+\.\d+\.\d+$/);
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const formats = [
  "csv",
  "md",
  "sql",
  "json",
  "xlsx",
  "dax",
  "png",
  "txt",
] as const;
const manifest = z.object({
  version: versionCode,
  dataset_version: versionCode.optional(),
  course: z.object({
    id: z.uuid(),
    slug: identifier,
    title: z.string().min(1),
  }),
  previewCheckpoint: identifier.optional(),
  publicResources: z.array(identifier).optional(),
  checkpoints: z
    .array(
      z.object({
        id: z.uuid(),
        key: identifier,
        title: z.string().min(1),
        minutes: z.number().int().positive(),
      }),
    )
    .min(1),
  resources: z.array(
    z.object({
      id: identifier,
      label: z.string().min(1),
      description: z.string().optional(),
      file: z.string().regex(/^(?:data|resources)\/[a-z0-9-]+\.[a-z0-9]+$/),
      format: z.enum(formats),
      checkpoints: z.array(identifier).min(1),
      solution: z.boolean(),
      storageKeys: z.record(z.string(), z.string()),
    }),
  ),
});
const releaseSeal = z.object({
  release: versionCode,
  sha256: z.record(z.string(), sha256),
});
const lessonDocument = z
  .array(
    z.object({
      id: identifier,
      title: z.string().min(1),
      minutes: z.number().int().positive(),
      objectives: z.array(z.string()).min(1),
      explanation: z.array(z.string()).min(1),
      steps: z.array(z.string()).min(1),
      outcome: z.string(),
      mistake: z.string(),
    }),
  )
  .min(1);

export type CourseProfile = {
  category: string;
  keywords: readonly string[];
  artwork: { source: string; variant?: "telecom-case"; caption?: string };
  study?: { overview: string; independentWork: string };
  tools: readonly string[];
  outcomes: readonly string[];
  audience: string;
  prerequisites: string;
  project: string;
  deliverables: readonly { label: string; text: string }[];
  resources: string;
};

type CourseRegistration = {
  id: string;
  slug: string;
  folder: string;
  activeVersion: string;
  sealSha256: string;
  profile: CourseProfile;
  legacy?: { previewPath: string; publicResources: readonly string[] };
};

export type CourseRelease = z.infer<typeof manifest> & {
  root: string;
  storagePrefix: string;
  seal: Record<string, string>;
  profile: CourseProfile;
  previewKey?: string;
  previewHref?: string;
};
export type CourseCheckpoint = CourseRelease["checkpoints"][number];
export type CourseResource = CourseRelease["resources"][number];
export type PublishedLesson = z.infer<typeof lessonDocument>[number];
export type Curriculum = {
  course: CourseRelease["course"];
  profile: CourseProfile;
  previewKey?: string;
  previewHref?: string;
  parts: (CourseCheckpoint & {
    lessons: Pick<PublishedLesson, "id" | "title">[];
  })[];
};

const digest = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const unique = (values: readonly string[]) =>
  new Set(values).size === values.length;

export function verifyBytes(
  release: CourseRelease,
  file: string,
  bytes: Uint8Array,
) {
  if (release.seal[file] !== digest(bytes))
    throw new Error("Course checksum mismatch");
}

async function readContained(root: string, file: string) {
  const expected = resolve(root, file);
  const local = relative(root, expected);
  if (
    !local ||
    local.startsWith("..") ||
    isAbsolute(local) ||
    (await realpath(expected)) !== expected
  )
    throw new Error("Invalid course package path");
  return readFile(expected);
}

export async function readVerifiedFile(release: CourseRelease, file: string) {
  const bytes = await readContained(release.root, file);
  verifyBytes(release, file, bytes);
  return bytes;
}

export function storageKey(
  release: Pick<CourseRelease, "storagePrefix">,
  checkpoint: string,
  file: string,
) {
  return `${release.storagePrefix}/${checkpoint}/${file.split("/").at(-1)}`;
}

export function parseLessons(bytes: Buffer, checkpoint: CourseCheckpoint) {
  const lessons = lessonDocument.parse(JSON.parse(bytes.toString("utf8")));
  if (
    !unique(lessons.map(({ id }) => id)) ||
    lessons.reduce((sum, lesson) => sum + lesson.minutes, 0) !==
      checkpoint.minutes
  )
    throw new Error("Invalid lessons for checkpoint");
  return lessons;
}

export function courseRegistry(
  base: string,
  registrations: readonly CourseRegistration[],
) {
  const entries = new Map(registrations.map((entry) => [entry.slug, entry]));
  if (
    entries.size !== registrations.length ||
    !unique(registrations.map(({ id }) => id))
  )
    throw new Error("Duplicate course registration");
  return async function load(slug: string): Promise<CourseRelease | null> {
    const entry = entries.get(slug);
    if (!entry) return null;
    identifier.parse(entry.slug);
    identifier.parse(entry.folder);
    versionCode.parse(entry.activeVersion);
    sha256.parse(entry.sealSha256);
    const directory = `${entry.folder}/v${entry.activeVersion}`;
    const contentRoot = await realpath(base);
    const root = resolve(contentRoot, directory);
    if ((await realpath(root)) !== root)
      throw new Error("Invalid course release root");
    const sealBytes = await readContained(root, "integrity.json");
    if (digest(sealBytes) !== entry.sealSha256)
      throw new Error("Unexpected course release seal");
    const integrity = releaseSeal.parse(JSON.parse(sealBytes.toString("utf8")));
    const manifestBytes = await readContained(root, "manifest.json");
    if (digest(manifestBytes) !== integrity.sha256["manifest.json"])
      throw new Error("Unexpected course manifest");
    const data = manifest.parse(JSON.parse(manifestBytes.toString("utf8")));
    if (
      data.version !== entry.activeVersion ||
      integrity.release !== data.version ||
      data.course.id !== entry.id ||
      data.course.slug !== entry.slug
    )
      throw new Error("Unexpected course release identity");
    const previewKey = entry.legacy ? "preview" : data.previewCheckpoint;
    const publicResources =
      entry.legacy?.publicResources ?? data.publicResources ?? [];
    const parts = new Set(data.checkpoints.map(({ key }) => key));
    if (
      !unique(data.checkpoints.map(({ id }) => id)) ||
      parts.size !== data.checkpoints.length ||
      !unique(data.resources.map(({ id }) => id)) ||
      !unique(data.resources.map(({ file }) => file)) ||
      !unique(publicResources) ||
      (previewKey && !parts.has(previewKey)) ||
      publicResources.some(
        (id) => !data.resources.some((resource) => resource.id === id),
      )
    )
      throw new Error("Invalid course curriculum or resource identifiers");

    const release = {
      ...data,
      root,
      storagePrefix: directory,
      seal: integrity.sha256,
      profile: entry.profile,
      previewKey,
      previewHref: previewKey
        ? (entry.legacy?.previewPath ?? `/courses/${slug}/preview`)
        : undefined,
    };
    const objects = new Set<string>();
    for (const part of data.checkpoints) {
      if (!release.seal[`lessons/${part.key}.json`])
        throw new Error("Unsealed course lesson");
      if (part.key !== previewKey)
        objects.add(storageKey(release, part.key, "lessons.json"));
    }
    for (const resource of data.resources) {
      const keys = Object.keys(resource.storageKeys);
      const isPublic = publicResources.includes(resource.id);
      if (
        !release.seal[resource.file] ||
        !resource.file.endsWith("." + resource.format) ||
        !unique(resource.checkpoints) ||
        resource.checkpoints.some((key) => !parts.has(key))
      )
        throw new Error("Invalid course resource");
      if (isPublic) {
        if (
          resource.checkpoints.length !== 1 ||
          resource.checkpoints[0] !== previewKey ||
          keys.length ||
          resource.solution
        )
          throw new Error("Invalid public course resource");
      } else {
        if (
          (previewKey && resource.checkpoints.includes(previewKey)) ||
          keys.length !== resource.checkpoints.length
        )
          throw new Error("Invalid protected resource scope");
        for (const part of resource.checkpoints) {
          const expected = storageKey(release, part, resource.file);
          if (resource.storageKeys[part] !== expected || objects.has(expected))
            throw new Error("Invalid course Storage key");
          objects.add(expected);
        }
      }
    }
    return release;
  };
}

export function entitledCheckpoint(
  release: Pick<CourseRelease, "course" | "checkpoints">,
  keys: readonly string[],
  library: readonly {
    courseId: string;
    checkpoints: readonly { id: string }[];
  }[],
) {
  const course = library.find((item) => item.courseId === release.course.id);
  return release.checkpoints.find(
    ({ id, key }) =>
      keys.includes(key) &&
      course?.checkpoints.some((owned) => owned.id === id),
  );
}

export function continuationCheckpoint(
  curriculum: Curriculum,
  owned: readonly { id: string }[],
  completed: ReadonlySet<string>,
) {
  const eligible = curriculum.parts.filter(
    (part) =>
      part.key !== curriculum.previewKey &&
      owned.some(({ id }) => id === part.id),
  );
  return eligible.find((part) => !completed.has(part.id)) ?? eligible[0];
}

export function courseCheckpoint(
  release: Pick<CourseRelease, "checkpoints">,
  checkpointId: string,
) {
  return release.checkpoints.find((part) => part.id === checkpointId);
}

export function lessonHref(
  curriculum: {
    course: { slug: string };
    previewKey?: string;
    previewHref?: string;
  },
  key: string,
) {
  return key === curriculum.previewKey && curriculum.previewHref
    ? curriculum.previewHref
    : `/courses/${curriculum.course.slug}/learn/${key}`;
}

export async function readPackageCurriculum(
  release: CourseRelease,
): Promise<Curriculum> {
  const parts = await Promise.all(
    release.checkpoints.map(async (checkpoint) => {
      const bytes = await readVerifiedFile(
        release,
        "lessons/" + checkpoint.key + ".json",
      );
      const lessons = parseLessons(bytes, checkpoint);
      return {
        ...checkpoint,
        lessons: lessons.map(({ id, title }) => ({ id, title })),
      };
    }),
  );
  return {
    course: release.course,
    profile: release.profile,
    previewKey: release.previewKey,
    previewHref: release.previewHref,
    parts,
  };
}

export function preferredContinuation<
  T extends { href?: string; first?: { id: string } },
>(items: readonly T[], completed: ReadonlySet<string>) {
  return (
    items.find(
      (item) => item.href && item.first && !completed.has(item.first.id),
    ) ?? items.find((item) => item.href)
  );
}
