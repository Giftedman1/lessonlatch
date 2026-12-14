# Phase 6A.1 · Hackathon-aligned release preparation

14 December 2026 WAT. The source release preserves the accepted Phase 5H application. The hosting plan below requires founder approval. Local Fiber infrastructure remains private.

## Reviewed source release

The first local commit is on branch `codex/phase-6a1-release`. Use `git rev-parse HEAD` and `git ls-tree -r --name-only HEAD` for the authoritative commit and inventory. The commit ID and exact count are also recorded in the local release receipt after Git writes the commit.

The npm workspace includes `apps/web`, the separate `apps/worker`, and shared packages. The root npm lockfile is v3 and its workspace metadata matches the manifests. The accepted runtime is Node 22.23.3, npm 10.9.9 and Next.js 16.5.1. Lockfile SHA-256 is `65d1285f9d96356b04399e499ca981ce56c381e8e4ad2375db23a31cba9b2307`.

Review covered filename, staged bytes, credential patterns, comparison against local credential values without echoing them, and manual triage. The password-field hit is an HTML autocomplete string. Both synthetic XLSX resources contain no external relationships, embedded workbook connections or VBA projects. The final scan count and results are in the local release receipt. The commit retains application source, tests, migration SQL, course packages, approved app artwork and technical documentation. Review archives, screenshots, sensitive runtime state, environment values, design drafts and unfinished educational video remain local. Course package files are in the proposed **private** repo for authorized review. Do not grant repository access as a substitute for learner entitlement checks on the public website.

[Phase 5H baseline](PHASE5H_PLATFORM_ACCEPTANCE.md) · [Hosted preservation](evidence/phase6a1/preservation.json)

## Hosting eligibility and costs

- **Recommended** · Founder-owned GitHub organization repository, private `LessonLatch`, with named reviewers granted **Read** after approval. Connect only that repository to the selected Vercel team. A personal private repo's collaborator role includes write access. GitHub/Vercel ownership and commit-author linkage must be confirmed before the first push. [GitHub organization roles](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/repository-roles-for-an-organization) · [Vercel Git collaboration](https://vercel.com/docs/deployments/troubleshoot-project-collaboration)
- **Vercel** · Use Pro as the planning baseline for a team/org release. Published Pro pricing starts at US$20/month with US$20 usage credit. Confirm actual seats, taxes and usage terms at checkout. Hobby is US$0 for personal, non-commercial use only and has private Git ownership/collaboration constraints. Use Hobby only if the founder confirms eligibility and owner/authorship compatibility. Use Standard Protection with Vercel Authentication for generated deployment URLs and keep the canonical domain unassigned until sign-off. Protecting an already assigned production domain requires the All Deployments scope, available on Pro/Enterprise. Authenticated access is sufficient for release review. Pro password protection is an optional US$20/project/month add-on and is unnecessary here. Set usage alerts and explicitly decide whether automatic pausing is acceptable during judging. No paid selection was made. [Pricing](https://vercel.com/pricing) · [Hobby eligibility](https://vercel.com/docs/plans/hobby) · [Protection scopes](https://vercel.com/docs/deployment-protection) · [Password protection pricing](https://vercel.com/changelog/password-protection-now-costs-20-per-project-per-month-on-pro) · [Spend management](https://vercel.com/docs/spend-management)
- **Supabase** · Reuse lessonlatch-dev in Frankfurt without a migration. Free includes 500 MB database storage and 1 GB file storage. Inactive projects can pause after a week. Check usage and project health before and during judging. Add no new project or paid service under this approval. [Supabase pricing](https://supabase.com/pricing) · [Free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)

## Founder setup and protected release

1. Approve repository owner, review access, source commit, hosting plan and spend ceiling. Check the configured local Git author maps to an approved GitHub/Vercel identity. After authorization, create the empty private repo, push this commit to the agreed branch, and grant the Vercel GitHub App access to that repo only. Keep production domain auto-assignment off before attaching a production branch. Use an approved Vercel subdomain initially.
2. Import one Next.js project with root directory `apps/web`, **Include source files outside of the Root Directory in the Build Step** enabled, and Node **22.x**. Use the root workspace lock with install command `npm ci` and build command `npm run build` from `apps/web`; Next.js output is framework-managed. The equivalent local root command is `npm run build -w @lessonlatch/web`. Confirm the Vercel build log resolves the root lock, installs workspace links and uses Node >=22.23.3 on the 22.x line. Use Frankfurt compute if available on the approved target. No worker deployment. [Vercel monorepos](https://vercel.com/docs/monorepos/monorepo-faq) · [Node versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
3. Configure only Supabase URL, publishable key and the existing hosted course switch for the read-only deployment. Keep the local course switch off, Fiber seal unset, simulation off and both actual controls off. Omit the database URI and worker credentials from this release. The Next.js config traces from the monorepo root; the server-only course loader includes Churn v1.0.0, excludes Churn v1.0.1, and traces Fiber only with its approved seal. Serve protected assets through signed Storage URLs after entitlement checks. At Supabase Auth URL Configuration set Site URL to the approved canonical HTTPS origin when it is authorized, and allowlist the exact approved preview/redirect URLs only when required. The app uses password sign-in and an internal redirect, while registration email confirmation relies on Supabase settings. Validate this without changing existing historical accounts. [Supabase Auth redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
4. After deployment approval, create a protected preview first. Verify an anonymous browser cannot access its generated URL. Smoke-test discovery, preview, auth, protected content/receipt denial, hidden Fiber, closed checkout and public asset traces using the approved test identities. Verify directly that a proposed judge can access whatever authentication path is intended. Capture commit, deployment ID and preservation evidence. For the release candidate, stage a **Production** deployment with domain auto-assignment disabled and smoke-test that exact protected deployment using Production-scoped settings. An ordinary Preview promotion rebuilds against Production variables. Under separate promotion approval, assign the canonical domain to the verified staged Production artifact and recheck the public endpoints in a clean browser. [Vercel promotion procedure](https://vercel.com/docs/deployments/promoting-a-deployment)
5. **Rollback** · Retain the prior accepted Churn artifact ID and configuration. After a regression, close any exposed checkout and roll back the public domain to the known-good artifact. For the first release, with no prior hosted deployment, remove its public alias or protect it under the approved plan and return to the protected state. Recheck auth, course visibility and preservation. No schema or Storage rollback belongs to this Churn-only deployment. Fiber stays staged and follows a [separate activation runbook](FIBER_COORDINATED_ACTIVATION_RUNBOOK.md). [Vercel rollback](https://vercel.com/docs/deployments/promoting-a-deployment#instant-rollback)

### Environment variable inventory

Read-only web deploy

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
LESSONLATCH_HOSTED_COURSE_RELEASE
```

Existing optional web/worker and release controls

```text
LESSONLATCH_DATABASE_URL
LESSONLATCH_LOCAL_COURSE_RELEASE
LESSONLATCH_FIBER_RELEASE_SEAL
LESSONLATCH_SIMULATION_ENABLED
LESSONLATCH_WORKER_API_URL
LESSONLATCH_WORKER_ID
LESSONLATCH_WORKER_TOKEN
LESSONLATCH_WORKER_LOCAL_SIMULATION
LESSONLATCH_PUDGE_ADMISSION
LESSONLATCH_PUDGE_ADMISSION_GATE
LESSONLATCH_PUDGE_EXECUTE
LESSONLATCH_PUDGE_ROUTE
LESSONLATCH_PUDGE_WORKER_API_URL
LESSONLATCH_PUDGE_WORKER_ID
LESSONLATCH_PUDGE_WORKER_TOKEN
LESSONLATCH_INDEPENDENT_PUDGE_WORKER_TOKEN
```

## Judge testing feasibility

| Step | Initial hosted release | Existing isolated simulation path after separate approval |
| --- | --- | --- |
| Discovery and preview | Public catalogue and free Churn preview | Available |
| Spending authorization and checkpoint checkout | Closed. Use labelled evidence in the submission | Existing per-learner membership, explicit budget consent, fee-inclusive quote, separate confirmation and a fresh simulator heartbeat |
| Protected lessons and retained access | Demonstrated with archived evidence. Fresh public visitors have preview access only | Settlement creates entitlement, private resource access, receipt and replay after sign-in |
| Learn-to-Own and remaining price | Illustrate with the accepted quote and historical upgrade | Existing coverage and credit calculation after one checkpoint |
| Educator visibility | Publish a sanitized aggregate capture | Separate educator identity scoped to isolated fixture revenue |

Smallest path is the existing local disposable simulator and fixtures, with one named, owned account per authorized reviewer or guided screen share using existing functions. The connected simulator uses synthetic invoice state and an authenticated heartbeat, with no actual node route or wallet credentials. Keep its database, memberships, budgets and educator reporting separate from historical ledgers. Use synthetic test data, bounded consent, independent profiles and revocable credentials. Never share a reusable general account. Production purchase execution remains off. A hosted interactive sandbox cannot be assumed from the existing code: the application DB module pins the development project except for local loopback test mode, and simulation on that project adds real database rows to the historical simulated totals. A separate hosted sandbox would need separate approval and a reviewed configuration change. If a hosted simulator is later approved, use the scoped app role and verify TLS/transaction-mode pooling (port 6543) with an authorized connectivity smoke test. The driver currently submits unnamed parameterized statements. [Existing simulation setup](SUPABASE_DEV_SETUP.md) · [Supabase serverless pooling](https://supabase.com/docs/guides/database/connecting-to-postgres/serverless-drivers)

## Hackathon documentation and evidence

- Assemble a judge-facing README using this document and [the application contracts](API_CONTRACTS.md). Cover the problem and target learner, course discovery, checkpoint purchase and credit, application-to-worker-to-private-node architecture, and payment/entitlement safeguards. For reproducibility use the root npm lock, Node 22, `npm ci`, `npm run dev`, then read the documented Supabase and isolated fixture setup. Use the existing tests and offline course material for reproduction. Technical documentation describes a demo with public browsing and private payment evidence; distinguish actual Testnet, simulation and unfinished scope.
- [Phase 4 summary](PHASE4_PAYMENT_ACCEPTANCE_SUMMARY.md) and [payment JSON](PHASE4_PAYMENT_EVIDENCE.json) establish three private Pudge settlements: 0.03 CKB checkpoint, 0.09 CKB Learn-to-Own, and 0.12 CKB full course. Payer Success and merchant Paid matched each write-ahead hash. Receipts and protected access persisted; free replay produced no additional charge. Duplicate prevention and cross-program caps have disposable regression evidence. The original uncertain attempt remains reserved, with read-only reconciliation and no replacement send. Recorded fees and timings describe those three observations.
- Use the original 94-second product MP4, separately retained, plus its [transcript](evidence/phase5h/PRODUCT_DEMO_TRANSCRIPT.md) and [checksum](evidence/phase5h/product-demo.json). Its sequence uses fixture checkout views and a historical settlement result. It does not show a continuous single-identity journey through consent, purchase, opening a protected lesson, and retained access. Pair it with the [historical browser walkthrough](evidence/phase4f/browser-verification.md) and existing sanitized stills in the acceptance archive. Treat organizer acceptance of this combination, or a later separately authorized continuous capture, as an open submission item.
- Provide the canonical public URL, separate product MP4, named private-source invitations and short instructions for the exact available judge mode. The roadmap should prioritize hosted auth/access validation, isolated onboarding and reconciliation operations, plus separate Fiber course activation. Wallet scale-out, security hardening and commercial payments remain future work. Educational videos remain deferred.

## Preservation and release gates

Read-only hosted comparison matched Phase 5H. Eight receipts, 15 entitlements, 27,001,000 shannons occupied and the original 3,001,000-shannon reservation are intact. Both Pudge programs are disarmed and local admission is closed. Customer Churn v1.0.0 remains the only active release, Churn v1.0.1 stays unpublished, and staged Fiber inventory matched all 27 recorded objects by key, size and MIME. This pass did not download object bodies or modify hosted state. [Preservation evidence](evidence/phase6a1/preservation.json)

Stop at approval of repo ownership, hosting eligibility and cost, source identity and protected deployment. Public promotion still requires host/device/accessibility sign-off. Reviewer provisioning, paid resources, new video and Fiber activation require separate decisions. No push, deployment, purchase or remote resource creation is part of this phase.

