# Phase 7C–7D marketplace implementation

The local candidate adds email-and-password registration, an educator workspace and administrative review. The accepted deployments and funded payment environments were outside the write scope.

| Requirement | Implementation |
| --- | --- |
| 7B-01–07 | Immediate signup and separate sign-in using the Auth provider's password flow. Existing SSR sessions and sign-out retained. Authenticated password change asks for the current password before updating it and revoking other sessions. A new, non-anonymous Auth identity receives a learner profile automatically and can create its own educator profile. Email confirmation and recovery are behind a separate opt-in that defaults off. |
| 7B-08–10 | Registration responses are generic. Auth API rate controls remain authoritative and the staged production settings require checking signup, recovery and token throttles. The account email is a login identifier. Auto-confirmation does not prove mailbox ownership. |
| 7C-01–04 | Profile name, biography and expertise. Course list, status, owner-only drafts, review feedback and Testnet educator reporting. The authored sales RPC only includes settled receipts for the separately bound actual marketplace program. |
| 7C-05–10 | Structured course fields, checkpoints, lessons, prices, free preview, saving, private preview, resource attachment and removal before submission, and revision-aware resubmission. The course is subject-agnostic. Full-course pricing adds its paid checkpoint prices, preserving the existing Learn-to-Own model. |
| 7C-11–13 | PNG course covers and UTF-8 plain-text downloads in a private Storage bucket. Limits are 500 KiB per file, 2,400 pixels per cover dimension and 40 files per draft. No direct public/authenticated Storage access. Downloads are checksum-verified, and plain-text assets are served as attachments. Private file paths and credentials stay on the server. |
| 7C-14–16 | Approval writes a read-only release snapshot, pinned checkpoint and price IDs, exact resource references and catalogue rows in one transaction. Newly listed courses appear without a rebuild. A successor uses a new release and URL slug, delists the old catalogue entry and keeps the old price, receipt and ownership records. Existing learners can open entitled checkpoints after delisting. |
| 7D-01–06 | An out-of-band administrator UUID allowlist gates queue, submitted-content preview, approval, rejection and feedback. Ordinary registration cannot create an admin. Admins cannot review their own drafts. Stale revisions are rejected. |
| 7D-07–10 | Delisting, sales suspension, account suspension, marketplace-program exception list and emergency admission stop. These operations leave existing entitlement, settlement, pending work and reservation rows intact. Public sales remain disabled until a separately bound actual program is approved. Admin decisions are append-only and record actor, action, reason, target and exact revision where applicable. |

## Local setup and founder administrator procedure

Apply the three proposed migrations in sequence only to a disposable Supabase stack. For the local web candidate use `LESSONLATCH_PUBLIC_AUTH=1`, `LESSONLATCH_PUBLIC_AUTH_PROJECT=local`, `LESSONLATCH_MARKETPLACE=1`, `LESSONLATCH_AUTH_EMAIL_WORKFLOWS=0`, the local Auth/Storage endpoint at `http://127.0.0.1:54321`, the local publishable credential and the server-only `LESSONLATCH_MARKETPLACE_STORAGE_KEY`. Leave `LESSONLATCH_DATABASE_URL` unset in this mode. Disable email confirmation and anonymous sessions in the same disposable Auth project. The protected browser fixture packages these steps without using historical credentials.

In an approved marketplace environment the founder registers a separate operator account, verifies the account's immutable Auth UUID using a signed-in session and the Auth admin dashboard, and separately approves insertion of that UUID into `lessonlatch.market_admins` in the privileged SQL console. The operator must also have an active learner profile. Provisioning and removal should be recorded out of band with the approved actor and target UUID. Provisioning is never linked to an email address, educator name or client metadata.

Educators save a draft before attaching files. Submission freezes the stored revision until it is rejected or published. After a rejection, the owner can correct and resubmit. Resources from a prior edition must be uploaded or attached under the new edition's draft. Cross-edition credit transfer is outside the approved policy. Existing ownership and credit remain tied to the original edition.

## Remaining gates

Phase 7E still owns inline learning budget consent, lesson-level completion/resume and the full purchase UX. Phase 7F still owns runnable sponsored checkout, separately scoped funding, exact per-account and global controls, cloud permits and settlement, actual market receipt history, liquidity and worker readiness. Phase 7G still owns legal/support disclosure, cross-browser and production acceptance. None of those phases is treated as complete by a synthetic ledger fixture or a successful course publication.

[Supabase production transition](PHASE7_PRODUCTION_TRANSITION.md) · [Railway founder runbook](PHASE7A_RAILWAY_REHEARSAL.md)

## Verified acceptance

- 59 automated tests, strict TypeScript, lint, formatting and the Next.js production build passed. The legacy disposable database suite passed concurrent purchase and idempotency checks, shared exposure, fee handling, settlement, entitlement and reporting checks.
- Disposable GoTrue verified immediate signup, sign-in, authenticated password change and fresh sign-in. Proposed migrations 016–018 passed on disposable PostgreSQL. The SQL fixture verified rejection and resubmission, stale and unauthorized approval denial, release immutability, course visibility, protected resources, owner-only retained access after delisting, suspension, and synthetic 12% commission attribution.
- The loopback Edge fixture passed the educator-to-public publication journey at 390px and 1440px. It used disposable GoTrue, PostgreSQL, PostgREST and real Supabase Storage. It verified immediate signup, educator onboarding, profile editing, structured text authoring, PNG cover and private text upload, submission, separate administrator preview and approval, live catalogue discovery, free lesson, and anonymous protected-download denial. Purchased ownership and earnings were exercised with synthetic SQL records.
- The initial browser attempt exposed a build-time Auth project mismatch. A read-only historical Auth lookup confirmed neither fixture identity existed. Runtime Auth and Storage now use the same runtime configuration, and the test checks the exact disposable URL and credential before submitting any signup. Public Auth and marketplace opt-ins remain off on both accepted projects.
- Proposed migration order is 202612120016, 202612120017, then 202612120018. No hosted migration, rehearsal deployment, funding, invoice or payment was performed.
