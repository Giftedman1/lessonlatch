# Phase 5A · Landing page and course discovery

The production build is running locally for independent review. [Open the landing page](http://127.0.0.1:3230/) · [Open the course catalogue](http://127.0.0.1:3230/catalogue)

## Implementation

- The landing page leads with the subject-neutral brand, one searchable catalogue, and the first published course. The course card uses hosted catalogue pricing and educator data plus the verified title, five hours, ten lessons, three paid checkpoints and tools from the Customer Churn Analysis release.
- The shared navigation provides Explore courses, How it works, For educators, Sign in and Get started. Signed-in visitors see their account email, My learning and Sign out. A single search form matches published titles, summaries, checkpoint names, educators and verified course metadata. The catalogue uses the same matcher for submitted queries.
- The Learn-to-Own demonstration calculates credit, remaining USD and Testnet CKB, and ownership percentage from the actual published checkpoint prices. State lives in the browser component. The demo calls no quote, purchase, budget, receipt or entitlement endpoint.
- The learning section shows the verified public preview workspace and an exercise using the public sample. Its course-specific roadmap follows preparation, exploratory analysis, Power BI reporting and business recommendations. No protected lesson or download artifact was copied into the public directory.
- Educator information describes checkpoint pricing and the illustrative 88% / 12% split. The Fiber section uses the three recorded payer-session times and distinct application confirmation-to-merchant times. The FAQ links to existing public sections, and the footer labels USD reference pricing and CKB Testnet.

## Components and changed files

| Area | Files |
| --- | --- |
| Landing structure, educational evidence, educator proposition and metadata | `apps/web/app/page.tsx`, `apps/web/app/discovery.css` |
| Shared navigation, search and footer | `apps/web/app/layout.tsx`, `apps/web/app/site-navigation.tsx`, `apps/web/app/course-search.tsx` |
| Catalogue read model and reusable card | `apps/web/lib/discovery.ts`, `apps/web/lib/course-search.ts`, `apps/web/app/discovery-course-card.tsx`, `apps/web/app/catalogue/page.tsx` |
| Simulation and public explanation | `apps/web/app/ownership-demo.tsx`, `apps/web/app/how-it-works/page.tsx` |
| Approved mark and verified public screenshot | `apps/web/public/ledger/logo-mark.svg`, `apps/web/public/ledger/churn-preview-workspace.jpg` |
| Isolated browser checks and screenshots | `scripts/accept-phase3-browser.mjs`, `scripts/verify-landing-browser.mjs`, `docs/evidence/phase5a/` |

The homepage and catalogue render on the server from the existing published-course RPC. The request-scoped discovery read is shared with the navigation. Only the search, mobile-menu interactions and simulation require dedicated client code. The existing Fraunces, Inter and IBM Plex Mono configuration uses Next.js font optimization. The public screenshot has declared dimensions and responsive image sizing. Page title, description and Open Graph fields were verified in the running build.

## Design decisions and differences from V3

- Used the V3 section order and discovery emphasis with one search in the navigation. Removed duplicate hero search, planned subject panels and empty course cards.
- The **hero image is provisional**. It is the approved logo mark from the design handover on a reserved neutral panel. The V3 staircase-and-door illustration is excluded. A later approved asset can replace the mark within the same panel.
- Used the existing cohort illustration as the course cover. Replaced the workspace placeholder with the actual public preview screenshot and the published sample exercise. Course-specific imagery appears only in the featured course sections.
- Used an informational educator section and genuine navigation destinations. The public copy describes the current Testnet acceptance without promising production settlement times, routing fees or payouts.

The nested V3 index and rationale were inspected. The design handover was supplied as a local ZIP, so its brand, screen and interaction references were inspected from the archive.

## Verification

- Chromium passed layout and search-position checks at **320, 390, 640, 768, 1024, 1280 and 1440 CSS pixels**. Browser checks verified the skip link and visible focus, reduced motion, Escape, arrow-key result selection, explicit empty and no-results searches, and touch selection. The live browser independently verified that Enter submits an empty or unmatched query and opens a highlighted result.
- All eight ownership combinations passed. The test checked displayed percentages and remaining price, then used the simulated upgrade and reset. No checkout API call was observed.
- Verified anonymous navigation, signed-in learner identity and sign-out. Verified the catalogue, course details, free preview, explanation, registration and sign-in routes, plus the native FAQ disclosure.
- Formatting, lint, strict TypeScript, the production build, **39 existing unit and worker tests**, and the full disposable PostgreSQL regression suite passed. The browser harness recorded 13 acceptance groups. [Browser check results](evidence/phase5a/browser-checks.json)
- The hosted read-only fingerprint of orders, quotes, receipts, entitlements, budgets, reservations, permits, attempts, identities and slots was identical before and after Phase 5A. The value was `d6c109b66376deaf25b49794ca699026`. Both Pudge programs were disarmed, with eight total receipts and 15 entitlements across simulated and actual records. Shared exposure remained **27,001,000 shannons**, including the original **3,001,000-shannon** unresolved reservation.

## Screenshots

| View | Captured application screenshot |
| --- | --- |
| Desktop full page | [Desktop full](evidence/phase5a/desktop-full.jpg) |
| Desktop hero and first course | [Hero and discovery](evidence/phase5a/desktop-hero-discovery.jpg) |
| Mobile full page | [Mobile full](evidence/phase5a/mobile-full.jpg) |
| Mobile navigation and search | [Navigation](evidence/phase5a/mobile-navigation.jpg) · [Search](evidence/phase5a/mobile-search.jpg) |
| Ownership demonstration | [Partial ownership](evidence/phase5a/demo-partial.jpg) · [Full ownership](evidence/phase5a/demo-full.jpg) |
| Featured course | [Learning workspace](evidence/phase5a/featured-learning.jpg) |
| Educator and Fiber sections | [Educator and Fiber](evidence/phase5a/educators-and-fiber.jpg) |

## Remaining limitations

The live catalogue currently has one course. The hero mark awaits a separately approved asset. Browser checks used Chromium and the in-app browser. Separate Safari or Firefox, physical devices and assistive-technology conformance were outside this pass. The build is ready for the founder’s independent review.

