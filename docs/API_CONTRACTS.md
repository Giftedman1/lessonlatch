# Proposed API contracts

These routes are a design proposal for the Vercel-hosted Next.js application. The Fiber lab verified the underlying CLI methods. No LessonLatch endpoints, Supabase project, or hosted worker connection have been built.

## Shared rules

- Public catalog reads may be anonymous. Every other browser route uses a validated Supabase session and derives ownership from that session. Mutations using cookies require an origin/CSRF check. Worker routes use independent machine credentials. For both surfaces, reject unknown fields and apply request-size and rate limits.
- IDs are UUID strings. Money uses canonical nonnegative decimal integer strings over HTTP. Use ISO 8601 UTC timestamps. Avoid buyer-supplied prices, callback payment status, wallet identity, currency changes and arbitrary RPC names. No invoice string, preimage, Docker output, role credentials, private object path, or raw RPC error is returned.
- Errors use `{ error: { code, message, requestId } }`. Common statuses are `400` invalid shape, `401` missing or invalid credentials, `403` ineligible account or worker scope, `404` absent or inaccessible ownership-scoped resource, `409` stale quote, conflicting state or key, `422` insufficient balance or invalid business scope, `429` rate limit, and `503` checkout paused or worker unavailable when new work cannot be accepted. Do not leak another user's order or asset existence. Protected and worker responses use `Cache-Control: no-store`.

## Browser API

| Method and path | Input | Success response and invariant |
| --- | --- | --- |
| `GET /api/v1/courses` | Optional cursor and bounded page size | `200 { courses, nextCursor }`. Each course exposes public ID, slug, title, summary, educator identity/label, and published presentation prices. |
| `GET /api/v1/courses/{courseId}` | Course ID | `200 { course, checkpoints, preview }`. Checkpoint metadata includes stable ID, ordinal, prerequisite IDs/guidance, preview/paid kind, and active price. Omit protected paths. |
| `GET /api/v1/me/courses/{courseId}/access` | Course ID | `200 { courseId, ownedCheckpointIds, fullCoverage, referenceCreditCents, settlementCreditShannons, catalogVersionId }`. Ownership comes from durable entitlements. Credit is scoped to the active demo program/course. |
| `GET /api/v1/me/budget` | No input | `200 { programId, limitShannons, settledShannons, reservedShannons, availableShannons, maxLimitShannons }`. Clamp display availability to zero. |
| `PUT /api/v1/me/budget` | `{ limitShannons, expectedLimitShannons }` | `200` updated budget. Compare under lock, reject above the maximum and proposed reductions below existing settled plus held exposure. See product approval for policy. |
| `POST /api/v1/purchase-quotes` | `{ courseId, offer: { kind: "checkpoint", checkpointId } }` or `{ courseId, offer: { kind: "course_access" } }` | `201` immutable quote. Server derives checkpoint/full/upgrade from ownership, identifies uncovered coverage and sets expiry. If prior entitlement history falls outside the active pricing policy, return a review-required conflict and preserve existing access. An owned scope returns `409 already_owned` with access status. No financial reservation yet. |
| `POST /api/v1/purchases` | `Idempotency-Key` header and `{ quoteId, accepted: true }` | `202` for a new pending order, `200` current view for a replay of the same scoped key and digest. Recheck quote, scope, price and budgets transactionally. Return the original order on a matching retry even if the quote is now expired. |
| `GET /api/v1/purchases/{purchaseId}` | Purchase ID | `200` purchase view, including status, relevant timestamps, and sanitized pending reason. The client polls with backoff and uses the latest server state. |
| `GET /api/v1/receipts/{receiptId}` | Receipt ID | `200` own receipt containing order ID, verified public payment hash, currency, amount, illustrative commission, settlement time and fee state. An unknown fee stays null. |
| `POST /api/v1/content/{assetId}/access` | Asset ID, no object key | `200 { url, expiresAt }` for published preview or owned paid asset, with authentication required for paid assets. Derive the object from the catalog and entitlement. Use a short-lived private Storage URL. |

Example quote response. This scenario assumes an active pinned price version and the first two checkpoints already owned.

```json
{
  "quoteId": "<uuid>",
  "courseId": "<uuid>",
  "kind": "upgrade",
  "catalogVersionId": "<uuid>",
  "uncoveredCheckpointIds": ["<uuid>"],
  "referenceFullCents": "1200",
  "referenceCreditCents": "700",
  "referencePriceCents": "500",
  "principalShannons": "5000000",
  "currency": "Fibt",
  "feeCapShannons": "1000",
  "maxDebitShannons": "5001000",
  "expiresAt": "<utc timestamp>",
  "paymentDisclosure": "Server-controlled Pudge Testnet demonstration wallet"
}
```

A purchase view uses `{ purchaseId, courseId, kind, status, pendingReason?, principalShannons, referencePriceCents, currency, feeState, feeShannons, receiptId?, createdAt, updatedAt }`. Public `status` is `pending`, `fulfilled` or `closed_unpaid`. Pending reasons are a bounded vocabulary such as `queued`, `checking_payment` and `under_review`, with no retry prompt during uncertainty. Fee state is `not_yet_known`, `pending` or `final`. A fulfilled purchase can have a pending fee while its entitlement is already usable. No browser endpoint submits or settles a Fiber invoice directly.

Use these conflict codes for actionable client handling. `quote_expired` and `quote_stale` prompt a new quote. `request_key_conflict` protects the original order. `coverage_busy` prompts status lookup if the order belongs to the authenticated learner. `budget_exceeded` or `global_cap_reached` applies before reserving. `checkout_paused` blocks new live confirmations while signed content access and reconciliation continue.

## Worker API

The worker uses HTTPS bearer authentication with a dedicated scoped credential. The server resolves the installation, program, route, roles and environment from the verifier. Require a fresh boot `instanceId`. Persist the job generation and enforce lease ownership with database time. A worker heartbeat announces liveness and sanitized health, and never itself grants a mutation. Routes below operate only on the authenticated worker scope.

| Method and path | Input | Success response and semantics |
| --- | --- | --- |
| `POST /internal/v1/worker/heartbeat` | `{ instanceId, workerVersion, adapterVersion }` | `200 { serverTime, checkoutEnabled, nextAfterMs }`. No financial state changes. |
| `POST /internal/v1/payment-jobs/claim` | `{ instanceId }` | `200` one `JobLease` or `204` no due job. The server derives the only allowed action from current phase. The worker does not nominate a payer, intent, command, or amount. |
| `POST /internal/v1/payment-jobs/{jobId}/renew` | `{ instanceId, leaseGeneration }` | `200 { leaseGeneration, leaseExpiresAt }`. Reject stale ownership, expired lease, or replacement instance. |
| `POST /internal/v1/payment-jobs/{jobId}/actions` | `{ instanceId, leaseGeneration, expectedAttemptVersion, requestId, action: "issue_invoice" \| "send_payment" }` | `201` once with a `MutationPermit` after committing the corresponding phase and permit row. A retry or a pre-existing permit yields `409 already_authorized` and the next authoritative read action, with no executable permit. |
| `POST /internal/v1/payment-jobs/{jobId}/observations` | `{ instanceId, leaseGeneration, eventId, expectedAttemptVersion, observation }` | `200 { orderStatus, nextAction, nextRunAt?, attemptVersion }`. Identical previously committed events replay their recorded response without writing, even after the lease expires. New stale events receive `409 stale_lease`. |

`JobLease` contains `{ jobId, attemptId, purchaseId, attemptVersion, leaseGeneration, leaseExpiresAt, nextAction, expected }`. Generations and versions are canonical decimal strings. The `expected` object contains immutable `network`, genesis hash, currency, amount, fee cap, invoice TTL, expected payer and merchant public keys and channel ID. After binding it also contains the payment hash and invoice expiry. `nextAction` is one of `inspect_before_issue`, `inspect_before_send`, `read_only_reconcile`, `review_hold`, or `done`. `MutationPermit` includes action, attempt ID, generation, updated attempt version, `executeBy`, and the same authoritative constraints. The worker can run its approved invocation at most once upon a new `201` response while the lease and deadline are valid. If the permit response is lost or the worker is interrupted, recover through observation only.

Worker observations are discriminated by `kind`, with `nodePubkey`, `genesisHash`, `observedAt`, method-specific fields below, and a bounded `outcome` of `found`, `explicit_missing` or `ambiguous`. A report belongs to one authenticated installation and generation. Use an allowlisted transport error category for ambiguous outcomes. Recheck role, identity, current phase, bound purchase scope and invariants in server logic before writing anything.

| Kind | Source | Payload on a valid result |
| --- | --- | --- |
| `issue_result` | Merchant `new_invoice`, validate response against trusted merchant | `paymentHash, amountShannons, currency, nativeCkb, payeePubkey, invoiceExpiresAt`. No encoded invoice. Server commits hash before dispatch permit. |
| `channel_read` | Payer/merchant `list_channels`, with `node_info` identity verified | `channelId, channelState, enabled, isPublic, nativeCkb, localShannons, pendingTlcCount, matchingPendingTlcs`. Match the permit route and require recent payer evidence. |
| `route_quote` | Payer `send_payment` with `dry_run:true` | `paymentHash, feeShannons`. Require fee within cap and approved scope. Treat a quote as advisory. |
| `send_result` | Payer `send_payment` under a new permit | `paymentHash, payerStatus`. It never fulfills an order. |
| `payment_read` | Payer `get_payment` | `paymentHash, payerStatus, feeShannons` or explicit absence. Record terminal fee only after validation. |
| `invoice_read` | Merchant `get_invoice` | `paymentHash, merchantStatus, amountShannons, currency, nativeCkb, payeePubkey`. Host stores sanitized observation only. Worker may locally obtain the encoded invoice for a bound hash. |

Payer statuses are `Created`, `Inflight`, `Success`, and `Failed`. Merchant statuses are `Open`, `Received`, `Paid`, `Cancelled`, and `Expired`. Do not let a generic worker “complete” call grant entitlement. Only the settlement routine can accept verified merchant evidence. Separate operator review from these machine routes. Record review decisions and evidence without exposing a generic retry, release or mark-paid endpoint.

## End-to-end request sequence

1. Browser requests a quote, renders both reference price and Testnet charge/fee cap, and confirms explicitly with a unique key. Server creates the intent, coverage latch, reservation and job together.
2. Worker claims the order. It verifies role and health, obtains one issuance permit, creates an ordinary invoice and reports its validated public binding. If the response is ambiguous, it reports uncertainty and awaits review.
3. Worker retrieves the bound invoice from merchant RPC in memory, observes payer channel and dry-run route, then obtains one send permit. It invokes the learner and submits sanitized status.
4. Current or reassigned worker queries both roles and reports observations. Only matching merchant Paid can settle and fulfill. The server writes access and credit transactionally and keeps any unresolved fee reserved.
5. Browser polls the durable purchase state, then requests protected assets through the server. Asset authorization remains available from the durable entitlement during a Fiber outage.
