# Phase 5D · Checkout, receipts and account

[Course and checkout entry](http://127.0.0.1:3235/courses/customer-churn-analysis) · [My learning and account](http://127.0.0.1:3235/account) · [Purchase history](http://127.0.0.1:3235/account#history) · [Spending limit](http://127.0.0.1:3235/account#budget) · [Sign in](http://127.0.0.1:3235/sign-in)

The production review server is bound to loopback. Actual purchase admission, execution and simulated checkout are disabled. The separate [loopback fixture](http://127.0.0.1:3236/?fixture=checkpoint) demonstrates quote, consent and confirmation states with local responses and synthetic data.

## Implementation and financial presentation

- Checkout starts with the authenticated email, an account-switching action, the course artwork and the educational purchase scope. Included checkpoints come from the server quote’s coverage IDs and display their published lesson titles. Ownership and still-locked checkpoints have distinct labels.
- The server quote supplies the USD reference price, Testnet principal, routing-fee ceiling, maximum charge, prior credit and price basis. The UI displays the remaining reference price before and after settlement using those values. The maximum charge remains visible beside confirmation on mobile. The verified routing fee appears in payment status and the receipt when known.
- Budget consent stays separate from quote review and purchase confirmation. Saving a limit uses the existing server action, and the budget displays authorized, available, reserved and settled amounts. The existing quote action also handles expiry and availability. The browser removes the expired confirmation action and the refreshed quote needs its own confirmation.
- Payment status preserves the existing polling and uses the authoritative states for submitted, verifying, under review, closed unpaid and settled. Only verified settlement displays unlocked access and a receipt link. Existing confirmation recovery retains its stored request key.
- Receipts use the authorized receipt record and show the original amount, final or pending fee, total when known, earned credit, purchase and settlement dates when available, receipt ID and a copyable payment reference. Actual receipts label the off-chain Testnet payment hash. Simulated receipts label a simulation reference. No explorer link is used.
- Purchase history retains pending and under-review entries. Settled purchase kinds use the existing receipt read. A single checkpoint is attributed to its receipt by the purchase activity record. A multi-checkpoint receipt lists coverage when the owner’s entitlement and other receipt records establish it. Ambiguous historical coverage falls back to the learner’s current-access entry point.

## Reusable components and changed files

| Area                                                                       | Files                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout dialog, financial summary and course context                      | `apps/web/app/simulated-checkout.tsx`, `apps/web/app/checkout-summary.tsx`, `apps/web/app/courses/course-details.tsx`, `apps/web/app/courses/[slug]/page.tsx`                                                                                                                                            |
| Status, amount presentation, receipts and accessible hash copying          | `apps/web/app/account/payments/[purchaseId]/page.tsx`, `apps/web/app/account/payments/[purchaseId]/tracker.tsx`, `apps/web/app/account/receipts/[receiptId]/page.tsx`, `apps/web/app/account/payment-details.tsx`, `apps/web/app/account/receipt-view.tsx`, `apps/web/app/account/copy-payment-hash.tsx` |
| Account history, spending budget, authentication context and shared styles | `apps/web/app/account/page.tsx`, `apps/web/app/account/purchase-history.tsx`, `apps/web/app/account/spending-budget.tsx`, `apps/web/app/account/purchase-experience.css`, `apps/web/app/account/actions.ts`, `apps/web/app/sign-in/screen.tsx`, `apps/web/lib/account-data.ts`                           |
| Browser harness and isolated scenarios                                     | `scripts/accept-phase3-browser.mjs`, `scripts/verify-purchase-browser.mjs`, `scripts/phase5d-fixture.mjs`                                                                                                                                                                                                |

Payment APIs, financial migrations, state-machine logic, ledger writes, entitlement rules and the published course material were outside the change.

## Acceptance results

| Checkout model       | Quote coverage                                                          | USD credit before | USD remaining before → after | Testnet principal |  Maximum fee / charge |
| -------------------- | ----------------------------------------------------------------------- | ----------------: | ---------------------------: | ----------------: | --------------------: |
| Checkpoint           | Data preparation · 3 lessons                                            |             $0.00 |               $12.00 → $9.00 |          0.03 CKB | 0.00001 / 0.03001 CKB |
| Learn-to-Own upgrade | Exploratory data analysis and Dashboard and recommendations · 6 lessons |             $3.00 |                $9.00 → $0.00 |          0.09 CKB | 0.00001 / 0.09001 CKB |
| Direct full course   | All 3 paid checkpoints · 9 lessons                                      |             $0.00 |               $12.00 → $0.00 |          0.12 CKB | 0.00001 / 0.12001 CKB |

- **Isolated browser fixtures.** Quote display and coverage, no purchase upon quote opening, distinct budget consent, insufficient capacity, expiry and fresh quote, unavailable checkout, one request with one idempotency key after rapid double activation, and a pending payment with locked access.
- **Hosted records, read only for financial data.** Verified the actual Testnet full-course receipt and settlement, the legacy under-review status, and a historical simulated receipt. An anonymous receipt request returned HTTP 401. A different authenticated learner was denied at both the receipt page and API, and the authorized owner received HTTP 200. Browser sign-in and sign-out used the existing account actions.
- **Responsive and interaction.** Fifteen Chromium groups passed. Checkout, the hosted account, payment status and receipt pages were exercised at 320, 390, 640, 768, 1024, 1280 and 1440 CSS pixels without page or dialog horizontal overflow. Browser checks covered keyboard focus and return to the trigger, reduced motion, history, budget and account navigation. [Browser acceptance results](evidence/phase5d/browser-checks.json)
- **Regression checks.** Formatting, lint, strict TypeScript, production build, 39 unit and worker tests and the disposable PostgreSQL suite passed. The database tests separately exercised real stale-quote, concurrent confirmation, same-key replay, authorization and settlement enforcement.

## Financial and entitlement preservation

Read-only hosted fingerprints matched before implementation and after acceptance at `d6c109b66376deaf25b49794ca699026`. The fingerprint covers purchases, quotes, receipts, entitlements, budgets, reservations, permits, attempts, payment identities and acceptance slots.

| Check                               |              Before |               After |
| ----------------------------------- | ------------------: | ------------------: |
| Both actual Pudge programs disarmed |                 Yes |                 Yes |
| Actual Testnet shared exposure      | 27,001,000 shannons | 27,001,000 shannons |
| Original unresolved reservation     |  3,001,000 shannons |  3,001,000 shannons |
| Actual and simulated receipts       |                   8 |                   8 |
| Actual and simulated entitlements   |                  15 |                  15 |

Local admission remained closed. The browser used hosted financial records for read-only review. Every quote, budget change and confirmation in the acceptance browser ran against the isolated fixture. No worker started and no actual or hosted simulated purchase was created.

## Screenshot index

| Evidence                                                                        | Viewport and provenance                           |
| ------------------------------------------------------------------------------- | ------------------------------------------------- |
| [Desktop checkpoint checkout](evidence/phase5d/desktop-checkpoint-checkout.jpg) | 1440 CSS px · isolated quote                      |
| [Mobile checkout](evidence/phase5d/mobile-checkout.jpg)                         | 390 CSS px · isolated quote                       |
| [Learn-to-Own upgrade](evidence/phase5d/learn-to-own-upgrade.jpg)               | 1440 CSS px · isolated quote                      |
| [Direct full course](evidence/phase5d/direct-full-course.jpg)                   | 1440 CSS px · isolated quote                      |
| [Spending consent](evidence/phase5d/spending-consent.jpg)                       | 1440 CSS px · isolated unchecked consent          |
| [Insufficient budget](evidence/phase5d/insufficient-budget.jpg)                 | 1440 CSS px · isolated quote                      |
| [Expired quote](evidence/phase5d/expired-quote.jpg)                             | 1440 CSS px · isolated quote                      |
| [Pending purchase](evidence/phase5d/pending-purchase.jpg)                       | 1440 CSS px · isolated confirmation result        |
| [Under review](evidence/phase5d/under-review-purchase.jpg)                      | 1440 CSS px · hosted legacy purchase              |
| [Verified settlement](evidence/phase5d/verified-settlement.jpg)                 | 1440 CSS px · hosted Testnet settlement           |
| [Actual Testnet receipt](evidence/phase5d/testnet-receipt.jpg)                  | 1440 CSS px · hosted full-course receipt          |
| [Simulated receipt](evidence/phase5d/simulated-receipt.jpg)                     | 1440 CSS px · hosted historical simulated receipt |
| [Purchase history](evidence/phase5d/purchase-history.jpg)                       | 1440 CSS px · hosted learner account              |
| [Spending budget](evidence/phase5d/spending-budget.jpg)                         | 1440 CSS px · hosted learner account              |
| [Account settings](evidence/phase5d/account-settings.jpg)                       | 1440 CSS px · hosted learner account              |
| [Authentication](evidence/phase5d/authentication.jpg)                           | 1440 CSS px · anonymous sign-in entry             |

Hosted screenshots mask account identifiers. Fixture identities are synthetic.

## Limits and follow-up

- Browser coverage used Chromium and emulated viewports. Physical devices, Firefox, Safari and assistive technology remain open. The live review server’s closed admission means fresh quotes and confirmation were exercised locally against the fixture.
- **Phase 5F.** Review scroll and focus behavior on physical phones, test receipt copying with browser permissions and assistive technology, and review long account and course labels.
- **Phase 5G.** Review the labels for principal, maximum charge, pending fees and budget reservations with first-time buyers. Align purchase-status and ownership language across the course, account and receipt screens.

Phase 5D awaits independent review. Phase 5E requires explicit approval.
