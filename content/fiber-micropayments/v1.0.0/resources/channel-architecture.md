# Payment channel architecture

```mermaid
flowchart TD
    K[CKB Pudge chain] -->|confirmed funding output| C[Ready private channel]
    W1[Payer wallet] -->|reviewed on-chain inputs| K
    W2[Merchant wallet if contributing] --> K
    P[Payer Fiber node] <-->|conditional channel updates| C
    C <-->|conditional channel updates| M[Merchant Fiber node]
    M -->|independent invoice lookup| V[Merchant-side verifier]
    V -->|matched Paid evidence| E[Application ledger and entitlement]
```

**Text alternative.** Wallets can contribute to on-chain funding. The peers then update their allocations inside a ready channel. The merchant's verifier observes the invoice separately and the application decides whether to unlock the resource.

| Step | Payer local / remote | Merchant local / remote |
| --- | --- | --- |
| Example start | 80 / 20 | 20 / 80 |
| After a fee-free payment of 5 | 75 / 25 | 25 / 75 |

These are teaching units. The sample ignores fees, already pending transfers and reserved capacity. On a multi-hop route inspect the relevant outgoing side on each hop. An on-chain wallet balance does not fill an existing route automatically.
