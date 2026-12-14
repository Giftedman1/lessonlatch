# Phase 4 verification · 2026-12-12

**Status: incomplete.** LessonLatch accepted the first authorized browser confirmation and reserved the correct principal and maximum fee. The worker received one invoice issuance permit and recorded an ambiguous issuance result. It did not bind a payment hash. The ledger has no send permit, receipt, confirmed debit, credit or entitlement for this attempt. The browser sequence stopped, and the database window was disarmed.

## Acceptance outcomes

| Slot | Authorization | Actual observation |
| --- | --- | --- |
| A, Data preparation | 3,000,000 shannons principal plus at most 1,000 shannons fee | Browser consent and quote verified. Purchase `b8b422d6-912f-4b1b-9289-74a17495079f` in issuance review. Principal held 3,000,000. Fee held 1,000. One issue permit, zero send permits. |
| A, upgrade | 9,000,000 shannons principal plus at most 1,000 shannons fee | Stopped before submission. |
| B, full course | 12,000,000 shannons principal plus at most 1,000 shannons fee | Stopped before submission. |

Application settlements for Phase 4 are zero. There is no established routing fee for the held attempt. Actual Fiber Testnet educator settlements, principal, commission and net are zero. The preceding simulator receipts remain separate.

## Independent read-only evidence

Both nodes report Fiber 0.10.1 and the same Pudge genesis and enabled private native CKB channel. Immediately before arming, directional balances were 9,999,000,000 shannons on the payer and 1,000,000 shannons on the merchant. After shutdown, both balances matched that baseline and both sides were drained. Before arming I independently reread the historical 1,000,000-shannon lab payment, with payer `Success`, merchant `Paid` and a zero fee. It predates this attempt and does not count toward the acceptance criteria.

The installed v0.10.1 CLI can read an invoice by its hash. Its invoice command group has no listing or search command. The used attempt has no validated hash. Bounded inspection of merchant logs supplied no invoice creation marker to bind to this purchase. That absence cannot establish whether the merchant created an unexposed invoice. No receipt, replay entitlement, fee, or performance number was inferred. No second issue or send permit was granted.

## Verified controls

- Before the run, all three slots were untouched and Testnet was disabled. After the attempt, the run was disarmed and 3,001,000 shannons remained reserved, with zero shannons settled.
- Disposable PostgreSQL covered the run's ordered cohort, exact prices, expiry and stale pricing, duplicate and distinct concurrent confirmations, global and individual spending limits, liquidity and fee checks, lost issuance and send reporting, merchant Received, verified merchant Paid, separate fee finalization, fee-overrun shutdown, operator authorization, and evidence recording. Simulated observations cannot settle an attempt on the Pudge program.
- The TypeScript worker suite uses controlled fixtures for restart and duplicate-send protection. The CLI allowlist rejects unknown operations, wrong node and network, and insufficient liquidity. The hosted rollback-only regression covers access isolation, Storage, and the existing simulator.
- Operator actions check role, generation, and evidence ownership. Pudge closure is available for a quiescent reservation with no permit. This attempt has an issuance permit and is outside that closure rule. The worker retains the hold and cannot retry issuance. Read-only status remains available.
- No mainnet activity, extra Testnet purchase, lab reconfiguration or storage reset, deployment or Git push occurred.

## Blocker and recovery boundary

The invoice issuance response could not be validated and bound. The stored observation identifies the issuance stage as ambiguous and does not identify its exact cause. Recovery requires authoritative identification of the original merchant invoice, or an approved unpaid-closure procedure that establishes quiescence despite an unknown issuance result. Keep the original reservation and never reuse this slot as a new order. Any fresh actual run requires separate approval once the original attempt is resolved.

Screenshots and matching machine-readable evidence cover the real checkout and the blocked state. There is no successful Phase 4 receipt, unlock or educator sales screenshot.

- [Machine-readable evidence](PHASE4_PAYMENT_EVIDENCE.json)
- [Integration and recovery runbook](PHASE4_PUDGE_RUNBOOK.md)

## Final regression and browser evidence

The final production build passed formatting, lint, strict type checking and compilation. All 13 unit and worker tests passed. The disposable database suite passed with the audited operator hold and resume, and the hosted rollback suite verified nine migration checksums. The original simulator accounts retained their receipts and protected replay behavior. All five simulated receipts reconciled to the separate educator report.

Fresh authenticated browser sessions after shutdown displayed “Under review. Do not pay again.” for the original Testnet order and zero Testnet educator settlements. Captured and inspected the checkout, under-review and zero-settlement views. The local observer and app were restarted without their respective execution and admission flags. The scan of 127 Git-addable files found no matched local credentials, and the Git index was empty.
