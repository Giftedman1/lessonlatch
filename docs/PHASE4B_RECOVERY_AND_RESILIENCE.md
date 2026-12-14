# Phase 4B invoice identity recovery and resilience

## Verified outcome · 12 December 2026

The original purchase `b8b422d6-912f-4b1b-9289-74a17495079f` remains `issuance_unknown`. No authoritative invoice identity was recovered. Keep the **3,001,000-shannon reservation** in place. The application acceptance criterion still awaits a verified purchase.

| Read-only observation | Result |
| --- | --- |
| Program and purchase admission | Disarmed and checkout disabled. The Phase 4 acceptance app and worker PIDs are absent. No execution worker was started in Phase 4B. |
| Original ledger | 3,000,000 principal plus 1,000 fee shannons held, zero settled, no receipt or entitlement, no bound or candidate hash. |
| Permits and observations | One issue permit at 05:21:33.048 UTC with execution deadline 05:21:43.052 UTC. The worker reported ambiguous issuance at 05:21:35.422 UTC. Zero send permits. |
| Gates and eligibility | Original worker job parked. Zero route payer-gate rows and zero for the purchase. One pending order makes the program's next eligible slot null. Slots 2 and 3 remain unused. |
| Private Pudge channel | Both v0.10.1 nodes reported the bound native CKB channel ready and drained, with zero pending TLCs. Payer directional liquidity was 9,999,000,000 shannons and merchant liquidity 1,000,000 shannons. |
| Historical control | The separate 1,000,000-shannon lab payment still showed payer `Success` and merchant `Paid`, with zero routing fee. It predates the application attempt. |

The Phase 4A `fibt1` filter rejected the valid amount-bearing prefix for 3,000,000 shannons before hash binding. This confirms a release compatibility defect. The historical worker kept neither the child command output nor its exit result, and the ambiguous observation has no diagnostic. Phase 4A's bounded merchant log search yielded no evidence for the interval. This turn's local evidence reader has no record for the original attempt, which predates the journal. The source or store offers no supported reverse lookup by amount, description, purchase ID, or time. The historical archived invoice belongs to a different payment.

## Verified Fiber v0.10.1 contract

Inspected the clean release checkout at `v0.10.1`, commit `d9b6bbd74faf5b168244e3ddea5b6762a04e0a71`, and the installed `fnn-cli` help. Relevant source paths are `crates/fiber-json-types/src/invoice.rs`, `crates/fiber-lib/src/rpc/invoice.rs`, `crates/fiber-lib/src/invoice/invoice_impl.rs`, `crates/fiber-types/src/invoice.rs` and `crates/fiber-lib/src/fiber/channel.rs`. The historical authenticated `get_invoice` is a runtime read. Issuance option behavior below was verified in source and CLI help. No mutation was used to test it.

Each JSON-RPC method takes one object in the positional `params` array. Optional fields can be omitted. A hash or preimage is a 0x-prefixed 32-byte hex value. Unsigned numeric RPC fields use hex strings.

| Method | Parameters | Successful result |
| --- | --- | --- |
| `new_invoice` | Required `amount` (u128 hex), `currency` (`Fibt` for Pudge, also `Fibb` and `Fibd`). Optional `description` (string), `payment_hash` or `payment_preimage` (mutually exclusive), `expiry` (u64 hex seconds), `fallback_address` (string), `final_expiry_delta` (u64 hex milliseconds, documented range 16 hours through 14 days), `udt_type_script` (CKB JSON script), `hash_algorithm` (`ckb_hash` or `sha256`), `allow_mpp` and `allow_trampoline_routing` (booleans). | `{invoice_address, invoice}`. No status in this response. |
| `get_invoice` | `{payment_hash}` | `{invoice_address, invoice, status}`. Status is `Open`, `Cancelled`, `Expired`, `Received`, or `Paid`. A missing local invoice returns an RPC error. |
| `parse_invoice` | `{invoice}`, where the value is the encoded address. | `{invoice}`, where the value is the structured object below. The parser also accepts unsigned invoices. Parsing establishes neither merchant-store presence nor settlement. |

The returned `Invoice` object has `currency`, `amount` (u128 hex or null), `signature` (hex string or null), and `data` with a u128-hex `timestamp` in milliseconds, `payment_hash`, and `attrs`. The attributes are single-key tagged objects with keys `final_htlc_timeout`, `final_htlc_minimum_expiry_delta`, `expiry_time` (hex seconds), `description`, `fallback_addr`, `udt_script`, `payee_public_key`, `hash_algorithm`, `feature`, or `payment_secret`. The payee key is compressed secp256k1 hex without a prefix. No response payload was published.

The release CLI equivalents are `fnn-cli invoice new_invoice --amount <amount> --currency <currency>`, with `--expiry <seconds>`, `--payment-hash <hash>`, `--payment-preimage <preimage>`, and `--hash-algorithm <algorithm>` available. `fnn-cli invoice get_invoice --payment-hash <hash>` is the point lookup. `fnn-cli invoice parse_invoice --invoice <address>` parses supplied data. The invoice module offers no enumeration. The CLI preimage flag would expose secret material in process arguments and is unsuitable for the proposed design.

If both identity fields are omitted, the merchant generates a random preimage. A supplied preimage gives the caller a way to know the ordinary invoice hash before issue. Fiber derives the hash and retains the preimage in its own store. The default algorithm is `ckb_hash`. Supplying just a hash creates a hold invoice where the merchant lacks a preimage. A received TLC then requires separately controlled preimage disclosure and settlement. That would change the existing payment protocol. No other supported pre-established identity mechanism was found.

## Implemented recovery hardening

- **Candidate evidence.** The adapter extracts the exact 32-byte hash from the scoped merchant's structured issue response, even when invoice validation rejects it. The worker preserves only that candidate and a fixed diagnostic. The candidate remains a hint for an authenticated merchant read. It has no path to invoice binding, unpaid closure, send authorization, or entitlement.
- **Validated identity.** The connected worker atomically publishes a strictly validated local record before attempting the application report. It records attempt UUID, lease generation, requested amount, hash, evidence kind and expiry when validated. An existing record cannot be overwritten with conflicting evidence. The directory is ignored by Git and belongs in the isolated worker account's private filesystem. The record contains no encoded invoice, raw response, preimage, payment secret or credentials.
- **Authorization and settlement.** A replacement operator can read local metadata with `npm exec -- tsx scripts/read-pudge-issue-evidence.ts <attempt-uuid>` from the repository root. A trusted lookup by hash and operator review are required to resolve ambiguous evidence. Existing once-only permits, lease fencing, and merchant `Paid` verification remain authoritative. Explicit send authorization and verified merchant settlement are separate decisions. Receipt fee reconciliation still uses independent terminal payer evidence.
- **Limits.** The local record covers a received response followed by report loss. It cannot recover a command response the worker never received, or a crash before publication. Keep the same protected workspace across service restarts. Host or disk loss can remove the local record. The implementation fails closed if publication fails. No automatic binding, replay, reissuance, or migration was added.

## Proposed write-ahead identity

1. Generate a fresh 32-byte preimage using the approved worker runtime's CSPRNG. Compute SHA-256 locally and specify `hash_algorithm: "sha256"` at issuance.
2. Before external execution, durably bind the expected **hash only** to the original order, attempt, merchant, lease generation, amount, expiry policy and once-only issue authorization. Make the compare-and-set and permit bookkeeping transactional. Fence the execution to that recorded identity and deadline.
3. Supply the preimage once through a separately reviewed private, scoped ingress to the pinned merchant. Keep it in process memory only, with its lifetime minimized. Exclude it from arguments, environment, disk, telemetry, browser traffic, support output and crash collection. Merchant persistence is Fiber's existing responsibility. Do not expose general-purpose RPC forwarding.
4. Check the returned address and structured invoice for the expected hash and algorithm, exact amount, native asset, Pudge genesis, pinned merchant, checksum, and expiry. If the response is lost, a replacement queries the same hash through the authenticated merchant. A missing result remains uncertain until issuance and settlement paths are independently quiescent. Never retry issuance with new material or reuse the issue permit. A process crash before the one permitted call may leave the preimage unavailable by design.

Preimage theft would compromise the corresponding hashlock. Predictable derivation, escrow and restart recovery of the preimage are out of scope. The current fixed Docker CLI does not provide the required safe ingress. This is a design for security review and isolated validation. Durable **expected** identity before issue was not implemented.

## Proposed unpaid closure · blocked

The database proves zero send permits. The audited application path could authorize no payer mutation without a fresh send permit and neither eligible process is still running. The job is parked and the issue permit deadline passed. The original checkout and evidence projections contain no encoded invoice and the scoped worker did not bind one for this order. There is no definitive historical child-process exit record or independent proof excluding every out-of-band payer or retained invoice copy. Those gaps prevent a statement that no payer command occurred by any path.

The fixed issuing command requested 600 seconds of validity. If the command began within the authorized interval and Fiber created the invoice during the observed call, the node timestamp plus 600 seconds would define the validity bound, subject to clock reconciliation. The original timestamp and command execution or termination were not captured. The issue permit deadline governs local authorization. It cannot prove when merchant persistence happened. The release derives `Expired` for a time-expired `Open` invoice. A `Received` invoice may still be settling and `Paid` remains paid. Pending TLCs and already accepted value must be independently resolved.

Before recommending a release, obtain and independently review evidence for all of the following.

1. Correlate the original permit and lease with authoritative worker and child-process history. Exclude live or delayed issue calls and any remaining executable send path. Audit the merchant and worker boundaries for invoice disclosure or another payer.
2. Recover an authoritative merchant identity and terminal unpaid status for that invoice, or establish independently that the issue command terminated without merchant persistence and could no longer do so. Authenticate the pinned merchant. If the invoice is found, corroborate actual timestamps and expiry, and account for accepted TLCs, settlement and any alternate routes or payers.
3. Verify both bound channel directions are drained, no pending execution or settlement work remains, and no permitted action can revive the attempt. Use current balances and channel observations as corroboration alongside the merchant and execution evidence.
4. If these conditions can be met, exercise a narrowly scoped closure procedure in isolated fixtures. Use expected-generation fencing, linked durable evidence, an audit reason and an independent reviewer. Obtain founder approval before any production-like mutation. The current `close_unissued` operator action only accepts a reserved attempt with no issuance permit. It safely rejects this order.

No reservation release or manual status change was performed. With the available evidence, late or previously accepted settlement cannot be conclusively ruled out.

## Proposed single-checkpoint acceptance · separate approval

The maximum principal would be **3,000,000 shannons**, the maximum routing fee **1,000**, and the maximum aggregate charge **3,001,000**. The current program cannot progress while the original order is pending, even though the route payer-gate table is empty. Resume on that route only after approved, evidence-backed resolution of the original. If that cannot be achieved, consider separately approved isolation with an independent funded payer, merchant, private channel and program. Preserve the entire original hold, include both reservations in aggregate exposure, and enforce the existing learner and global limits. An independent environment must provide real separation and must leave the original lab intact.

With approval and after the write-ahead path passes isolated review, pin and independently verify the network, merchant, payer and private channel. Check both channel directions, drained TLCs, the liquidity floor, fees, learner consent and limits, aggregate cap, current gate, and all scope bindings. Admit exactly one checkpoint for one allowlisted learner. Use one issuance permit and at most one send permit. On uncertainty disarm and reconcile through authenticated read-only observations. Require merchant `Paid` for the entitlement and independent terminal payer and fee evidence for final accounting. Capture only sanitised hashes, permits, durations, receipts, balances and observations, then return admission and execution to disabled. No part of this run was executed.

## Regression evidence and outstanding decisions

- Formatting, lint, TypeScript and the Next.js production build passed. All 21 unit and worker tests passed. Fixtures checked amount-bearing prefixes at multiple amounts, Bech32m checksum, currency and amount checks, candidate response handling, interruption before the issue permit reply, lost issue or application reports, retained validated identity, read-only restart, and payment permit guardrails.
- The disposable PostgreSQL suite passed. Tests checked duplicate issuance and send permits, payer/learner/global enforcement, unauthorized operator actions, protection of the held reservation, rejection of unpaid closure after an issue permit, and blocked later slots with an unresolved candidate. The prior no-permit closure path remains bounded by its existing predicate.
- The original read-only checks, historical lab control and durable response-evidence tests are separate evidence. No new live invoice or payment, hosted migration, deployment, push or Fiber infrastructure change occurred. Git's index was empty, and the local journal path matched the ignore rules.
- Founder approval is required for the write-ahead identity and private credential handling design, any new operator release procedure, any isolated funding or route, and the single-payment acceptance run. Until evidence and approvals exist, leave the original reserved and the program disarmed.

Related records are the [Phase 4A diagnosis](PHASE4A_RECOVERY_REPORT.md), [Phase 4 verification](PHASE4_VERIFICATION.md), [sanitised Phase 4 evidence](PHASE4_PAYMENT_EVIDENCE.json), and [controlled Pudge runbook](PHASE4_PUDGE_RUNBOOK.md).
