import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import {
  courseRegistry,
  readPackageCurriculum,
  readVerifiedFile,
  storageKey,
} from "../apps/web/lib/course-package";

const nonempty = z.string().trim().min(1);
const configuration = z
  .object({
    id: z.uuid(),
    slug: nonempty,
    folder: nonempty,
    activeVersion: nonempty,
    sealSha256: nonempty,
    profile: z.object({
      category: nonempty,
      keywords: z.array(nonempty).min(1),
      artwork: z.object({
        source: z
          .string()
          .regex(
            /^\/(?:ledger|course-artwork)\/[a-z0-9-]+\.(?:avif|webp|png|jpg|jpeg|svg)$/,
          ),
        variant: z.literal("telecom-case").optional(),
        caption: nonempty.optional(),
      }),
      study: z
        .object({ overview: nonempty, independentWork: nonempty })
        .optional(),
      tools: z.array(nonempty),
      outcomes: z.array(nonempty).min(1),
      audience: nonempty,
      prerequisites: nonempty,
      project: nonempty,
      deliverables: z
        .array(z.object({ label: nonempty, text: nonempty }))
        .min(1),
      resources: nonempty,
    }),
    legacy: z
      .object({
        previewPath: z.literal("/preview"),
        publicResources: z.array(nonempty),
      })
      .optional(),
  })
  .strict();

const argument = process.argv[2];
if (!argument || process.argv.length !== 3)
  throw new Error(
    "Usage: node --import tsx scripts/verify-course-package.ts <reviewed-registration.json>",
  );
const entry = configuration.parse(JSON.parse(await readFile(argument, "utf8")));
const coverBytes = await readFile(
  resolve("apps/web/public", "." + entry.profile.artwork.source),
);
const release = await courseRegistry(resolve("content"), [entry])(entry.slug);
if (!release) throw new Error("Package registration failed");
const curriculum = await readPackageCurriculum(release);
for (const file of Object.keys(release.seal))
  await readVerifiedFile(release, file);
if (release.seal["cover-artwork.json"]) {
  const artwork = z
    .object({
      source: nonempty,
      sha256: z.string().regex(/^[a-f0-9]{64}$/),
      bytes: z.number().int().positive(),
    })
    .parse(
      JSON.parse(
        (await readVerifiedFile(release, "cover-artwork.json")).toString(
          "utf8",
        ),
      ),
    );
  if (
    artwork.source !== entry.profile.artwork.source ||
    artwork.sha256 !== createHash("sha256").update(coverBytes).digest("hex") ||
    artwork.bytes !== coverBytes.length
  )
    throw new Error("Proposed cover does not match the sealed artwork");
}
const protectedObjects = [
  ...release.checkpoints
    .filter(({ key }) => key !== release.previewKey)
    .map((part) => ({
      checkpointId: part.id,
      localFile: "lessons/" + part.key + ".json",
      objectKey: storageKey(release, part.key, "lessons.json"),
    })),
  ...release.resources.flatMap((resource) =>
    resource.checkpoints.flatMap((key) =>
      resource.storageKeys[key]
        ? [
            {
              checkpointId: release.checkpoints.find(
                (part) => part.key === key,
              )!.id,
              localFile: resource.file,
              objectKey: resource.storageKeys[key],
            },
          ]
        : [],
    ),
  ),
].map((item) => ({ ...item, sha256: release.seal[item.localFile] }));
console.log(
  JSON.stringify(
    {
      mode: "read-only local publication plan",
      course: release.course,
      version: release.version,
      previewPath: release.previewHref,
      lessons: curriculum.parts.reduce((n, part) => n + part.lessons.length, 0),
      publicResources: release.resources
        .filter((item) => !Object.keys(item.storageKeys).length)
        .map(({ id, file }) => ({ id, file })),
      protectedObjects,
    },
    null,
    2,
  ),
);
