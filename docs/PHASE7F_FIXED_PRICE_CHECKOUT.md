# LessonLatch fixed-price payment model

The product offers checkpoint purchases with retained access, Learn-to-Own upgrades that credit eligible prior purchases, and full-course purchases. Learning time does not affect pricing. Pay-per-minute learning is out of scope. Reference prices are illustrative. Eligible purchases can use sponsored Fiber Testnet CKB.

## Purchase experience

Select a checkpoint, upgrade, or full course. Review the course price, eligible credit, remaining price, included checkpoints, Testnet amount and maximum fee. Confirm that specific purchase. Processing and under-review states retain their existing recovery behavior. Access unlocks after verified settlement. Existing ownership survives replay, fresh sign-in and delisting under existing publication rules.

## Internal controls and dependencies

- The former marketplace RPC required manual budget consent and bound each quote to its timestamp. Migration `202612120025` replaces those two marketplace RPC bodies while preserving their signatures. Quote review creates no allowance, purchase, hold or payment permit. The authenticated manual budget mutation grant is revoked. The matching HTTP endpoint closes.
- Confirmation continues to use the verified user, an owned quote, current coverage and pricing, immutable price pins, the explicit confirmation flag and idempotency key. Under the existing locks it checks current sponsorship, liquidity, fee and both global limits. A first eligible purchase initializes a 15,000,000-shannon internal allowance capped by the existing program maximum. Existing limits are honored and never increased. The stored timestamp on a newly initialized allowance marks ledger creation. Consent is the existing per-purchase confirmation, never a reusable authorization. The reservation still covers the principal plus the maximum routing fee.
- Worker leasing, issuance and send permits, invoice identity, payer and merchant reconciliation, receipts, entitlements, and educator attribution use their existing paths. Historical and simulator database functions retain their prior behavior. The legacy quote column is retained. Existing pending confirmations can be reconciled using their original idempotency keys. Old unconfirmed quotes require a fresh review. A learner pinned to a retired price version fails closed until the price-version policy is resolved separately.

## Protected cutover and rollback

Keep both payment switches off during review and paired deployment. Before any hosted change, take the existing encrypted preservation checkpoint and record the migration checksum. Verify only the marketplace authorization contract changes and all financial fingerprint checks pass. Deploy the separately approved exact build while owner-only protection and stopped automatic builds remain in effect. Verify direct manual-budget rejection and anonymous or cross-account denial. Keep the worker disarmed throughout protected non-spending smoke tests. A rollback first stops new confirmations and leaves read-only reconciliation available. Restore the verified application deployment. If a database reversal is separately approved, restore prior RPC bodies and grants with a forward migration after reconciling every post-cutover hold. Never remove the ledger rows or overwrite historical evidence.

## Founder checklist

- Educator and administrator use their existing QA identities on the protected site. Test profile, draft and upload, moderation, preview, and ownership-based denials on desktop and mobile. Verify a learner cannot access administrative controls or private unowned downloads.
- Learner signs in using a clean session and reviews a checkpoint, full course, and eligible upgrade. Verify no budget input or separate consent step, the Testnet sponsorship disclosure, maximum fee and specific purchase confirmation. Verify that a quote opens and closes without creating a reservation. Verify expiry and review of fresh prices.
- After funding and separate acceptance approvals, confirm one exact checkout. Verify payer Success and merchant Paid for the same hash, a single durable receipt, entitlements, retained protected access, fee reconciliation, isolation from another learner, fresh sign-in persistence and accurate educator earnings. Separately authorize any Learn-to-Own upgrade. An ambiguous purchase remains under review without a duplicate charge.
- Follow the protected Gmail pilot separately. Verify learner and educator onboarding, email confirmation and password recovery before seeking any public registration or visibility change. The existing CurrentUser DPAPI vault procedure is documented in the local founder handover.
