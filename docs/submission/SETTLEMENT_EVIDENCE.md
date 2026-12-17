# Settlement evidence

## Actual hosted Pudge Testnet

On December 16, 2026 the cloud coordinator funded one private Fiber v0.10.1 channel on CKB Pudge Testnet. Transaction `0x361d10f8530f1a13d2ce1a6eaa8ba89b2047831f256607968e6bf5fc19d8fe3a` committed in block **23,410,004**. It created a **300 CKB** funding output, funded by **200 CKB payer** and **100 CKB merchant** contributions. The total miner fee was **710 shannons**. Both nodes reported `ChannelReady` for the same funding outpoint with reciprocal **100/0 CKB spendable balances** and **zero pending TLCs** at acceptance. Gross channel capacity and spendable balances describe different measurements.

| Hosted QA run | Reference price | Principal / routing fee | Observed settlement time | Outcome |
| --- | ---: | ---: | ---: | --- |
| Checkpoint | $2 | 2,000,000 / 0 shannons | 9.137 s | One paid checkpoint unlocked |
| Learn-to-Own | $3 | 3,000,000 / 0 shannons | 11.687 s | Full access to the two-checkpoint course |

The [sanitized hosted evidence](HOSTED_PUDGE_EVIDENCE.json) contains receipt identifiers, expected and observed payment hashes, timestamps, one issuance permit and one send permit for each purchase, and retained ownership checks. Funding can be checked by transaction hash through the official public Pudge RPC using the read-only get_transaction method. [CKB network and Explorer references](https://docs.nervos.org/docs/getting-started/ckb-networks) Individual Fiber payments are off-chain, so their evidence comes from correlated payer, merchant and application observations. Observed application settlement times include application and worker overhead.

Together the hosted QA purchases produced **$5.00 reference credit**, **$0.00 remaining course price**, **0.10 CKB remaining sponsored allowance** and **zero reserved shannons**. Educator reporting attributed $5.00 gross, $0.60 illustrative commission and $4.40 illustrative educator net. The QA course is delisted from public discovery. Ownership and receipts remained available to the account that purchased them.

## Historical actual and simulated evidence

| Evidence | Scope |
| --- | --- |
| [Historical settlements JSON](HISTORICAL_FIBER_SETTLEMENTS.json) | Three separate real Pudge payments with local Fiber nodes. These cover checkpoint, Learn-to-Own, and direct full-course purchases and total 0.24 CKB. |
| [94-second demonstration](DEMO.md) | Earlier UI, isolated checkout fixtures, and a recorded historical local-node settlement. |
| [Disposable acceptance fixtures](TECHNICAL_NOTES.md#disposable-reproduction) | Simulated settlement and gateway doubles for repeatable tests without spending funds. |
| Hosted QA evidence above | Two cloud Fiber settlements. It includes a direct checkpoint purchase followed by a Learn-to-Own upgrade to full ownership. |

The reference dollar amounts are presentation prices. Sponsored Testnet activity does not establish commercial revenue or payouts.
