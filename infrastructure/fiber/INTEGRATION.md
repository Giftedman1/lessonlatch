# LessonLatch payment integration handover

The lab verified one real 0.01 CKB payment on Pudge. The payer returned `Success` and the merchant returned `Paid` for the same hash and amount. See [the machine-readable evidence](payment-evidence.json), [the runbook](README.md), and [the progress log](PROGRESS.md).

## Fiber v0.10.1 RPC contract

Use JSON-RPC 2.0 on the role-specific Fiber endpoint. These methods take a single positional object, so use `"params": [{...}]`. The lab uses the container's own loopback RPC on port 8227. The public CKB Pudge endpoints are for CKB chain queries. They do not serve these Fiber methods. [Pinned CLI request serialization](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-cli/src/rpc_client.rs) · [Pinned Fiber RPC index](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-lib/src/rpc/README.md)

| Method | Call on | Minimal lab input object | Result type |
| --- | --- | --- | --- |
| `new_invoice` | Merchant | `{amount:"0xf4240", currency:"Fibt", expiry:"0x258", description:"LessonLatch checkpoint"}` | `InvoiceResult` |
| `send_payment` | Learner | `{invoice, max_fee_amount:"0x3e8", dry_run:false}` | `GetPaymentCommandResult` |
| `get_payment` | Learner | `{payment_hash}` | `GetPaymentCommandResult` |
| `get_invoice` | Merchant | `{payment_hash}` | `GetInvoiceResult` |
| `list_channels` | Either, from that node's perspective | `{}` or `{pubkey:<peer public key>}` | `ListChannelsResult` |

Shannons and Unix millisecond timestamps use `0x`-prefixed hex strings on the wire. `new_invoice.expiry` is relative seconds, also hex. Parse numeric hex values into `bigint`. Validate each response at runtime and require exactly one matching JSON-RPC response ID with either `result` or `error`. Treat unknown statuses and invalid shapes as observation errors. Omit `payment_hash` and `payment_preimage` when requesting an ordinary invoice to let Fiber generate the preimage. A dry run can estimate a route and fee, and the quote does not reserve liquidity. [Invoice types](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-json-types/src/invoice.rs) · [Payment types](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-json-types/src/payment.rs) · [Channel types](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-json-types/src/channel.rs)

These are the wire fields the adapter needs. Fiber returns additional fields, including confidential payment material. Project the response to the fields below before logging or exposing results. Optional Rust fields may appear as `null`.

```ts
type Hex = `0x${string}`;
type PaymentState = "Created" | "Inflight" | "Success" | "Failed";
type InvoiceState = "Open" | "Cancelled" | "Expired" | "Received" | "Paid";
type ChannelState = "NegotiatingFunding" | "CollaboratingFundingTx"
  | "SigningCommitment" | "AwaitingTxSignatures" | "AwaitingChannelReady"
  | "ChannelReady" | "ShuttingDown" | "Closed" | "Stale";

interface InvoiceResult {
  invoice_address: string;
  invoice: {
    currency: "Fibt" | "Fibb" | "Fibd";
    amount: Hex | null;
    data: { payment_hash: Hex; timestamp: Hex };
  };
}

interface GetInvoiceResult extends InvoiceResult {
  status: InvoiceState;
}

interface GetPaymentCommandResult {
  payment_hash: Hex;
  status: PaymentState;
  fee: Hex;
  created_at: Hex;
  last_updated_at: Hex;
}

interface ListChannelsResult {
  channels: Array<{
    channel_id: Hex;
    channel_outpoint: Hex | null;
    pubkey: string;
    is_public: boolean;
    enabled: boolean;
    funding_udt_type_script: unknown | null;
    state: { state_name: ChannelState; state_flags?: string };
    local_balance: Hex;
    remote_balance: Hex;
    offered_tlc_balance: Hex;
    received_tlc_balance: Hex;
    pending_tlcs: unknown[];
  }>;
}
```

`list_channels` has no channel-ID filter in this release. Select the expected ID locally and check the peer, asset, `enabled`, and `ChannelReady`. The two balance columns are in the queried node's perspective and exclude reserved on-chain capacity. `only_pending:true` includes failed opening attempts and is mutually exclusive with `include_closed:true`. `Received` is an unsettled merchant invoice. The merchant must return `Paid` before fulfillment. [Channel RPC](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-lib/src/rpc/channel.rs) · [Merchant invoice RPC](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-lib/src/rpc/invoice.rs)

## Proposed TypeScript port

This server-side interface would bind separate payer and merchant transports. The payment service owns purchase intent IDs, spending reservations, reconciliation, and fulfillment. The invoice string is runtime data for dispatch and should be omitted from logs and evidence. Use decimal strings at JSON boundaries that cannot serialize native `bigint`.

```ts
type PaymentHash = Hex;

type Observation<T> =
  | { kind: "found"; value: T; observedAt: string }
  | { kind: "missing"; observedAt: string }
  | { kind: "unknown"; reason: "transport" | "rpc" | "invalid-response" };

interface PaymentAdapter {
  createInvoice(input: {
    amountShannons: bigint;
    expirySeconds: bigint;
    description?: string;
  }): Promise<{ paymentHash: PaymentHash; encodedInvoice: string }>;

  submitPayment(input: {
    paymentHash: PaymentHash;
    encodedInvoice: string;
    maxFeeShannons: bigint;
  }): Promise<{ kind: "accepted"; status: PaymentState } | { kind: "unknown" }>;

  getPayment(hash: PaymentHash): Promise<Observation<{
    paymentHash: PaymentHash;
    status: PaymentState;
    feeShannons: bigint;
  }>>;

  getMerchantInvoice(hash: PaymentHash): Promise<Observation<{
    paymentHash: PaymentHash;
    status: InvoiceState;
    amountShannons: bigint | null;
    currency: InvoiceResult["invoice"]["currency"];
  }>>;

  getChannelBalance(role: "learner" | "merchant", channelId: Hex): Promise<Observation<{
    channelId: Hex;
    state: ChannelState;
    nativeCkb: boolean;
    enabled: boolean;
    localShannons: bigint;
    remoteShannons: bigint;
    pendingTlcCount: number;
  }>>;
}
```

Validate that `send_payment` returns the expected hash. Classify a missing read only when the specific method explicitly reports absence. A timeout or a malformed response is ambiguous. Resolve duplicate or ambiguous dispatch responses through a read of the original hash. An RPC success at submission means the request was accepted for processing. The application confirms fulfillment from merchant `Paid`.

## Integration architecture and remaining risks

Keep Fiber behind a trusted backend worker. Give the worker a private, authenticated transport per role when moving beyond the lab. Preserve the existing loopback-only nodes for the demonstration. Pass typed requests through the adapter and use a relational database for durable purchase intents, reservations, settlement, and entitlements.

| Risk | Proposed application behavior and acceptance test |
| --- | --- |
| Concurrent payment attempts | Persist a unique purchase intent and one active attempt per user and checkpoint. Claim jobs atomically and serialize dispatch per payer until concurrency is tested. Reserve spending atomically even when workers race. Test two requests for the same checkpoint and two different orders competing for the same budget. |
| Uncertain submission or node outage | Persist the expected payment hash before dispatch. On timeout, retain the reservation and poll both nodes by hash with backoff. Treat `Created`, `Inflight`, merchant `Received`, or a single missing read after dispatch as unresolved. Reconcile merchant `Paid` even if the payer response was lost. Test a lost response, a restart mid-flight, and delayed observations. |
| Invoice creation timeout | `new_invoice` can allocate a fresh hash on each call. Persist the issuance claim and expose an invoice only after its hash and order binding are stored. If creation times out before binding, mark issuance uncertain and avoid a blind reissue. For the first implementation, recover via review or wait for the unexposed invoice's configured expiry before replacement. Test a crash after invoice creation and before persistence. |
| Application idempotency | Uniquely bind each accepted payment hash to one purchase intent. Key retries to the original intent and reject a reused client key with a changed request. Commit settlement, spending and entitlement once in one database transaction. A retried worker or event should return the existing outcome. The lab verified Fiber replay protection for one hash only. |
| Spending limits | Use a transactional per-user budget check against settled and reserved amounts. For a backend-controlled payer, reserve the authoritative price plus the enforced fee cap before dispatch. Settle against the actual fee and release the remainder. Release a failed attempt's reservation only after reconciliation. Test concurrent spends near the limit and reservations surviving timeouts. |
| Entitlement verification | Grant access only after a trusted merchant lookup returns `Paid` for the persisted hash, exact native `Fibt` amount, and configured destination. Scope the grant to the authenticated user and checkpoint from the purchase record. Use a uniqueness constraint for access and purchase credit. Test forged callbacks, wrong hashes or amounts, retries after settlement, and replay of already purchased content. |
| Operational dependency | Derive forwarding liquidity from the channel view and treat quotes as advisory. Roll out only after testing a stalled payer, merchant downtime, and loss of the upstream CKB RPC. The local binary's unresolved build marker should remain attached to the lab evidence. |
