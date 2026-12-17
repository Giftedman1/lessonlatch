# LessonLatch

**Unlock knowledge. Pay as you progress.**

[Live marketplace](https://lessonlatch.netlify.app) · [Judge walkthrough](#judge-walkthrough) · [94-second demo MP4](docs/submission/LessonLatch-Hackathon-Product-Demo.mp4) · [Settlement evidence](docs/submission/SETTLEMENT_EVIDENCE.md)

LessonLatch is a course marketplace for portfolio-focused learners and independent educators. Buying a whole course upfront can be a poor fit when a learner needs one practical milestone or wants to assess the material first. LessonLatch offers a free preview, a purchase for the checkpoint the learner needs, and a path to full ownership that credits eligible purchases against the remaining course price.

The hosted MVP uses actual **CKB Pudge Testnet** payments over Fiber. An eligible learner can complete a sponsored purchase inside the app without a wallet, faucet claim or real-money deposit.

## Product workflows

| Role | What works in the hosted MVP |
| --- | --- |
| Learner | Browse courses and free previews. Register and land in My learning. Review a fixed-price quote, confirm separately, and open the purchased lessons and resources after verified settlement. Receipts and access persist across sessions. |
| Educator | Register, save a public profile, and open the educator dashboard. Draft courses with a free preview and paid checkpoints, upload supported resources, and submit for moderation. Review attributed Testnet sales and illustrative earnings. |
| Administrator | Use a provisioned administrator account to review submissions, publish or delist courses, and manage payment controls. Workspace access is checked on the server. |

**Checkpoint purchase** grants ownership of the selected checkpoint. **Learn-to-Own** applies eligible prior ownership on the same published course price version to a quote for the outstanding checkpoints. **Full-course purchase** grants all paid checkpoints in one transaction. Learning progress is tracked independently from paid access.

## Current production screenshots

[Homepage at 1440 × 960](docs/submission/screenshots/home-desktop.png) · [Catalogue at 1440 × 960](docs/submission/screenshots/catalogue-desktop.png) · [Fiber course at 390 × 844](docs/submission/screenshots/fiber-course-mobile.png)

![Signed-out LessonLatch course catalogue with the Customer Churn and Fiber courses](docs/submission/screenshots/catalogue-desktop.png)

Captured from signed-out production pages on the December 17 release. The screenshots contain public course material.

## Technical architecture

```mermaid
flowchart LR
  U["Learner · Educator · Administrator"] --> W["Next.js marketplace on Netlify"]
  W --> A["Supabase Auth"]
  W --> D[("Postgres · quotes, orders, permits, entitlements")]
  W --> S["Supabase Storage · policy-gated resources"]
  R["Railway payment worker"] -->|"Outbound HTTPS jobs"| W
  R -->|"Private gateway"| P["Fiber payer · resident wallet"]
  R -->|"Private gateway"| M["Fiber merchant · resident wallet"]
  P <-->|"Private payment channel"| M
  P --> C["CKB Pudge"]
  M --> C
```

```mermaid
sequenceDiagram
  actor Learner
  participant App as Marketplace
  participant DB as Postgres
  participant Worker as Payment worker
  participant Merchant as Fiber merchant
  participant Payer as Fiber payer
  Learner->>App: Review quote and confirm
  App->>DB: Validate price, eligibility and caps, then reserve principal and fee
  Worker->>DB: Lease job, persist expected invoice hash and obtain issuance permit
  Worker->>Merchant: Issue invoice for the bound hash via private gateway
  Worker->>DB: Bind invoice and obtain one-time send permit
  Worker->>Payer: Send bounded payment via private gateway
  Worker->>Merchant: Read invoice state and verify Paid evidence
  Worker->>Payer: Read matching Success and actual routing fee
  Worker->>DB: Record matching evidence
  DB-->>App: Verified settlement grants entitlement and receipt
  App-->>Learner: Unlock covered lessons and show receipt
```

The worker reaches the database through the jobs API in the hosted release. Merchant payment evidence is required for fulfillment. Payer evidence establishes the outcome and actual fee for reconciliation. Both are bound to the expected hash. See the [design and security notes](docs/submission/TECHNICAL_NOTES.md).

## Verified hosted Fiber evidence

A private **300 CKB gross-capacity** channel was funded on Pudge, with 200 CKB from the payer and 100 CKB from the merchant. The funding transaction committed in block **23,410,004** for a **710-shannon miner fee**. Both nodes reported `ChannelReady` and zero pending TLCs at funding acceptance. Initial spendable balances were 100 CKB on the payer and 0 CKB on the merchant.

Funding transaction hash `0x361d10f8530f1a13d2ce1a6eaa8ba89b2047831f256607968e6bf5fc19d8fe3a`.

| Hosted QA purchase | Principal | Routing fee | Expected and observed Fiber payment hash |
| --- | ---: | ---: | --- |
| $2 reference checkpoint | 2,000,000 shannons | 0 | `0xd411d160d7fbb08295281cf1978f8bd852de5013715af52f331c796636d08da4` |
| $3 reference Learn-to-Own upgrade | 3,000,000 shannons | 0 | `0x21f78242937920543ed87b5a888319e19adfef1e1d14b73ce268f04a1cecff9c` |

Both hosted QA purchases recorded payer `Success` and merchant `Paid` for the same persisted hash. Together they granted full ownership of the two-checkpoint QA course and $5 reference credit. Access and receipts survived fresh sign-in and delisting. The [evidence index](docs/submission/SETTLEMENT_EVIDENCE.md) separates these cloud settlements from earlier real local-node settlements and isolated simulations. The 94-second video is the earlier walkthrough and contains labelled fixture screens.

## Payment and access safeguards

- The database validates the versioned quote and applies per-learner, shared-cap and rate checks before an atomic reservation. The existing idempotency binding returns the original purchase for a repeated confirmation, and one-time issuance and send permits fence delivery and retries.
- The worker persists expected invoice identity before issuance. A private gateway checks the permitted operation and amount and fee bounds. Uncertain outcomes are reconciled against the same hash. Access is granted only with verified merchant settlement.
- Scoped application and service permissions, private storage policies and per-account receipt checks protect paid materials and records. Resident wallet keys stay with their respective Fiber services.
- Sponsored checkout has no scheduled end. The limits are **0.15 CKB per eligible learner across courses**, **10 CKB shared**, and **1,000 shannons maximum fee reserve per purchase**. Allowances and the shared budget do not automatically replenish. Checkout depends on worker readiness, channel liquidity, valid scoped service credentials and administrator controls.

## Stack and repository

Next.js 16.5.1, React 19 and TypeScript power the web app. Supabase supplies Auth, Postgres and Storage. Netlify runs the web release through OpenNext. Railway runs the outbound worker and separate Fiber v0.10.1 nodes.

| Path | Purpose |
| --- | --- |
| [apps/web](apps/web) · [apps/worker](apps/worker) | Marketplace and settlement worker |
| [packages](packages) | Domain, database, Fiber and validation libraries |
| [supabase](supabase) | Database migrations and scoped authorization |
| [content](content) | Versioned course packages |
| [infrastructure](infrastructure) | Netlify packaging guard and Fiber service definitions |
| [tests](tests) · [docs/submission](docs/submission) | Reproduction fixtures and judge evidence |

## Local reproduction

From a checkout of this private repository, use **Node.js 22.23.3** and **npm 10.9.9**, as declared in [package.json](package.json).

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) for the local UI. Without environment settings, use it for browsing and layout inspection. For an independently reproducible account and marketplace walkthrough, use the [disposable database and browser fixtures](docs/submission/TECHNICAL_NOTES.md#disposable-reproduction). They create their own Auth, database and Storage state. No production credentials, funded wallet or provider account is needed for those fixtures.

## Judge walkthrough

1. Open [Customer Churn Analysis](https://lessonlatch.netlify.app/courses/customer-churn-analysis) or the [Fiber course](https://lessonlatch.netlify.app/courses/fiber-micropayments) and try its free preview.
2. [Register as a learner](https://lessonlatch.netlify.app/register). Review a checkpoint or full-course quote. Confirm only if you want to use the sponsored Testnet allowance. After a settlement, open the lesson and receipt from [My learning](https://lessonlatch.netlify.app/account), then sign out and back in to confirm retained access.
3. In another signed-out browser profile, [register as an educator](https://lessonlatch.netlify.app/register?as=educator), save the profile and explore My courses and Sales and earnings. Use content you have permission to distribute.
4. If checkout is paused, continue with the [public testing guide](docs/submission/PUBLIC_TESTING_GUIDE.md), [demo video and transcript](docs/submission/DEMO.md), and [hosted payment evidence](docs/submission/SETTLEMENT_EVIDENCE.md). Administrator verification uses the acceptance evidence or the disposable fixture.

## Limitations and roadmap

Email and password registration is open without email verification. Email-based recovery is deferred. The MVP uses sponsored Testnet credit, illustrative prices and earnings, a bounded budget and one private funded route. Mainnet payments, deposits, withdrawals, educator payouts and educational video delivery are deferred. Course submission and publication remain distinct moderation steps.

The next product validation step is a portfolio-course pilot and an educator workshop. Measure free-preview conversion, checkpoint-to-upgrade conversion, course authoring effort and support needs. Add verified recovery and validate demand and unit economics before considering a commercial launch. These are proposed validation steps.

See the [submission index](docs/submission/README.md) for founder handover and private judge access.
