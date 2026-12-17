# Technical notes for reviewers

The [project README](../../README.md#technical-architecture) contains the system and payment diagrams. This page describes the hosted design and how to reproduce the core behaviors without production access.

## Payment and authorization

- A quote pins the course price version and uncovered checkpoints. Confirmation uses a separate request with idempotency. The database verifies eligibility and checks the principal plus the maximum fee before reserving against the learner allowance and the shared cap.
- The outbound worker leases jobs. It records the expected payment hash before invoice creation and consumes fenced one-time permits for issuance and sending. Private gateways bind operations to the reviewed channel and invoice parameters. Wallet material remains within each node boundary.
- Merchant `Paid` evidence for the expected payment hash gates fulfillment. Matching payer `Success` provides fee evidence for reconciliation. Ambiguous outcomes are checked against the existing hash. The application does not automatically repeat an uncertain payment.
- A learner can read only their receipts and resources permitted by the published preview or their entitlements. Published paid assets use entitlement and Storage policy checks. Sign-in and a subsequent delisting do not revoke settled entitlements. Server-side role checks protect educator and administrator workflows.
- The live programme has no scheduled close. Worker freshness, channel liquidity, scoped credentials, eligibility, rate limits, the administrator stop control, and funding limits may make checkout unavailable. Existing ownership remains readable.

## Disposable reproduction

Use a fresh clone, Node.js **22.23.3**, npm **10.9.9**, and the root lockfile. `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` exercise the source without a production account. `npm run dev` starts the loopback UI, normally on port 3000. With no Supabase variables set, use the public local shell for layout inspection.

[The web environment example](../../apps/web/.env.example) lists `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. To connect a disposable project, keep local settings in the ignored `apps/web/.env.local`. Marketplace Auth also requires matching `LESSONLATCH_PUBLIC_AUTH_PROJECT`, `LESSONLATCH_PUBLIC_AUTH=1`, and `LESSONLATCH_MARKETPLACE=1`, with the corresponding disposable schema. The browser fixture below sets up that schema and uses local Auth, so manual hosted provisioning is unnecessary. Leave production, email delivery and payment execution settings off. See [the environment gates](../../apps/web/lib/public-auth.ts) and [browser fixture source](../../tests/phase7-market-browser.mjs).

From the root on **Windows with Docker Desktop running**, ensure ports **54321** and **33923** are free. The browser fixture uses Microsoft Edge by default. Set `LESSONLATCH_BROWSER_EXE` to the path of a Chromium executable to use a different installation, or `LESSONLATCH_DOCKER_EXE` if `docker.exe` is unavailable on PATH.

```powershell
docker pull public.ecr.aws/supabase/postgres:17.11.0.011
docker pull public.ecr.aws/supabase/gotrue:v2.197.0
docker pull public.ecr.aws/supabase/storage-api:v1.88.0
docker pull public.ecr.aws/supabase/postgrest:v16.5
docker pull public.ecr.aws/supabase/mailpit:v1.31.3

npm run build
node tests/phase7-market-browser.mjs
powershell.exe -NoProfile -File tests/phase7-auth-containers.ps1 -Immediate -PublicMarketplace
```

The runner starts its own app and containers and tears them down. Run the fixtures sequentially. The browser test verifies educator onboarding and authoring, moderation, price quotes, ownership, and resource authorization. The Auth and database suite verifies account and marketplace policy, including fee-inclusive caps and concurrent reservation behavior. Fixture accounts, simulated payments, and worker gateway doubles use disposable state. These commands do not reproduce the hosted funding transaction.

## Safe review

Use the [settlement evidence](SETTLEMENT_EVIDENCE.md) for payment verification and the [public guide](PUBLIC_TESTING_GUIDE.md) for the read-only or optional Testnet walkthrough. No production environment files, privileged Storage keys, service logins, private RPC addresses or operator material are needed.
