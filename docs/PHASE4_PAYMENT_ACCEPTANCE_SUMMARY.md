# Phase 4 payment acceptance summary

Phase 4 payment engineering acceptance is complete. Three founder-confirmed off-chain payments settled on one private CKB Pudge Testnet Fiber v0.10.1 channel. The payer reported **Success** and the merchant independently reported **Paid** for each payment hash. Each settlement recorded one receipt and granted exactly its intended checkpoint coverage.

| Phase and model | Reference price | Principal | Routing fee | New entitlements | Purchase and receipt ID |
| --- | ---: | ---: | ---: | ---: | --- |
| [4D · Data preparation checkpoint](PHASE4D_ACTUAL_ACCEPTANCE.md) | $3.00 | 0.03 CKB | 0 | 1 | `c327765b-7f38-4c63-b0a5-e8598af9def8` |
| [4E · Learn-to-Own upgrade](PHASE4E_LEARN_TO_OWN_ACCEPTANCE.md) | $9.00 | 0.09 CKB | 0 | 2 | `1b0f9b98-857e-4ba1-a167-f5866178e0ce` |
| [4F · Direct full course](PHASE4F_FULL_COURSE_ACCEPTANCE.md) | $12.00 | 0.12 CKB | 0 | 3 | `26b88811-9a42-435c-80be-09f6e1428aef` |

Each payment used one issuance and one send permit, matched its durable write-ahead SHA-256 identity and released an unused 1,000-shannon fee hold. The checkpoint and upgrade together gave the first learner full course ownership. The direct purchase gave the second learner all three paid checkpoints in one transaction. Both learners' ownership persisted after sign-in. The full-course tests verified all nine protected lessons, 22 release-matched downloads, free replay and learning completion independent of ownership.

| Phase | Fiber payer session | Application confirmation to merchant verification | Application confirmation to final payer observation |
| --- | ---: | ---: | ---: |
| 4D | 276 ms | 16.404 s | 17.729 s |
| 4E | 215 ms | 15.346 s | 17.042 s |
| 4F | 161 ms | 16.824 s | 17.821 s |

Fiber payer duration comes from the node's payment session timestamps. Application measurements use persisted confirmation and settlement observations. They exclude human quote review and browser display latency.

## Aggregate accounting and exit state

- Three actual receipts total **24,000,000 shannons (0.24 CKB)**. One learner bought a checkpoint and an upgrade. The second made one direct full-course purchase. Each retains **3,000,000 shannons** available on its own budget with zero reserved funds.
- Actual educator reporting shows **2 unique learners**, **3 purchases**, one of each model, **$24.00 / 0.24 CKB gross**, **$2.88 / 0.0288 CKB illustrative commission**, and **$21.12 / 0.2112 CKB illustrative net**. No payout or commission transferred. Five historical simulated purchases, five receipts and nine entitlements remain separate.
- Independent payer liquidity ended at **99.76 CKB**, merchant at **0.24 CKB**, both nodes **ChannelReady**, with **zero pending TLCs**. Shared spending exposure is **27,001,000 shannons** against the **1,000,000,000-shannon** cap, with **972,999,000 remaining**. The legacy unresolved **3,001,000-shannon** reservation stays included with one issuance permit, zero send permits and no settlement.
- Both programs are disarmed. Local admission is closed and the independent execution worker has stopped. Read-only node and ledger reconciliation remains available.

## Limits and safeguards

- Acceptance covers one pinned private Pudge Testnet route, bounded spend and serialized execution. Mainnet, production operation, multi-route reliability and payout execution were outside this acceptance. Concurrent confirmation and duplicate fencing were exercised in disposable fixtures.
- The legacy attempt retains its original liability while its issuance state is unresolved. The system does not replace an uncertain invoice or repeat a send. Host connection loss revokes local admission, and the five-second lease is capped by the original deadline. Reconciliation uses the durable payment hash.
- Local browser sessions share authentication cookies across ports on the same hostname. A separate private browser profile was required for the final learner. Learner and educator reads and protected downloads remain subject to per-account authorization and private Storage. Participant-facing checkout and budget consent remain separate.

[Machine-readable payment evidence](PHASE4_PAYMENT_EVIDENCE.json) · [Phase 4F browser evidence](evidence/phase4f/browser-verification.md)
