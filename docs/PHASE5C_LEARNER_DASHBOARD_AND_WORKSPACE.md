# Phase 5C · Learner dashboard and learning workspace

**Local production preview.** [Public free preview](http://127.0.0.1:3233/preview) · [My learning](http://127.0.0.1:3233/account) · [Course overview](http://127.0.0.1:3233/courses/customer-churn-analysis) · [Data preparation workspace](http://127.0.0.1:3233/courses/customer-churn-analysis/learn/preparation)

The account and protected workspace use the existing learner sign-in and entitlements. The production preview is bound to loopback and runs with simulated checkout, actual admission and payment execution disabled.

## Implementation and design

- **My learning** confirms the authenticated account and leads with a continuation card. It selects the first owned incomplete checkpoint, names its first lesson, and offers Start learning, Continue learning or Replay based on recorded completion. My courses presents access, progress, ownership credit and remaining reference price. Empty, unavailable and pending records have explicit guidance. Account settings, receipts, purchase history and budget consent retain their original entry points.
- **Learning workspace** uses a short checkpoint heading, the course name and direct links to My learning and the overview. A sticky desktop curriculum and native mobile disclosure link to checkpoints and anchor to lessons in the current checkpoint. Previous and next lesson links preserve the reading position through browser fragments. Wide tables and code blocks scroll within the content area.
- **Reading and resources** use the existing released objectives, text, exercises, illustrations, examples and downloads. The generic workspace renders resource names and formats and can show descriptions when supplied. The current release uses names and formats. Its telecommunications examples are composed through a course-specific supplement.
- **Access and completion** use separate states. The locked presentation shows the public checkpoint summary, lesson titles and reference price. A pending purchase links to its existing status while access remains gated. The authorized reader still checks entitlements before reading hosted lessons, and downloads still use the existing short-lived authorization. Completion is checkpoint-level and uses the existing progress RPC. Replay opens the lesson again with retained access.

## Reusable architecture and changed files

| Area                                                                                | Files                                                                                                                                                     |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Learner identity, account shell and library                                         | `apps/web/lib/account-data.ts`, `apps/web/app/account/page.tsx`, `apps/web/app/account/learning-library.tsx`, `apps/web/app/account/learning-library.css` |
| Workspace rendering, curriculum and responsive layout                               | `apps/web/app/learning-workspace.tsx`, `apps/web/app/workspace-curriculum.tsx`, `apps/web/app/lesson-reader.css`                                          |
| Authorized lesson loader, public curriculum projection and course-specific examples | `apps/web/app/lesson-reader.tsx`, `apps/web/lib/course-release.ts`, `apps/web/app/churn-lesson-supplement.tsx`                                            |
| Preview, paid route and completion return location                                  | `apps/web/app/preview/page.tsx`, `apps/web/app/courses/[slug]/learn/[checkpoint]/page.tsx`, `apps/web/app/account/actions.ts`                             |
| Browser harness and local fixture                                                   | `scripts/accept-phase3-browser.mjs`, `scripts/verify-learning-browser.mjs`, `scripts/phase5c-fixture.mjs`                                                 |

The dashboard and workspace use course and curriculum data with subject-neutral layouts. The curriculum projects lesson titles for navigation. The existing authorized loader supplies protected bodies and resource links only after the access check.

## Acceptance and provenance

- **Hosted records read-only.** Verified the learner with no ownership, a fully entitled learner, and the legacy learner with a purchase under review. The full learner’s genuine dashboard showed zero of three paid checkpoints completed and could open the first owned lesson. The hosted legacy checkpoint remained locked. Anonymous and signed-in unentitled requests to the protected download returned HTTP 401 and 404 respectively. The entitled request used the existing signed redirect and returned bytes matching the published SHA-256.
- **Isolated fixtures.** Verified partial ownership with $3.00 credit and $9.00 remaining, a queued purchase, a completed course, unavailable library data, and checkpoint completion and replay. The fixture stored completion in a private loopback browser cookie. The disposable PostgreSQL suite separately exercised the real progress RPC and entitlement restrictions. Hosted completion records were read only.
- **Responsive and keyboard checks.** Thirteen Chromium acceptance groups passed. The run covered the dashboard and an owned workspace containing a wide table and code at 320, 390, 640, 768, 1024, 1280 and 1440 CSS pixels. The test covered current lesson indication, previous and next lesson anchors, mobile curriculum selection, keyboard entry, visible focus and reduced motion. [Browser acceptance results](evidence/phase5c/browser-checks.json)
- **Regression checks.** Formatting, lint, strict TypeScript, the production build, all 39 unit and worker tests, and the disposable PostgreSQL suite passed.

## Financial and entitlement preservation

Hosted queries were read only before implementation and after verification. The fingerprint of orders, quotes, receipts, entitlements, budgets, reservations, permits, attempts, payment identities and acceptance slots matched at `d6c109b66376deaf25b49794ca699026`.

| Verified item                       |              Before |               After |
| ----------------------------------- | ------------------: | ------------------: |
| Both actual Pudge programs disarmed |                 Yes |                 Yes |
| Shared actual spending exposure     | 27,001,000 shannons | 27,001,000 shannons |
| Original unresolved reservation     |  3,001,000 shannons |  3,001,000 shannons |
| Actual and simulated receipts       |                   8 |                   8 |
| Actual and simulated entitlements   |                  15 |                  15 |

The local payment gate remained closed. No execution worker was started, and no payment, publication, migration, deployment or push occurred.

## Screenshot index

Signed-in captures mask account identifiers. Partial ownership and completion screenshots are visibly labelled isolated fixtures.

| Screenshot                                                                | Viewport and state                                     |
| ------------------------------------------------------------------------- | ------------------------------------------------------ |
| [New learner](evidence/phase5c/dashboard-new.jpg)                         | 1440 CSS px, hosted learner with empty library         |
| [Partial ownership](evidence/phase5c/dashboard-partial-fixture.jpg)       | 1440 CSS px, isolated single-checkpoint dashboard      |
| [Full ownership](evidence/phase5c/dashboard-full.jpg)                     | 1440 CSS px, hosted full owner                         |
| [Mobile dashboard](evidence/phase5c/dashboard-mobile.jpg)                 | 390 CSS px, hosted full owner                          |
| [Desktop workspace](evidence/phase5c/desktop-learning-workspace.jpg)      | 1440 CSS px, hosted entitled learner                   |
| [Mobile workspace](evidence/phase5c/mobile-learning-workspace.jpg)        | 390 CSS px, curriculum collapsed                       |
| [Mobile curriculum](evidence/phase5c/mobile-curriculum.jpg)               | 390 CSS px, curriculum expanded                        |
| [Public free preview](evidence/phase5c/public-free-preview.jpg)           | 1440 CSS px, anonymous                                 |
| [Owned lesson resources](evidence/phase5c/owned-lesson-resources.jpg)     | 1440 CSS px, authorized checkpoint resource list       |
| [Locked checkpoint](evidence/phase5c/locked-checkpoint.jpg)               | 1440 CSS px, signed-in learner without entitlement     |
| [Completed checkpoint](evidence/phase5c/completed-checkpoint-fixture.jpg) | 1440 CSS px, isolated completion confirmed with Replay |
| [Purchase under review](evidence/phase5c/dashboard-under-review.jpg)      | 1440 CSS px, existing hosted legacy purchase           |

## Limitations and follow-up

- Progress is stored by checkpoint. Continuation starts at the first lesson of the first eligible incomplete checkpoint. There is no persistent lesson-level completion or reading-position tracking. Course completion is derived from completed paid checkpoints once the learner owns the full course.
- The browser run used desktop Chromium with viewport emulation and the one published course. Firefox, Safari, physical devices and assistive-technology testing remain open.
- **Phase 5F polish candidates.** Review curriculum disclosure and focus on physical phones and with assistive technology. Revisit the density of the learner dashboard when more than one course is available. The provisional Phase 5A hero artwork remains separate.
- **Phase 5G copy candidates.** Review purchase-status language across the dashboard and workspace, explain the relationship between checkpoint progress and ownership, and standardize resource descriptions as editorial metadata becomes available.

Phase 5C is ready for independent review. Phase 5D requires explicit approval.
