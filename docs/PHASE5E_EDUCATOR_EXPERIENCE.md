# Phase 5E · Educator experience

[Educator workspace](http://127.0.0.1:3237/educator) · [Public educator information](http://127.0.0.1:3237/#educators) · [Isolated empty workspace fixture](http://127.0.0.1:3238/?fixture=empty)

The production preview is bound to loopback. Use the existing educator account to enter the workspace. Actual purchase admission, payment execution and simulated checkout are disabled for the preview.

## Implementation and design

- The workspace uses the authenticated educator’s identity and links to attributed revenue, published courses, sales history, My learning and sign-out. The public educator section explains the free preview, independent checkpoint purchases, ownership credit and the illustrative split, and links directly to the workspace.
- Revenue uses separate actual Fiber Testnet and simulated reports. Each displays unique purchasing learners, verified purchases, USD references and CKB amounts for gross attribution, the illustrative 12% platform share and the 88% educator net. Values come from the existing receipt-based reports, including their rounding. The workspace offers no payout or withdrawal action.
- The course overview joins the educator-scoped published course list to the public catalogue. It shows the approved course artwork, duration, lesson count, free preview, checkpoint structure and reference prices. It links to the published course and preview.
- Sales history presents the supported aggregate purchase-type counts by mode. Each verified purchase contributes once, including upgrades that grant multiple checkpoints. Receipt-level dates, per-course revenue and checkpoint-level sale attribution are unavailable through the educator RPCs. The workspace explains that scope.
- On smaller screens, the mode summaries stack and price and revenue tables wrap within their available width. The layouts retain the shared LessonLatch navigation, typography and palette.

## Reusable components and changed files

| Area                                                                     | Files                                                                                                     |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Authoritative reporting and access                                       | `apps/web/lib/educator.ts`, `apps/web/lib/account-data.ts`, `apps/web/app/educator/page.tsx`              |
| Dashboard shell, course overview, mode summaries and sales-history table | `apps/web/app/educator/dashboard.tsx`, `apps/web/app/educator/educator.css`                               |
| Public proposition and existing account access                           | `apps/web/app/page.tsx`, `apps/web/app/account/page.tsx`, `apps/web/app/sign-in/screen.tsx`               |
| Browser verification and fixtures                                        | `scripts/accept-phase3-browser.mjs`, `scripts/verify-educator-browser.mjs`, `scripts/phase5e-fixture.mjs` |
| Disposable cross-educator isolation check                                | `tests/database/pudge-scope.test.mjs`                                                                     |

The workspace uses the existing `my_pudge_educator_earnings` and `my_educator_earnings` RPCs. Their existing authorization resolves the educator from the authenticated session and scopes attribution to that educator. The browser receives aggregate metrics and public course metadata. There is no new API permission, privileged database connection or migration in the application path.

## Financial attribution verification

The hosted educator RPCs matched an independent read-only aggregation of fulfilled receipts. Purchasers were counted once per reporting mode. Commission and educator net were checked using stored receipt amounts. The original legacy order remains under review and contributes no verified revenue. [Sanitized financial verification](evidence/phase5e/financial-verification.json)

| Reporting mode        | Unique purchasing learners | Verified purchases | Checkpoint / upgrade / direct full course | Gross USD / CKB             | Illustrative commission USD / CKB | Illustrative educator net USD / CKB |
| --------------------- | -------------------------: | -----------------: | ----------------------------------------- | --------------------------- | --------------------------------- | ----------------------------------- |
| Actual Fiber Testnet  |                          2 |                  3 | 1 / 1 / 1                                 | $24.00 / 0.24 CKB           | $2.88 / 0.0288 CKB                | $21.12 / 0.2112 CKB                 |
| Historical simulation |                          3 |                  5 | 2 / 2 / 1                                 | $36.00 / 0.36 simulated CKB | $4.32 / 0.0432 simulated CKB      | $31.68 / 0.3168 simulated CKB       |

Customer Churn Analysis is the educator’s one published course. Its verified reference prices are $3.00 for Data preparation, $4.00 for Exploratory data analysis and $5.00 for Dashboard and recommendations, with a $12.00 full-course price. The free preview and three paid checkpoints make up the five-hour, ten-lesson release.

## Acceptance results and privacy

- **Hosted browser and API, read only for financial data.** Verified the educator’s sign-in, course list, financial totals and purchase-type breakdown. Anonymous access redirected to educator sign-in. A hosted learner saw the access-denied screen without reporting data and both earnings RPCs returned permission error `42501`. No learner email, ID or payment hash appeared in the rendered workspace.
- **Disposable PostgreSQL.** A second authenticated educator got zero receipts, learners and course attribution from both earnings RPCs while the fixture’s owning educator had verified revenue. The suite also passed settlement, commission arithmetic, role isolation and spending-cap regressions.
- **Isolated presentation fixtures.** Verified the empty workspace, complete report unavailability and one temporarily unavailable mode alongside the other mode’s zero-record report.
- **Responsive and interaction.** Fourteen Chromium groups passed. The run verified financial and course tables at 320, 390, 640, 768, 1024, 1280 and 1440 CSS pixels without page-level horizontal overflow. Keyboard checks covered visible focus, the skip link, and section navigation. Reduced-motion media was checked. [Browser acceptance results](evidence/phase5e/browser-checks.json)
- **Regression checks.** Formatting, lint, strict TypeScript, the production build, all 39 unit and worker tests, and the disposable PostgreSQL suite passed.

## Financial and entitlement preservation

The read-only hosted fingerprint matched before implementation and after acceptance at `d6c109b66376deaf25b49794ca699026`. It covers purchases, quotes, receipts, entitlements, budgets, reservations, permits, attempts, identities and acceptance slots.

| Check                               |              Before |               After |
| ----------------------------------- | ------------------: | ------------------: |
| Both actual Pudge programs disarmed |                 Yes |                 Yes |
| Shared actual exposure              | 27,001,000 shannons | 27,001,000 shannons |
| Original unresolved reservation     |  3,001,000 shannons |  3,001,000 shannons |
| Actual and simulated receipts       |                   8 |                   8 |
| Actual and simulated entitlements   |                  15 |                  15 |

Local admission remained closed. No purchases, payments, educator payouts, hosted payment-worker starts, funding, migrations, deployments or pushes were performed for this phase.

## Screenshot index

Hosted captures mask the educator account identifier. The empty workspace uses isolated fixture data.

| Screenshot                                                                      | View and source                                          |
| ------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [Desktop educator dashboard](evidence/phase5e/desktop-educator-dashboard.jpg)   | 1440 CSS px · authenticated hosted educator              |
| [Mobile educator dashboard](evidence/phase5e/mobile-educator-dashboard.jpg)     | 390 CSS px · authenticated hosted educator               |
| [Published course overview](evidence/phase5e/published-course-overview.jpg)     | 1440 CSS px · hosted published course                    |
| [Checkpoint structure](evidence/phase5e/checkpoint-structure.jpg)               | 1440 CSS px · hosted course pricing and release metadata |
| [Actual Testnet sales and revenue](evidence/phase5e/actual-testnet-revenue.jpg) | 1440 CSS px · hosted actual Testnet aggregate            |
| [Simulated sales and revenue](evidence/phase5e/simulated-revenue.jpg)           | 1440 CSS px · hosted historical simulated aggregate      |
| [Purchase-type breakdown](evidence/phase5e/purchase-type-breakdown.jpg)         | 1440 CSS px · hosted counts by type and mode             |
| [Sales history](evidence/phase5e/sales-history.jpg)                             | 1440 CSS px · hosted aggregate history and its scope     |
| [Empty workspace](evidence/phase5e/empty-educator-fixture.jpg)                  | 1440 CSS px · isolated empty presentation fixture        |
| [Unauthorized access](evidence/phase5e/unauthorized-access.jpg)                 | 1440 CSS px · hosted learner denied access               |

## Limits and cumulative refinement register

Current educator reporting is aggregate-only. Sale dates, receipt rows, revenue by course and ownership rollups require a separately authorized educator-scoped read model. Public educator registration, course editing, publishing and payouts remain unavailable in the current frontend. Browser coverage used one published course and Chromium viewport emulation. Physical devices, Safari, Firefox and assistive-technology coverage remain open.

| Phase                                   | Deferred refinements                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5F · Visual, responsive and interaction | Final landing hero artwork requires separate approval. Review curriculum disclosure and focus on physical phones and with assistive technology, plus multi-course dashboard density and catalogue sorting with multiple courses. Refine account spacing, the budget progress bar, subject-neutral authentication artwork, checkout scroll and focus, mobile pricing visibility, prominence of the maximum authorized charge, and long account and course labels. Verify receipt copying with browser permissions and assistive technology. Review educator tables with longer course names, larger counts and multiple published courses. |
| 5G · Content and terminology            | Align language for ownership, checkpoint completion, purchase verification, principal, maximum charge, pending fees and reservations. Improve quote-expiry language and resource descriptions. Explore a human-readable CKB budget input with exact integer conversion while retaining the existing limit, consent and server validation rules. Review educator terms such as gross attribution, illustrative commission and net attribution with first-time users.                                                                                                                                                                       |

Phase 5E is ready for independent review. Phase 5F requires explicit approval.
