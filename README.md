# LessonLatch

LessonLatch is a course marketplace for learners who want a useful piece of a course before buying the entire course. Learners can try a free preview, buy individual checkpoints and apply eligible purchases toward full ownership. Educators prepare courses, submit them for moderation and see attributed earnings after settlement.

[Live marketplace](https://lessonlatch.netlify.app) · [Catalogue](https://lessonlatch.netlify.app/catalogue)

## How Fiber is used

LessonLatch uses a private Fiber v0.10.1 channel on CKB Pudge Testnet. Railway hosts independent payer and merchant nodes and the payment worker. Next.js runs on Netlify. Supabase provides Auth, Postgres and private course resources.

1. Checkout uses the immutable published price version. Postgres checks the learner’s allowance and atomically reserves principal and the bounded fee against the shared ledger.
2. The worker persists the expected invoice identity before requesting one-time issuance and send permits. The gateways are private and use separate machine database roles. Encrypted wallet files stay inside their node services.
3. Merchant `Paid` evidence is required to grant ownership and produce a receipt. Matching payer `Success` is used for fee reconciliation. Uncertain outcomes use same-hash reconciliation without automatically creating a replacement payment.
4. Ownership is enforced on the server and by Storage policies. Signing in again or delisting a course does not remove purchased access.

## Verified demonstration

The private Railway channel has 300 CKB gross capacity. Funding transaction `0x361d10f8530f1a13d2ce1a6eaa8ba89b2047831f256607968e6bf5fc19d8fe3a` committed on Pudge with a 710-shannon miner fee.

| Hosted purchase                            |  Testnet principal | Routing fee | Fiber payment hash                                                   |
| ------------------------------------------ | -----------------: | ----------: | -------------------------------------------------------------------- |
| QA checkpoint at $2.00 reference           | 2,000,000 shannons |           0 | `0xd411d160d7fbb08295281cf1978f8bd852de5013715af52f331c796636d08da4` |
| QA Learn-to-Own upgrade at $3.00 reference | 3,000,000 shannons |           0 | `0x21f78242937920543ed87b5a888319e19adfef1e1d14b73ce268f04a1cecff9c` |

Both settled with matching merchant and payer evidence. The upgrade completed $5 of ownership and left the QA learner 0.10 CKB from the initial 0.15 CKB sponsored allowance. The QA course is delisted. Its settled ownership and receipts remain valid. The founder’s submission bundle includes sanitized evidence and the original 94-second walkthrough, which shows earlier UI and historical local-node settlements.

## Judge walkthrough

1. Open [Customer Churn Analysis](https://lessonlatch.netlify.app/courses/customer-churn-analysis) or [Fiber Payment Channels](https://lessonlatch.netlify.app/courses/fiber-micropayments), then open the free preview.
2. [Register](https://lessonlatch.netlify.app/register) and sign in. When sponsored Testnet checkout is open, review a checkpoint price and maximum fee before deciding whether to confirm. After owning a checkpoint, review the remaining Learn-to-Own price.
3. Open the receipt and purchased course in [My learning](https://lessonlatch.netlify.app/account). Sign back in to verify ownership persists.
4. Use [educator registration](https://lessonlatch.netlify.app/register?as=educator) to try the other side of the marketplace. Registration signs you in automatically. Create an educator profile, then draft a preview and checkpoints. Publication requires administrator moderation.

Dollar amounts are reference prices. Eligible purchases use platform-sponsored Pudge CKB within 0.15 CKB per learner across courses and 10 CKB total, with a 1,000-shannon maximum fee reserve per purchase. Checkout can close when the funded route, worker or allowance is unavailable, or an administrator pauses payments. Sponsored checkout has no scheduled end, and the allowance and shared budget do not automatically replenish. Browsing and previously purchased lessons remain available.

The release defers email verification, SMTP, email-based recovery, mainnet, real-money deposits and withdrawals, educator payouts, and educational video delivery. Email serves as an account identifier and mailbox ownership is unverified.

## Local reproduction

Use Node.js 22 and npm. Install from the lockfile and run verification at the repository root.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

Use the environment example in `apps/web/.env.example` and a disposable Supabase project for account workflows. Use the existing Phase 7 fixtures to exercise the marketplace without hosted wallet state or hosted funds. On Windows with Docker Desktop and the fixture images already available, run `tests/phase7-auth-containers.ps1 -Immediate -PublicMarketplace` from the root to exercise the single-use checkpoint, upgrade and public checkout database policies. Start the web workspace with `npm --workspace @lessonlatch/web run dev`. See the [Phase 7F connected release](docs/PHASE7F_CONNECTED_RELEASE.md) for the Auth and private gateway architecture. Netlify packaging uses the Next.js Runtime with a static publish guard.

## Credits

LessonLatch’s founder led product scope and acceptance. The course materials include their own source attribution. Team members and individual contributions belong in the founder-reviewed submission.
