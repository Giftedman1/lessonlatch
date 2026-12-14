# Phase 4E · actual Learn-to-Own upgrade acceptance

**Current status:** migration 202612120012 applied and verified on lessonlatch-dev. Both actual programs remain disarmed. Phase 4D evidence is preserved. The live upgrade and the remaining protected materials await separate approval.

## Hosted readiness verified

| Check                | Observed result                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Learner and course   | Dedicated independent Pudge learner, Customer Churn Analysis, checkpoint Data preparation.                                                                                                       |
| Durable checkpoint   | Purchase and receipt **c327765b-7f38-4c63-b0a5-e8598af9def8**, fulfilled. Protected replay and a fresh sign-in preserve the one entitlement.                                                     |
| Write-ahead identity | Stored expected SHA-256 equals the verified checkpoint payment hash **0xc7376e016cf6845dfad25e16911a8016f0b0b76b1e2caf409c779f6f118f6612**. One issue and one send permit.                       |
| Price and credit     | Pinned version **40000000-0000-4000-8000-000000000001**. Full course $12.00 and 0.12 CKB, settled credit $3.00 and 0.03 CKB, remaining $9.00 and 0.09 CKB.                                       |
| Learner budget       | 15,000,000 shannons authorized, 3,000,000 settled, zero held and 12,000,000 available.                                                                                                           |
| Channel              | Both existing v0.10.1 nodes reported ChannelReady. Payer 99.97 CKB, merchant 0.03 CKB, zero pending TLCs, and successful private merchant stdin node-info check.                                 |
| Worker               | Dedicated authenticated heartbeat HTTP 200 and empty lease HTTP 204. Legacy observation was rejected with HTTP 409. Execution remained off.                                                      |
| Shared accounting    | 6,001,000 shannons occupied and 993,999,000 remaining under the single 1,000,000,000-shannon cap.                                                                                                |
| Historical records   | Legacy 3,001,000-shannon reservation, one issue permit, zero send permits and zero settlement. The five simulated purchases, five receipts and nine entitlements match the previous fingerprint. |
| Hosted schema        | Eleven migrations applied. The existing independent program cap is 3,001,000 shannons and its one slot is consumed.                                                                              |

## Approved migration scope

- [Staged migration 202612120012](../supabase/proposed/202612120012_pudge_learn_to_own.sql), SHA-256 **1b5ebf58a0ef2061dcabaa8a6320868258179ba6d8f6c378db7d6b0d87c719e3**. Dependency is the exact approved hosted history through 202612120011. The proposal takes the existing advisory lock and verifies the disarmed baseline, prior receipt and entitlement, independent counters, unchanged learner budget, one prior order, expired windows, and shared exposure before changing configuration.
- Widen the existing slot constraint to admit only independent slot 2 for **714b3c03-e924-47d7-a304-b85d8f14ab54**. Insert exactly one empty slot. Retain the immutable consumed slot 1 and all linked records.
- Set the independent program lifetime cap to **12,001,000 shannons**, which is the previous 3,000,000 settled principal plus the proposed **9,001,000** fee-inclusive maximum. Preserve the **1,000,000,000-shannon** shared cap and **15,000,000-shannon** learner budget.
- Tighten the new quote scope to the pinned version, a full-course offer over exactly the two remaining checkpoint IDs, **900 cents**, **9,000,000 shannons** and a **1,000-shannon** fee ceiling. Require the same prior completed settlement, fee finalization, finished job, historical expected hash, bound payment hash, and Data preparation entitlement. The prior slot and legacy behavior retain their existing checks.
- Keep both checkout flags and window records untouched. Reuse the existing idempotent confirmation, serialized slot assignment, shared cap and unique entitlement rules. Add one private predicate with direct app and browser execution denied. No new tables, wallets, channels, storage volumes, Worker IDs or RPC exposure.
- The local worker can select the same pinned route with an explicit **independent-upgrade** profile. It accepts only 9,000,000-shannon invoice and send terms and retains permit and private stdin requirements. Existing worker configuration and live execution flags have not changed. The Phase 4D launcher retains its checkpoint behavior. The dedicated Phase 4E mode now checks and monitors the separate slot 2 flow.

### Hosted application and recovery

Verify all eleven applied checksums, schema prerequisites and the saved legacy and Phase 4D fingerprints. Execute the exact approved SQL and migration history records in one transaction. Before committing, compare the finance and entitlement fingerprints, validate slot 2, enforce both disarmed flags, and confirm isolated workers and unchanged shared counters. Roll back the transaction if any check fails. If a committed correction is required before any Phase 4E admission, use an approved forward correction while disarmed that preserves both windows and financial records. After admission, retain the slot, permits and liability and reconcile by its durable hash. Never reissue or resend an ambiguous attempt.

## Browser and technical evidence plan

1. Capture the existing entitlement, $3.00 credit and 0.12 CKB available. On the approved armed instance, capture the actual upgrade quote and both remaining checkpoint names before the learner explicitly confirms once. The anticipated quote is $9.00, 9,000,000 principal, up to 1,000 fee and 9,001,000 maximum.
2. Record the expected hash written before issuance, one issue permit, one send permit, payer status and fee, independent merchant status, and directional balances and TLCs. Record off-chain Fiber payment hashes separately from the existing on-chain CKB channel funding transaction.
3. Capture the second receipt and all three entitlements. Verify a fresh sign-in, all owned content access, free replay with no extra orders, and independent learning completion. Compare old and new protected access using short-lived URLs and omit the URLs and tokens from evidence.
4. Capture actual educator totals separately from simulated totals. Confirm the preserved original unresolved reservation and all legacy and simulated records. Close the admission gate, stop the execution worker and disarm on success, uncertainty or timeout. Retain read-only reconciliation.

**Content dependency:** hosted catalogue records exist for Exploratory data analysis and Dashboard and recommendations, but each has zero published protected assets. Entitlement and browser unlock can be tested with current catalogue records. The protected download and replay checks for those two checkpoints require approved protected assets before full acceptance. No assets were published for this preparation.

## Expected settlement at zero fee

The upgrade would settle 9,000,000 additional shannons and grant the two remaining entitlements once. The expected totals are two actual receipts, 12,000,000 settled shannons, $12.00 Learn-to-Own credit and zero remaining ownership cost. The learner would have 0.03 CKB available. Channel balances would be 99.88 CKB payer-side and 0.12 CKB merchant-side. Shared exposure would be 15,001,000 shannons with 984,999,000 remaining. Final accounting uses independently verified fees.

Actual educator totals would show one learner, two settlements, one checkpoint and one upgrade, gross **$12.00 / 0.12 CKB**, illustrative commission **$1.44 / 0.0144 CKB**, and illustrative net **$10.56 / 0.1056 CKB**. No commission or educator payout transfers are in scope.

## Disposable verification

The database suite applied the draft to a disposable replica of the Phase 4D baseline. The proposal preserved the previous receipt, entitlement and consumed slot. It kept both programs disabled and confirmed the correct 9,000,000-shannon quote, pinned price, exact remaining coverage and 1,000-shannon fee ceiling during a fixture-only window. Two independent SQL connections raced distinct confirmation keys while another replayed the same key. The fixture produced one upgrade order, one issuance permit and one send permit. Wrong-scope attempts, mismatched coverage or price, early permits, duplicate permits, excessive fee and insufficient liquidity were rejected. Duplicate Paid evidence produced one receipt and two new entitlements. The full unused fee hold was released and the original 3,001,000-shannon unresolved reservation remained in shared exposure.

All 30 unit and worker tests, the database suite, strict TypeScript, ESLint and targeted formatting passed. No fixture order was sent to Fiber.

## Hosted migration and launcher verification

Migration **202612120012** is applied to **lessonlatch-dev**. All eleven predecessor hashes matched the repository before execution. An independent post-commit read also matched the stored SQL hashes for all twelve versions in the Supabase history to their checksum records. The approved SQL and both history records committed together. The same financial and educational fingerprint, **87d9597951b9b958ebd8692d8d3e4b6c**, was recorded before and after the transaction. It covers the existing intents, receipts, entitlements, reservations, attempts, permits, stored invoice identities, budgets, slot 1, the legacy slots and both windows.

The consumed Data preparation slot still refers to **c327765b-7f38-4c63-b0a5-e8598af9def8**. Slot 2 is the only empty independent slot and maps to the same approved learner. On hosted PostgreSQL, a composite representing the exact offer passed the real quote-scope predicate. Incorrect learner, checkpoint purchase, course, price version, coverage, reference amount, principal and fee cap were rejected. These checks created no hosted quote. The real learner budget remained 15,000,000 shannons, with 12,000,000 available. The original $3.00 credit leaves $9.00 and 0.09 CKB to own. The shared-cap test admitted exactly 993,999,000 shannons of remaining capacity and rejected one shannon more while holding the aggregate lock. Both programs are disarmed, and the original 3,001,000-shannon reservation, one actual receipt and entitlement, and the five simulated purchases, five receipts and nine entitlements were preserved.

The updated launcher reserves a distinct local state directory and loopback port **3216** for Phase 4E, validates the hosted disarmed baseline before opening a window, selects slot 2 and the upgrade-only worker profile, fences unrelated orders and reconciles against a 9,000,000-shannon invoice and two new entitlements. The read-only command is `node scripts/configure-supabase-dev.mjs --verify-phase4e-launcher`. The separately authorized execution command was left unused. The live test fixture remains disarmed.

**Regression results:** 31 unit, worker and launcher tests passed. The disposable database suite passed with concurrent confirming, one-time permits and entitlement replay safeguards. Repository formatting, targeted script formatting and lint, strict TypeScript and the production build passed.

## Educational content inventory

| Published checkpoint          | Current material                                                                                                                                                              | Missing or awaiting approval                                                                                              |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Free preview                  | Public case introduction, synthetic-subscription scenario and short-tenure versus long-tenure opening exercise. Progress can be recorded independently.                       | No protected attachment. Only add an optional companion resource if the founder approves one.                             |
| Data preparation              | Published checkpoint description and the private, published 220-byte synthetic CSV (`text/csv`). The file was already downloaded successfully under the verified entitlement. | Approved instructions or worksheet to accompany the demonstration dataset, if part of the final lesson.                   |
| Exploratory data analysis     | Published checkpoint description and prerequisite guidance.                                                                                                                   | Approved EDA lesson and its protected worked example, exercise, or equivalent deliverable. Zero published Storage assets. |
| Dashboard and recommendations | Published checkpoint description and prerequisite guidance.                                                                                                                   | Approved dashboard example and recommendations exercise or equivalent deliverable. Zero published Storage assets.         |

**Delivery formats.** CSV is the verified format. The current delivery path serves authorized files as signed links and does not implement a format-specific player or viewer. The private bucket has no bucket-specific MIME allowlist or file size limit. Project-level Storage limits still apply. PDF, plain text or Markdown, PNG/JPEG and other approved downloads can use the same delivery path after MIME, download and rendering checks for each supplied file. HTML, scripts and executable packages are outside this content plan.

**Required metadata.** Keep an editorial inventory with the approved title and version, learning objective, checkpoint ID, original filename and extension, MIME type, byte size, SHA-256, source or rights, and approval or accessibility notes. At publication the app requires the asset ID, the existing checkpoint ID, a unique Storage object key and the publication flag. Storage records the object size and MIME type. The database currently stores no learner-facing asset title or file-format field.

**Protected publication procedure.**

1. Obtain the founder-approved file and confirm its target checkpoint, version and metadata. Review it for accessibility and private data. Generate a checksum and a unique versioned object key.
2. Upload through the approved server-side administrative path to the private `lessonlatch-content` bucket with the correct content type and without overwriting the existing object. Verify the uploaded bytes and metadata before publication. Keep credentials local.
3. Add an unpublished `lessonlatch.assets` row pointing to the existing checkpoint and the verified object key. Publish that row after review. For replacement content, validate and publish the new version before withdrawing the previous association. Do not change the checkpoint, pricing, receipt or entitlement IDs.
4. Verify short-lived signed access for an entitled learner, denial for a signed-in learner without that entitlement and denial for an anonymous request. Verify that a repeat access leaves purchases and spending unchanged. Use an isolated test fixture to validate future paid entitlement coverage until a separately authorized live entitlement exists. Omit signed URLs from screenshots and logs.

Entitlements attach to checkpoint IDs. Adding an approved asset to an existing checkpoint makes the file available through that checkpoint's existing entitlement and requires no new purchase or financial record changes.

## Approvals

Hosted migration approval has been used. The actual upgrade requires separate authorization for one Customer Churn Analysis upgrade on the unchanged independent Pudge route, capped at 9,001,000 shannons inclusive of fees, with explicit learner confirmation. The two remaining protected resources require separate content approval. No admission was enabled and no actual invoice, executable permit or upgrade was created.

## Final content and route readiness

Customer Churn v1.0.0 is published in private lessonlatch-dev Storage. EDA has nine published objects and Dashboard and recommendations has ten, including their lesson bodies. The independent learner retained Data preparation access and both later checkpoints stayed locked. The existing full-course simulated learner verified all protected resources and recorded Dashboard checkpoint completion with no financial change. [Publication and browser evidence](CUSTOMER_CHURN_CONTENT_PLAN.md)

The Phase 4E read-only preflight verified exactly one unused upgrade-only slot, the pinned price version and the exact two remaining checkpoints. The financial fingerprint matched the pre-publication baseline. The dedicated worker authenticated with HTTP 200 and received an empty lease with HTTP 204 while execution was disabled. Both nodes are ChannelReady with 99.97 CKB payer-side, 0.03 CKB merchant-side and zero pending TLCs. Private merchant stdin passed its read-only check. Both programs remain disarmed.

### Browser instructions after separate execution approval

1. Recheck the independent learner ID, settled slot 1 and empty slot 2 while disarmed. Only after separate authorization, start the Phase 4E launcher with hosted course delivery enabled. Its guarded review server uses loopback port 3216.
2. Open Customer Churn Analysis on port 3216 in the approved independent learner's session. Confirm Data preparation ownership, $3.00 Learn-to-Own credit and 0.12 CKB available. The existing 15,000,000-shannon budget stays in place.
3. Select **Review course upgrade**. Verify the quote covers only **Exploratory data analysis** and **Dashboard and recommendations** at **$9.00 / 0.09 CKB**. Principal is 9,000,000 shannons, the maximum routing fee is 1,000 and the maximum total is 9,001,000. The learner explicitly confirms one time.
4. Stop after the first result. For uncertainty, preserve the liability and reconcile read-only. The supervisor closes admission and execution and disarms on success, uncertainty or expiry. No retry or replacement invoice.

**Execution approval requested:** one Pudge Testnet Learn-to-Own upgrade for the approved independent learner, capped at **9,001,000 shannons including routing fees**. Publication created no payment window, invoice, executable permit or payment.


### Founder-approved slot 2 window opened

The local gate opened at **23:46:15.427 WAT on 12 December 2026**. The hosted window expires at **00:11:14.126 WAT on 13 December 2026**. The 25-minute countdown began before the local gate opened. Verified only the independent program was armed and the dedicated worker reported a fresh hosted heartbeat. Slot 1 retained its original settled receipt. Slot 2 had no order or permits. The legacy program remained disarmed and its reservation was preserved.

The authenticated learner baseline was $3.00 credit, $9.00 / 0.09 CKB remaining, and 12,000,000 shannons available under the existing 15,000,000-shannon budget. Hosted protected lesson bodies and assets exist for both remaining checkpoints. Both Fiber nodes were ready and drained at 99.97 CKB payer-side and 0.03 CKB merchant-side. Shared exposure was 6,001,000 shannons including the original 3,001,000-shannon reservation. Open the loopback course page on port 3216 with the approved learner account. Only the founder may confirm the quote. This record contains no upgrade settlement result.


### Expired window verified and reopened

The first window expired at 00:11:14.126 WAT on 13 December 2026 without confirmation. Both Pudge programs were disarmed, the local gate was closed and the dedicated execution worker was stopped. Slot 2 had zero orders and zero issue or send permits. The existing $3.00 credit, 0.12 CKB available budget and original 3,001,000-shannon reservation matched. Both nodes were ChannelReady with 99.97 CKB payer-side, 0.03 CKB merchant-side and zero pending TLCs.

Under the founder's renewal instruction, the fresh local admission gate opened at 11:09:33.312 WAT. Hosted expiry is 11:34:32.106 WAT on 13 December 2026. Only the independent slot 2 flow is armed. The existing single-upgrade limits and explicit founder confirmation apply.

### Supervisor connection reset and recovery

The supervisor exited on an unhandled PostgreSQL TLS connection reset. Port 3216 and the independent execution worker stopped while the local gate file and hosted arm remained open. Admission was explicitly closed and both program disarms were verified before restart. Slot 2 still had zero orders and zero issue or send permits. The existing $3.00 credit, 0.12 CKB available budget, original 3,001,000-shannon reservation, one actual receipt and entitlement, and five simulated purchases, five simulated receipts and nine simulated entitlements matched the prior baseline.

The supervisor now closes the local gate and stops the worker on database loss, with bounded reconnect attempts to disarm hosted execution. The gate reopened at 11:18:31.331 WAT on 13 December 2026 after worker heartbeat and route preflight. The original 11:34:32.106 WAT deadline was retained. Both loopback names returned HTTP 200 for the course page. Founder confirmation remains required.

### Phase 4E actual Learn-to-Own settlement

The independent learner confirmed the refreshed slot 2 quote at **11:25:15.806 WAT on 13 December 2026**. The expired-quote safeguard rejected the prior confirmation with zero orders or permits. The expired quote remained unused. The replacement quote kept the approved two-checkpoint coverage and original window deadline. Before that, the supervisor had recovered from a Supabase PostgreSQL TLS connection reset by closing admission and verifying disarm before restart. See the recovery record above.

- Purchase and receipt ID `1b0f9b98-857e-4ba1-a167-f5866178e0ce`. Payer **Success** and merchant **Paid** were independently read for `0xf55f9b55c5e8ce0406ab9e05dcef2f540c9eca408d20e4184edf050c09635e87`. The expected SHA-256 identity was persisted before the one issuance permit, and matched the bound invoice and receipt. Exactly one send permit followed.
- The merchant received **9,000,000 shannons**, with **0 shannons** routing fee. The **1,000-shannon** unused fee reservation was released. The receipt and completed job persisted with zero remaining hold.
- The upgrade granted **Exploratory data analysis** and **Dashboard and recommendations**. The original Data preparation entitlement remains attached to receipt `c327765b-7f38-4c63-b0a5-e8598af9def8`. All three paid checkpoints are owned, credit is **$12.00**, the remaining price is **$0.00**, and two actual receipts total **12,000,000 shannons**. The learner has **3,000,000 shannons** available.
- Both nodes are **ChannelReady** and have **zero pending TLCs**. Payer liquidity moved **99.97 → 99.88 CKB**, and merchant liquidity moved **0.03 → 0.12 CKB**.
- The shared **1,000,000,000-shannon** cap is **15,001,000 occupied** and **984,999,000 remaining**. The original unresolved **3,001,000-shannon** reservation remains included with one issuance permit, zero sends and zero settlement. The five historical simulated purchases, five receipts and nine entitlements are preserved. A financial fingerprint of simulated purchase and receipt rows matched before and after access replay.
- A fresh sign-in returned the same ownership and receipts. All **nine** protected lesson bodies and **22** downloads were verified. The download checks matched release SHA-256 digests and denied anonymous access. Replay left financial records and learning progress unchanged. A rolled-back completion action changed progress independently of ownership, budget and purchase activity.
- The authenticated educator report showed one learner, two settled actual purchases, one checkpoint purchase and one upgrade. Gross was **$12.00 / 0.12 CKB**, illustrative commission **$1.44**, illustrative net **$10.56**, and direct full-course purchases **0**.
- The payer session lasted **215 ms** on the Fiber node's own clock. On the application clock, confirmation to recorded merchant settlement took **15.346 s**, and confirmation to the final drained payer observation took **17.042 s**. Browser display latency was not timed.
- Both actual programs are disarmed, the local admission gate is closed, and the independent execution worker has stopped. Verification used read-only application and node requests after settlement, plus the rolled-back learning-progress test.

[Sanitized browser evidence](evidence/phase4e/browser-verification.md) · [Machine-readable payment evidence](PHASE4_PAYMENT_EVIDENCE.json)
