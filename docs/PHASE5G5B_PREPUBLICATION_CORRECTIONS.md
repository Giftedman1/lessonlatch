# Phase 5G.5B · Final pre-publication corrections

14 December 2026 WAT · Building Micropayment Applications with Fiber Network v1.0.0.

## Candidate and presentation

- The reviewed seal remains `3bd6e9ae1e993a1ab704cfcd845203721ead67bad74479f7e593b33fc2284989`. All 29 sealed payload files verified against it. The only Fiber registration metadata change adds the study disclosure outside the seal. No educational materials or asset bytes changed.
- Course artwork captions now come from the course profile. The Customer Churn profile retains “Telecommunications portfolio project”; the Fiber profile has no caption. Its detail page displays **4 hours guided learning**, separately discloses **2–4 hours of independent capstone work**, and identifies the course as offline-first. The optional Fiber v0.10.1 Testnet extension has not been freshly executed.
- The neutral cover remains a placeholder on isolated fixtures and in the unpublished local proposal. Once approved, put the 960 × 540 WebP at `apps/web/public/course-artwork/fiber-payment-channels.webp`, verify the binary, check the crops and use `/course-artwork/fiber-payment-channels.webp` as the approved registry source. Preserve decorative empty alt text. [Artwork requirements](FIBER_COVER_ARTWORK_INTEGRATION.md)

## Course-aware storefront

The course server page takes membership mode from the existing authenticated `my_checkout_mode` read, retains the existing global flags, and limits actual checkout visibility to the same Customer Churn course identity pinned by `pudge_quote` and `pudge_scope`. Quote and confirmation authorization remains enforced by the existing backend. The Pudge storefront decision does not replace the exact learner, slot, course, offer and spending checks. Resource access still requires the actual checkpoint entitlement. Simulation uses the existing cohort and global simulation gate.

| Isolated state | Fiber detail and access |
| --- | --- |
| Public visitor | Free preview and worksheet, sign-in eligibility link and no purchase buttons. Anonymous protected download denied. |
| Signed-in without eligibility | Free preview and locked paid checkpoints, with an account-unavailable message and no purchase buttons. |
| Existing authorized simulation cohort | With the simulation flag enabled, checkpoint and full-course controls appear under “Simulated checkout. No Testnet payment is sent.” Confirmation still requires the existing consent and worker conditions. |
| Customer Churn owner without simulation eligibility | Retains Churn ownership and replay. Ownership or credit does not carry to Fiber. Protected Fiber content remains locked. An owner who separately has simulation membership follows the simulation policy. |
| Pudge cohort during a hypothetical Churn-only window | Fiber explicitly says actual checkout is unavailable and shows no purchase controls. Churn continues to show actual controls under its normal rules. No cohort or application gate was changed to create this fixture. |

The browser fixtures exercised the real presentation components and course-scope function. The Pudge example models a deliberately open Churn window and uses no hosted accounts. The isolated database regression checks that the Fiber UUID cannot receive a Pudge quote when the Churn window is open. [Before screenshots](evidence/phase5g5b/before-screenshot-index.json) · [After screenshots](evidence/phase5g5b/after-screenshot-index.json) · [Browser eligibility results](evidence/phase5g5b/after-browser.json)

## Educator attribution for founder approval

Hosted read-only inspection found one educator, **LessonLatch**, with one linked Auth account that exists, one published course and eight attributed historical receipts. The catalogue pulls the educator's display name from its educator record. The educator dashboard authorizes the linked account. Receipts retain the educator ID used at settlement. The current model has one unique Auth link per educator record.

| Option | Public attribution and effect |
| --- | --- |
| A · Reuse the existing designation | **By LessonLatch** consistently in catalogue and detail. Use the existing educator ID and Auth mapping. Existing reporting and historical attribution are preserved. This works with the current schema and presentation. |
| B · Add Academy as the Fiber publisher brand | **Published by LessonLatch Academy** as a separately approved, course-specific display label. Keep **Educator: LessonLatch** and the existing educator ID for structured catalogue/ledger/dashboard attribution. This needs the approved course metadata and display treatment consistently on relevant public surfaces. It does not need a second Auth account. It is a branding decision, with no change to historical receipt attribution. |
| C · Academy is a distinct educator | Display **By LessonLatch Academy** through a new educator record after separate approval. A different linked Auth account is needed for a separately authorized Academy educator dashboard; the schema does not allow reuse of the existing Auth link on a second educator. An unlinked row could appear in the catalogue but would have no authenticated dashboard. Use only if separate educator and reporting attribution is intended. |
| Rename the existing educator | A global rename changes the existing site's displayed educator identity, including Churn. The existing receipt educator ID would remain, but the public attribution would change. This does not satisfy the requirement to preserve existing attribution. |

No option was selected in hosted data. No educator row, account or mapping was written.

## Pricing and illustrative commission for approval

| Offer | Reference price | Demonstration principal | 12% illustrative commission, USD / shannons |
| --- | ---: | ---: | ---: |
| Foundations | $2.00 | 2,000,000 | $0.24 / 240,000 |
| First payment | $3.00 | 3,000,000 | $0.36 / 360,000 |
| Application | $4.00 | 4,000,000 | $0.48 / 480,000 |
| Reliability | $5.00 | 5,000,000 | $0.60 / 600,000 |
| Full course | $14.00 | 14,000,000 | $1.68 / 1,680,000 |

Illustrative full-course educator net is **$12.32 / 12,320,000 shannons**. Proposal uses the existing 1,200 basis point convention. Reference prices and simulated units are separate labels. No hosted price, commission, payout or purchase record was created.

## Verification

Passed 14 corrected browser scenarios at 390 px and 1,440 px. Confirmed 401 for an anonymous paid download, 404 for an unrelated owner, and 200 for the entitled synthetic viewer. Formatting, lint, strict TypeScript, all 42 existing tests, the disposable database suite and the production build passed. The build has 27 production traces with no match for either unpublished draft. [Regression results](evidence/phase5g5b/regression-results.json) · [All 12 verified screenshots](evidence/phase5g5b/capture-index.json)

## Preservation and publication decision

Both actual Pudge programs remained disarmed; local purchase admission remained closed. The original **3,001,000-shannon** reservation, 27,001,000 shannons of aggregate exposure, 8 receipts, 15 entitlements and hosted catalogue, price and asset fingerprints matched. Customer Churn v1.0.0 remains the only active release. Its v1.0.1 candidate remains unchanged and unpublished. The Fiber candidate remains unregistered. [Preservation evidence](evidence/phase5g5b/preservation.json) · [Final publication approval checklist](FIBER_PUBLICATION_CHECKLIST.md)

Remain at the approval gate for final artwork, distribution rights, publisher attribution, the 12% convention and explicit publication authorization. Video is optional.
