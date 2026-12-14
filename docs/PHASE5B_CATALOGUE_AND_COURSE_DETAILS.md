# Phase 5B · Course catalogue and course details

The local production build is ready for independent review. [Open the catalogue](http://127.0.0.1:3231/catalogue) · [Open Customer Churn Analysis](http://127.0.0.1:3231/courses/customer-churn-analysis)

## Implementation

- The catalogue uses the existing shared search matcher and published-course reader. It shows the real published count and supports a free-preview filter and alphabetical or reference-price sorting. Query parameters preserve search and filter selections. An empty catalogue, an unsuccessful search and an unavailable catalogue each have a distinct message.
- Reused the Phase 5A course card, brand and navigation. A single published course gets a featured layout. The same card renders in a responsive grid as the catalogue grows. The subject-specific artwork, tools and course profile come from the first published course.
- The course page presents the five-hour, ten-lesson telecom case study with the published educator, learning outcomes, prerequisites, portfolio deliverables, public resources and the curriculum from free preview through the three paid checkpoints. It links directly to the existing preview and entitled lessons.
- The ownership summary shows the reference price, earned credit, remaining upgrade price in USD and Testnet CKB, and ownership by monetary value. The curriculum shows checkpoint prices and ownership. It provides Continue learning and Replay actions for owned content and status links for purchases awaiting verification. Learning completion continues to use the existing progress state.
- Purchase eligibility, quotes, checkout actions, content access and settlement still use the existing application paths. The review server keeps checkout disabled. The landing simulation gained an explicit full-ownership confirmation using its existing calculation and isolated browser state.

| Area                                                    | Changed files                                                                                                                                               |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Published catalogue, filtering and sorting              | `apps/web/app/catalogue/page.tsx`, `apps/web/app/catalogue/catalogue-view.tsx`                                                                              |
| Public course profile and shared discovery read model   | `apps/web/lib/course-profile.ts`, `apps/web/lib/discovery.ts`                                                                                               |
| Course details, ownership and responsive layout         | `apps/web/app/courses/[slug]/page.tsx`, `apps/web/app/courses/course-details.tsx`, `apps/web/app/course-ownership.tsx`, `apps/web/app/course-discovery.css` |
| Landing simulation confirmation                         | `apps/web/app/ownership-demo.tsx`                                                                                                                           |
| Local browser checks and isolated presentation fixtures | `scripts/accept-phase3-browser.mjs`, `scripts/verify-course-discovery-browser.mjs`, `scripts/phase5b-fixture.mjs`                                           |

## Acceptance verification

| Area                                  | Result                                                                                                                                                                                                                                                                  |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Responsive layouts                    | Chromium passed both pages at **320, 390, 640, 768, 1024, 1280 and 1440 CSS pixels**, including checks for horizontal overflow.                                                                                                                                         |
| Catalogue                             | Verified the published count, matching and unmatched queries, clear and reset actions, preview filter, sort selection and navigation. The empty catalogue used an isolated fixture.                                                                                     |
| Public access                         | Verified course navigation, anonymous sign-in entry and the published free preview. The anonymous protected download request returned HTTP 401.                                                                                                                         |
| Hosted learner presentation           | Read-only checks verified zero ownership, full ownership and the legacy under-review state. The zero-ownership learner was denied protected content. The fully entitled learner could continue into a protected lesson and access its download.                         |
| Partial ownership and queued purchase | Isolated fixtures verified one owned checkpoint at **$3 credit, $9 / 0.09 CKB remaining, 25% owned** and two owned checkpoints at **$7 credit, $5 / 0.05 CKB remaining, 58% owned**. The queued fixture displayed its verification status and removed purchase actions. |
| Interaction                           | Verified keyboard navigation and visible focus, reduced-motion media settings, and the landing simulation’s full-ownership confirmation.                                                                                                                                |
| Regression                            | Formatting, lint, strict TypeScript, the production build, 39 existing unit and worker tests, and the disposable PostgreSQL regression suite passed.                                                                                                                    |

[Read the 12 browser acceptance results](evidence/phase5b/browser-checks.json)

## Financial and entitlement preservation

Read-only queries before implementation and after browser testing produced the same fingerprint, `d6c109b66376deaf25b49794ca699026`. It covers orders, quotes, receipts, entitlements, budgets, reservations, permits, attempts, payment identities and acceptance slots. Both hosted Pudge programs were disarmed. Local admission was closed, and the review server ran with payment execution disabled.

| Hosted check                      |              Before |               After |
| --------------------------------- | ------------------: | ------------------: |
| Shared actual exposure            | 27,001,000 shannons | 27,001,000 shannons |
| Legacy unresolved reservation     |  3,001,000 shannons |  3,001,000 shannons |
| Actual and simulated receipts     |                   8 |                   8 |
| Actual and simulated entitlements |                  15 |                  15 |

Phase 5B used the published course release and preserved its assets and metadata. All payment and worker checks used existing tests or read-only records. No Fiber operation, hosted migration, deployment or push was performed.

## Screenshot index

| Screenshot                                                          | Viewport and state                       |
| ------------------------------------------------------------------- | ---------------------------------------- |
| [Desktop catalogue](evidence/phase5b/catalogue-desktop.jpg)         | 1440 px, published catalogue             |
| [Mobile catalogue](evidence/phase5b/catalogue-mobile.jpg)           | 390 px, published catalogue              |
| [Search results](evidence/phase5b/search-results.jpg)               | 1440 px, matching query                  |
| [Search no results](evidence/phase5b/search-no-results.jpg)         | 1440 px, unmatched query                 |
| [Desktop course details](evidence/phase5b/course-desktop.jpg)       | 1440 px, anonymous full page             |
| [Mobile course details](evidence/phase5b/course-mobile.jpg)         | 390 px, anonymous full page              |
| [Zero ownership](evidence/phase5b/ownership-zero.jpg)               | 1440 px, signed-in hosted learner        |
| [Partial ownership](evidence/phase5b/ownership-partial-fixture.jpg) | 1440 px, isolated one-checkpoint fixture |
| [Full ownership](evidence/phase5b/ownership-full.jpg)               | 1440 px, signed-in hosted learner        |
| [Under review](evidence/phase5b/purchase-under-review.jpg)          | 1440 px, signed-in legacy learner        |
| [Free preview](evidence/phase5b/free-preview-entry.jpg)             | 1440 px, public learning workspace       |

Authenticated screenshots are cropped to exclude account identifiers in the navigation.

## Review limits

The hosted catalogue has one published course, so browser tests exercised sort selection without comparing the order of multiple published courses. Browser coverage used desktop Chromium with viewport emulation. Safari, Firefox, physical devices and assistive-technology testing remain open. Phase 5A’s final hero artwork is still awaiting separate approval.
