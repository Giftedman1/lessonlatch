# Phase 5G.1 · Prioritized findings register

Severity: P0 materially misleading, P1 significant, P2 editorial or conversion, P3 optional. Classification states whether the issue is a verified defect/ambiguity or an editorial judgment. Replacement wording is proposed.

## P0

No finding assigned this severity.

## P1

### G04 · Homepage Learn-to-Own steps

- **Source** apps/web/app/page.tsx:38
- **Current** Own the rest
- **Classification** Verified ambiguity
- **Proposed** Unlock the remaining checkpoints. Eligible checkpoint purchases reduce the remaining course price.
- **Reason** Ownership can be confused with copyright or redistribution rights. The model grants account-bound access and eligible credit.
- **Evidence** Phase 4 entitlements and course coverage.
- **Change scope** Copy

### G05 · Homepage Learn-to-Own FAQ

- **Source** apps/web/app/page.tsx:57
- **Current** charges only the difference
- **Classification** Verified omission
- **Proposed** The upgrade price is the course price after eligible checkpoint credit. The quote shows any maximum routing fee separately.
- **Reason** The reference-price difference and fee-inclusive Testnet authorization are different quantities.
- **Evidence** All three rendered quotes and recorded fee caps.
- **Change scope** Copy

### G06 · Homepage royalty FAQ

- **Source** apps/web/app/page.tsx:68
- **Current** How are educators paid?
- **Classification** Verified mismatch
- **Proposed** How is educator revenue reported? Reports show an illustrative 88% educator share and 12% platform share. No payouts or transfers occur in this demo.
- **Reason** The question implies transfers even though the answer disclaims them.
- **Evidence** Educator report and Phase 4 summary.
- **Change scope** Copy

### G07 · Homepage Fiber timings

- **Source** apps/web/app/page.tsx:339
- **Current** Confirmation to merchant settlement
- **Classification** Verified label mismatch
- **Proposed** Confirmation to merchant payment verification
- **Reason** The recorded end marker is the application’s merchant verification observation. Label native payer timing as Fiber node payment session and state the single private Pudge Testnet route.
- **Evidence** Exact 276, 215, 161 ms and 16.404, 15.346, 16.824 s match Phase 4.
- **Change scope** Copy

### G13 · Course CTA when unactionable

- **Source** apps/web/app/courses/course-details.tsx:223
- **Current** Testnet checkout is currently paused.
- **Classification** Verified clarity gap
- **Proposed** Testnet checkout is paused. You can still open the free preview and any lessons you already have access to.
- **Reason** Give the learner an available path without implying a purchase is possible.
- **Evidence** Public/hosted course and closed gates.
- **Change scope** Copy

### G14 · Course prerequisites

- **Source** apps/web/lib/course-profile.ts:21
- **Current** prerequisites:
- **Classification** Verified omission
- **Proposed** State which exercises require desktop Excel with Power Query, the SQLite workflow, and Windows for Power BI Desktop. Flag install and setup time separately.
- **Reason** Learners can determine whether they can finish the capstone before buying.
- **Evidence** Published guides and Microsoft tooling documentation; desktop execution remains unverified.
- **Change scope** Copy + content-version update

### G16 · Dashboard continuation

- **Source** apps/web/app/account/learning-library.tsx:52
- **Current** Continue learning
- **Classification** Verified ambiguity
- **Proposed** Continue [checkpoint]
- **Reason** This selects an eligible checkpoint and opens its first lesson. Keep completion text separate and avoid promising the last-read position.
- **Evidence** Selection logic and rendered owner dashboard.
- **Change scope** Copy

### G17 · Legacy replay action

- **Source** apps/web/app/account/replay-asset.tsx:35
- **Current** Prepare protected sample
- **Classification** Verified action mismatch
- **Proposed** Get sample link; then Open sample CSV
- **Reason** Describe the two-step flow. Announce that the link is ready and valid for 60 seconds. Keep the access route and policy.
- **Evidence** Replay component and retained artifact authorization contract.
- **Change scope** Copy

### G18 · Workspace ownership/completion

- **Source** apps/web/app/learning-workspace.tsx:101
- **Current** Owned · Incomplete
- **Classification** Verified ambiguity
- **Proposed** Access granted · Checkpoint not marked complete
- **Reason** An entitled learner may not have started or may have finished without self-marking. No per-lesson completion is persisted.
- **Evidence** Workspace state logic and hosted rendered lessons.
- **Change scope** Copy

### G21 · Checkout consent action

- **Source** apps/web/app/simulated-checkout.tsx:344
- **Current** on Fiber Testnet
- **Classification** Verified clarity gap
- **Proposed** Confirm Testnet purchase
- **Reason** Show principal and maximum authorized charge immediately beside the action. The current button quotes only principal despite authorizing a fee-inclusive maximum elsewhere.
- **Evidence** All three unconfirmed rendered modal variants.
- **Change scope** Copy/adjacent disclosure; preserve quote guard

### G22 · Checkout amount hierarchy

- **Source** apps/web/app/checkout-summary.tsx:109
- **Current** Remaining after settlement
- **Classification** Verified ambiguity
- **Proposed** Course price remaining after this purchase (USD reference)
- **Reason** Disambiguate future course upgrade balance from remaining Testnet budget. Explain that the final CKB charge is principal plus verified routing fee.
- **Evidence** All three rendered quote types.
- **Change scope** Copy

### G23 · Checkout quote expiry

- **Source** apps/web/app/checkout-summary.tsx:169
- **Current** Quote expires
- **Classification** Verified usability gap
- **Proposed** This quote is valid until [time, zone]. If it expires, get a fresh quote and review it before confirming.
- **Reason** Avoid UTC-only comprehension burden. Use timezone and date basis consciously. Preserve the original expiresAt and expiration checks.
- **Evidence** Rendered quote and guarded expiry/refresh logic.
- **Change scope** Copy; approval if adding display-time formatting

### G24 · Checkout unknown submission

- **Source** apps/web/app/simulated-checkout.tsx:225
- **Current** We could not verify the submission
- **Classification** Verified safety communication gap
- **Proposed** We can’t confirm whether your purchase was submitted. Check purchase history before trying again. Do not start a second purchase while this one is unresolved.
- **Reason** Distinguish uncertain submission from known rejection. Preserve existing confirmation recovery and idempotency keys.
- **Evidence** Confirmation recovery branch source.
- **Change scope** Copy

### G26 · Payment tracker under review

- **Source** apps/web/app/account/payments/[purchaseId]/tracker.tsx:92
- **Current** Wait for
- **Classification** Verified ambiguity
- **Proposed** We haven’t verified this purchase. Check purchase history for updates. Don’t make another payment for it while it’s under review.
- **Reason** A verified result does not necessarily authorize another payment. Do not imply a completion time or publish a technical cause.
- **Evidence** Existing unresolved hosted order and tracker state model.
- **Change scope** Copy

### G28 · Spending authorization

- **Source** apps/web/app/account/spending-budget.tsx:74
- **Current** Limit in shannons
- **Classification** Verified comprehension barrier
- **Proposed** Spending limit (shannons). 100,000,000 shannons = 1 CKB. State that saving a limit does not submit a purchase.
- **Reason** Keep consent separate and show authorized, reserved, settled and available with those meanings. Decimal entry requires explicit approval and integer-safe conversion.
- **Evidence** Hosted account, source input and Phase 5D tests.
- **Change scope** Copy; additional approval for new input format

### G30 · Educator aggregate history

- **Source** apps/web/app/educator/dashboard.tsx:313
- **Current** Verified purchase counts by settlement mode.
- **Classification** Verified scope ambiguity
- **Proposed** Settled purchases by type. Counts are totals for each reporting mode.
- **Reason** Sales history sounds like date-level records. Keep one unique learner per mode and distinguish purchase counts from entitlements.
- **Evidence** Hosted actual and historical totals; dashboard explicitly lacks individual sale dates.
- **Change scope** Copy

### G31 · Educator revenue reporting

- **Source** apps/web/app/educator/dashboard.tsx:288
- **Current** The illustrative split is
- **Classification** Verified financial ambiguity
- **Proposed** Gross recorded sales · Illustrative platform share · Illustrative educator share
- **Reason** Avoid reading educator net as withdrawable balance. Label USD reference amounts and separate Testnet CKB from simulated CKB in headings and narration.
- **Evidence** Hosted educator report and Phase 4 summary.
- **Change scope** Copy

### G33 · Preview exercise

- **Source** content/customer-churn/v1.0.0/lessons/preview.json:22
- **Current** Hand in a short hypothesis
- **Classification** Verified instruction mismatch
- **Proposed** Save a short hypothesis, its numerator and denominator and a project plan in your own notes.
- **Reason** The workspace saves self-marked checkpoint completion and has no submission or grading surface.
- **Evidence** Rendered preview, workspace controls and published rubric.
- **Change scope** Content-version update

### G34 · Data preparation SQL setup

- **Source** content/customer-churn/v1.0.0/lessons/preparation.json:40
- **Current** SQLite
- **Classification** Verified instructional gap
- **Proposed** Create raw_telecom as an all-text staging table. Provide tested CLI import steps with the header excluded from rows, then run the cleaning script.
- **Reason** The script expects the raw staging table. A novice can load the header as a row or infer the wrong types if setup is underspecified.
- **Evidence** Release README and passing disposable SQLite verifier.
- **Change scope** Content-version update

### G35 · EDA segments

- **Source** content/customer-churn/v1.0.0/lessons/analysis.json:37
- **Current** all approved dimensions
- **Classification** Verified inconsistency
- **Proposed** Core lab: plan, contract and one support segment. Use the labelled extension list for additional dimensions and compare to the checked SQL output.
- **Reason** The lesson’s list and answer suite have different scope. A 40-minute slot is better supported by staged tasks.
- **Evidence** Published nine checked tables, exercise file and lesson list.
- **Change scope** Content-version update

### G36 · Dashboard KPI validation

- **Source** content/customer-churn/v1.0.0/resources/dashboard-guide.md:16
- **Current** 24-month row in the manifest
- **Classification** Verified reference ambiguity
- **Proposed** Open Analytical answer checks (JSON). Find groups → contract_type → 24-month. Expect 176 accounts, 23 churns and 13.07%.
- **Reason** The technical release manifest does not contain those metrics. The existing downloadable answers file does.
- **Evidence** Manifest and independent stratification/SQLite calculation.
- **Change scope** Content-version update

### G37 · Excel and DAX comparison

- **Source** content/customer-churn/v1.0.0/resources/dashboard-guide.md:22
- **Current** empty intersection
- **Classification** Verified cross-tool specification gap
- **Proposed** Compare counts first. Accept Excel “n.a.” and DAX/SQLite blank as the same undefined rate only when the eligible count is zero.
- **Reason** The workbook reference uses n.a. for undefined rates. DAX and SQL leave the rate blank/NULL.
- **Evidence** OOXML IFERROR formula, checked SQL and Microsoft DIVIDE reference.
- **Change scope** Content-version update

### G41 · Ownership demo

- **Source** apps/web/app/ownership-demo.tsx:94
- **Current** owned by price
- **Classification** Verified metric ambiguity
- **Proposed** [N]% of the reference course price covered
- **Reason** Price-weighted credit is neither checkpoint count nor learning completion. Pair with “You selected [N] of [total] checkpoints” if space permits.
- **Evidence** Rendered partial demo and calculation source.
- **Change scope** Copy

## P2

### G01 · Homepage hero

- **Source** apps/web/app/page.tsx:92
- **Current** Discover new skills
- **Classification** Editorial
- **Proposed** Start with a free lesson. Buy the part you need, then apply eligible checkpoint credit if you upgrade.
- **Reason** Lead with the actual purchasing model while preserving the tagline and subject-neutral promise.
- **Evidence** Rendered hero and controlled purchase models.
- **Change scope** Copy

### G02 · Homepage benefits and featured courses

- **Source** apps/web/app/page.tsx:138
- **Current** Start learning today
- **Classification** Editorial
- **Proposed** Featured course
- **Reason** One published course currently anchors the marketplace. Reduce repeated generic calls to browse and use catalogue as the destination.
- **Evidence** Rendered homepage and catalogue.
- **Change scope** Copy

### G03 · Homepage preview section

- **Source** apps/web/app/page.tsx:274
- **Current** Try the actual preview
- **Classification** Editorial
- **Proposed** Open the free preview
- **Reason** The action and cost are explicit. The preview narrative can say contacted support rather than called support because the data records contacts without channel.
- **Evidence** Public preview, data dictionary and rendered workspace proposition.
- **Change scope** Copy

### G08 · Homepage Testnet status

- **Source** apps/web/app/page.tsx:322
- **Current** Powered by Fiber
- **Classification** Editorial
- **Proposed** How the Testnet payment demo works
- **Reason** Connect the network explanation to checkout availability, scope and the fact that test CKB is involved. Avoid a production reliability implication.
- **Evidence** Phase 4 acceptance scope and current admission disabled.
- **Change scope** Copy

### G09 · Home, catalogue and social metadata

- **Source** apps/web/app/page.tsx:13
- **Current** openGraph:
- **Classification** Verified coverage gap
- **Proposed** Give indexable public routes unique titles, useful summaries and suitable social titles. Keep the tagline in the home title.
- **Reason** Course and preview intent differ from general marketplace intent. Where visible, duplicated inherited metadata adds little context.
- **Evidence** Rendered metadata and route metadata source.
- **Change scope** Copy + deployment-domain approval for canonical URLs and social images

### G10 · Navigation search

- **Source** apps/web/app/course-search.tsx:89
- **Current** Submit course search
- **Classification** Editorial
- **Proposed** Search courses
- **Reason** Shorter action matches the visible search field. Result count and no-match feedback should remain concise.
- **Evidence** Rendered desktop and mobile navigation and catalogue search.
- **Change scope** Copy

### G11 · Catalogue loading

- **Source** apps/web/app/catalogue/loading.tsx:4
- **Current** Loading LessonLatch
- **Classification** Verified scope mismatch
- **Proposed** Loading courses…
- **Reason** The learner is waiting for a catalogue, not the whole application.
- **Evidence** Loading boundary source. Browser capture did not force network latency.
- **Change scope** Copy

### G12 · Catalogue empty state

- **Source** apps/web/app/catalogue/catalogue-view.tsx:105
- **Current** No courses match your search.
- **Classification** Editorial
- **Proposed** No courses match this search. Try a course topic or clear filters.
- **Reason** Use different actions for zero published inventory, filtered no results and temporary unavailability.
- **Evidence** Rendered no-result catalogue and source branches.
- **Change scope** Copy

### G15 · Registration and authentication

- **Source** apps/web/app/sign-in/form.tsx:51
- **Current** Registration could not be completed
- **Classification** Editorial
- **Proposed** We couldn’t create your account. Check the details you entered, or sign in if you already have an account.
- **Reason** Use a helpful, privacy-preserving error without confirming whether an email exists. Use Creating account… or Signing in… for the pending label.
- **Evidence** Rendered form and source branches; no submissions made.
- **Change scope** Copy

### G19 · Free preview completion

- **Source** apps/web/app/learning-workspace.tsx:331
- **Current** Record preview completion
- **Classification** Editorial
- **Proposed** Sign in to save preview completion
- **Reason** Explain why the link leaves the workspace when anonymous. Retain the actual saved checkpoint-level scope.
- **Evidence** Preview and completion route source.
- **Change scope** Copy

### G20 · Course resource labels

- **Source** apps/web/app/learning-workspace.tsx:294
- **Current** Worked solutions and expected results
- **Classification** Editorial
- **Proposed** Check your work: worked solutions and expected results
- **Reason** Give learners a reason to open the disclosure after an attempt. Describe CSV, SQL, Excel, DAX and reference images by purpose and file type.
- **Evidence** Manifest labels, rendered resource lists and 23 live hash checks.
- **Change scope** Copy for shared headings; content-version update for metadata

### G25 · Payment tracker verified

- **Source** apps/web/app/account/payments/[purchaseId]/tracker.tsx:80
- **Current** Merchant settlement verified. Your access is ready.
- **Classification** Editorial
- **Proposed** Payment verified. Your lessons are ready.
- **Reason** Retain merchant verification as secondary detail on actual Testnet. Continue labelling simulation explicitly and use Access unlocked as the outcome.
- **Evidence** Hosted actual payment and receipt; simulation branch and receipt.
- **Change scope** Copy

### G27 · Payment tracker closed unpaid

- **Source** apps/web/app/account/payments/[purchaseId]/tracker.tsx:83
- **Current** Closed without settlement.
- **Classification** Editorial
- **Proposed** Closed without payment. This purchase did not unlock any new lessons.
- **Reason** Use payment rather than settlement in primary text. Do not imply existing lessons were revoked.
- **Evidence** Closed-unpaid source branch; no new order created.
- **Change scope** Copy

### G29 · Receipts

- **Source** apps/web/app/account/receipt-view.tsx:75
- **Current** Ownership credit earned
- **Classification** Editorial
- **Proposed** Credit toward the full course
- **Reason** Make clear this is course-price credit. Keep receipt mode, verified final fee, currency and checkpoint coverage visible.
- **Evidence** Actual and historical simulated hosted receipts.
- **Change scope** Copy

### G32 · Shared error and denial

- **Source** apps/web/app/error.tsx:5
- **Current** Page unavailable
- **Classification** Editorial
- **Proposed** We couldn’t load this page. Try again, or return to the catalogue when available.
- **Reason** Give one actual recovery path in each context. Keep not found, permission denial, service outage and empty states distinct without disclosing another user’s record.
- **Evidence** Global error source, framework 404 and educator access denial.
- **Change scope** Copy; link/action changes if a recovery action is absent

### G38 · Final portfolio assessment

- **Source** content/customer-churn/v1.0.0/resources/rubric.md:11
- **Current** Use 1 and 3 points
- **Classification** Editorial
- **Proposed** Self-assess using the 20-point rubric. Add minimum submission artifacts and one worked example for an intermediate score.
- **Reason** Rubric works offline. Anchors make scoring and portfolio packaging easier without pretending the app grades work.
- **Evidence** Published rubric and dashboard exercise.
- **Change scope** Content-version update

### G39 · Dashboard reference asset

- **Source** content/customer-churn/v1.0.0/resources/dashboard-guide.md:43
- **Current** Use the reference layout
- **Classification** Editorial
- **Proposed** Use the reference image as a layout example, then build your own interactive report. Include textual totals and a reading-order check.
- **Reason** Distinguish the PNG from an editable Power BI report. The downloaded reference is a static image.
- **Evidence** Published PNG, manifest and desktop validation limits.
- **Change scope** Content-version update

### G40 · Course preview search metadata

- **Source** apps/web/app/preview/page.tsx:8
- **Current** title: "Free preview"
- **Classification** Verified metadata specificity gap
- **Proposed** Customer Churn Analysis free preview
- **Reason** Use a course-specific title and preview description keyed to the introductory telecom exercise. Keep protected routes out of public discovery.
- **Evidence** Rendered preview metadata and body.
- **Change scope** Copy

### G42 · Resource downloads and privacy

- **Source** apps/web/app/account/replay-asset.tsx:44
- **Current** Open protected sample
- **Classification** Editorial
- **Proposed** Open sample CSV (opens in a new tab)
- **Reason** Name the resource action and its target. Never expose signed URL mechanics or storage keys.
- **Evidence** Rendered behavior from retained Phase 5 verification and local source.
- **Change scope** Copy

## P3

No finding assigned this severity.
