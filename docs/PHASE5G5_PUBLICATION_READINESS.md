# Phase 5G.5A · Final course publication readiness

14 December 2026 WAT · Building Micropayment Applications with Fiber Network · unpublished v1.0.0.

All 10 lessons and 19 resources were reviewed. Ten sealed files changed. The candidate now requires explicit Pudge role configs, pins the verified official Docker manifest, disables public bootstrap and native CKB auto-accept, and clarifies private peer setup, fee review and invoice checks. Lesson wording now matches the starter's test and ledger outputs. The previous Phase 5G.4 archive remains the historical review copy. Review the amended local seal before approval.

- Previous seal `51b8214e99eae7ba326a24df402e875392d0999449d5eef92ecb4f7a572fba8f`
- Current seal `3bd6e9ae1e993a1ab704cfcd845203721ead67bad74479f7e593b33fc2284989`
- The 29 sealed files verified. The lesson IDs, resource IDs, release and prices are unchanged. The revised candidate remains outside the active registry.

## Educational review and independent execution

| Lessons | Resources reviewed and outcomes |
| --- | --- |
| 1 · Opportunity | Public use-case worksheet. Verified the fictional fixed-cost ratios (80% and 8%) and the distinction between incremental purchases and route costs. |
| 2–3 · CKB and channels | Glossary and channel diagram. Checked integer shannons, directional balances, funding confirmation versus invoice settlement, and the diagram's written alternative. |
| 4–5 · Optional setup and invoices | Testnet setup, Docker template, invoice workbook, merchant exercise, artificial RPC trace and recorded Phase 4 projection. Corrected the operational guidance against v0.10.1. Course activities use simulation unless learners independently choose the optional extension. |
| 6–7 · Application and access | Payment lifecycle, starter guide, source, test suite and entitlement exercise. Verified write-ahead identity, scope binding, state transitions and repeat access. Clarified that asset mismatch is tested and the demonstration persists intent and fee state. |
| 8–10 · Reliable product and capstone | Spending worksheet, recovery drills, historical case study, final project and rubric. Checked fee arithmetic, duplicate and uncertain states and observed historic timings. Corrected the rubric to allow matched merchant Paid to grant access while a fee is still pending. |

The extracted starter passed three bundled tests on Node.js 22.23.3 in a fresh directory. Only approved Node built-ins and the extracted modules could load, and the harness guarded network globals. No dependency installation was run. A second independent Node process reopened the first process's SQLite file, recovered the same durable identity and retained the 3,001,000-shannon hold while unresolved. It denied a resend and cross-account access, accepted matching merchant evidence once, and reconciled a synthetic fee of 400 shannons. Final debit was 3,000,400 shannons and the unused 600 shannons were released. The starter has no deployable auth, node custody, real transport, legal receipt issuance or multi-instance worker.

The optional live Testnet extension **has not been freshly executed**. The capstone has a full offline grading path with a 20-point rubric and a suggested threshold of 16/20. Require reproducible evidence for fee-inclusive limits, scope-bound independent verification, uncertainty, single grant and cross-account denial. [Pinned lab reference review](FIBER_OPTIONAL_LAB_REFERENCE_REVIEW.md) · [Clean execution evidence](evidence/phase5g5a/offline-starter.json)

## Publication rehearsal results

The course UUID is `3d95fdd4-1357-483e-b307-4b737bbb662d`. The course slug is `fiber-micropayments`, in **Blockchain & Fintech**. Intermediate, International English, 240 minutes with a further 2–4 hours for the independent capstone. The hosted read-only check found no collision with the proposed course UUID/slug or five checkpoint UUIDs.

| Ordinal | Checkpoint key | Stable checkpoint UUID | Reference cents | Testnet shannons |
| ---: | --- | --- | ---: | ---: |
| 1 | preview | `7b9ce056-ac55-4ad3-abc1-bbf152ccbcea` | 0 | 0 |
| 2 | foundations | `70388228-18b1-44df-960b-a75e34478e38` | 200 | 2,000,000 |
| 3 | first-payment | `b5e16e79-7c2f-4777-ad0d-e21ab9516303` | 300 | 3,000,000 |
| 4 | application | `650cab87-eb35-4881-8103-88bb4b224ca8` | 400 | 4,000,000 |
| 5 | reliability | `7353ddfa-b25d-41db-8b38-6e3660c4ba5c` | 500 | 5,000,000 |

Full reference price **$14.00**, total demonstration principal **14,000,000 shannons**. The price figures are demonstration values. Create only four positive checkpoint price rows; the free preview has no price row. The catalogue requires a reviewed educator foreign key and a published matching price version to list the course. No approved educator identity, written distribution approval or final artwork was supplied. Source attribution, original educational text and diagrams, synthetic examples and the sanitized LessonLatch evidence projection were reviewed. The founder must confirm educator display name, account mapping, rights to distribute original course materials and starter files, and cover rights. No relationship with Nervos is implied.

The preflight generated **27 private object mappings** for four paid lesson bodies and 23 checkpoint-scoped copies of 18 protected resources. The free lesson and worksheet are delivered from the sealed bundle. The supplied JSON maps every future object key, MIME type, checkpoint, local file and SHA-256. `lessonlatch.assets` stores `checkpoint_id`, `object_key` and `published`; the reviewed digest remains in the package seal. Hosted runtime verifies downloaded bytes before granting a signed redirect for a permitted object. Staging, byte read-back, metadata activation and the production cutover remain approval-gated. [Exact private object plan](evidence/phase5g5a/publication-rehearsal.json) · [Release checklist](FIBER_PUBLICATION_CHECKLIST.md)

## Published checkout and access matrix

These results describe application and database branches checked in source, the existing local production routes and the prior synthetic fixture. No candidate catalogue record or hosted checkout was created.

| Visitor | Preview and paid content if published | Checkout |
| --- | --- | --- |
| Public visitor | Course detail, curriculum titles, free lesson and public worksheet. Paid lesson access asks for sign-in. Protected resource endpoint returns 401. | A generic sign-in link can appear on a published course. The visitor cannot quote or confirm without the required authenticated mode. |
| Signed-in learner without eligible mode | Public content remains available. Unowned paid lessons stay locked and a protected download returns 404. | No purchase controls. When the server flags are off the API responds checkout paused. When flags are on but the session has no eligible mode it is rejected by the learner gate. |
| Eligible simulated learner | Public access plus only the exact Fiber checkpoints that their own settled simulated grants cover, if authorized in a future release. | Existing simulation membership, enabled server/backend program, confirmed spending budget, worker heartbeat and explicit confirmation are required. Checkout can quote checkpoint, full purchase or ownership upgrade based on Fiber-specific coverage. The resulting charge and receipt are simulated. Do not grant membership or run checkout in this phase. |
| Existing Customer Churn owner | Keeps all Churn rights, price pins, credit and receipt history. Ownership does not carry across. A Fiber paid resource returns 404 absent the corresponding Fiber entitlement. | Their own membership and global gate determine eligibility. Churn ownership does not confer checkout eligibility or Fiber credit. |
| Existing Pudge cohort learner | Public access plus any separately provisioned valid entitlements. | Both actual programs remain disarmed. The hosted Pudge scope is pinned to the Customer Churn course, and there is no Fiber course slot or actual intent. The current view uses a global mode gate, so a future Churn-only armed window could show a misleading Fiber button. The back end still rejects out-of-scope Fiber. Review course-aware storefront copy/visibility before any concurrent actual window. |

## Preservation and approval

Customer Churn v1.0.0 remains active. Its v1.0.1 candidate remains unchanged and unpublished while founder desktop validation is pending, independent of the Fiber decision. The local production catalogue and Churn preview returned 200, the Fiber preview returned 404, and both drafts were absent from the traced bundle. The 101 preserved paths matched baseline. Both actual Pudge programs remain disarmed and local admission is closed. Hosted receipt count 8, entitlement count 15, aggregate exposure 27,001,000 shannons and original hold 3,001,000 shannons matched. The hosted catalogue, prices and asset metadata fingerprints matched the read-only baseline. [Preservation evidence](evidence/phase5g5a/preservation.json)

The founder still needs to approve the amended seal, named educator and rights, final cover, accurate public presentation, and separately authorize publication and the cutover. The dataset and evidence archives, existing payment controls and hosted records remain in place. Four video scripts remain available for founder-led experiments. No player or asset is a dependency for publication or submission.
