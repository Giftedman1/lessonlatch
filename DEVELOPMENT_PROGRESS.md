# LessonLatch development progress

## Phase 1 application foundation

Implemented in `C:\Users\USER\learnflow`. The existing Fiber lab, its funded channel, and its volumes stayed in place. Both Fiber containers were healthy at the final read-only check, and all five recorded lab configuration hashes matched. No live Fiber call, mainnet activity, Git push, or deployment occurred.

### Work completed

- Configured npm workspaces, one root lockfile, strict TypeScript, Tailwind CSS, ESLint, and Prettier. The web build uses Next.js App Router and has no dependency on the Docker worker.
- Built a minimal web shell with the Customer Churn Analysis listing and free preview, Supabase SSR session refresh and password sign-in, explicit budget authorisation, independent preview progress, read-only educator earnings, and a protected Storage URL endpoint. The app starts without Supabase configuration using a clearly labelled bundled catalogue. Checkout remains disabled in the app and database seed.
- Seeded the fixed paired prices and published immutable price version. Learners pin to a version at quote creation. Historic access stays tied to durable checkpoint entitlements. Course text and synthetic sample data are drafts awaiting founder approval.
- Added atomic SQL functions for simulated confirmation and reservations, course-overlap prevention, per-payer gates, lease fencing, single issuance/send permits, merchant settlement, fee finalization, and application access grants. Simulated checkout requires explicit activation in a test database. The Phase 1 functions refuse Pudge dispatch even if a program flag is flipped.
- Recorded illustrative commission independently in cents and shannons with floor rounding. Eligible credits derive from settled receipt principal, and educator totals distinguish gross, commission, and hypothetical net. Purchase creates no completion record or commission transfer.
- Added a v0.10.1 result codec with an injectable executor, a deterministic simulator, a typed leased-job handler, and an outbound HTTPS worker client. The runnable worker command is a local simulation. A lease replacement may observe the original hash. It cannot get another send permit.
- Exercised application migrations against disposable Supabase PostgreSQL and a separate loopback-only Storage service, using isolated fixture users. No existing database was reset.

### Files created and modified

```text
learnflow/
  .gitignore                       updated generated-file exclusions
  .prettierignore
  DEVELOPMENT_PROGRESS.md
  package.json
  package-lock.json
  eslint.config.mjs
  tsconfig.json
  tsconfig.base.json
  TECHNICAL_HANDOVER.md              existing
  TECHNICAL_REVIEW.md                existing
  apps/
    web/                            App Router, SSR auth, styles, local env example
    worker/                         simulator, leased jobs, HTTPS boundary, env example
  packages/
    domain/                         price, credits, budget, payment transitions
    fiber/                          v0.10.1 codec and simulated transport
    database/                       public database RPC types
    validation/                     form, amount, payment hash and worker schemas
  supabase/
    migrations/                     001 foundation, 002 transactions,
                                    003 account and Storage, 004 demo catalogue
  content/customer-churn/           catalogue, sample data and draft guidance
  docs/                             existing design and API review
  tests/
    domain.test.ts
    worker.test.ts
    storage-expiry.test.mjs         optional configured-project HTTP probe
    database/                       isolated SQL and real Storage harnesses
  infrastructure/fiber/            existing protected lab; private contents omitted
```

### Pinned dependencies and runtime

| Component | Version |
| --- | --- |
| Windows Node.js and npm used | Node 22.23.3 and npm 10.9.9 |
| Next.js and React | Next.js 16.5.1, React and React DOM 19.3.1 |
| TypeScript and TS runner | TypeScript 5.9.3, tsx 4.23.15 |
| Tailwind and PostCSS integration | 4.3.5 for both packages |
| Supabase | SSR 0.12.7, JavaScript client 2.120.0 |
| Validation | Zod 4.6.7 |
| Lint and formatting | ESLint 9.39.4, Next ESLint config 16.5.1, Prettier 3.10.2 |
| Isolated database and Storage images | Supabase Postgres 17.11.0.011, Storage API v1.88.0 |
| Fiber compatibility target | v0.10.1 from the existing lab |

Use Node 22.23.3 or a newer compatible 22.x release and npm 10.9.9. npm reported no known vulnerabilities during installation. ESLint 9 is deprecated. It is pinned because the installed Next React plugin does not declare ESLint 10 compatibility.

### Commands executed and results

| Check | Actual result |
| --- | --- |
| `npm install --no-fund` and `npm install --offline --no-fund` | Passed. Installed 384 packages initially, resolved six workspaces and one root lockfile, and reported zero known vulnerabilities. |
| `npm run format` and `npm run format:check` | Passed. |
| `npm run typecheck` | Passed for strict web, worker, package, and test TypeScript. |
| `npm run lint` | Passed with zero warnings. An earlier run found two warnings, which were fixed. |
| `npm test` | 10 passed. Covers fixed prices, pinned-version credit, independent commission rounding, learner/global budget and liquidity-floor arithmetic, invalid transitions, merchant evidence, codec, worker timeout recovery and HTTPS permit rules. |
| `npm run test:db` | Passed all four migrations and SQL assertions in a fresh, network-disabled PostgreSQL container. Verified authorised holds, overlap, idempotency, caps, one-time permits, stale lease rejection, retained uncertainty, principal and fee posting, upgrade pricing, learner/educator isolation, progress separation and Storage RLS. |
| `node tests/database/storage-service.test.mjs` | Passed against an actual isolated Supabase Storage service. Non-owner signing was denied. An anonymous bearer could fetch while valid. The same URL returned HTTP 400 after expiry. The fixture used temporary signed identity claims and synthetic content. |
| `npm run build` | Passed. Next.js generated the preview statically and served the catalogue, account, sign-in, and asset URL route dynamically where needed. |
| Local production HTTP requests | Passed catalogue and checkout-disabled display, free preview, unconfigured sign-in, anonymous account redirect and refusal of a cross-origin asset URL request. |
| `npm -w @lessonlatch/worker run simulate` | Passed. The simulator returned payer `Success` and merchant `Paid`. No Fiber node, Docker CLI adapter, or hosted endpoint was used. |
| `node --test tests/storage-expiry.test.mjs` | Skipped the configured-project password-auth probe because no isolated Supabase URL or test accounts were supplied. The separate real Storage service test above passed. |
| Git status, ignore rules and lab checksums | Passed. Git index empty, both private bootstrap directories and environment files ignored, one root lockfile. Working lab containers stayed healthy. |

During database bring-up, the disposable image required the local migration owner instead of its `postgres` role. The first overlap fixture also reached the budget denial before reaching the overlap assertion. The test now exercises the explicit overlap guard and passed from a fresh database.

### Local start and human actions

From the project root run `npm ci` and `npm run dev`. The web server binds to loopback. The preview and bundled catalogue work immediately.

For authenticated development, create or designate an isolated Supabase development project. Apply the four reviewed migrations there. Copy `apps/web/.env.example` to `apps/web/.env.local` and set that project's URL and publishable key privately. In Supabase Auth, create or approve two password test learners and one educator, and keep their passwords outside the repository. Use the educator's Auth user UUID to link the seeded `lessonlatch.educators` row with ID `10000000-0000-4000-8000-000000000001` in that isolated project. The test harness provisions synthetic identities only in its disposable database.

For the configured-project Storage probe, upload a synthetic paid fixture, bind it to a fixture checkpoint and verified test entitlement, and set `LL_STORAGE_TEST_URL`, `LL_STORAGE_TEST_KEY`, `LL_STORAGE_OWNER_EMAIL`, `LL_STORAGE_OWNER_PASSWORD`, `LL_STORAGE_OTHER_EMAIL`, `LL_STORAGE_OTHER_PASSWORD` and `LL_STORAGE_PAID_OBJECT` in the local test process. Run `node --test tests/storage-expiry.test.mjs`. The actual Storage test can run without an external account via the isolated Docker harness.

Founder action is required to approve the course material and demonstration financial policy before any future live activation. Signed URLs are bearer capabilities during their validity window. Keep those URLs out of logs and use a short TTL. The app uses 60 seconds. [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?queryGroups=framework&framework=nextjs) · [Supabase private Storage](https://supabase.com/docs/guides/storage/buckets/fundamentals)

### Known limitations and next implementation phase

- Browser password sign-in and the authenticated Next.js experience still need a configured Supabase development project for end-to-end verification. The database policies and actual Storage service path were verified independently.
- The web catalogue and account shell are functional. Browser purchase quote/confirmation routes, hosted worker endpoints, and a live CLI executor are outside this phase. The worker HTTP contract is typed but has no deployed counterpart. The public shell does not offer a live checkout control.
- Unresolved payments preserve reservations. The private database path supports successful settlement and fee finalization. Operator-reviewed negative resolution, durable observation history, transaction race tests across independent connections, and timeout recovery across the complete HTTP path remain outstanding.
- The existing Fiber image's dirty build marker remains unresolved as recorded in the lab handover. It was reused unchanged as the compatibility reference.
- Next, wire the simulated quote/confirm-to-worker path through the approved API and database roles. Verify authenticated browser flows, concurrent reservation races, worker crash recovery, fee-pending receipts, and replay of owned content before connecting live Fiber. Keep real checkout gated on separate approval and complete the approved visual design when supplied.

## lessonlatch-dev onboarding and Phase 2 simulation

- Created two Git-ignored local environment files and set the exact project URL. The project accepted the supplied publishable key, and its email/password provider was enabled. No credential values were written to the progress log or test output.
- The direct database host resolved to IPv6. The dashboard session pooler on port 5432 is selected for migration and initial local server use, subject to authenticated verification with its project-specific URI.
- Added migration 005, the restricted application role, simulation cohort, worker boot fences, heartbeat gate, and durable sanitized observation records. Existing Phase 1 migrations and the Fiber lab were preserved. The worker only runs the simulator and persists its local journal for restart recovery.
- Implemented simulated quote, explicit confirmation, purchase status and scoped worker HTTP endpoints. Ordinary replay is idempotent, cross-account status reads are rejected, and no send permit is granted on recovery. The local UI labels simulation separately and only offers it when enabled.
- Added the target-checked setup runner and hosted acceptance runner. The former verifies TLS, records standard migration versions and checksums, provisions optional test accounts, creates the scoped app role, and checks the protected synthetic fixture. The latter checks hosted Auth, cross-account RLS, simulated checkout, and signed URL expiry when the project is configured.

| Check | Result |
| --- | --- |
| `npm install` | Pinned `pg 8.23.1` and its typings. npm reported zero known vulnerabilities. |
| `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build` | Passed. |
| `npm test` | 11 passed, including simulator restart and read-only reconciliation. |
| `npm run test:db` | All five migrations and both regression files passed in isolated PostgreSQL. Covers explicit budgets, worker-offline gating, boot fencing, permit uniqueness, retained holds, settlement, and RLS. |
| Local built app HTTP probe | Configured sign-in form available. Anonymous account redirected. Purchase and worker mutation routes returned `503 checkout_paused` without the service setup. A rebuilt local production app rendered the actual hosted catalogue after migration. |
| Hosted project Auth API | Publishable key accepted and email/password provider enabled. |
| Hosted database and account setup | Applied five migrations via the verified TLS session pooler. The rerun applied zero. Hosted cross-account RLS, private Storage policy, role scope and simulation fixtures passed and rolled back. Persistent account provisioning, sample-object upload and the connected worker await the optional admin key or dashboard provisioning. |

[Development setup and secure local inputs](docs/SUPABASE_DEV_SETUP.md)

## Engineering Phase 2 completion · 2026-12-11

### Hosted development setup

- Verified the dedicated local admin credential by provisioning and signing in to two persistent learner accounts and one persistent educator account. Linked the educator to the demo course. The application uses the publishable key and scoped database role. The Supabase administration key and account passwords remain in Git-ignored local files.
- Applied `202612110006_learner_history.sql` to `lessonlatch-dev` using the TLS-verified PostgreSQL session pooler on port 5432. A subsequent setup check applied zero migrations and verified all six checksums, private Storage and core grants.
- Uploaded `fixture/customer-churn-synthetic.csv` to the private `lessonlatch-content` bucket and bound it to Data preparation. The authenticated replay path delivered matching fixture bytes. Anonymous and unentitled access was denied. The application issued a 60-second link and a separate three-second Storage bearer expired as expected.
- Added the learner library, credited upgrade quotes, receipt pages and read-only APIs, protected asset replay, simulated spend summaries, and an educator settlement count. Database projections bind access to the authenticated user. The receipt explicitly identifies the simulated network and shows the finalized routing fee.

### Settled development evidence

| Scenario | Reference amount | Principal in simulated shannons | Routing fee | Outcome |
| --- | ---: | ---: | ---: | --- |
| Learner A bought Data preparation | $3.00 | 3,000,000 | 0 | One paid checkpoint and $3.00 Learn-to-Own credit |
| Learner A upgraded to full course | $9.00 | 9,000,000 | 0 | Previous credit applied, remaining two checkpoints unlocked |
| Learner B bought the full course directly | $12.00 | 12,000,000 | 0 | All three paid checkpoints unlocked independently |
| Educator total across three settled receipts | $24.00 | 24,000,000 | 0 | Illustrative commission $2.88 / 2,880,000 shannons and net $21.12 / 21,120,000 shannons |

Each learner ended with a 15,000,000-shannon authorized budget, 12,000,000 settled and zero held. Checkout rejected attempts that omitted explicit consent, used a foreign origin, fell one shannon below the fee-inclusive amount, or exceeded the allowed budget. Two simultaneous confirmations with the same key and a post-settlement replay returned the original purchase. Different learners could not read each other's purchases or receipts. Entitlement and asset replay left progress and spend independent. The fixture orders and receipts were retained for technical review.

### Verification and fixes

| Check | Result |
| --- | --- |
| `node scripts/configure-supabase-dev.mjs --configure-simulation` | Passed hosted Auth provisioning, restricted DB login and private asset setup. |
| `node scripts/accept-phase2.mjs` | Passed authenticated Next.js APIs through the connected simulator, including initial checkpoint, upgrade, direct purchase, isolation, budget rejections, receipts, protected replay and educator totals. |
| `node scripts/accept-phase2.mjs --read-only` against a fresh local production process | Passed with fresh Auth sessions. Read the same purchases, receipts, entitlements and educator totals without creating purchases. |
| Headless Edge | Passed form sign-in, Account library, protected replay control, receipt navigation, and the already-owned message through the checkout control. The successful new purchase submissions were covered by the HTTP acceptance runner. |
| `npm run test:db` | Passed in disposable PostgreSQL. Covered budget and global cap checks, overlapping coverage, one-time permits, stale leases, uncertainty and held funds, merchant and fee posting, learner history and receipt isolation, and Storage RLS. |
| `node scripts/configure-supabase-dev.mjs --verify-rls` | Passed the hosted database suite with the completed purchases present. All test fixture changes rolled back. |
| `npm test` | 11 passed, including simulator restart and read-only recovery following a lost worker report. |
| `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run build` | All passed. Production build generated the learner library and receipt routes. No dependency changes were needed for this completion pass. |
| Git and lab | Git index empty. Local keys, environment credentials, the simulator journal and private node paths matched ignore rules. Docker reported both original Fiber services healthy. |

Fixed the loopback comparison that caused Next.js to reject requests from the app's own IPv4 address when normalised to localhost. Retained foreign-origin rejection. The hosted rollback tests initially assumed an empty spend ledger and no connected simulator. They now test deltas against the existing ledger and run fixture changes behind the simulation transaction lock.

### Readiness and remaining work

The development project is ready for the next application phase using the simulator. This phase verified concurrent replay of one confirmation key in the app and overlapping coverage in SQL. Broader race/load testing and process loss during a real provider call remain outstanding. For uncertain payments, the simulated worker tests and database checks covered retained holds, one-time permits, and replacement reconciliation by observation. An operator resolution workflow and real Fiber reconciliation require separate implementation and approval. The funded Fiber lab remains preserved. Live spending remains disabled, and the dirty build marker remains open in the lab record. No deployment or Git push was made.

## Engineering Phase 3 · 2026-12-12

### Implementation

- Integrated the approved Ledger tokens with Tailwind CSS v4, the refined outlined wordmark and favicon, and the supplied SVG data-analysis illustrations. Fraunces, Inter, and IBM Plex Mono are served with the application. Added responsive navigation, focus and interaction styles, cards, alerts, status tags, currency displays, a native checkout dialog, an empty catalogue search state, and a loading skeleton scoped to the catalogue.
- Implemented the landing page, searchable catalogue, course detail and workspace, How it works, preview, sign-in and registration. Added the learner library, spending limit, purchase history, payment status, receipts, protected replay, and entitlement-checked checkpoint completion. Educator accounts get receipt-backed gross sales, illustrative commission and net, unique learner and purchase-type counts, and their published course list.
- Learn-to-Own uses locked full-course prices, settled credit and durable entitlement coverage. The public ownership illustration uses real course prices and a neutral checkpoint count. The course workspace shows completion separately. Checkout shows the authoritative quote, fee limit, maximum debit, spending limit and credit before asking for explicit confirmation. A lost confirmation can be checked with the original scoped idempotency key. Purchase history can recover a persisted pending order from a fresh session.
- Applied migration `202612120007_ledger_read_models.sql` to `lessonlatch-dev`. It extends existing library and educator reads and adds an owner-scoped purchase activity projection. Payment mutations, settlement criteria, budgets, worker fencing and existing account and receipt data were preserved. The browser tests used a separate named fixture learner in the existing simulator cohort.
- Added `scripts/accept-phase3-browser.mjs`, `tests/database/concurrency.test.mjs` and `tests/worker-process.test.ts`. Extended the existing disposable SQL fixture and the Phase 2 regression runner. The local administrator-only `--review-simulator` command reads unresolved reservations in a read-only transaction. It exposes no payment mutation controls.

### Recorded acceptance evidence

| Check | Evidence |
| --- | --- |
| Successful browser purchases | Edge completed a 3,000,000-shannon checkpoint purchase and a 9,000,000-shannon Learn-to-Own upgrade through the actual UI. After a deliberately lost HTTP confirmation response, the original key resolved to the same order. Two durable receipts remained. Protected replay returned the fixture and full ownership displayed in a fresh session. |
| Educator ledger | Five settled receipts across three learners, with two checkpoint purchases, one direct full-course purchase, and two upgrades. Reference gross $36.00, illustrative commission $4.32 and illustrative net $31.68. Simulated shannons 36,000,000 gross, 4,320,000 commission and 31,680,000 net. |
| Browser reflow and visuals | Edge checked 320, 390, 640, 768, 1024, 1280 and 1440 px across landing, catalogue, course, registration and account views. Inspected the rendered refined logo, desktop and mobile landing, course, mobile checkout and receipt, and educator layouts. Captured 15 browser screenshots in the local Phase 3 evidence directory. |
| Accessibility | Verified keyboard entry through the skip link, visible focus, mobile menu operation and dismissal, native dialog focus and Escape return, reduced-motion styles, sampled rendered text contrast, and key mobile touch-target sizes. Screen-reader speech, forced-colour mode and a full WCAG 2.2 AA conformance audit remain open. |
| Concurrent confirmations and caps | Separate PostgreSQL connections verified that identical concurrent requests resolve to one purchase, independent purchases both succeed with room, and only one reservation succeeds when the shared cap fits a single maximum charge. |
| Interruptions and uncertainty | A subprocess test stopped the real simulator worker after send and before the report was delivered. A replacement reloaded the simulator journal, observed merchant and payer states, and requested no second send permit. SQL verified delayed settlement, under-review state, retained holds, owner and worker scope, and final fee reconciliation after merchant settlement. |
| Rejections | Isolated SQL verified expired and stale-fee quotes, offline-worker rejection for new submissions, and successful replay of an existing key while the worker is offline. Raw observation access is restricted to database administration. Hosted rollback-only regression verified learner, receipt, content and role policies. |
| Development environment | Both original Fiber nodes reported healthy. Live spending stayed disabled. No real payment, deployment, push, or change to the Fiber lab occurred. |

### Defects corrected and follow-up

- The initial desktop heading wrapped more than the refined composition called for. Tightened the display scale and adjusted mobile receipt columns. The mobile disclosure now closes after selecting a route.
- A global streaming skeleton changed the anonymous Account response into an HTTP 200 containing a redirect. Scoped the skeleton to the public catalogue so protected routes can emit their direct HTTP status.
- Re-running fixture setup originally rotated the existing database verifier during enrollment and temporarily triggered a pooler authentication failure. Setup now preserves the verifier on normal reruns. The uncertainty fixture also uses the same transaction clock as the status projection.
- Prototype video, notes, unrelated courses, educator authoring and payouts were omitted. The workspace uses the approved synthetic exercise and currently published protected sample. Registration uses existing Supabase Auth; delivery of confirmation mail was outside the browser exercise.
- Phase 3 verifies simulator-backed commerce and is a basis for planning Phase 4. Real Fiber reconciliation, operator resolution decisions, and any activation require separate approval. The administrator review command only reports unresolved simulated reservations.

Final build passed formatting, lint, strict TypeScript, production compilation, all 12 unit and worker tests, and the disposable and hosted rollback-only SQL suites. The restarted production application returned HTTP 307 for an anonymous Account request. The browser fixture saved checkpoint completion while retaining its two receipts and full-course ownership. The hosted authenticated rerun reconciled educator earnings from all five private fixture receipts and verified cross-account denial and signed URL expiry. The operator read-only run returned an empty unresolved queue. The Git index was empty and the exact-value scan of 117 Git-addable files found no local credential values.

## Engineering Phase 4 · 2026-12-12

Phase 4 is incomplete. The fixed-command Fiber v0.10.1 adapter and scoped outbound worker are connected to the existing quote, reservation, lease, permit, receipt and entitlement architecture. Browser and worker mode are derived from separate authenticated cohort and machine bindings. The hosted project records nine migration checksums, including the default-disabled Pudge program and the audited operator evidence fix. Simulation data remains separate and the existing tester accounts and receipts were preserved.

The browser approved the 15000000-shannon limit for dedicated learner A and confirmed Data preparation at 3000000 shannons plus a 1000-shannon fee ceiling. The worker received one invoice issuance permit but reported ambiguous issuance without a bound hash. There was no send permit, receipt, entitlement, credit or fee posting. The remaining two slots were untouched. Exactly 3001000 shannons are held and zero settled. The run disarmed without attempting a duplicate issue or moving to the next purchase.

Both Fiber nodes confirmed the same ready, native, private channel. Before and after the attempt, payer directional liquidity was 9999000000 shannons and merchant directional liquidity was 1000000 shannons. Neither side had pending TLCs. The independent historical lab payment remained payer Success and merchant Paid. It is outside Phase 4. The Fiber configuration, volumes and channel were preserved. Persistence of the unbound invoice remains unknown.

Disposable and hosted rollback checks passed. The disposable test suite specifically exercises the ordered three-slot scope, duplicate and concurrent safety, limits, expired and stale quotes, low channel liquidity, wrong identities, lost invoice and send responses, retained reservations, independent merchant evidence, delayed and fee-pending settlement, excess fee shutdown, and audited operator fencing. When testing the operator evidence lookup, a SQL column/argument ambiguity was corrected in migration 009 and retested. The restricted review path does not close an order when issuance was permitted and the outcome remains unknown.

Read-only recovery is available for the original intent. Fiber v0.10.1 exposes an invoice lookup by hash, and the original hash was never validated. No further actual spending is authorized by this result. Independent merchant resolution or an approved safe unpaid closure is required before another acceptance run.

- [Phase 4 verification record](docs/PHASE4_VERIFICATION.md)
- [Sanitized machine evidence](docs/PHASE4_PAYMENT_EVIDENCE.json)
- [Worker, acceptance and recovery runbook](docs/PHASE4_PUDGE_RUNBOOK.md)

## Engineering Phase 4A · 2026-12-12

Verified the Fiber v0.10.1 amount-bearing Bech32m format against the pinned source and the existing merchant’s historical invoice. The old `fibt1` gate rejected valid 3,000,000-shannon addresses before hash binding, while the 1,000,000-shannon lab invoice happened to pass. Corrected the shared decoder and Docker command gate. The worker now sends only fixed diagnostic codes, using the existing durable observation path.

Outcome C remains under review. The original attempt had one issue permit, zero send permits, no bound hash and 3,001,000 shannons held. Independent read-only inspection found the same drained channel and zero settlement. The original response remains unavailable, and the existing operator closure predicate excludes this issued attempt. No further issue, send, closure, or reservation release occurred. See [Phase 4A recovery report](docs/PHASE4A_RECOVERY_REPORT.md).


Phase 4A verification passed all 18 unit and worker tests, the disposable PostgreSQL suite, formatting, lint, strict TypeScript and the production build. The corrected adapter also passed the independent historical invoice read. The original purchase remains under review with its reservation intact.


## Engineering Phase 4B · 2026-12-12

Read-only evidence confirmed the original attempt is still parked in `issuance_unknown`, with one issue permit, zero send permits, no recoverable hash, 3,001,000 shannons held and zero settled. The program is disarmed and checkout is disabled. Zero payer-gate rows were present, but the unresolved order makes the next slot ineligible. Both original nodes reported the same ready, drained private channel. There is insufficient invoice and command history for safe unpaid closure.

The Fiber v0.10.1 adapter now retains a syntactically valid hash from a rejected merchant issue response as candidate evidence. The connected worker publishes a minimal private hash record before reporting, and an operator can read it after a report loss. Candidate evidence cannot bind an invoice, authorize a send, release funds or grant access. This protects responses the worker received. Recovering a response the worker never received still requires the proposed write-ahead identity design. Pinned release source and installed CLI help confirmed that a caller-supplied preimage supports ordinary issuance. The proposed design commits its SHA-256 hash before external execution and keeps the preimage in memory through a private ingress.

All 21 unit and worker tests, disposable PostgreSQL tests, formatting, lint, TypeScript and the production build passed. Readiness is limited to local recovery hardening and review. The original reservation stays in place. Safe unpaid closure, the write-ahead identity design and a single 3,001,000-shannon maximum acceptance run require separate evidence and approval. No new Fiber invoice, payment, hosted migration, infrastructure change, deployment or push occurred. See [Phase 4B recovery and resilience](docs/PHASE4B_RECOVERY_AND_RESILIENCE.md).


## Engineering Phase 4C · 2026-12-12

Implemented SHA-256 write-ahead invoice identity for the local Pudge worker. Migration 010 and a worker-only endpoint persist the expected hash, pin it to the current lease, merchant and network, and require it before the existing one-time issue permit. The worker keeps the random preimage in local memory and sends it through fixed Docker stdin to the merchant's container-local RPC. It validates signed invoice terms and expected identity, then uses the existing binding, send, settlement and entitlement paths. A replacement reads only the persisted hash. Unknown or missing invoices retain the hold. The old CLI issue route fails closed.

The real merchant passed a read-only probe through the new transport, and the historical lab remained healthy and drained. The original application order remains a legacy `issuance_unknown` case with 3,001,000 shannons held, zero settled, one issue permit and zero send permits. It still blocks the existing program. No actual invoice, payment, hosted migration, rearm, funded infrastructure change, deployment or push occurred.

All 28 unit and worker tests, disposable PostgreSQL, formatting, lint, strict TypeScript and the production build passed. The proposed next acceptance run uses a separately approved funded route, one Data preparation checkout with a 3,001,000-shannon maximum, and aggregate accounting that preserves the existing hold. The singleton admission policy and isolated route remain to be configured and approved. See [Phase 4C write-ahead identity](docs/PHASE4C_WRITE_AHEAD_IDENTITY.md) for test results, secure ingress evidence, isolation options and the exact acceptance procedure.


## Engineering Phase 4D · 2026-12-12 · awaiting approvals

Read-only verification confirmed the original order is parked with one issue permit, zero send permits, no hash, receipt or entitlement, 3,001,000 shannons held and zero settled. The original program is disarmed and its funded channel ready and drained. Both hosted migration ledgers agree, all nine checksums match and migration 010 is the only pending file. The simulated baseline is five purchases, five receipts and nine entitlements.

Prepared separate approval requests for independent payer and merchant infrastructure, a single 300 CKB funding transaction with a proposed 2,000-shannon miner fee ceiling, and migration 010. No provisioning, funding, migration, live activation, invoice or payment occurred. The singleton and aggregate-cap controls still require isolated verification. A separate approval follows readiness for the one checkout. See the [Phase 4D approval packet](docs/PHASE4D_ACTUAL_ACCEPTANCE.md).


### Phase 4D execution update · funding paused

Provisioned the independent Fiber v0.10.1 nodes, four volumes and private Compose network. Verified their distinct public Pudge identities, no host RPC ports and a read-only stdin transport probe. The official faucet exposed 10,000 and 100,000 CKB denominations instead of the approved 300 and 200. No claim was submitted. Both new wallets remain at 0 CKB, with no channel, funding transaction or measured fee.

Applied approved migration 010 on lessonlatch-dev after validating all nine predecessor checksums and the precommit ledger baseline. Verified both history records, RLS, keys, uniqueness and role boundaries after commit. The new identity table is empty. The five simulated purchases, five receipts and nine entitlements were preserved. The original order still holds 3,001,000 shannons with zero settled, one issue permit and zero send permits. The original lab and disarmed program remained intact.

All 28 unit and worker tests, disposable PostgreSQL, formatting, lint, strict TypeScript and production build passed. Live acceptance remains disabled. The next decision concerns funding denominations, before funded route checks and separate purchase approval. See [Phase 4D execution record](docs/PHASE4D_ACTUAL_ACCEPTANCE.md).


### Revised Phase 4D funding approval · unexpected payer credits

No faucet claim was submitted in this session. Four existing 10,000 CKB entries appeared under the new payer address before submission. Both Pudge endpoints independently confirmed 40,000 CKB in three live payer cells and zero merchant balance. The independent nodes remain healthy with no active or pending channel. Funding stopped before any channel operation, fee or broadcast.

Read-only hosted verification preserved the original 3,001,000-shannon reservation, one issue permit, zero send permits, zero settled and the disarmed program. Simulation remains five purchases, five receipts and nine entitlements. The original Fiber lab was unchanged. Approval is needed to proceed with the unexpected payer balance before completing merchant funding and the prebroadcast fee and input checks. See [Phase 4D execution record](docs/PHASE4D_ACTUAL_ACCEPTANCE.md).


### Phase 4D · approved outpoint verified, merchant funded, channel unsigned

Verified ownership and spendability of the approved first payer faucet outpoint on both Pudge endpoints and reconciled four receipt entries to three outputs. Submitted one authorized merchant faucet claim. Its 10,000 CKB output is committed. No additional payer claim was made. The independent wallet balances remain 40,000 CKB payer and 10,000 CKB merchant.

Negotiated one private external-funded channel. Its unsigned transaction used only the approved payer and merchant outpoints, returned change to the two approved wallet locks, and had a verified 710-shannon proposed fee. The local signer manifest comparison stopped the run before signature submission. Both chain endpoints reported the proposed hash as unknown and all four wallet outputs live. Both nodes last reported SigningCommitment. No independent channel is ready and no miner fee was paid.

Corrected the comparison to ignore JSON field order while checking all transaction data, and added private durable storage for future validated unsigned proposals. Local format, syntax and comparison checks passed. Original lab, original 3,001,000-shannon hold, simulation counts and disarmed hosted state are intact. No repeat negotiation or application payment was attempted. See [Phase 4D execution record](docs/PHASE4D_ACTUAL_ACCEPTANCE.md).


### Phase 4D · independent channel funded on authorized retry

Verified the first unsigned transaction was absent on both Pudge endpoints and its four inputs live. Retired the stale unsigned proposal using Fiber's supported cancellation on both nodes, preserving its failed-opening record. The installed signer demonstrated harmless JSON field reordering, and local signing guard fixtures passed for semantic and witness tampering. Revalidated the complete signed retry before submission.

Both Pudge endpoints confirmed the 300 CKB channel funding transaction in block 23,363,891. Its actual fee was 710 shannons, the two exact approved inputs were used, both change outputs returned to their intended wallets, and the excluded 30,000 CKB remained live. Both Fiber nodes show ChannelReady with 100 CKB payer direction, 0 CKB reverse, and zero pending TLCs. The private stdin merchant probe passed.

The original lab, 3,001,000-shannon hold, one issue permit, zero send permits and simulation totals of five purchases, five receipts and nine entitlements were preserved. Hosted admission remains disabled. Independent worker registration, singleton admission and the shared cap across Pudge programs still need a scoped approval and isolated verification before requesting actual checkout authorization. See [Phase 4D funding evidence](docs/PHASE4D_ACTUAL_ACCEPTANCE.md).


### Phase 4D · independent application configuration prepared

Implemented the disabled one-slot Pudge program, separate learner/worker binding, and a shared 10 CKB exposure guard in proposed migration `202612120011`. The shared row includes reserved principal and fees plus actual settled principal and fees across Pudge programs. Checkout and new permits lock it. Existing accounting updates maintain it atomically, and a delayed fee remains held until final evidence arrives. The local worker route is pinned to the funded independent channel. Its read-only private stdin probe and both nodes' drained liquidity passed.

All 29 unit and worker tests, disposable PostgreSQL, formatting, lint, strict TypeScript and the production build passed. Competing legacy and independent reservations against 996,999,000 occupied shannons admitted exactly one 3,001,000-shannon charge. The ledger held at the 1,000,000,000 cap through delayed and repeated settlement, then released 950 shannons after a 50-shannon exact fee. Fixtures also verified slot, consent, scoped worker, immutable hash, permits and educator isolation.

Hosted verification confirmed all ten existing migration checksums, the original 3,001,000-shannon hold and one issue / zero send permits, zero settled, and unchanged five simulated purchases, five receipts and nine entitlements. Migration 011 remains unapplied, so the independent learner, worker and hosted heartbeat are pending separate migration approval. The prepared registration command checks the applied checksum and disarmed conditions before creating them. No invoice, payment, authorization or activation occurred. See [the exact migration approval request](docs/PHASE4D_ACTUAL_ACCEPTANCE.md).

### Phase 4D · hosted migration, dedicated worker and disarmed readiness verified

Applied the exact approved migration 011 to lessonlatch-dev after verifying all ten predecessor checksums and the preserved original and simulated baselines. Both history records committed with the schema. The aggregate cap is 1,000,000,000 shannons, with 3,001,000 held against the unresolved original attempt and 996,999,000 available. Its one issue permit, zero send permits, zero settled, and the five simulated purchases, five receipts and nine entitlements were preserved.

Registered the sole independent Data preparation learner and dedicated worker. Real learner sign-in verified Pudge mode, no budget consent and zero orders. Against hosted PostgreSQL via temporary local production Next.js, worker heartbeat returned 200 and the empty lease 204. Invalid credentials, cross-program observation and disarmed mutation routes were rejected. The heartbeat persisted, both programs remained disarmed, and the identity table remained empty. Both independent Fiber nodes are ChannelReady and drained, with 100 CKB payer-to-merchant and private stdin verified. The original Fiber lab remained intact.

All 29 unit and worker tests, disposable database suites, lint, formatting, strict TypeScript and production build passed. No actual invoice, new permit, payment or activation occurred. The next pending approval is one Data preparation browser purchase with a 3,001,000-shannon fee-inclusive maximum. See [hosted readiness evidence](docs/PHASE4D_ACTUAL_ACCEPTANCE.md).


### Phase 4D · independent browser window prepared

The single-purchase preflight passed. Only the independent program was armed for the bounded browser window. A local supervisor closes admission and disarms at expiry, uncertainty or final result. Learner budget consent and the final checkout confirmation require the learner’s browser interaction. The last pre-arming state was zero independent orders or permits, original hold unchanged, and the original five simulated purchases, five receipts and nine entitlements preserved. No settlement result is recorded in this entry.

### Phase 4D · independent browser window closed

Local admission closed and the independent execution worker was stopped. Both hosted Pudge programs are disarmed with checkout disabled. The reported Under review entry was confirmed through the learner-facing read model as the original Data preparation order. It remains `issuance_unknown` with 3,001,000 shannons held, one issue permit, no authentic hash, no send permit and zero settlement. The independent slot remains empty. Its two nodes are ChannelReady with unchanged 100 CKB payer liquidity and zero pending TLCs. The five simulated purchases, five simulated receipts and nine simulated entitlements remain present. [Reconciliation record](docs/PHASE4D_ACTUAL_ACCEPTANCE.md)


### Phase 4D · independent learner and disarmed worker reverified

The dedicated Auth fixture maps to the unused independent slot. Authenticated read models returned empty history and library, no spending consent and zero held and settled amounts. The earlier dashboard belonged to the legacy owner. The operator shutdown exited the execution worker, and the generic supervisor message carries no purchase fault evidence. A restart with execution off renewed the hosted heartbeat, and the disarmed lease was empty. Both Fiber nodes remained ChannelReady with 100 CKB payer liquidity and no pending TLCs. The historical ledger fingerprint was unchanged. Fixed only the local operator's expired-window rejection and verified the SQL without changing the hosted window. The isolated browser sign-in requires manual credential entry before live dashboard verification and a new approval request. [Acceptance runbook](docs/PHASE4D_ACTUAL_ACCEPTANCE.md)


### Phase 4D · final disarmed readiness verified

The hosted browser authentication record confirmed the independent learner ID. The independent slot remains empty, with no purchases, reservation, settlement, entitlement or budget consent. The dedicated worker heartbeat and empty lease, private Fiber route and historical ledger checks passed. Both programs are disarmed pending separate approval of the 25-minute window for one Data preparation purchase, capped at 3,001,000 shannons inclusive of fees. [Acceptance runbook](docs/PHASE4D_ACTUAL_ACCEPTANCE.md)


### Phase 4D · separately approved acceptance window reopened

Only independent slot 1 was armed, and its dedicated execution worker authenticated. Local admission opened at 22:18:44.787 WAT, with hosted expiry at 22:43:43.661 WAT on 12 December 2026. The original reservation, disarmed legacy program and historical baseline were verified. Learner consent and purchase confirmation are pending. The guarded launcher now reuses its existing local state directory.


### Phase 4D · actual independent browser acceptance passed

The single authorized Data preparation purchase `c327765b-7f38-4c63-b0a5-e8598af9def8` fulfilled on Pudge Testnet. The durable write-ahead SHA-256 matched the receipt and both Fiber node lookups. The payer reported Success and the merchant reported Paid for 3,000,000 shannons at zero routing fee. The unused 1,000-shannon hold was released. One issue and one send permit were used. The independent channel is drained at 99.97 CKB payer-side and 0.03 CKB merchant-side. Shared exposure is 6,001,000 shannons, including the intact legacy 3,001,000-shannon reservation. Both programs remain disarmed, the execution worker has stopped, and the historical ledger fingerprint matched.

Browser and fresh-session checks verified the receipt, one entitlement, $3.00 credit, $9.00 / 0.09 CKB remaining, and access to the protected sample. Two replays left the ledger unchanged. The actual educator report showed one settlement, $3.00 gross, $0.36 illustrative commission and $2.64 illustrative net. Simulated data stayed separate, with five purchases, five receipts and nine entitlements preserved. All 29 unit and worker tests passed. [Acceptance report](docs/PHASE4D_ACTUAL_ACCEPTANCE.md) · [Machine-readable evidence](docs/PHASE4_PAYMENT_EVIDENCE.json)


### Phase 4E · non-spending upgrade preparation

Revalidated the accepted checkpoint, $3.00 Learn-to-Own credit, $9.00 / 0.09 CKB remaining price, 0.12 CKB available budget and 99.97 / 0.03 CKB ready channel with no pending TLCs. Preserved the legacy 3,001,000-shannon reservation and simulated ledger. Both actual programs remain disarmed. Staged proposed migration 202612120012 outside the active migration path. It adds a single upgrade slot for the same learner, requires the verified prior ownership and exact uncovered coverage, and sets the independent lifetime cap to 12,001,000 shannons under the unchanged shared cap. The opt-in worker profile accepts only the upgrade amount. No hosted configuration or live execution changed.

All 30 unit and worker tests and the disposable database, type and lint checks passed. Fixture races admitted one upgrade, fenced permits, preserved prior history, settled exactly two new entitlements, and released the unused fee hold. The two remaining checkpoints have no published protected assets, so their protected download and replay acceptance needs approved content. Hosted migration and one fee-capped actual upgrade require separate authorizations. [Phase 4E runbook](docs/PHASE4E_LEARN_TO_OWN_ACCEPTANCE.md)


### Phase 4E · hosted slot 2 migration and launcher verified

Applied the exact approved migration 202612120012 in one guarded transaction on lessonlatch-dev. All eleven predecessor checksums matched. Post-commit verification matched the stored SQL hashes in both histories for all twelve migrations and preserved the financial and entitlement fingerprint. The consumed checkpoint slot remains unchanged, and exactly one empty upgrade-only slot is bound to the approved learner, pinned course version and two remaining checkpoints. Principal, fee ceiling, learner budget, $3.00 credit, $9.00 remaining cost and shared-cap boundary were verified. The legacy hold, actual receipt and entitlement, and simulated ledger are intact. Both programs are disarmed.

The separate slot 2 launcher and read-only preflight are ready. Hosted scope checks and launcher tests rejected incorrect learners, slots, amounts, offers, coverage and price versions. All 31 unit, worker and launcher tests, disposable database tests, formatting, lint, strict TypeScript and the production build passed. The content inventory records the published preview, sole protected CSV, missing resources, metadata and private publication procedure. No content was uploaded, and no executable permit, invoice or actual upgrade was created. [Phase 4E runbook](docs/PHASE4E_LEARN_TO_OWN_ACCEPTANCE.md)


### Customer Churn Analysis · local educational release 1.0.0 ready for review

Implemented ten lessons across the four existing checkpoints and sealed 23 local resources. The fixed-seed telecom dataset has 1,025 raw rows and 1,000 clean customers. SQLite independently recreated the canonical CSV, verified defect counts and reconciled all nine segmentation tables. The Excel workbook's formulas and cached responses match the cohort result of 225 churned accounts out of 1,000. Included SQLite and Power Query teaching resources, dashboard design and DAX, and an executive brief and rubric. A native Power BI file was not generated.

The loopback lesson reader protects server-rendered HTML, RSC and resource requests with existing entitlements, preserves the historical CSV, and keeps checkpoint completion separate. Captured desktop, resources and mobile browser evidence. Release checks, workbook inspections, 31 unit, worker and launcher tests, disposable database tests, formatting, lint, strict TypeScript and production build passed. Both Pudge programs remain disarmed and the verified hosted ledger fingerprint is unchanged. No publication, payment, migration or deployment occurred. [Course audit, verification and publication plan](docs/CUSTOMER_CHURN_CONTENT_PLAN.md)


### Customer Churn v1.0.0 · hosted publication and Phase 4E readiness

Published 32 immutable private Storage objects covering 10 lessons and 23 resources on the existing checkpoints. Verified sealed bytes and MIME types, refreshed catalogue summaries, and preserved the original CSV. The local production reader used hosted content with existing entitlements. Anonymous preview, all 22 protected downloads, locked independent checkpoints, direct Storage denial and expiry of a previously valid signed URL passed. The simulated owner recorded checkpoint completion without changing the ledger. Desktop and mobile evidence is saved.

Phase 4D evidence and the hosted ledger fingerprint matched. The original reservation, $3.00 credit, $9.00 / 0.09 CKB remaining price, 0.12 CKB available budget and historical simulated records are intact. Verified disarmed upgrade slot 2, an authenticated empty worker lease, ChannelReady balances and private merchant stdin. No migration, deployment, payment or executable permit occurred. [Publication report](docs/CUSTOMER_CHURN_CONTENT_PLAN.md) · [Phase 4E browser handover](docs/PHASE4E_LEARN_TO_OWN_ACCEPTANCE.md)


### Phase 4E · approved upgrade window opened

Verified the preserved Phase 4D baseline, an empty slot 2, the approved learner, both protected checkpoint releases and the ready private channel. Armed only the independent slot 2 program under founder approval. Local admission opened at 23:46:15.427 WAT on 12 December and expires at 00:11:14.126 WAT on 13 December 2026. No upgrade order or permit existed at handover. The guarded supervisor will stop on settlement, uncertainty or expiry. [Phase 4E acceptance record](docs/PHASE4E_LEARN_TO_OWN_ACCEPTANCE.md)


### Phase 4E · expired window closed safely and renewed

The first slot 2 window expired without a confirmation or permit. Disarm, worker shutdown, ledger and channel preservation were verified before the single authorized renewal. The new local gate opened at 11:09:33.312 WAT and hosted expiry is 11:34:32.106 WAT on 13 December 2026. No upgrade was submitted at handover.

### Phase 4E · acceptance supervisor recovered

Recovered from an unhandled hosted database connection reset. Verified zero slot 2 orders and permits, closed admission and confirmed disarm before restoring the listener and dedicated worker. The original 11:34:32.106 WAT expiry remains in force. Added fail-closed recovery handling and a deadline regression test. The targeted launcher tests and lint passed. [Phase 4E runbook](docs/PHASE4E_LEARN_TO_OWN_ACCEPTANCE.md)

### Phase 4E · actual Learn-to-Own upgrade verified

The browser upgrade settled once for 9,000,000 shannons with zero routing fee. Payer Success and merchant Paid matched the durable write-ahead identity and receipt. Slot 2 consumed one issuance and one send permit, released the 1,000-shannon fee hold and granted the remaining two checkpoints. Fresh sign-in, nine protected lesson bodies, 22 private downloads, repeat access without new financial activity, independent learning completion and the actual educator report passed. Both programs are disarmed, local admission is closed and the execution worker has stopped. Shared exposure is 15,001,000 shannons including the preserved 3,001,000-shannon historical reservation. Five simulated purchases, five receipts and nine entitlements remain intact.

The supervisor recovered from a Supabase connection reset within the original expiry. The expired-quote safeguard produced no order or permits, and the learner confirmed a fresh quote. Fiber payer-session time was 215 ms. The application recorded merchant settlement after 15.346 s and the final drained payer observation after 17.042 s. [Phase 4E verification](docs/PHASE4E_LEARN_TO_OWN_ACCEPTANCE.md) · [Sanitized browser record](docs/evidence/phase4e/browser-verification.md)

### Phase 4F · direct full-course acceptance staged

Prepared migration 202612120013, a slot-3-only launcher and a 12,000,000-shannon independent worker profile. The dedicated proposed email is unused in hosted Auth, so live provisioning and the UUID binding are pending separate approval. Both hosted programs and existing local gates remain disarmed. The live Pudge route passed 99.88 / 0.12 CKB liquidity, ChannelReady, private stdin and zero pending TLC checks. The prior learner's two actual receipts, complete ownership and protected access were independently rechecked. Shared exposure is 15,001,000 shannons with the original 3,001,000-shannon reservation intact. Both historic actual slots and the five simulated purchases, five receipts and nine entitlements were preserved.

The supervisor now requires a short local admission lease renewed by verified hosted state, closes on uncertainty and never renews beyond the original deadline. All 36 unit and worker tests, complete disposable database regressions, lint, formatting, strict TypeScript and the local production build passed. The staged migration and new learner were tested locally only. No hosted migration, program arm or payment occurred. [Phase 4F readiness and approval](docs/PHASE4F_FULL_COURSE_ACCEPTANCE.md)

### Phase 4F · hosted learner and migration verified

Applied migration 202612120013 to lessonlatch-dev after verifying the 12 predecessor checksums. All 13 checksums and the before-and-after financial and entitlement fingerprint matched. Bound the dedicated learner to slot 3 and the existing pinned course price. The new learner has no budget consent, purchases, receipts, entitlements, settlements, reservations or permits. Verified both previous receipts and budget rows are inaccessible to the new learner, together with all protected Storage paths. Prior actual and simulated records, both node balances and the legacy 3,001,000-shannon reservation were preserved.

The isolated loopback preview shows the free preview, three locked paid checkpoints, $0.00 credit and the $12.00 / 0.12 CKB full price. The budget consent checkbox remains unchecked. Local reset, worker and supervisor interruption, stale hosted state and deadline tests verified fail-closed behavior. All 39 unit and worker tests, disposable PostgreSQL, lint, formatting, strict TypeScript and the local production build passed. Both actual programs remain disarmed, with no acceptance window or payment. [Phase 4F hosted readiness and execution approval](docs/PHASE4F_FULL_COURSE_ACCEPTANCE.md)

### Phase 4F · founder-approved execution window opened

Opened slot 3 only at 12:00:38.270 WAT on 13 December 2026, with expiry 12:25:38.270 WAT. Verified the disarmed legacy lane, empty slot 3, empty budget and live independent worker heartbeat. Earlier financial records, protected content and the independent Fiber route passed preflight. Consent and purchase confirmation remain founder actions. [Phase 4F runbook](docs/PHASE4F_FULL_COURSE_ACCEPTANCE.md)

### Phase 4F · window closed pending manual session verification

Closed the acceptance window at 12:11:41.305 WAT at founder request. Both Pudge programs are disarmed and the dedicated execution worker stopped. Slot 3 has zero orders, write-ahead identities or permits. Preserved the original unresolved reservation and independent channel liquidity. Verified the same-host cross-port cookie behavior and a clean-client redirect to the disarmed sign-in page. Awaiting the founder's confirmation from a fresh Incognito session.

### Phase 4F · fresh window after private sign-in

Verified dedicated Auth identity and zero ownership, spend, orders and permits after the founder confirmed the clean private profile. Reopened slot 3 only from 12:18:49.738 WAT to 12:43:49.738 WAT. The legacy hold and channel balances matched the baseline. [Phase 4F acceptance record](docs/PHASE4F_FULL_COURSE_ACCEPTANCE.md)

### Phase 4F · actual full-course settlement and Phase 4 closeout

The founder manually isolated the full-course learner in a fresh Incognito session after the cross-port cookie issue. Hosted records show separate 15,000,000-shannon consent and confirmation. Slot 3 settled once for 12,000,000 shannons at zero fee and issued one receipt and three entitlements. A fresh sign-in, nine protected lessons, 22 download checksums, financially unchanged replay and independent learning progress were verified. Previous learner and simulated records were preserved.

The educator report now shows two actual learners, three purchases, $24.00 / 0.24 CKB gross, $2.88 illustrative commission and $21.12 illustrative net. Both programs are disarmed and the independent worker is stopped. No additional spend or payout was initiated. Phase 4 payment engineering is complete. [Consolidated summary](docs/PHASE4_PAYMENT_ACCEPTANCE_SUMMARY.md) · [Phase 4F runbook](docs/PHASE4F_FULL_COURSE_ACCEPTANCE.md)

### Phase 5A · landing page and course discovery ready for review

Implemented the marketplace landing page and searchable published catalogue, with responsive identity-aware navigation, the actual Customer Churn Analysis card and public preview, a frontend-only Learn-to-Own demonstration, educator information and verified Testnet timing disclosures. The approved logo mark is provisional hero artwork.

The local production build passed 13 browser acceptance groups covering all seven widths, available course search, focus and reduced motion, eight ownership states, reset and upgrade, mobile touch and authenticated navigation. Nine review screenshots were captured. Formatting, lint, strict TypeScript, 39 unit and worker tests, the disposable database suite and the production build passed.

The disarmed hosted before-and-after fingerprint matched. Shared exposure stayed at 27,001,000 shannons including the legacy 3,001,000-shannon reservation. The underlying payment and content records were preserved. Phase 5A is ready for independent founder review. [Implementation report and screenshots](docs/PHASE5A_LANDING_PAGE.md)

### Phase 5B · catalogue and course details ready for independent review

Refined the real catalogue with shared search, published counts, preview filtering and reference-price sorting. Built the Customer Churn Analysis course page around its five-hour curriculum, portfolio deliverables, free preview, ownership credit, upgrade prices and continuation actions. Added explicit full-ownership confirmation to the isolated landing simulation.

Twelve Chromium acceptance groups passed at seven widths and produced eleven screenshots. Real hosted learner records covered zero ownership, complete ownership and the legacy under-review state. Isolated fixtures covered an empty catalogue, one and two owned checkpoints and a queued purchase. Formatting, lint, strict TypeScript, the production build, 39 unit and worker tests and the disposable PostgreSQL regression suite passed.

The hosted fingerprint matched before and after testing. Both Pudge programs remain disarmed and local admission is closed. Shared exposure remained 27,001,000 shannons, including the original 3,001,000-shannon reservation. Phase 5B is ready for independent review. [Implementation report and screenshots](docs/PHASE5B_CATALOGUE_AND_COURSE_DETAILS.md)

### Phase 5C · learner dashboard and learning workspace ready for independent review

Refined My learning around authenticated identity, genuine continuation, course ownership and checkpoint completion. The workspace now has compact headings, previous and next lesson links, a collapsible mobile curriculum, a protected resource list and clear locked and under-review states. Published content and existing entitlement and progress rules were preserved.

Thirteen Chromium acceptance groups passed at seven viewport widths and produced twelve review screenshots. Hosted read-only checks covered new and fully entitled learners, the legacy under-review purchase and authorization for a published download whose SHA-256 matched the release. Partial ownership, queued status, and completion and replay used isolated fixtures. Formatting, lint, strict TypeScript, the production build, 39 unit and worker tests and the disposable PostgreSQL suite passed.

The financial and entitlement fingerprint matched before and after testing. Both actual Pudge programs remain disarmed, local admission is closed, and the original 3,001,000-shannon reservation remains included in the 27,001,000-shannon shared exposure. [Phase 5C implementation report and screenshots](docs/PHASE5C_LEARNER_DASHBOARD_AND_WORKSPACE.md)

### Phase 5D · checkout, receipts and account ready for independent review

Refined the existing checkpoint, Learn-to-Own upgrade and full-course checkout around server quote coverage, learner identity, separate spending consent, and visible principal, fee caps and maximum charge. Updated verified and pending status views, receipts, purchase history, spending budget and account settings without changing payment processing or authorization.

Fifteen Chromium acceptance groups passed across seven widths, with sixteen screenshots. Isolated fixtures covered quote creation, consent and budget limits, expiry, fresh confirmation and rapid duplicate activation. Read-only hosted checks covered the actual and simulated receipts, the original purchase under review, and cross-account receipt denial. Formatting, lint, strict TypeScript, production build, 39 unit and worker tests and disposable PostgreSQL regressions passed.

The hosted financial and entitlement fingerprint matched before and after verification. Both actual Pudge programs and local admission are disarmed and closed. Shared actual exposure stayed at 27,001,000 shannons, including the original 3,001,000-shannon reservation. Phase 5D awaits independent review. [Implementation report and screenshots](docs/PHASE5D_CHECKOUT_RECEIPTS_AND_ACCOUNT.md)

### Phase 5E · educator experience ready for independent review

Added the authorized educator workspace with separate Testnet and simulated revenue attribution, published course and checkpoint detail, and verified purchase counts by type. The public educator section now links to the workspace for existing educators. The current educator APIs provide aggregates. Receipt-level history, sale dates and performance by course remain outside that read model.

Hosted educator RPCs matched a separate read-only sum of fulfilled receipts. Actual sales recorded two purchasing learners, three verified purchases and $24.00 gross reference revenue. Simulation recorded three purchasing learners, five purchases and $36.00 gross. Fourteen Chromium groups at seven widths passed and produced ten screenshots. A hosted learner was denied access, and disposable tests verified isolation between educators in both modes. Formatting, lint, strict TypeScript, the production build, 39 unit and worker tests, and the disposable PostgreSQL suite passed.

The hosted financial and entitlement fingerprint matched before and after review. Both Pudge programs remain disarmed and local admission is closed. Shared exposure stayed at 27,001,000 shannons, including the original 3,001,000-shannon reservation. The cumulative 5F and 5G refinements are recorded in the report. [Implementation report and screenshots](docs/PHASE5E_EDUCATOR_EXPERIENCE.md)

## Phase 5F.3 · Final visual implementation

Implemented the approved Editorial Learning Commerce direction across discovery, course details, learning, authentication, checkout, account and educator reporting. Open folios uses responsive AVIF and WebP exports. Case file uses the existing public sample. Checkout shows price and coverage before confirmation in the dialog flow. Narrow educator rows keep reporting modes and financial units legible.

The production build, strict TypeScript, lint, formatting, 39 unit and worker tests and disposable database regressions passed. The review package includes original-resolution screenshots, paired Phase 5F.1 comparisons, browser results, approved asset provenance and hosted preservation evidence. See [implementation report](docs/PHASE5F_VISUAL_IMPLEMENTATION.md).

Independent review is the next step. Phase 5G and Phase 5H remain deferred.

## Phase 5G.1 · Content, editorial and UX writing audit · 2026-12-14 WAT

Completed the read-only audit for independent review. Recorded 42 findings, 30 rendered states and the copy and terminology inventories. Reviewed all ten published lessons and 23 resources; verified release integrity, the hosted download checksums and the SQL/CSV numerical baseline. Desktop Excel, Power Query, Power BI and DAX execution were outside the verification scope.

The hosted financial and entitlement fingerprint matched before and after. Both Pudge programs remain disarmed, local admission is closed and the original 3,001,000-shannon reservation is intact. Phase 5G.2 revisions and any versioned course publication remain pending approval. [Audit report](docs/PHASE5G_CONTENT_AUDIT.md).


## Phase 5G.2 · Editorial implementation and catalogue feasibility · 2026-12-14 WAT

Implemented the approved application copy, documented decisions against the 42 original findings and captured before-and-after screenshots and DOM evidence. All three isolated quotes show their fee-inclusive maximum before confirmation. Existing verified, simulated and unresolved states remain distinct. Application formatting, lint, strict TypeScript, production build, 39 unit/worker tests and disposable DB regressions passed.

Staged Customer Churn Analysis v1.0.1 locally with unchanged dataset 1.0.0, stable identities and a separate seal. Both seals and generator/SQLite checks pass. Desktop Excel, Power Query, Power BI and DAX verification remains pending. Assessed the three proposed catalogue additions without creating course or payment records.

Both Pudge programs remain disarmed; local admission is closed. The hosted fingerprint, including the original 3,001,000-shannon reservation, matches baseline. Course publication, catalogue expansion and Phase 5H remain pending separate approval. [Implementation report](docs/PHASE5G2_EDITORIAL_IMPLEMENTATION.md).


## Phase 5G.3 · Multi-course content architecture · 2026-12-14 WAT

Implemented the server-only, version-pinned registry and course-scoped previews, resources, completion, learner continuation and receipt links. Customer Churn v1.0.0 remains the only active release; the v1.0.1 candidate is unpublished and excluded from runtime traces. The local package preflight verifies reviewed manifests and prints a no-upload publication plan.

Passed 42 unit and worker tests and the disposable database regression, including two synthetic courses with all three simulated checkout scopes, shared budgets and delayed reconciliation. Passed 31 existing-course browser observations, two synthetic browser viewport checks and all 23 existing release resource checksums. The hosted fingerprint and 101 scoped source hashes matched. Both Pudge programs remain disarmed and admission is closed. The original 3,001,000-shannon reservation remains intact.

Publication, founder desktop validation, further courses, Phase 5H and deployment remain approval-gated. [Architecture report](docs/PHASE5G3_MULTI_COURSE_ARCHITECTURE.md).


## Phase 5G.4 · Fiber Network course development · 2026-12-14 WAT

Prepared Building Micropayment Applications with Fiber Network v1.0.0 as an unpublished, sealed four-hour course with ten lessons, a public worksheet, 18 protected resources, a dependency-free SQLite starter and a capstone rubric. Proposed local pricing totals $14.00 / 0.14 Testnet CKB. Phase 4 observations, simulated exercises and the optional learner-owned Pudge route have distinct labels. The optional live route was not executed.

Passed package preflight, all 29 candidate file checksums, three offline starter tests, validated Docker configuration syntax and all 19 browser-served resource checksums. Captured ten Chromium screenshots at mobile and desktop widths and verified anonymous and cross-course denial in a synthetic fixture. Passed formatting, lint, strict TypeScript, production build, 42 unit and worker tests, and the disposable database regression. A narrow build-trace change keeps the Fiber draft outside the production bundle. Customer Churn v1.0.0 remains active, and the v1.0.1 draft remains excluded.

Hosted financial fingerprint and all 101 preserved source paths matched baseline. Both Pudge programs remain disarmed, local admission is closed and the original 3,001,000-shannon hold remains intact. No hosted publication or payment work was undertaken.

The independent review package includes a cover brief and four public-safe video source packs. Final artwork, educator and rights review, independent course review and separate publication approval remain open. Video production and playback are optional follow-up work. [Course plan](docs/FIBER_MICROPAYMENTS_COURSE_PLAN.md) · [Publication candidate](docs/FIBER_MICROPAYMENTS_PUBLICATION_CANDIDATE.md)

## Phase 5G.5A · Final course publication readiness · 2026-12-14 WAT

Reviewed all ten Fiber lessons and 19 resources and corrected ten files in the unpublished candidate. The amended seal is `3bd6e9ae1e993a1ab704cfcd845203721ead67bad74479f7e593b33fc2284989`. Verified Docker Hub manifest availability for `nervos/fiber:0.10.1` on Linux AMD64/ARM64 and checked the pinned setup and RPC against source. Compose parsed locally without starting nodes. The course remains offline-first and the optional live Testnet exercise has not been freshly executed.

Passed the extracted starter's three tests in a guarded temporary folder and demonstrated uncertain-state recovery across separate Node processes. All 42 existing project tests passed. Verified $14.00 / 14,000,000 shannons, the public worksheet, 18 protected resources and 27 planned private objects. No hosted writes were made.

Both Pudge programs remain disarmed, local admission is closed and the original 3,001,000-shannon reserve is intact. Financial, catalogue, price and asset metadata fingerprints matched. The active Customer Churn v1.0.0 and unpublished v1.0.1 candidate were preserved. No payment, funding, Storage, publishing or deployment activity occurred.

The cutover checklist records educator and rights approval, final artwork and caption handling, storefront wording, simulation eligibility and separate publication authorization. Video remains optional. [Publication readiness](docs/PHASE5G5_PUBLICATION_READINESS.md)

## Phase 5G.5B · Final pre-publication corrections · 2026-12-14 WAT

Moved the detail artwork caption to the course profile, preserving the existing Customer Churn wording. The unpublished Fiber profile now discloses the offline-first path, optional version-pinned Testnet extension and 2–4 hours of independent capstone time separately from the four guided hours. All 29 candidate files verified against the reviewed 5G.5A seal.

Scoped storefront checkout on the server to the account's existing eligibility, environment gates and Customer Churn-only Pudge course. Fiber simulation is available through existing authorized simulation membership. Existing authorization and financial processing are unchanged. Verified 14 corrected isolated browser states at 390 px and 1,440 px and preserved 12 before/after screenshots. Passed formatting, lint, strict TypeScript, 42 tests, the isolated database suite and production build. Neither unpublished candidate appeared in 27 production traces.

Verified the existing LessonLatch educator account link and preserved its eight historical receipt attributions. Documented options for LessonLatch Academy and the illustrative 12% convention. Both Pudge programs remain disarmed, local admission is closed and the 3,001,000-shannon reservation remains intact. Hosted financial, catalogue and educator fingerprints matched. Customer Churn v1.0.0 remains the only active release. Final artwork, rights, attribution and publication approval are pending. [Correction report](docs/PHASE5G5B_PREPUBLICATION_CORRECTIONS.md)

## Phase 5G.5C · Fiber artwork integration · 2026-12-14 WAT

Verified all five artwork hashes supplied in the final cover archive. Integrated the exact 960 × 540 WebP only into the unpublished Fiber proposal and sealed its binary identity. The final proposed seal is `9c2fcb333abfb1e52a6033b9e33196b6fa997bcfc39d21cc644bc3ec1c88521b`. All 29 previously reviewed payloads are byte-identical and the preflight rejects the former cover.

Verified Fiber beside Customer Churn at 320, 390 and 1,440 px in isolated browser fixtures. Captured eight original screenshots and confirmed 15 course-aware checkout observations. Formatting, lint, strict TypeScript, all 42 project tests and the local production build passed. Neither draft content package appeared in the 27 production traces.

Retained the existing LessonLatch educator, $14.00 / 14,000,000-shannon proposal and illustrative 12% commission pending founder approval. Hosted financial, entitlement, attribution and catalogue fingerprints matched. Both Pudge programs remain disarmed, local admission is closed and the original 3,001,000-shannon reservation is intact.

The unpublished candidate is packaged for final independent review. Capture the founder's rights, commission and explicit publication decisions before any publication or deployment. [Artwork review](docs/PHASE5G5C_ARTWORK_INTEGRATION.md)

## Phase 5G.5D · Controlled Fiber course publication staging · 2026-12-14 WAT

The founder confirmed distribution rights, approved the exact Fiber v1.0.0 seal and authorized unpublished staging in lessonlatch-dev. Staged the existing LessonLatch attribution, one course, five checkpoints, price version `7974652f-5b48-44c2-9de8-4d935d0dd538`, four price rows and 27 unpublished asset rows. Read back all 27 create-only private objects and matched SHA-256, size and MIME type. Price is $14.00 / 14,000,000 shannons with the approved illustrative 12% commission and 88% educator allocation.

Prepared the seal-gated local release bundle. All 31 Fiber package files are traced, including the seal; Churn v1.0.0 is present and v1.0.1 excluded. Loopback production checks confirmed the public catalogue and Churn still serve, while Fiber detail, preview, paid and download routes return 404. The shared 16:9 artwork slot matches at 320, 390, 768 and 1,440 px. Nine isolated access checks, 42 project tests, the disposable database suite, format, lint, strict TypeScript and production build passed.

The existing financial, educator, catalogue and Storage records match the baseline when scoped outside the authorized additions. Both Pudge programs remain disarmed, local admission is closed and the 3,001,000-shannon reservation remains intact. No deployment, public activation, payment or payout occurred. Await independent review and explicit activation authorization. [Staging report](docs/PHASE5G5D_FIBER_PUBLICATION_STAGING.md) · [Activation runbook](docs/FIBER_COORDINATED_ACTIVATION_RUNBOOK.md)

## Phase 5G.6A · Educational video production prototype · 2026-12-14 WAT

Created a self-contained Remotion 4.0.549 workspace and nine-scene, 165-second silent Customer Churn introduction. Delivered 1080p and compressed 720p H.264 exports, a 20-second motion preview, nine scene stills, narration and storyboard, transcript and provisional WebVTT. Verified every decoded frame and local Edge playback, seeking and three sampled active captions. The master rendered in 221.30 seconds and the web transcode took 28.24 seconds. No paid narration or media hosting was used.

Hosted financial, catalogue and staged Fiber Storage checks matched. Both Pudge programs remain disarmed, local admission is closed, and the 3,001,000-shannon reservation is intact. The experiment did not add a platform player or change app dependencies. Await independent review and founder narration approval. [Production report](docs/PHASE5G6A_VIDEO_PRODUCTION_REPORT.md)

## Phase 5G.6A.1 · Narration audition preparation · 2026-12-14 WAT

Prepared the public-safe, time-estimated OpenAI Speech audition and founder setup instructions. The documented marin voice is available with the requested Speech API model where enabled. OpenAI schedules the model shutdown for 6 January 2027. No narration request or charge was made. Original silent assets and hosted safeguards were preserved. Await explicit audition authorization and local project credential setup. [Audition setup and approval](docs/PHASE5G6A1_NARRATION_AUDITION.md)

## Founder decision · Educational video deferred · 2026-12-14 WAT

Educational video production and integration are deferred until after deployment and hackathon submission. Phase 5G.6A.1 stopped at the prepared audition gate. Phases 5G.6A.2 and 5G.6B are deferred. Preserve the Remotion workspace, silent exports, local NotebookLM prototype, narration and provider preparations. The unfinished educational assets stay outside the application. Educational video is outside the release criteria. The separate hackathon product demonstration remains a submission deliverable.

Phase 5H final platform acceptance is authorized. Deployment and Fiber public activation still require separate authorization.


## Phase 5H · Final platform acceptance and hackathon readiness · 2026-12-14 WAT

Formatting, lint, strict TypeScript, 42 automated tests, the disposable database regressions and the loopback production build passed. Edge passed 42 public page and viewport combinations. Firefox rendered the catalogue and free preview. Read-only hosted checks verified protected content, download checksum and expiry, and cross-account receipt denial. Isolated checkout browser checks passed all three quote types, consent, insufficient-budget denial, expiry and refresh, and single submission on rapid double confirmation.

The captioned product walkthrough uses sanitized archival screenshots and distinguishes isolated checkout fixtures from historical Testnet settlement. It is separate from the deferred educational video workstream. Production dependency and trace checks found no Remotion or unfinished media. Both Pudge programs are disarmed, local admission is closed and the original 3,001,000-shannon reservation is intact. Hosted financial, catalogue and Storage comparisons matched, including all 27 staged Fiber objects.

Physical device and screen-reader checks remain open. Customer Churn v1.0.0 is the sole active release. The draft Churn candidate and staged Fiber release remain unpublished. Deployment and Fiber activation await separate founder approval. [Acceptance report](docs/PHASE5H_PLATFORM_ACCEPTANCE.md) · [Product demo](docs/evidence/phase5h/LessonLatch-Hackathon-Product-Demo.mp4) · [Preservation evidence](docs/evidence/phase5h/preservation.json)

## Phase 6A.1 · Hackathon-aligned release preparation · 2026-12-14 WAT

Prepared the reviewed initial source release, tightened ignore rules for local media and review archives, and retained app code, course packages, SQL and approved production artwork. The release report documents the Vercel plan, private source access, protected promotion and first-release rollback. The original product demo remains separate. Existing simulation supports a guided disposable learner journey; public checkout remains closed and reviewer accounts require separate approval.

Read-only hosted verification matched Phase 5H. Both Pudge programs are disarmed, local admission is closed, 8 receipts and 15 entitlements remain, 27,001,000 shannons remain occupied, and the original 3,001,000-shannon reservation is intact. Metadata for all 27 staged Fiber Storage objects matched. Customer Churn v1.0.0 stays active. Fiber and Churn v1.0.1 remain unpublished. Await founder approval before push, deployment, reviewer provisioning or activation. [Release preparation](docs/PHASE6A1_RELEASE_PREPARATION.md) · [Preservation evidence](docs/evidence/phase6a1/preservation.json)

