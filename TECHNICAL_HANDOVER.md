# LessonLatch Technical Handover

Prepared 11 December 2026 for the Technical Design Document. Scope is the verified Fiber Payment Lab and proposed application integration. The Product Definition, BRD, PRD and FRD are approved inputs. The application architecture below is for review.

## Verified baseline

Two independent Fiber v0.10.1 nodes on CKB Pudge established one private native CKB channel. The learner sent 0.01 CKB, and the merchant independently observed `Paid` against the same hash, amount, and `Fibt` currency. The payer observed `Success`. The on-chain funding output holds 300 CKB, the funding fee was 710 shannons, and the Fiber routing fee was zero. Merchant `Paid` was observed 1.104 seconds after submission on the local stopwatch. Duplicate submission was rejected before and after both containers were recreated. The full evidence, balances, and failure outcomes are in the appendices.

| Evidence | Observed value |
| --- | --- |
| Final channel ID | `0x31981325e248876bca6621030911fdf7de492056f7512e49fb65c6605594dee7` |
| Committed funding transaction, output 0 | `0x6c3883a193485b811b179516de4669b3da386d21aafdde0de703a6aabcaec5a9` |
| Settled Fiber payment hash | `0x9cbeed23540f5dda4acce616cc154820936029d13e3bcb53a3bc0b6affd768a4` |
| Reference release commit | `d9b6bbd74faf5b168244e3ddea5b6762a04e0a71` |
| Runtime image | `fiber:local`, `sha256:f20c9fe0c372f0160eb93d285528b067d1eac1cad5208bf6902345f212ce1e73` |
| Active upstream CKB RPC on each node | `https://testnet.ckb.dev/` via the Compose fallback file |

The primary CKB endpoint `https://testnet.ckbapp.dev/` remains in the base settings. During the first opening, Fiber exhausted five funding retries on that endpoint and closed the failed attempt. Both endpoints later confirmed the successful channel's funding transaction. The current binary reports `d9b6bbd-dirty`, while the reference checkout is clean. The precise builder snapshot remains unresolved. See Appendix D for the investigation. [Fiber v0.10.1 release](https://github.com/nervosnetwork/fiber/releases/tag/v0.10.1) · [Nervos Pudge RPC endpoints](https://docs.nervos.org/docs/getting-started/rpcs)

## Current sanitized project tree

The project root is `C:\Users\USER\learnflow`. Git metadata, ignored private bootstrap directories, Docker volume contents, and generated dependencies are omitted from this tree. The finished project includes this handover. The Git index is empty.

```text
learnflow/
├── .gitignore
├── TECHNICAL_HANDOVER.md
└── infrastructure/
    └── fiber/
        ├── .gitattributes
        ├── INTEGRATION.md
        ├── PROGRESS.md
        ├── README.md
        ├── Start-FiberLab.ps1
        ├── compose.ckb-fallback.yml
        ├── compose.yml
        ├── node.sh
        ├── payment-evidence.json
        └── testnet.yml
```

## Working Docker configuration

The working project is `lessonlatch-fiber` on Compose v5.6.1. It combines the base and fallback files below. A read-only inspection showed `healthy` and an empty host port-binding map for both nodes. Fiber RPC binds to `127.0.0.1:8227` inside each container. The P2P listener uses TCP 8228 on the private Compose network. Data and password volumes are separate for each node. The password values reside inside their respective local volumes and are absent from the YAML. The testnet file below contains public chain parameters and no secret values.

Use this read-only command to inspect the exact Compose project already running.

```powershell
docker compose -f infrastructure/fiber/compose.yml -f infrastructure/fiber/compose.ckb-fallback.yml ps
```

### Working base file — `infrastructure/fiber/compose.yml`

~~~~yaml
name: lessonlatch-fiber

x-fiber-node: &fiber-node
  image: fiber:local
  pull_policy: never
  entrypoint: ["/usr/bin/tini", "--", "/bin/sh", "/lab/node.sh"]
  healthcheck:
    test: ["CMD", "fnn-cli", "info"]
    interval: 5s
    timeout: 4s
    retries: 12
    start_period: 20s
  stop_grace_period: 30s

services:
  learner:
    <<: *fiber-node
    hostname: learner
    volumes:
      - learner-data:/fiber
      - learner-password:/lab-secret:ro
      - ./node.sh:/lab/node.sh:ro
      - ./testnet.yml:/lab/testnet.yml:ro
  merchant:
    <<: *fiber-node
    hostname: merchant
    volumes:
      - merchant-data:/fiber
      - merchant-password:/lab-secret:ro
      - ./node.sh:/lab/node.sh:ro
      - ./testnet.yml:/lab/testnet.yml:ro

volumes:
  learner-data:
  merchant-data:
  learner-password:
    name: lessonlatch-fiber-learner-password
  merchant-password:
    name: lessonlatch-fiber-merchant-password
~~~~


### Applied fallback file — `infrastructure/fiber/compose.ckb-fallback.yml`

~~~~yaml
# Alternate Pudge JSON-RPC endpoint listed by Nervos.
services:
  learner:
    environment:
      CKB_NODE_RPC_URL: https://testnet.ckb.dev/
  merchant:
    environment:
      CKB_NODE_RPC_URL: https://testnet.ckb.dev/
~~~~


### Mounted public chain settings — `infrastructure/fiber/testnet.yml`

~~~~yaml
# v0.10.1 Pudge contract dependencies from the upstream Testnet configuration.
fiber:
  listening_addr: "/ip4/0.0.0.0/tcp/8228"
  bootnode_addrs: []
  announce_listening_addr: false
  chain: testnet
  open_channel_auto_accept_min_ckb_funding_amount: 20000000000
  auto_accept_channel_ckb_funding_amount: 10000000000
  scripts:
    - name: FundingLock
      script:
        code_hash: 0x6c67887fe201ee0c7853f1682c0b77c0e6214044c156c7558269390a8afa6d7c
        hash_type: type
        args: 0x
      cell_deps:
        - type_id:
            code_hash: 0x00000000000000000000000000000000000000000000000000545950455f4944
            hash_type: type
            args: 0x3cb7c0304fe53f75bb5727e2484d0beae4bd99d979813c6fc97c3cca569f10f6
        - cell_dep:
            out_point:
              tx_hash: 0x12c569a258dd9c5bd99f632bb8314b1263b90921ba31496467580d6b79dd14a7 # ckb_auth
              index: 0x0
            dep_type: code
    - name: CommitmentLock
      script:
        code_hash: 0x740dee83f87c6f309824d8fd3fbdd3c8380ee6fc9acc90b1a748438afcdf81d8
        hash_type: type
        args: 0x
      cell_deps:
        - type_id:
            code_hash: 0x00000000000000000000000000000000000000000000000000545950455f4944
            hash_type: type
            args: 0xf7e458887495cf70dd30d1543cad47dc1dfe9d874177bf19291e4db478d5751b
        - cell_dep:
            out_point:
              tx_hash: 0x12c569a258dd9c5bd99f632bb8314b1263b90921ba31496467580d6b79dd14a7 #ckb_auth
              index: 0x0
            dep_type: code
rpc:
  listening_addr: "127.0.0.1:8227"
  enabled_modules: [channel, info, invoice, payment, peer]
ckb:
  rpc_url: "https://testnet.ckbapp.dev/"
services: [fiber, rpc, ckb]
~~~~


## Fiber v0.10.1 RPC wire contract

The five methods below were exercised by the lab using the installed v0.10.1 CLI. This section records the source-defined wire contract, including options beyond the exercised native CKB path. Advanced features such as UDT, MPP, trampoline routing, and hold invoices were outside the lab. Send HTTP JSON-RPC 2.0 to the Fiber role endpoint with a one-object positional parameter array. For example, a channel read has `{"jsonrpc":"2.0","id":1,"method":"list_channels","params":[{}]}`. Validate the response ID and use either `result` or `error` with code and message. Decode amount fields as integer shannons with `bigint`. On the wire `U64` and `U128` are nonnegative hexadecimal numeric strings with a `0x` prefix and the given bit limits. Hashes return 32-byte prefixed hex, public keys return compressed 33-byte unprefixed hex, and an outpoint is 36 bytes of prefixed Molecule hex. Timestamp fields on payments and invoices are Unix milliseconds. Invoice expiry, payment timeout, and the `expiry_time` invoice attribute are expressed in seconds. [Pinned CLI transport](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-cli/src/rpc_client.rs) · [Pinned wire encoding](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-json-types/src/serde_utils.rs)

| Method | Role | Native CKB lab request object | Response |
| --- | --- | --- | --- |
| `new_invoice` | Merchant | `{ amount: "0xf4240", currency: "Fibt", expiry: "0x258", description: "LessonLatch checkpoint" }` | `InvoiceResult` |
| `send_payment` | Learner | `{ invoice: "<encoded invoice>", max_fee_amount: "0x3e8", dry_run: false }` | `GetPaymentCommandResult` |
| `get_payment` | Learner | `{ payment_hash: "<hash>" }` | `GetPaymentCommandResult` |
| `get_invoice` | Merchant | `{ payment_hash: "<hash>" }` | `GetInvoiceResult` |
| `list_channels` | Either | `{}` or `{ pubkey: "<peer public key>" }` | `ListChannelsResult` |

### Input schemas

Optional parameters may be omitted or passed as `null`. For an ordinary merchant invoice, omit both `payment_hash` and `payment_preimage`. Fiber creates the preimage. `dry_run:true` asks the payer for a route and fee estimate without dispatching. The estimate reserves no liquidity. In `list_channels`, `include_closed:true` and `only_pending:true` are mutually exclusive. Pending listings can include records of failed openings. Select a channel ID locally from the returned list. [Pinned invoice types](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-json-types/src/invoice.rs) · [Pinned payment types](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-json-types/src/payment.rs) · [Pinned channel types](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-json-types/src/channel.rs)

```ts
type Hex = `0x${string}`;
type U64 = Hex;
type U128 = Hex;
type Hash256 = Hex;
type OutPoint = Hex;
type Pubkey = string;
type Currency = "Fibb" | "Fibt" | "Fibd";
type HashAlgorithm = "ckb_hash" | "sha256";
type CustomRecords = Record<Hex, Hex>;
type CkbScript = { code_hash: Hash256; hash_type: string; args: Hex };

interface NewInvoiceParams {
  amount: U128;
  currency: Currency;
  description?: string | null;
  payment_preimage?: Hash256 | null;
  payment_hash?: Hash256 | null;
  expiry?: U64 | null;
  fallback_address?: string | null;
  final_expiry_delta?: U64 | null;
  udt_type_script?: CkbScript | null;
  hash_algorithm?: HashAlgorithm | null;
  allow_mpp?: boolean | null;
  allow_trampoline_routing?: boolean | null;
}

interface HopHint {
  pubkey: Pubkey;
  channel_outpoint: OutPoint;
  fee_rate: U64;
  tlc_expiry_delta: U64;
}

interface SendPaymentCommandParams {
  target_pubkey?: Pubkey | null;
  amount?: U128 | null;
  payment_hash?: Hash256 | null;
  final_tlc_expiry_delta?: U64 | null;
  tlc_expiry_limit?: U64 | null;
  invoice?: string | null;
  timeout?: U64 | null;
  max_fee_amount?: U128 | null;
  max_fee_rate?: U64 | null;
  max_parts?: U64 | null;
  trampoline_hops?: Pubkey[] | null;
  keysend?: boolean | null;
  udt_type_script?: CkbScript | null;
  allow_self_payment?: boolean | null;
  custom_records?: CustomRecords | null;
  hop_hints?: HopHint[] | null;
  dry_run?: boolean | null;
}

type GetPaymentCommandParams = { payment_hash: Hash256 };
type InvoiceParams = { payment_hash: Hash256 };

interface ListChannelsParams {
  pubkey?: Pubkey | null;
  include_closed?: boolean | null;
  only_pending?: boolean | null;
}
```

`CkbScript.hash_type` is the string-valued `ScriptHashType` from CKB JSON-RPC types 1.2.1. It includes `type`, `data`, and the numbered data variants in the dependency. The lab's native payment path uses `null` for the UDT script. `CustomRecords` uses hex-encoded keys in the inclusive range 0–65,535 and byte-string hex values. The TypeScript aliases describe the shapes. The adapter would validate width, enum, and range constraints at runtime. [Pinned dependency version](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/Cargo.lock) · [CKB ScriptHashType](https://docs.rs/ckb-jsonrpc-types/latest/ckb_jsonrpc_types/enum.ScriptHashType.html)

### Response schemas

These are release-source result shapes. Fields such as the invoice address, invoice attributes, preimage, signature and custom records describe the wire contract and must be excluded from shared evidence and ordinary logs. `routers` exists only when the binary is compiled with debug assertions. A merchant `Received` invoice is unsettled. Only merchant `Paid` for the matching intent authorizes application fulfillment.

```ts
type PaymentStatus = "Created" | "Inflight" | "Success" | "Failed";
type InvoiceStatus = "Open" | "Cancelled" | "Expired" | "Received" | "Paid";

type InvoiceAttribute =
  | { final_htlc_timeout: U64 } | { final_htlc_minimum_expiry_delta: U64 }
  | { expiry_time: U64 } | { description: string } | { fallback_addr: string }
  | { udt_script: Hex } | { payee_public_key: Pubkey }
  | { hash_algorithm: HashAlgorithm } | { feature: string[] }
  | { payment_secret: string };

interface CkbInvoice {
  currency: Currency;
  amount: U128 | null;
  signature: string | null;
  data: { timestamp: U128; payment_hash: Hash256; attrs: InvoiceAttribute[] };
}

interface InvoiceResult {
  invoice_address: string;
  invoice: CkbInvoice;
}

interface GetInvoiceResult extends InvoiceResult {
  status: InvoiceStatus;
}

interface GetPaymentCommandResult {
  payment_hash: Hash256;
  payment_preimage: Hash256 | null;
  status: PaymentStatus;
  created_at: U64;
  last_updated_at: U64;
  failed_error: string | null;
  fee: U128;
  custom_records: CustomRecords | null;
  routers?: { nodes: { pubkey: Pubkey; amount: U128; channel_outpoint: OutPoint }[] }[];
}

type ChannelState =
  | { state_name: "ChannelReady" | "Stale" }
  | {
      state_name: "NegotiatingFunding" | "CollaboratingFundingTx"
        | "SigningCommitment" | "AwaitingTxSignatures" | "AwaitingChannelReady"
        | "ShuttingDown" | "Closed";
      state_flags: string;
    };

type TlcStatus =
  | { Outbound: "LocalAnnounced" | "Committed" | "RemoteRemoved"
      | "RemoveWaitPrevAck" | "RemoveWaitAck" | "RemoveAckConfirmed" }
  | { Inbound: "RemoteAnnounced" | "AnnounceWaitPrevAck" | "AnnounceWaitAck"
      | "Committed" | "LocalRemoved" | "RemoveAckConfirmed" };

interface Htlc {
  id: U64;
  amount: U128;
  payment_hash: Hash256;
  expiry: U64;
  forwarding_channel_id: Hash256 | null;
  forwarding_tlc_id: U64 | null;
  status: TlcStatus;
}

interface Channel {
  channel_id: Hash256;
  is_public: boolean;
  is_acceptor: boolean;
  is_one_way: boolean;
  channel_outpoint: OutPoint | null;
  pubkey: Pubkey;
  funding_udt_type_script: CkbScript | null;
  state: ChannelState;
  local_balance: U128;
  offered_tlc_balance: U128;
  remote_balance: U128;
  received_tlc_balance: U128;
  pending_tlcs: Htlc[];
  latest_commitment_transaction_hash: Hash256 | null;
  created_at: U64;
  enabled: boolean;
  tlc_expiry_delta: U64;
  tlc_fee_proportional_millionths: U128;
  shutdown_transaction_hash: Hash256 | null;
  failure_detail: string | null;
}

interface ListChannelsResult {
  channels: Channel[];
}
```

[Release invoice RPC](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-lib/src/rpc/invoice.rs) · [Release payment RPC](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-lib/src/rpc/payment.rs) · [Release channel RPC](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-lib/src/rpc/channel.rs)

## Proposed TypeScript adapter

The interface in Appendix A is the proposed application boundary. Its methods are `createInvoice`, `submitPayment`, `getPayment`, `getMerchantInvoice`, and `getChannelBalance`. It binds separate payer and merchant transports, maps wire hex to `bigint`, and distinguishes a found or explicitly missing record from an unavailable observation. Keep the adapter limited to Fiber I/O. The purchase service owns authenticated users, prices, idempotency, budget reservations, and access grants.

## Proposed local Next.js connection

The verified access path is `docker compose exec -T <role> fnn-cli ...`; the command executes in the selected node's network namespace. Host loopback and a different container's loopback cannot address the Fiber process. Compose DNS names resolve to container interfaces, so they do not make this loopback-only RPC reachable either.

For a host-based local Next.js development server, use a separate trusted worker on the Docker host and a loopback-only, authenticated application endpoint or OS-local IPC. Its narrow operations map to fixed Fiber methods and the two known Compose services. The worker can use the verified CLI transport during the demo. Execute with a fixed executable and argument array, with no shell or client-controlled command fragments. Keep Docker authority in the worker process. Next.js Route Handlers validate the user and purchase intent, use server-only credentials, and return sanitized purchase status. Prevent browser access to the worker with authentication and appropriate origin checks. Keep raw RPC, the Docker socket, invoice strings, and payment material out of the public interface. [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers)

If a later implementation needs persistent HTTP connections, review a role-bound helper in each Fiber network namespace. That helper can reach its node's loopback RPC and expose a narrow, authenticated application protocol to the worker over a private link. Preserve the existing RPC listener and port bindings. This variant requires a reviewed infrastructure change and has not been tested in the lab.

## Proposed Vercel connection

Use Vercel-hosted Next.js Route Handlers for authenticated purchase requests and status reads. Host durable application state in managed Postgres and keep the local Fiber worker running beside the Docker nodes. Use the same worker logic for local Next.js and the hosted demo.

```mermaid
flowchart LR
  B[Browser] --> A[Vercel Next.js API]
  A --> D[(Postgres intents and jobs)]
  W[Trusted local worker] -->|Outbound authenticated HTTPS| A
  W -->|Container-local RPC| L[Learner Fiber node]
  W -->|Container-local RPC| M[Merchant Fiber node]
  A -->|Verified settlement transaction| D
```

The worker initiates outbound HTTPS to claim, heartbeat, and complete scoped jobs. The hosted app accepts only bounded operations tied to a stored intent and a leased job. Use a dedicated revocable worker identity, short-lived or rotated credentials, lease ownership with a fencing token, and idempotent result submission. Sanitize logs and alert when the worker heartbeat is stale. The browser and the hosted server never need access to the local Docker daemon, wallet keys, public RPC forwarding, or an inbound tunnel. Job claims and worker results travel through server-only endpoints. Use request handlers for short transactions and polling for status, with the durable job state carrying the workflow across request lifetimes. [Vercel Functions](https://vercel.com/docs/functions) · [Vercel Storage](https://vercel.com/docs/storage)

## Current liquidity and proposed demo amounts

Rechecked on 11 December 2026 at 15:21:19–21 UTC. The channel was enabled, private and `ChannelReady` on both nodes with no pending TLCs.

| View | Local spendable | Remote spendable |
| --- | ---: | ---: |
| Learner | 99.99 CKB (9,999,000,000 shannons) | 0.01 CKB (1,000,000 shannons) |
| Merchant | 0.01 CKB (1,000,000 shannons) | 99.99 CKB (9,999,000,000 shannons) |

The 300 CKB funding output includes reserves. Use the local spendable balance on the payer's view for direction-specific liquidity checks. The current demo is learner to merchant. Running a route quote before dispatch checks viability but does not reserve the route.

| Demo operation | Proposed price | Status |
| --- | ---: | --- |
| Free preview or replay of a purchased checkpoint | 0 CKB | Application entitlement behavior to implement |
| First checkpoint | 0.01 CKB, 1,000,000 shannons | Amount and payment path verified by the lab |
| Second checkpoint | 0.02 CKB, 2,000,000 shannons | Proposed amount for progressive purchase |
| Third checkpoint | 0.03 CKB, 3,000,000 shannons | Proposed amount for progressive purchase |

All three paid examples total 0.06 CKB before fees. Use the approved product prices and spending policy when supplied to implementation. A dry run immediately before each live demo checks liquidity and fee under current conditions. Keep the demonstration fee cap and user spending policy separate.

## Proposed persistent reconciliation

1. Record an immutable order snapshot and stable client idempotency key in Postgres. Enforce database uniqueness within the appropriate user scope and also enforce unique ownership of each settled payment hash. Use one active dispatch per payer initially, including across worker processes.
2. Reserve the authoritative amount plus the allowed fee cap under the user's spending limit in a database transaction. Insert the worker job in the same transaction. Claim work with a time-bound lease and fencing token. Use bounded retry scheduling with jitter and monitor long-lived jobs.
3. Create an ordinary merchant invoice and persist its hash, order binding, amount, currency, merchant identity, and expiry before returning or dispatching it. Keep the encoded invoice private if it needs durable storage. If invoice creation times out before a hash is known, record uncertain issuance. Avoid automatic replacement until the unknown invoice is reconciled or its possible validity window has elapsed. An unknown invoice should never have been exposed to a payer.
4. Persist a dispatch attempt and expected hash before invoking the learner. If the worker crashes after the RPC call or the request times out, resume by reading `get_payment` and merchant `get_invoice` for the same hash. Do not immediately resubmit or issue a replacement. Persist the error category and next check time without storing raw RPC payloads. An RPC error or single missing read is insufficient to prove no payment occurred.
5. Treat payer `Created` or `Inflight`, merchant `Received`, and ambiguous responses as unresolved. Retain the reservation while reconciling. For a valid merchant `Paid` observation, confirm the expected hash, exact price, native currency, and trusted merchant identity. In a single database transaction, record settlement, apply purchase credit, and grant entitlement once. If the payer fee is still unknown, keep the fee reservation until it can be reconciled. A confirmed terminal non-settlement can release the remaining reservation. Escalate conflicting observations or prolonged ambiguity for review.
6. On restart, reclaim expired leases and resume open, in-flight, uncertain, and fee-pending intents. The handler can return a pending order ID while work continues. Prevent stale workers from committing results after lease reassignment. Use database constraints and conditional writes to make repeated delivery safe under races.

Persist an audit trail with the order, payer role, merchant identity, hash, independent observation times, sanitized status transitions, fee, lease generation, and disposition of purchase credit and access. Validate crash points before dispatch, after dispatch, after merchant `Paid`, and immediately after the settlement database commit.

## Limitations and integration dependencies

| Area | Verified or outstanding |
| --- | --- |
| Direct payment and replay | One private native CKB payment and same-hash duplicate rejection before and after recreation were verified. Application-level concurrent dispatch, conflicting observations, and recovery after an in-flight worker crash remain untested. |
| Infrastructure | Both nodes are local, and the hosted demo depends on Docker Desktop, the machine staying awake, the trusted local worker, outbound networking, and Pudge availability. Hosted routes, worker identity, durable store, and alerting are proposed. |
| Funds and channel direction | Only the two demonstration wallets and one channel are in scope. Multi-user funding, merchant onboarding, routed payments, withdrawals, and wider liquidity management need separate validation. |
| Transport and custody | Fiber RPC is local-only. The demo learner node controls its Testnet wallet. Any future user-controlled wallet or other custody model requires a product and security decision. Validate app authentication, access control, budget enforcement, and safe worker credentials before exposing a demo purchase route. |
| Version and operational recovery | The image's exact build provenance remains unresolved. Upstream response decoding failed once through the primary Pudge endpoint. Track the pinned image, both verified upstream endpoints, and preserve the four sensitive Docker volumes. Channel recovery from lost storage, encrypted backups and restores, and a primary RPC outage during payment were outside the verified lab. |
| Product features | Exactly-once entitlement and Learn-to-Own credit, free replay, spending limits, and checkpoint catalog behavior are proposed application work. Fiber settlement alone supplies no entitlement record. |

## Full sanitized source appendices

The four lab files are reproduced in full as fenced text. Relative links in the copied Markdown are relative to the original files under `infrastructure/fiber`.

### Appendix A — `infrastructure/fiber/INTEGRATION.md`

~~~~markdown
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
~~~~


### Appendix B — `infrastructure/fiber/payment-evidence.json`

~~~~json
{
  "schema_version": 1,
  "lab": "LessonLatch Fiber Payment Lab",
  "observed_date_utc": "2026-12-11",
  "amount_encoding": "base-10 shannon strings; 100000000 shannons per CKB",
  "network": {
    "ckb": "Pudge",
    "fiber_invoice_currency": "Fibt",
    "genesis_hash": "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606",
    "primary_ckb_rpc": "https://testnet.ckbapp.dev/",
    "effective_ckb_rpc": "https://testnet.ckb.dev/"
  },
  "fiber": {
    "release": "v0.10.1",
    "reference_commit": "d9b6bbd74faf5b168244e3ddea5b6762a04e0a71",
    "binary_commit_description": "d9b6bbd-dirty 2026-11-14",
    "binary_build_provenance": "unresolved",
    "image_tag": "fiber:local",
    "image_id": "sha256:f20c9fe0c372f0160eb93d285528b067d1eac1cad5208bf6902345f212ce1e73",
    "image_platform": "linux/amd64",
    "compose_version": "v5.6.1",
    "compose_files": [
      "compose.yml",
      "compose.ckb-fallback.yml"
    ],
    "config_sha256": {
      "compose.yml": "55737a8bbd03cbe33065480da1318c901853c2cb922fbbadea380375e614f35e",
      "compose.ckb-fallback.yml": "9d8926c868856d74efa80c10a8ae0aed12211fab232b91b0a0f1e1aa6831c6c6",
      "testnet.yml": "0e9a07b20f4cce4b065fcc625ab429f4d33aeae4b087fa07da1e74e4411146b7",
      "node.sh": "f2e8210483acb23b98bb393a72401c8b378daad2b7403fe79f7871f2f36bc1e2",
      "Start-FiberLab.ps1": "1437ee5786042015cf16012a9784952908349814f90b35c93347df5b95507db0"
    }
  },
  "channel": {
    "temporary_id": "0x964020720f5ccc0accecc7770aefb79dc2f83b942b74646674ce8535dbcd0898",
    "id": "0x31981325e248876bca6621030911fdf7de492056f7512e49fb65c6605594dee7",
    "public": false,
    "asset": "CKB",
    "state_by_node": {
      "learner": "ChannelReady",
      "merchant": "ChannelReady"
    },
    "both_ready_observed_at_utc": "2026-12-11T14:54:22.1742067Z",
    "funding": {
      "transaction_hash": "0x6c3883a193485b811b179516de4669b3da386d21aafdde0de703a6aabcaec5a9",
      "output_index": 0,
      "outpoint_hex": "0x6c3883a193485b811b179516de4669b3da386d21aafdde0de703a6aabcaec5a900000000",
      "block_height": 23353129,
      "block_hash": "0x3cf2fef7378d78b905b7b01a78041e6989504bf81cfada8c6d8d237ce16bf15d",
      "block_timestamp_utc": "2026-12-11T14:53:38.879Z",
      "status": "committed",
      "output_capacity_shannons": "30000000000",
      "contribution_shannons": {
        "learner": "20000000000",
        "merchant": "10000000000"
      },
      "fee_shannons": "710",
      "fee_method": "sum resolved input capacities minus sum output capacities",
      "fee_share_shannons": {
        "learner": "464",
        "merchant": "246"
      },
      "previous_inputs": [
        {
          "role": "learner",
          "transaction_hash": "0x8ad278c3241e85e494c5fd59d7ea2195c6b7ab2be0d90b5235cb3cd268155448",
          "output_index": 0,
          "capacity_shannons": "1000000000000",
          "confirmations_at_prefunding_check": 10
        },
        {
          "role": "merchant",
          "transaction_hash": "0xfaf6bc2bb1d4a1af8f566fd093d5008e2447c1cf2345cccef8ecc1a95e10563a",
          "output_index": 0,
          "capacity_shannons": "1000000000000",
          "confirmations_at_prefunding_check": 5
        }
      ],
      "confirmed_by": [
        {
          "rpc": "https://testnet.ckbapp.dev/",
          "observed_at_utc": "2026-12-11T15:01:50.4936579Z"
        },
        {
          "rpc": "https://testnet.ckb.dev/",
          "observed_at_utc": "2026-12-11T15:01:51.6242062Z"
        }
      ]
    },
    "spendable_balances": {
      "before": {
        "learner": {
          "local_shannons": "10000000000",
          "remote_shannons": "0",
          "pending_tlcs": 0
        },
        "merchant": {
          "local_shannons": "0",
          "remote_shannons": "10000000000",
          "pending_tlcs": 0
        }
      },
      "after": {
        "learner": {
          "local_shannons": "9999000000",
          "remote_shannons": "1000000",
          "pending_tlcs": 0
        },
        "merchant": {
          "local_shannons": "1000000",
          "remote_shannons": "9999000000",
          "pending_tlcs": 0
        }
      }
    }
  },
  "payment": {
    "hash": "0x9cbeed23540f5dda4acce616cc154820936029d13e3bcb53a3bc0b6affd768a4",
    "amount_shannons": "1000000",
    "routing_fee_shannons": "0",
    "quoted_routing_fee_shannons": "0",
    "payer": {
      "method": "get_payment",
      "status": "Success"
    },
    "merchant": {
      "method": "get_invoice",
      "status_before_submission": "Open",
      "status": "Paid",
      "verified_hash_amount_currency": true
    },
    "submitted_at_utc": "2026-12-11T14:54:33.8041892Z",
    "merchant_paid_first_observed_at_utc": "2026-12-11T14:54:34.9214903Z",
    "duration_ms": {
      "submit_to_merchant_paid_observed": 1104,
      "submit_to_payer_success_observed": 1631,
      "payer_record_created_to_last_updated": 83
    },
    "observation_clock": "local monotonic stopwatch including CLI and RPC overhead"
  },
  "checks": [
    {
      "scenario": "malformed_invoice_dry_run",
      "result": "rejected",
      "cli_exit": 1,
      "rpc_code": -32000
    },
    {
      "scenario": "no_route_before_funding_dry_run",
      "result": "rejected",
      "cli_exit": 1
    },
    {
      "scenario": "merchant_cancel_open_invoice",
      "result": "Cancelled"
    },
    {
      "scenario": "expired_invoice_dry_run_before_and_after_funding",
      "result": "rejected",
      "merchant_status": "Expired",
      "cli_exit": 1
    },
    {
      "scenario": "insufficient_liquidity_dry_run",
      "result": "rejected",
      "requested_shannons": "10100000000",
      "payer_local_shannons": "9999000000",
      "merchant_invoice_status_before_cancellation": "Open",
      "cli_exit": 1
    },
    {
      "scenario": "duplicate_before_container_recreation",
      "result": "rejected",
      "cli_exit": 1,
      "payer_session_unchanged": true,
      "balances_unchanged": true
    },
    {
      "scenario": "container_recreation",
      "result": "passed",
      "identities_channel_and_receipts_persisted": true,
      "balances_unchanged": true
    },
    {
      "scenario": "duplicate_after_container_recreation",
      "result": "rejected",
      "cli_exit": 1,
      "balances_unchanged": true
    }
  ],
  "primary_funding_attempt": {
    "result": "closed",
    "funding_rpc_attempts": 5,
    "error_summary": "CKB RPC error decoding response body",
    "payout_inputs_still_live_after_failure": true
  }
}
~~~~


### Appendix C — `infrastructure/fiber/README.md`

~~~~markdown
# LessonLatch Fiber Payment Lab

This lab uses two independent Fiber v0.10.1 nodes on CKB Pudge. See [the progress log](PROGRESS.md) for observed results. Run the following commands from `C:\Users\USER\learnflow\infrastructure\fiber` in Windows PowerShell.

## Handover and preservation

The working lab runs with `compose.yml` and `compose.ckb-fallback.yml` under Compose project `lessonlatch-fiber`. Both services use the same `fiber:local` image ID recorded in [the progress log](PROGRESS.md) and [sanitized evidence](payment-evidence.json). The `node.sh` and `testnet.yml` binds are read-only. Peer traffic uses the Compose network, and RPC binds to container loopback without publishing either port to the host.

| Role | Persistent data volume | Read-only password volume |
| --- | --- | --- |
| Learner | `lessonlatch-fiber_learner-data` | `lessonlatch-fiber-learner-password` |
| Merchant | `lessonlatch-fiber_merchant-data` | `lessonlatch-fiber-merchant-password` |

For a read-only check of the funded lab, use `docker compose -f compose.yml -f compose.ckb-fallback.yml ps` plus the role-specific `info`, `list_channels`, `get_payment`, and `get_invoice` queries below. Preserve the four volumes, current image, and funded channel until the operator approves a change. See [the integration handover](INTEGRATION.md) for the RPC contract, proposed adapter, and application acceptance tests.

## Start and identify both nodes

Use the local `fiber:local` image and existing ignored `learner/ckb/key` and `merchant/ckb/key` files. `Start-FiberLab.ps1` copies the keys into separate local data volumes on first setup. It generates a separate random password per node inside Docker. The running clients load their passwords from read-only volumes and receive no passwords through Compose environment declarations. Keep the data and password volumes together when restoring a node. Use `docker compose stop` to pause the lab and retain its data.

```powershell
docker compose config --quiet
.\Start-FiberLab.ps1
docker compose ps

function Invoke-Fiber {
    param([string]$Role, [string[]]$RpcArgs)
    $saved = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $json = docker compose exec -T $Role fnn-cli --color never -o json --raw-data @RpcArgs 2>&1
        if ($LASTEXITCODE -ne 0) { throw "Fiber RPC failed on $Role." }
        if ($json) {
            try { ($json -join "`n") | ConvertFrom-Json -ErrorAction Stop }
            catch { throw "Fiber RPC returned invalid JSON on $Role." }
        }
    } finally { $ErrorActionPreference = $saved }
}

$learner = Invoke-Fiber learner @('info')
$merchant = Invoke-Fiber merchant @('info')
$learner, $merchant | Select-Object version, pubkey, chain_hash
```

Compare both nodes' `default_funding_lock_script.args` to the [verified wallets](PROGRESS.md), confirm the public keys differ, and check both chain hashes against the Pudge genesis hash in the log. RPC listens only inside each container on IPv4 loopback. Use `docker compose exec` for RPC access. Connect via the shared private Docker network and confirm both directions.

```powershell
if ($merchant.pubkey -notin (Invoke-Fiber learner @('peer','list_peers')).peers.pubkey) {
    $null = Invoke-Fiber learner @('peer','connect_peer','--address','/dns4/merchant/tcp/8228')
}
Invoke-Fiber learner @('peer','list_peers')
Invoke-Fiber merchant @('peer','list_peers')
```

Peer initialization can take a few seconds. Recheck both lists before opening a channel. [Fiber v0.10.1 CLI](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-cli/README.md)

## Fund the wallets

Submit each receiving address on the faucet and complete its human verification. Request 300 CKB for the learner and 200 CKB for the merchant if the faucet lets you choose the amount. Wait for the payouts to confirm. [Nervos Pudge Faucet](https://faucet.nervos.org/)

| Role | Testnet address |
| --- | --- |
| Learner | `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqw9kfve8sanfeytl2czql7dx2mg73k23cs98vceg` |
| Merchant | `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqffasrhcq8pwnajvy4uqwlml29xrfr9x2qhly3rc` |

```powershell
$ckb = 'C:\Users\USER\tools\ckb-cli\ckb-cli_v2.0.0_x86_64-pc-windows-msvc\ckb-cli.exe'
$ckbRpc = 'https://testnet.ckbapp.dev/'
foreach ($node in $learner, $merchant) {
    & $ckb --url $ckbRpc wallet get-capacity --lock-arg $node.default_funding_lock_script.args
    if ($LASTEXITCODE -ne 0) { throw 'CKB balance query failed.' }
}
```

## Open and confirm a private channel

With confirmed funds and both peers connected, propose a private channel with 200 CKB from the learner. Fiber v0.10.1 deducted the learner's 100 CKB reserve before evaluating the peer's advertised amount. The proposal stayed pending at the configured auto-accept threshold. Check active and pending records before opening a channel. A closed failed record can remain visible. For a retry, first verify the previous funding transaction did not commit and its inputs are still live.

```powershell
foreach ($role in 'learner','merchant') {
    Invoke-Fiber $role @('channel','list_channels')
    Invoke-Fiber $role @('channel','list_channels','--only-pending','true')
}
$opened = Invoke-Fiber learner @(
    'channel','open_channel','--pubkey',$merchant.pubkey,
    '--funding-amount','20000000000','--public','false'
)
$opened | Select-Object temporary_channel_id
```

Find the merchant's inbound proposal by temporary ID. If it remains in `NegotiatingFunding` with zero merchant local balance and no outpoint, verify the learner public key and manually accept the matching proposal with 100 CKB.

```powershell
$pending = (Invoke-Fiber merchant @('channel','list_channels','--only-pending','true')).channels |
    Where-Object channel_id -eq $opened.temporary_channel_id
if ($pending.pubkey -eq $learner.pubkey -and $pending.is_acceptor -and
    $pending.is_public -eq $false -and $pending.state.state_name -eq 'NegotiatingFunding' -and
    $pending.local_balance -eq '0x0' -and -not $pending.channel_outpoint) {
    $accepted = Invoke-Fiber merchant @(
        'channel','accept_channel','--temporary-channel-id',$opened.temporary_channel_id,
        '--funding-amount','10000000000'
    )
    $accepted | Select-Object channel_id
}
```

Poll `list_channels` on both sides until the same final `channel_id` and `channel_outpoint` appear with both `state.state_name` values equal to `ChannelReady`. Check that the entries refer to the two lab peers and `is_public` is false. Keep the temporary ID for diagnosing opening and the final ID for payment evidence. One CKB is 100,000,000 shannons. The payment below uses 1,000,000 shannons (0.01 CKB).

For independent chain evidence, extract the first 32 bytes from the hex-encoded `channel_outpoint` as the transaction hash. The next four bytes are the output index in little-endian order. Query CKB `get_transaction` with that hash and require `tx_status.status` to equal `committed`. Record the block hash and outpoint. To measure the on-chain funding fee, sum input capacities by resolving their previous outpoints and subtract total output capacity.

### Recover from a CKB RPC funding failure

The first attempt closed after five funding RPC response-decoding errors on the default endpoint. Verify the failed attempt is closed and both funding inputs remain live before retrying. The following command applies the alternate Pudge RPC to already-provisioned nodes using the same volumes. Verify its block-zero hash against the logged Pudge genesis hash. Reconnect and check both peer lists before continuing. Use both Compose files for subsequent `up` operations when keeping this endpoint active. [Nervos public RPC documentation](https://docs.nervos.org/docs/getting-started/rpcs)

```powershell
docker compose -f compose.yml -f compose.ckb-fallback.yml config --quiet
docker compose -f compose.yml -f compose.ckb-fallback.yml up -d --wait --wait-timeout 100
$ckbRpc = 'https://testnet.ckb.dev/'
```

## Pay the merchant and check settlement

Record each node's `local_balance`, `remote_balance`, and pending TLC count for the ready channel. Create a short-lived native `Fibt` invoice with an automatically generated preimage. Keep the invoice and full RPC responses in memory. Export only selected public fields.

```powershell
$issued = Invoke-Fiber merchant @(
    'invoice','new_invoice','--currency','Fibt','--amount','1000000',
    '--expiry','600','--description','LessonLatch checkpoint'
)
$hash = $issued.invoice.data.payment_hash
$before = Invoke-Fiber merchant @('invoice','get_invoice','--payment-hash',$hash)
if ($before.status -ne 'Open') { throw 'Invoice is not open.' }

$quote = Invoke-Fiber learner @(
    'payment','send_payment','--invoice',$issued.invoice_address,'--dry-run','true'
)
$quote | Select-Object payment_hash, fee
$submittedUtc = [DateTime]::UtcNow
$clock = [Diagnostics.Stopwatch]::StartNew()
$sent = Invoke-Fiber learner @('payment','send_payment','--invoice',$issued.invoice_address,'--max-fee-amount','1000')
if ($sent.payment_hash -ne $hash) { throw 'Payment hash mismatch.' }
```

Submit once. If submission times out, query the known invoice hash on both nodes before considering another attempt. Poll the queries below until the learner reports `Success` and the merchant reports `Paid`. For a success claim, confirm the learner and merchant hashes match, the merchant amount is `0xf4240` shannons, and the currency is `Fibt`. Record the actual routing `fee` from the learner and the elapsed stopwatch time when each status first appears. Record the payer's internal duration separately by subtracting the hex millisecond timestamps `created_at` and `last_updated_at`. Once both sides have zero pending TLCs, reread both channel balances and verify the amount moved. The CKB funding transaction is the chain evidence. The checkpoint payment settles on Fiber.

```powershell
$payer = Invoke-Fiber learner @('payment','get_payment','--payment-hash',$hash)
$receipt = Invoke-Fiber merchant @('invoice','get_invoice','--payment-hash',$hash)
$payer | Select-Object payment_hash, status, fee
[pscustomobject]@{
    payment_hash = $receipt.invoice.data.payment_hash
    status       = $receipt.status
    amount_hex   = $receipt.invoice.amount
    currency     = $receipt.invoice.currency
    observed_utc = [DateTime]::UtcNow.ToString('o')
}
```

## Reproduce payment failure checks and verify persistence

- Submit the literal `not-a-fiber-invoice` with `send_payment --invoice ... --dry-run true` and require an invalid-invoice error.
- Before there is a usable channel, create a separate valid merchant invoice and require the learner's dry run to report no route. Read its initial `Open` status, cancel it by hash using `cancel_invoice`, then verify merchant status `Cancelled` using `get_invoice`.
- Create a separate one-second merchant invoice with `--expiry 1`. After two seconds, require merchant status `Expired` and a learner dry-run rejection for expiry.
- With the channel ready, create a separate invoice that exceeds the learner's available channel balance. Require the learner's dry run to fail for lack of route or liquidity. Verify it remains `Open`, cancel it, and reread both channel balances.
- After the original payment is verified as `Paid`, record both channel balances and submit the same invoice to the learner once more. Verify the duplicate rejection, original payer session, merchant `Paid` status, and unchanged balances.
- With no pending TLCs, run `docker compose -f compose.yml -f compose.ckb-fallback.yml up -d --force-recreate --wait --wait-timeout 100 learner merchant` when using the fallback. Verify both container IDs changed. Recheck the Fiber identities, peer connection, channel ID, funding outpoint, both channel balances, payer `Success`, and merchant `Paid`. Replay before invoice expiry to verify duplicate rejection survived recreation. Omit the fallback file when using the primary endpoint. Keep preimages, payment secrets, and encoded invoices out of the report.

[Release-specific JSON-RPC documentation](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-lib/src/rpc/README.md)
~~~~


### Appendix D — `infrastructure/fiber/PROGRESS.md`

~~~~markdown
# Fiber Payment Lab progress log

Updated 2026-12-11 (Africa/Lagos). The lab is running in `C:\Users\USER\learnflow\infrastructure\fiber`.

## Environment and release

- Windows PowerShell 5.1 successfully ran the launcher. Node.js reported `v22.23.3`, npm `10.9.9`, Docker Compose `v5.6.1`, and CKB CLI `2.0.0`. Docker Desktop's WSL 2 distribution was running.
- `git describe --tags --exact-match` and `git rev-parse HEAD` in the official checkout reported `v0.10.1` and `d9b6bbd74faf5b168244e3ddea5b6762a04e0a71`. The checkout was clean when inspected. The reused image ID was `sha256:f20c9fe0c372f0160eb93d285528b067d1eac1cad5208bf6902345f212ce1e73`. Both binaries reported `0.10.1`. FNN's embedded build string is `d9b6bbd-dirty 2026-11-14`, so the exact build inputs cannot be verified from the version string.
- The bundled entrypoint shebang ends in CRLF. Linux returned an execution error through tini. The Compose wrapper invokes the existing FNN binary directly with explicit `-d` and `-c` paths. The image was reused without a rebuild. [Fiber v0.10.1 release](https://github.com/nervosnetwork/fiber/releases/tag/v0.10.1) · [Dockerfile and entrypoint at the release commit](https://github.com/nervosnetwork/fiber/tree/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/docker)

## Git exclusions and wallet verification

- `git ls-files` returned no entries. `git check-ignore -v` matched both node directories for the four key and export paths.
- `ckb-cli util key-info --privkey-path <path> --local-only --output-format json` derived the expected public lock argument from both the retained key and the temporary export for each wallet. Removed only the two exact `exported-key` paths after verifying both pairs. The original keys remain in their ignored directories.
- Runtime onboarding read each original key through its own read-only bind mount in a one-shot container. FNN migrated the volume copy to its encrypted format. Both running nodes use separate data and password volumes. The password files are mode `0600`, and their mounts are read-only in the running containers. Docker administrators can access the volumes, so treat data and password volume backups as secrets.

## Node health and RPC scope

`docker compose config --quiet` passed. Both services passed their `fnn-cli info` health check. Runtime inspection showed an empty host port-binding map for both containers. The RPC socket on each was `127.0.0.1:8227`. Both nodes reported the same Pudge genesis hash returned independently by CKB `get_block_hash("0x0")` at `https://testnet.ckbapp.dev/`.

| Role | Fiber public key | CKB funding lock argument |
| --- | --- | --- |
| Learner | `03568bbe48ef613d5562fd83d597562d54eccbca860a3edc92bdf28a2f74def7a2` | `0xc5b25993c3b34e48bfab0207fcd32b68f46ca8e2` |
| Merchant | `03736364e1145f718f043bc8bbea00dda9db4f470fcd8302f3267cd5a6d765e8b8` | `0x29ec077c00e174fb2612bc03bfbfa8a61a465328` |

Pudge genesis hash is `0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606`.

## Peer connectivity and persistence

`connect_peer` from learner to `/dns4/merchant/tcp/8228` succeeded. Each node's `list_peers` independently identified the other. Restarting both containers preserved both Fiber identities and restored healthy RPC. The peer was absent from the immediate post-restart queries. The local connect command restored connectivity, and both peer lists were verified again.

## Funding and channel readiness

Before the faucet claims, both wallets held 0 CKB. After the claims, each wallet held one committed, live, untyped cell worth 10,000 CKB. The funding check confirmed the Pudge genesis and the node funding lock arguments, enumerated live cells with `get_cells`, and independently checked `get_transaction` and `get_live_cell`. Each wallet had sufficient capacity for its contribution, fee, and change output.

| Wallet | Faucet transaction, output 0 | CKB available before funding | Confirmations at first check |
| --- | --- | ---: | ---: |
| Learner | `0x8ad278c3241e85e494c5fd59d7ea2195c6b7ab2be0d90b5235cb3cd268155448` | 10,000 | 10 |
| Merchant | `0xfaf6bc2bb1d4a1af8f566fd093d5008e2447c1cf2345cccef8ecc1a95e10563a` | 10,000 | 5 |

The first opening used `https://testnet.ckbapp.dev/`. The learner proposed 200 CKB, which Fiber reported as 100 CKB of spendable liquidity after its reserve. The merchant had a pending proposal, so it called `accept_channel` with 100 CKB. Its funding RPC returned `error decoding response body` on all five attempts and Fiber closed channel `0x65c7fe8ee859c4a74861f1236dd9c37f9edcab9404e2bd61b32950c031969b60`. Both faucet inputs were still live when queried through both Pudge endpoints.

The second opening used the verified fallback `https://testnet.ckb.dev/` through `compose.ckb-fallback.yml`. The Compose base still defaults to the original endpoint. The learner proposed 200 CKB and the merchant manually accepted with 100 CKB. Both nodes reported the same private native CKB channel as `ChannelReady` at 14:54:22 UTC. [Nervos public RPC documentation](https://docs.nervos.org/docs/getting-started/rpcs)

| Evidence | Observed value |
| --- | --- |
| Temporary channel ID | `0x964020720f5ccc0accecc7770aefb79dc2f83b942b74646674ce8535dbcd0898` |
| Final channel ID | `0x31981325e248876bca6621030911fdf7de492056f7512e49fb65c6605594dee7` |
| CKB funding hash | `0x6c3883a193485b811b179516de4669b3da386d21aafdde0de703a6aabcaec5a9` |
| Funding output | Index 0, 300 CKB, independently verified live |
| Funding block | 23,353,129, `0x3cf2fef7378d78b905b7b01a78041e6989504bf81cfada8c6d8d237ce16bf15d` |
| Chain transaction status | `committed` at block timestamp 2026-12-11 14:53:38.879 UTC. Confirmed through both Pudge RPC endpoints. |
| Funding fee | 710 shannons (0.00000710 CKB), calculated as input capacity minus output capacity |
| Learner change output | Index 1, 9,799.99999536 CKB, implying a contribution to the fee of 464 shannons |
| Merchant change output | Index 2, 9,899.99999754 CKB, implying a contribution to the fee of 246 shannons |

## Payment and independent settlement

The merchant created an ordinary `Fibt` invoice. Merchant `get_invoice` returned `Open` before dispatch. The learner's dry run quoted a zero routing fee, and one live submission returned `Created`. Independent queries then returned learner `Success` and merchant `Paid` with the same hash, currency, and amount.

| Evidence | Observed value |
| --- | --- |
| Fiber payment hash | `0x9cbeed23540f5dda4acce616cc154820936029d13e3bcb53a3bc0b6affd768a4` |
| Amount | 1,000,000 shannons (0.01 CKB) |
| Fiber routing fee | 0 shannons |
| Payment submission | 2026-12-11 14:54:33.804 UTC |
| Merchant `Paid` first observed | 2026-12-11 14:54:34.921 UTC |
| Elapsed from submission to observed merchant `Paid` | 1,104 ms on a local stopwatch, including CLI and RPC overhead |
| Elapsed from submission to observed learner `Success` | 1,631 ms on the same stopwatch |
| Duration reported by payer session timestamps | 83 ms from `created_at` to `last_updated_at` |

| Node channel view | Local before | Remote before | Local after | Remote after |
| --- | ---: | ---: | ---: | ---: |
| Learner | 100.00 CKB | 0.00 CKB | 99.99 CKB | 0.01 CKB |
| Merchant | 0.00 CKB | 100.00 CKB | 0.01 CKB | 99.99 CKB |

Both balances reconciled with zero pending TLCs. The balance columns show spendable channel liquidity. The on-chain funding output also includes each side's reserved capacity.

## Duplicate-payment prevention and persistence

A second live submission of the same invoice was rejected because the learner already had a successful payment for its hash. CLI exit code was 1. The payer's creation and update timestamps and fee were unchanged. The learner stayed `Success`, the merchant stayed `Paid`, and both channel snapshots were unchanged.

Ran `docker compose -f compose.yml -f compose.ckb-fallback.yml up -d --force-recreate --wait --wait-timeout 100 learner merchant`. Both container IDs changed. Both Fiber identities, the peer connection, the ready channel, the funding outpoint, and all settled balances were verified again. The payer's original session and merchant's paid invoice persisted. A replay after recreation was also rejected with exit code 1, and both channel snapshots remained unchanged.

## Payment failure checks

| Scenario | Observed |
| --- | --- |
| Malformed invoice, learner dry run | RPC error `-32000`, invoice invalid, CLI exit 1 |
| Valid open invoice before channel funding | Learner dry run reported no route, CLI exit 1 |
| Merchant cancels an open invoice | Merchant `get_invoice` returned `Cancelled` |
| Expired invoice before and after channel funding | Merchant reported `Expired`. Learner dry run rejected the expired invoice with CLI exit 1. |
| 101 CKB quote against 99.99 CKB available | Learner dry run rejected the route with CLI exit 1. Merchant invoice remained `Open` until explicitly cancelled. Balances were unchanged. |
| Previously paid invoice, live replay before and after recreation | Learner rejected both duplicate submissions with CLI exit 1. Merchant remained `Paid` and balances stayed unchanged. |

## Final handover verification

A read-only check reconfirmed healthy services, empty host port bindings, both named data and password mounts, the original private `ChannelReady` channel, zero pending TLCs, and learner `Success` plus merchant `Paid`. Both CKB RPC endpoints independently returned the same committed funding hash, block hash, and 300 CKB output at 15:01:50–51 UTC on 2026-12-11. The effective endpoint is `https://testnet.ckb.dev/` on both nodes. [Sanitized payment evidence](payment-evidence.json)

The `learnflow` repository had zero tracked or staged files and zero commits at handover. `git check-ignore` covered every file under the learner and merchant bootstrap directories. Their testnet configs and original keys remain ignored. Runtime node databases and passwords reside in named Docker volumes outside the Git worktree. The evidence file and handover documents contain public transaction identifiers and selected observations.

### Dirty build marker

The local official checkout is clean at the exact v0.10.1 commit. The build script embeds `git describe --dirty --always --match __EXCLUDE__ --abbrev=7` and the commit date. The running binary still reports `d9b6bbd-dirty 2026-11-14`. The image was created on 2026-12-11 at 12:08:30 UTC and has no OCI revision label. The runtime stage does not retain the source checkout.

The upstream Dockerfile copies the filtered build context. `.dockerignore` omits tracked trees, including `docs`, `tests`, and `.github`, so Git in the builder can see missing tracked files even when the Windows checkout is clean. This is a plausible source of the marker. The image alone cannot establish which files differed at build time. The bundled entrypoint's SHA-256 matches the Windows checkout's bytes, including its CRLF shebang. Git normalizes that checkout file to the release blob. This explains the runtime wrapper workaround, while the exact build snapshot remains unverified. [Build script](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-lib/src/build.rs) · [Dockerfile](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/docker/Dockerfile) · [Docker ignore rules](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/.dockerignore)

Use the recorded image ID for this lab. A clean, reproducible build can be investigated separately if approved. [Integration handover](INTEGRATION.md)
~~~~
