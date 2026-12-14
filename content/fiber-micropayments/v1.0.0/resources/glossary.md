# CKB and Fiber glossary

| Term | Meaning in this course |
| --- | --- |
| CKB, cell, shannon | Layer 1 chain, the chain's unit of state, and the smallest native CKB denomination. 100,000,000 shannons is 1 CKB. |
| Outpoint | A transaction hash plus output index identifying a previous output. Check the chain commitment of the funding transaction separately from invoice status. |
| Pudge / Fibt | Pudge is CKB Testnet. Fibt is the v0.10.1 RPC currency label used for the native Testnet invoices taught here. The production decision must also bind network and asset. |
| Wallet balance | On-chain native funds available to the wallet under its locks and spending rules. It is distinct from usable balance along a Fiber route. |
| Channel / liquidity | A funding-backed link between peers with balances distributed across sides; available sending balance depends on its direction, pending transfers and protocol rules. |
| TLC | A time-locked conditional transfer on Fiber. Pending TLCs can affect what is available before results are final. |
| Invoice / payment hash / preimage | A payment request, a condition identifier and the secret value matching that condition. Keep the encoded invoice private and never publish a preimage. |
| Routing fee or cap | Fee ultimately reported by the payer and maximum a single quote is allowed to use. Neither is a Layer 1 funding fee. |
| Receipt / entitlement | An accounting record and an account-scoped grant consulted for content access. Owning an access grant grants no copyright. |
| Idempotency | Repeating an approved request for the same account and scope returns the original result. Conflicting reuse must fail. |
| Reconciliation | A read-only check of authoritative observations followed by controlled local updates. Missing and unknown observations are different. |

[CKB cell reference](https://docs.nervos.org/docs/tech-explanation/cell) · [How Fiber works](https://www.fiber.world/docs/how-it-works).
