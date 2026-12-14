# LessonLatch course package contract

Only entries in the server-only [course registry](../apps/web/lib/course-registry.ts) can serve a course release. The registry entry binds the immutable catalogue course UUID and slug to an approved folder, one active numeric version, the SHA-256 of its exact integrity file, and reviewed public metadata. There is no request-selectable release version, directory scan, or fallback to a newer local package.

## Registry and discovery

| Field                    | Requirement                                                                                                                                                                                                                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id and slug              | Match the approved database course UUID and lowercase hyphenated slug. Each registry value is unique.                                                                                                                                                                                     |
| folder and activeVersion | An allowlisted lower-case package folder under the repository content directory and a three-part numeric content version. Use a unique folder per course. Keep this independent of dataset and price versions.                                                                            |
| sealSha256               | Lowercase SHA-256 of the exact reviewed integrity.json bytes. Record it after review. Never repin a seal merely to accept a checksum failure.                                                                                                                                             |
| profile                  | Category, discovery keywords, approved local artwork, software tools, measurable learning objectives, intended audience, prerequisites, project, labelled deliverables and resource guidance. In course and educator views, lesson counts and duration derive from the sealed curriculum. |
| legacy                   | Reserved for the original Customer Churn /preview and unscoped resource compatibility URLs. New courses use course-scoped URLs.                                                                                                                                                           |

For new artwork use an approved asset under apps/web/public/ledger or apps/web/public/course-artwork. Supply a local raster/SVG with usable crop, review at narrow and wide widths, and keep the full course title available as HTML. Keep decorative assets out of the accessibility name. Do not place protected lesson data in public artwork. The telecom case variant is reserved for the existing flagship.

## Files and schema

```text
content/<folder>/v<activeVersion>/
  manifest.json
  integrity.json
  lessons/<checkpoint-key>.json
  data/<name>.<format>
  resources/<name>.<format>
```

- **manifest.json** requires version, course (id, slug, title), checkpoints and resources. The optional dataset_version describes the dataset independently. A public preview requires previewCheckpoint naming one registered checkpoint. publicResources is the explicit list of public resource IDs belonging solely to that preview. A course without a preview omits previewCheckpoint and has no public resources.
- **Checkpoints** use stable UUIDs, unique safe keys, titles and positive integer minutes. Preserve database ordinals and preview classification. One lesson document per key contains stable unique lesson IDs within the checkpoint, title, positive minutes, objectives, explanation, steps, outcome and mistake. Lesson minutes sum to the checkpoint estimate. A publicly listed curriculum contains titles and IDs. Lesson bodies are read only after access is determined.
- **Resources** use a logical ID unique within the release, descriptive label, optional description, file, format, checkpoint keys, a solution flag and storageKeys. Filenames are lower-case, with the extension matching csv, md, sql, json, xlsx, dax, png or txt. No paths outside data/ or resources/. Every protected key exactly matches folder/vVersion/checkpoint/filename. Public resources have no storage keys and cannot be shared with a protected checkpoint. Protected assets can be shared across approved checkpoints by listing each key and creating each corresponding authorized object. The same logical ID may occur in another course.
- **integrity.json** requires release and sha256, a map of relative paths to lowercase hashes. Seal the manifest, every lesson document and every resource. Publication preflight verifies every declared entry and checks curriculum totals, key ownership and publicly classified resource boundaries. Trusted filesystem paths must resolve within the registered release. A link redirect requires a signed URL for the exact verified Storage object.

## Routes and authorization

New courses use /courses/<slug>/preview, /courses/<slug>/learn/<checkpoint-key> and /api/v1/courses/<slug>/resources/<id>. Customer Churn keeps /preview, its existing paid learning URLs and /api/v1/course-resources/<id>. A registered course binds its catalogue ID, release and checkpoint. A learner must have a matching course entry and permitted checkpoint in the server-side library, and existing Storage RLS must authorize the exact object. Anonymous protected downloads return 401 and signed-in learners without access receive 404 without a signed URL. Unavailable objects and invalid checksums fail closed. Local content mode still requires authorization for protected bytes.

Use the [preflight and rollback workflow](COURSE_PUBLICATION_AND_ROLLBACK.md) for each new version.
