# Phase 5G.3 · Multi-course content architecture

## Scope, time box and deadline

The initial assessment put the narrow content-layer implementation within the eight-hour engineering limit. It uses the existing purchase and data model, one explicit active production registration, offline preflight, isolated synthetic tests and a local production compatibility run. A generic privileged publisher, new course authoring and new payment eligibility were outside this increment.

The internal submission target is **17 December 2026**. The deadline is **18 December at 23:59 UTC / 19 December at 12:59 a.m. WAT**. For one approved, fully authored Fiber course, allow roughly **one to two focused days** for course-package validation, accessibility and security review, release approval and publication rehearsal. This excludes course authoring and approval wait. Proceed only if materials, approvals and a clean QA rehearsal are available by **15 December WAT**. Otherwise preserve the validated flagship for the submission and reserve 16–17 December for QA, deployment review, documentation, video and submission. AI Agents and Project Management remain future candidates.

## Implementation

- A server-only registry binds the active version, course UUID, slug, approved package folder, reviewed seal and public metadata. Loaders accept only registered course slugs and protect local and Storage prefixes. The verified manifest allows variable checkpoint counts, public previews, duplicate logical resource IDs across courses, versioned Storage objects and paid-resource checksums.
- The course overview, discovery, educator catalogue lists, preview, lesson workspace, learner continuation and receipt navigation use each course’s curriculum. Course category is searchable and becomes a filter when more than one category is available. Checkpoint completion validates the course/checkpoint pair before passing it to existing Supabase authorization. The original case art and educational supplements are explicitly limited to their course and version.
- New URLs are course-scoped. Existing Customer Churn public preview, paid lesson URLs and legacy downloads remain compatible. Signed downloads are checksum-verified before an existing 307 response. Protected resources require a matched course, release and entitled checkpoint, followed by existing private Storage authorization. No raw lesson body, secret or signed URL is returned in a denied response.
- Production still registers **Customer Churn v1.0.0** only. Local preflight also passed for the unpublished v1.0.1 candidate without setting the active pointer. No additional hosted catalogue records, prices, users or Storage objects were created or published.

## Verification

| Layer                               | Result and scope                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Format, lint, strict types, build   | Passed, including Next production build.                                                                                                                                                                                                                                                                                                                |
| Unit and worker suite               | 42 passed, including three package tests covering two synthetic courses, package validation, activation and rollback.                                                                                                                                                                                                                                   |
| Disposable database                 | Passed existing suites and a two-course isolated regression for unequal prices, exact checkpoint/upgrade/full-course coverage, scoped credit and progress, cross-account resource/receipt denial, one shared limit, parallel intents and delayed reconciliation. No Pudge intent was created in the synthetic case.                                     |
| Existing production-preview browser | 31 observations, including seven viewport widths, public legacy and scoped previews, locked other-account lesson, authorized learner continuation, receipt links and separate educator reports.                                                                                                                                                         |
| Existing resource release           | All 23 resource entries matched the original release checksums. Anonymous protected access was denied without a signed URL. Wrong-account receipt and resource access returned 404. Legacy download alias and scoped route both passed.                                                                                                                 |
| Synthetic browser scope             | Two widths passed in an isolated browser rendering of the actual catalogue and library components. Verified two categories, filter, price sort, course-specific preview links, distinct credits, and priority for an unfinished checkpoint over a completed partial course.                                                                             |
| Preservation                        | Financial and entitlement fingerprints matched before and after. Both Pudge programs were disarmed; local admission was closed. Original 3,001,000-shannon reservation and shared 27,001,000-shannon exposure remained intact. 101 scoped source files, including both course releases, worker, migrations and financial routes, matched byte-for-byte. |

## Review and approval

- [Course package contract](COURSE_PACKAGE_CONTRACT.md)
- [Publication and rollback workflow](COURSE_PUBLICATION_AND_ROLLBACK.md)
- [Founder desktop validation checklist](CUSTOMER_CHURN_DESKTOP_VALIDATION.md)
- [Acceptance evidence](evidence/phase5g3/VALIDATION.md)
- [Sanitized financial evidence](evidence/phase5g3/financial-preservation.json)

Risks remaining for a separately approved release are a complete Fiber course package, a separately authorized hosted acceptance pass for the actual second course before activation, the live-host trace and authorization smoke test, and the extra read for checksum verification ahead of legacy signed redirects. Use immutable private object keys and approve timing and resource size on future packages. Customer Churn v1.0.1 requires desktop validation before any publication decision. Phase 5H, deployment, course activation and changes to actual Pudge eligibility remain separate decisions.
