# Phase 7A and 7B implementation checkpoint

15 December 2026. Scope is local software, disposable tests and deployment preparation. The existing Netlify sites, Supabase projects and funded Fiber laboratories were outside the write scope.

| Requirement | Implementation and verification |
| --- | --- |
| 7A-01, 7A-02, 7A-03 | Pinned Fiber v0.10.1 image, separate Linux worker Dockerfile, npm lockfile and allowlisted Docker context. Both images built locally. |
| 7A-04, 7A-05, 7A-06 | Distinct bearer tokens and role allowlists for private HTTP RPC, validated Linux binding and read-only worker. Gateway tests and disposable pinned-image startup verified. Existing Docker-cli payment transport remains in place. |
| 7A-07, 7A-08, 7A-09, 7A-10, 7A-12 | Independent node and worker mounts, read-only identity/readiness checks, zero-channel requirement, bounded logging, graceful signal forwarding and storage thresholds. The unfunded fixture restarted a node and recreated the worker without losing its recovery-volume contents. Executable admission leases and uncertain live-payment recovery over the cloud transport remain open. |
| 7A-11 | Railway runbook with deployment variables, singleton setup, credit milestones, freeze sequence and funded recovery drill. Railway account state, metrics and deployment have not been verified. |
| 7B-01 through 7B-07 | Opt-in signup and email confirmation, password recovery, Supabase SSR sessions, verified learner profile trigger, authenticated owner-scoped educator provisioning, learner and educator navigation. Disposable GoTrue and Mailpit verified confirmation, token replay rejection, recovery and fresh login. Database tests verified profile isolation, safe grants, idempotency and no Pudge slot. |
| 7B-08 through 7B-10 | Duplicate signup and recovery action responses are generic. The app relies on Supabase rate limits at the Auth API, including for requests bypassing the app. Published provider limits and external Gmail delivery require the hosted identity acceptance gate. |

## Source and database

Railway files are under `infrastructure/railway`. The cloud rehearsal worker lives in `apps/worker/src/pudge-cloud.ts` and `pudge-rehearsal.ts`. Auth routes are under `apps/web/app/auth`, with capability onboarding in `apps/web/app/educator/onboarding`. `apps/web/lib/public-auth.ts` rejects both accepted Auth projects. The proposed `supabase/proposed/202612120016_public_identity.sql` adds the learner profile table, verified Auth trigger and educator provisioning RPC. It does not edit existing educator associations or grant program membership, admin or payment authority.

## Verification boundaries

- The local automated suite includes the original 52 tests and five new Phase 7 tests. Runtime fixture scripts are `tests/phase7-auth-containers.ps1` and `tests/phase7-fiber-containers.ps1`.
- A PostgreSQL-only fixture initially lacked the current GoTrue schema. Running the pinned disposable Auth service initialized the schema. The Phase 7B migration and privilege tests then passed. The local Auth fixture also returned HTTP 429 for a repeated recovery request. A Next.js production HTTP smoke passed for registration, protected onboarding and confirmation/recovery routes with the opt-in both enabled and disabled. Local Mailpit delivery is separate from external Gmail or founder browser acceptance.
- The pinned Fiber binary reported `v0.10.1 (d9b6bbd-dirty 2026-11-14)`, matching the upstream revision prefix. The digest was pinned and the local image was not used for any historical run. The marker describes the upstream release build. The first real observation probe also found that `list_channels` requires a positional parameter object in this release. The transport and allowlist were corrected and the local rehearsal passed.
- One local post-start resource sample measured 22.12 MiB payer, 20.36 MiB merchant and 48.06 MiB worker in Docker working-set readings at 0.05%, 0.05% and 0.30% CPU respectively. Working-set readings exclude part of the filesystem cache. The earlier disposable FNN cold boot peaked at 212 MiB cgroup memory. The worker sample reflects health polling only. Railway billing and durable growth over time remain unmeasured.

## Founder decisions and next work

Approve an unfunded Railway rehearsal after confirming Full/Limited status, remaining trial duration and credits, the exact deployment revision and a fresh unfunded identity bootstrap procedure. Keep the hard payment gate closed. Approve who can own and operate a separate Free Supabase acceptance project, because the two accepted projects occupy the normal Free allowance. Keep both accepted projects active. Prepare the dedicated Gmail mailbox and App Password; configure email only after the isolated project is approved. [Supabase billing and free-project allowance](https://supabase.com/docs/guides/platform/billing-on-supabase)

Next, run the approved cloud rehearsal and external-mail acceptance while preparing the immutable release and administrator review design for Phases 7C and 7D. The marketplace still requires educator course and resource authoring, review/publication and suspension tools, lesson-level completion, inline budget consent, and the separate sponsored Pudge program. Seek founder decisions for marketplace database placement, release/admin authority, payment funding and exposure ceilings, and any connected mutation protocol before implementation or activation that requires those decisions.

[Railway rehearsal runbook](PHASE7A_RAILWAY_REHEARSAL.md) · [Auth and SMTP runbook](PHASE7B_PUBLIC_AUTH.md)
