# Phase 4A invoice diagnosis and recovery · 2026-12-12

## Diagnosis

The release incompatibility was an incorrect encoded-invoice prefix. Fiber v0.10.1 constructs the Bech32m human-readable part as the lowercase currency followed by the decimal amount, then emits the separator `1`. For 3,000,000 shannons the human-readable part is `fibt3000000`. The old `decodeInvoiceResult` used `invoice_address.startsWith("fibt1")`. That rejects a valid response for the authorized amount with the prior decoder error "Expected a Pudge invoice", before validating the payment hash. A second `^fibt1` filter in the fixed Docker command adapter rejected that address at the payer boundary as well. The historical 1,000,000-shannon lab invoice has human-readable part `fibt1000000` and happened to satisfy the old prefix test.

The source checkout in `C:/Users/USER/fiber-reference` was clean at tag `v0.10.1`, commit `d9b6bbd74faf5b168244e3ddea5b6762a04e0a71`. I reproduced the old predicate against the 3,000,000-shannon format and verified the fixed reader on the installed merchant’s historical Paid invoice. The original issuance attempt discarded subprocess output and exception details. The deterministic release mismatch is confirmed. The original command’s return value and exact exception remain unverified.

## Release response and storage

| Field | Verified v0.10.1 contract |
| --- | --- |
| Successful `new_invoice` result | `{ invoice_address, invoice }`. The CLI `--raw-data` prints the JSON result without a JSON-RPC envelope. |
| `get_invoice` result | Same fields plus `status` in `Open`, `Received`, `Paid`, `Expired`, or `Cancelled`. |
| Encoded representation | Bech32m, lowercase `fibt` plus the decimal amount for a priced Pudge invoice. The data section follows its separator. |
| `invoice` terms | `currency: "Fibt"`, optional hex `amount` at the general RPC boundary, optional signature, and `data`. This fixed-price adapter requires a positive amount. |
| `invoice.data` | Hex Unix milliseconds in `timestamp`, a prefixed 32-byte `payment_hash`, and tagged objects in `attrs`. `expiry_time` encodes relative seconds as hex. `payee_public_key` is the compressed merchant key in unprefixed hex. A UDT attribute is outside the native CKB route. |
| Supported reads | `get_invoice` needs the hash. `parse_invoice` needs the encoded invoice and decodes its terms. It neither lists invoices nor establishes their current settlement status. |

On a successful ordinary issue, Fiber creates a preimage internally and inserts the invoice, Open status and related preimage data in a batch keyed by the payment hash before returning. The CLI has no invoice enumeration or purchase-reference search. The reference store implements native point lookup; I found no supported offline invoice enumeration workflow to recommend for this lab. No active database files, snapshots or secret volumes were inspected. [Invoice wire types](C:/Users/USER/fiber-reference/crates/fiber-json-types/src/invoice.rs) · [Invoice encoding](C:/Users/USER/fiber-reference/crates/fiber-types/src/invoice.rs:621) · [RPC creation, parse and lookup](C:/Users/USER/fiber-reference/crates/fiber-lib/src/rpc/invoice.rs:169) · [Merchant store](C:/Users/USER/fiber-reference/crates/fiber-lib/src/store/store_impl/mod.rs:1434) · [CLI formatter](C:/Users/USER/fiber-reference/crates/fiber-cli/build.rs:1067)

## Correction and diagnostics

The shared Pudge address validator checks the canonical price-bearing human-readable part, a signed-frame marker, the Bech32m checksum and the u128 amount range. The adapter compares the encoded amount against the structured amount and the issued quote. It still checks the pinned network and merchant, native asset, positive exact integer amount, payment hash, expiry, and the installed release’s status vocabulary. The payer allowlist applies the same address check and retains the approved principal and fee limits and permit gate. The checksum verifies framing integrity. The pinned merchant RPC and Fiber’s native signed invoice parser remain the trust boundaries for signed invoice material.

Fixed diagnostic codes distinguish subprocess failure or timeout, malformed JSON, unexpected CLI JSON shape and field or permit errors. The worker can attach these codes to the existing durable ambiguous observation. Raw stdout, stderr, exception messages, encoded invoices, signatures, preimages and credentials stay out of the observation. The optional worker field uses the existing observation table. No database migration, permit change, new RPC method, or retroactive annotation of the original event was required.

## Recovery outcome and quiescence

**Outcome C.** The merchant may have created the invoice, and the available evidence cannot establish its identity. The original worker ran with in-memory subprocess capture, then discarded the failure payload. The bounded merchant log window around the request yielded no records. The CLI offers point lookup by hash or decoding of an available invoice string. Neither identifier was recovered. There is no confirmed merchant invoice state for this attempt.

The original issue permit was granted at **05:21:33.048 UTC** with expiry **05:21:43.052 UTC**. The database recorded the ambiguous observation at **05:21:35.422453 UTC**, about 2.374 seconds later. That interval is shorter than the 3.5-second subprocess timeout and ends before the permit deadline. It leaves open faster subprocess, preflight or validation failures. The stored event has no diagnostic code because the old worker did not preserve one.

The original purchase `b8b422d6-912f-4b1b-9289-74a17495079f` remains `issuance_unknown`. Current read-only evidence shows one issue permit, zero send permits, **3,000,000 principal and 1,000 fee shannons held**, zero settled, no bound hash, no receipt and no entitlement. The program is disarmed. Both nodes reported the same ready private native CKB channel, payer 99.99 CKB, merchant 0.01 CKB and neither side with pending TLCs. The earlier Paid invoice is separate evidence.

A safe unpaid-closure procedure would require all execution paths to be quiescent and audited. It must independently exclude a remaining executable permit or any in-flight command outside the app, account for possible disclosure of the encoded invoice to another payer, and establish authoritative merchant evidence that it cannot settle. An expiry bound is corroboration only after the actual issuance timing and downstream settlement state are accounted for. Unchanged balances, drained TLCs, and elapsed time alone do not establish those conditions. The approved `close_unissued` action requires state `reserved` and no permit. The current attempt has an issuance permit, so no closure or release was performed.

## Next controlled acceptance

Continue read-only reconciliation if an authentic original hash or protected invoice capture becomes available. Use the installed parser and merchant lookup to validate the original amount, merchant, currency, expiry, and purchase correlation. If those identifiers remain unavailable, founder approval is required for any proposed unpaid-closure procedure, and the evidence conditions above still apply. A separately authorized fresh acceptance run would start only after safe resolution and a review of the amended diagnostics and fixtures. The existing slot must never be retried by issuing a new invoice. All Phase 4A verification is non-spending.


## Final verification

- All 18 unit and worker tests passed, including the synthetic amount-bearing Bech32m fixtures, malformed CLI output, identity, asset network, amount and expiration mismatch, lost issuance diagnostics, restart observation, and live-command permit guard.
- Disposable PostgreSQL passed all nine migrations and the simulator/Pudge regressions for lost issuance, duplicate issue and send permits, fee and liquidity holds, auditable review, and durable sanitized diagnostics.
- Formatting, lint, strict type checking and the production build passed. The corrected adapter also read the existing authentic merchant invoice and confirmed its historical Paid status independently of the payer.
- The exact-value scan found no local credentials in 130 Git-addable files. The Git index is empty. The original acceptance processes are absent, admission is disarmed and persistent execution flags are disabled. Both original Fiber services are healthy.
