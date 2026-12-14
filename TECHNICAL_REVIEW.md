# LessonLatch technical architecture review

Prepared 11 December 2026. This review uses the approved product requirements supplied in the review brief, the [technical handover](TECHNICAL_HANDOVER.md), and the existing repository. The [database and migration design](docs/DATABASE_DESIGN.md) and [API contracts](docs/API_CONTRACTS.md) are proposals for implementation review.

## Recommendation

Proceed with a small npm-workspaces monorepo, a Vercel-hosted Next.js app, Supabase Auth/Postgres/Storage, and one outbound-only local worker. Use one Postgres job table, one financial gate per payer, and one immutable purchase scope per learner and course at a time. Require the financial and access tests below before enabling browser-triggered Testnet spending.

**Verified lab behavior.** The existing v0.10.1 lab funded a 300 CKB private Pudge channel and transferred 0.01 CKB. The learner returned `Success`, the merchant independently returned `Paid`, and the payer rejected a replay before and after container recreation. The original funding endpoint failed during one attempt. The alternate endpoint worked. Routing fee was zero for that payment. The last handover observed 99.99 CKB of learner-side local liquidity. These checks cover one invoice, one channel, and the pinned local image. They do not establish application behavior. [Sanitized payment evidence](infrastructure/fiber/payment-evidence.json)

**Repository observed.** The approved lab and handover are in `C:\Users\USER\learnflow`. The Git index was empty before this review. No application packages, package lock, database migrations, Vercel project configuration, or developer test suite were present. The lab's ignored bootstrap directories are separate from its Docker data and password volumes.

## Findings and corrections

| Priority | Finding | Recommended correction |
| --- | --- | --- |
| P0 | A lease fences database writes. It cannot fence a Docker CLI process or a request Fiber has already accepted. | Separate lease ownership from a durable, one-time mutation permit. Commit the expected hash and `dispatching` state before issuing the permit. An expired lease permits reads only after dispatch began. Replaying a permit request returns status and never authorizes another spawn. |
| P0 | A timeout, killed CLI process, explicit session absence, or invoice expiry alone cannot prove non-settlement after dispatch. | Persist sanitized observations from both nodes. Keep funds and coverage reserved through uncertainty. Close as unpaid only with matching terminal evidence or an approved operator procedure proving the original invocation cannot execute and no settlement occurred. |
| P0 | `new_invoice` has no application idempotency input in the ordinary invoice flow. A lost response can leave an unbound invoice live. | Mark issuance started before the RPC. Bind the hash, exact amount, currency, and merchant identity before dispatch. Recover the encoded invoice privately from merchant `get_invoice` once bound. If the hash is lost, quarantine issuance. A TTL counted from the host timeout cannot bound when Fiber created the invoice. |
| P0 | Same-hash replay protection does not cover two hashes, stale course quotes, or checkpoint and bundle races. | Lock a durable learner-course row when confirming, recalculate the exact uncovered scope and both price dimensions, and hold the guard while payment remains unresolved. Pin the approved scope and target snapshot. Use unique constraints on attempt hash, receipt, credit, and entitlement. |
| P0 | A shared wallet has shared liquidity. Per-account budgets alone do not isolate wallet spend. | Enforce per-learner and global caps in the same transaction, reserve principal plus fee, and use one durable dispatch gate per payer. Gate after a fresh authoritative channel read under exclusive operational use of that payer. The floor is a policy check. It cannot constrain out-of-band spend or routes the worker does not control. |
| P0 | Payer success and browser claims cannot authorize access. A worker-supplied `Paid` string alone also lacks sufficient binding. | The trusted worker reads merchant `get_invoice` independently of payer status, verifies the configured merchant node identity and native invoice properties, then sends scoped, typed evidence. The database compares that evidence with the bound intent and atomically settles principal, issues the receipt, posts credit, grants access and updates reservations. |
| P0 | An authenticated worker is inside the trust boundary. A breached worker can lie about observations or misuse Docker. | Assign workers to a single environment and approved payer/merchant bindings. Use revocable worker credentials, fixed commands, one wallet operator, and a global purchase pause. The hosted app has no Docker credentials. The demo assumes the Docker host and operator are trusted. |
| P0 | Payment assurance and access availability use different dependencies. | Store entitlements as the access authority in Postgres. Authorize private Storage access from those records even when Fiber is unavailable. If Postgres or Storage is unavailable, fail closed and explain the outage. |
| P1 | Course completion, full-course access and prerequisites have different semantics. | Treat prerequisites as guidance. Derive course ownership from all required coverage in the pinned catalog version. Price upgrades against eligible verified credit only, and grant only the uncovered checkpoint set after settlement. |
| P1 | A hosted preview, generic proxy, or abandoned hosted feature flag could spend real Testnet funds through the worker. | Bind the credential, worker config, Vercel environment, network, expected nodes and channel to one approved demo deployment. Disable spending by default in previews and allow only authorized demo learners. Keep public course exploration and existing content access available when checkout is disabled. [Vercel monorepos](https://vercel.com/docs/monorepos) |
| P1 | The CRLF workaround, RPC fallback and `dirty` build marker are known deployment risks. | Keep the verified image, fallback Compose files and current volumes. Add an approved checkout preflight and runbook for missing or misidentified nodes, stalled reconciliation, and an unavailable upstream. Review image provenance and recovery separately. |

## Repository and dependency plan

Use the requested layout and one root `package-lock.json`. Every workspace has an explicit name, exports and internal dependencies. Keep the domain package pure and independent of Next.js, database drivers and CLI transports.

| Location | Responsibility |
| --- | --- |
| `apps/web` | Next.js App Router, Tailwind, Supabase user session, browser routes and worker HTTP routes. Server-only financial and storage integrations. |
| `apps/worker` | Outbound HTTPS client, polling loop, per-phase mutation handling, reconciliation, operational shutdown. No database or Supabase administrative credentials. |
| `packages/domain` | Purchase coverage and credit calculations, budget arithmetic, purchase and attempt transition rules. |
| `packages/fiber` | Node-only v0.10.1 CLI adapter, strict codecs, sanitized observations, and fake transport for deterministic tests. Web never imports the Docker adapter. |
| `packages/database` | Typed results and transaction/routine callers used only by the server, generated DB types and stable mapping functions. |
| `packages/validation` | Shared request and response schemas and integer serialization. No server credentials or persistence. |
| `supabase/migrations` | Reviewed SQL migrations. Test fixtures and demo-user bootstrap are separate from migration history. |
| `content` | Founder-authored course sources, preview metadata, prerequisites, and synthetic or redistributable churn dataset. Paid content assets are uploaded to protected Storage outside the web build. |
| `docs`, `tests` | Decision records, operating procedures, tests for SQL/RLS, failure injection, and browser acceptance. |
| `infrastructure/fiber` | Existing lab configuration and operational volumes remain in place. |

Initialization order after review approval.

1. Recheck the Git index and ignore rules. Preserve the lab as-is. Pick a Node LTS supported by both local Windows and Vercel, then pin Node and npm at the root. The lab used Node 22.23.3. Do not infer the eventual runtime from that observation. Keep the worker on native Node.js, use one root lockfile and `npm ci` in CI. Add Windows and Linux checks.
2. Create workspace manifests and package boundaries first. Select compatible Next.js, TypeScript, Tailwind and Supabase SSR/client versions. Use one validation library or a small typed decoder. Add one PostgreSQL client if following the database design. Avoid a separate queue, ORM, task runner, state-machine framework and blockchain SDK until a specific gap requires one.
3. Bootstrap a disposable Supabase environment. Apply migrations in order and run database and RLS tests before web code calls payment routines. Generate schema types. CI and preview fixtures use a simulated Fiber adapter and isolated databases.
4. Implement the worker and one complete purchase path with the simulator first. Verify that `apps/web` builds using root workspace dependencies and that server-only modules are absent from the client bundle. Configure the Vercel project root as `apps/web` with workspace sources available to its build. The worker remains on the local Docker host. Deploy and enable the live demo later with explicit approval. [Vercel monorepos](https://vercel.com/docs/monorepos) · [Function limits](https://vercel.com/docs/functions/limitations)

## Hosted and worker architecture

The browser sends authenticated quotes and confirmations to Next.js. A confirmed purchase atomically creates the intent, budget reservation and durable payment job. The worker claims through short outbound HTTPS requests, invokes Fiber over the existing container-local CLI, and reports bounded observations. Vercel Functions handle short requests. Postgres holds the durable state across invocation and process lifetimes. No direct Supabase access is needed from the worker. Use scheduled availability on the local machine, a heartbeat alarm, a stale-worker checkout gate, a kill switch for new mutation permits, and an operator queue for unresolved outcomes. Read-only reconciliation continues during a checkout pause. [Vercel Functions](https://vercel.com/docs/functions)

The HTTP lease coordinates job processing. Use database time, monotonically increasing generations, compare-and-update on renewals and reports, bounded backoff, and a distinct worker instance ID on each process start. Use `FOR UPDATE SKIP LOCKED` for claim selection only. A worker prunes neither a financial gate nor a reservation on lease expiry. The reassigned lease can collect observations after a prior permit, but cannot replace an ordinary invoice or resend payment automatically. On shutdown, the worker stops taking new permits. After a forced restart, previously issued permits go through reconciliation. Disable direct operator sends from the shared payer while checkout is enabled. [PostgreSQL locking and queue selection](https://www.postgresql.org/docs/current/sql-select.html)

### CLI safety and settlement trust

Use an absolute `docker.exe` path and an immutable Compose project, file pair, role mapping and command allowlist. Invoke without a shell via `spawn` or `execFile`, with explicit working directory and Docker context, `-T`, no interactive input, bounded output size and timeout, and stripped error reporting. Parse `fnn-cli --color never --output-format json --raw-data`. Validate arguments independently of escaping, use canonical decimal unsigned strings for CLI amounts and reject unknown flags, role IDs and payloads. Verify each node's public key, genesis, version and channel before mutations. Fail closed if paths, Docker context, bindings, routes or raw results differ from approved expectations. CLI failures and exit codes are transport evidence. Their classification must follow the specific method and vetted response. Treat timeout or abort of the host subprocess as ambiguous after a permit. [Node child process reference](https://nodejs.org/api/child_process.html) · [Verified CLI runbook](infrastructure/fiber/README.md)

The CLI takes an encoded invoice as an argument. It can be visible briefly to privileged local process inspection or telemetry. Do not log command arguments, environment dumps, raw stdout/stderr, traces, preimages or invoices. Use a dedicated trusted host context and an approved operator. Keep invoice strings in worker memory only. For later hardening, review a private role-bound transport that avoids process arguments. Docker control itself is privileged. Separate the worker from web processes and shared administrative accounts, and keep the listener loopback-only. The worker's configured merchant identity comes from the approved endpoint binding and `node_info` verification. Validate the signed invoice payee against that identity where available, require native `Fibt`, and compare the amount and payment hash. The Vercel app trusts the authenticated worker as a local attestor. Public chain verification of the funding transaction cannot substitute for the merchant's off-chain receipt. [Pinned Fiber invoice RPC](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-lib/src/rpc/invoice.rs)

## Pricing, credit and guardrails

| Offer | Reference cents | Testnet shannons | Testnet CKB |
| --- | ---: | ---: | ---: |
| Free preview and replay of owned content | 0 | 0 | 0 |
| Data preparation | 300 | 3,000,000 | 0.03 |
| Exploratory analysis | 400 | 4,000,000 | 0.04 |
| Dashboard and recommendations | 500 | 5,000,000 | 0.05 |
| Full Customer Churn Analysis course | 1,200 | 12,000,000 | 0.12 |

Store per-version price pairs. The demo mapping is fixed at 10,000 shannons per reference cent and is not an exchange rate. Use integer cents, integer shannons, decimal strings on HTTP, `bigint` in TypeScript and bounded `bigint` columns in Postgres. Checkpoint credit derives only from verified eligible principal. For the pinned price version, a learner who paid 300 and 400 cents has 700 cents of course credit and pays 500 cents / 5,000,000 shannons for the remaining coverage. A dashboard-only learner can pay 500 cents independently and later upgrade at 700 cents / 7,000,000 shannons. A full purchase from scratch grants all paid checkpoints. Paying all checkpoints individually already establishes full coverage. Fees and the illustrative 12% commission never reduce access credit. Use a separately labeled commission display derived from reference principal and agreed integer rounding. The demonstration schedules no commission transfer.

| Proposed guard | Stored integer or duration | Enforcement |
| --- | ---: | --- |
| Default learner budget | 15,000,000 shannons | User's settled plus reserved exposure |
| Maximum learner budget | 50,000,000 shannons | Record a user limit within the program maximum |
| Global application cap | 1,000,000,000 shannons | Cumulative app settled spend plus open reservations within one demo program |
| Minimum remaining payer liquidity | 500,000,000 shannons | Recheck the approved channel before dispatch and subtract principal plus fee cap |
| Maximum routing fee | 1,000 shannons | Reserve and pass the cap to the live send |
| Quote expiry | 120 seconds | Deadline to confirm the current immutable quote. Invalidate stale scope or prices even within the window. |
| Invoice expiry | 600 seconds | Relative to issuance. Prevent late new dispatch and keep reconciling an earlier dispatch past expiry. |

Maximum liability for the full course is 12,001,000 shannons. The default budget therefore covers a full purchase in a new account. Sticky uncertainty can temporarily consume the budget by design. Keep ledger principal and fee separate. A fee above the cap after verified payment is an incident. Record authoritative amounts, preserve access, and pause new spending for the affected program until reviewed.

## Payment state transitions

State is recorded on each attempt. The intent separately projects the order as pending, fulfilled, or closed unpaid and keeps a fee state. All changes below require an authenticated, scoped actor and the expected state version.

| From | Required evidence or action | To | Financial effect and recovery |
| --- | --- | --- | --- |
| No intent | Valid unexpired quote, explicit confirmation, authoritative scope check and atomic budget check | `reserved` | Create immutable intent, coverage guard, reservation and one job. Replay yields the original intent. |
| `reserved` | Leased worker requests an unused issuance permit | `issuing` | Commit permit before `new_invoice`. No results or mutations may be accepted from another generation. |
| `issuing` | Merchant-issued invoice checked against bound node, terms and expiry, hash stored | `invoice_bound` | Hold principal and fee. Merchant can return the invoice again for this hash. |
| `issuing` | Lost response, expired lease or unknown outcome after permit | `issuance_unknown` | No dispatch. Retain reservation and review. If proven the hash can never be used, resolve unpaid and require a new confirmation for a new order. |
| `invoice_bound` | Fresh health, role, route and liquidity checks plus unexpired invoice and atomic acquisition of payer gate | `dispatching` | Commit single send permit tied to hash before calling Fiber. |
| `invoice_bound` | Verified route failure, confirmed stale/expired pre-dispatch invoice, or expiry of approved queue deadline with no send permit | `closed_unpaid` | Invalidate dispatch transactionally and release reservations and coverage after verifying the invoice was never shared with a payer and cannot be sent through this application. |
| `dispatching` | Payer returns same-hash `Created` or `Inflight` | `in_flight` | Retain budgets and payer gate. Poll both nodes read-only. |
| `dispatching` or `in_flight` | Same-hash payer success without verified merchant Paid, missing or ambiguous response, lost lease, or conflicting observations | `reconciling` | Retain reservations and payer gate. Reclaim jobs with read-only authority. Do not send again. Review after the operational deadline. |
| Post-dispatch nonterminal | Trusted merchant `Paid` for expected bound hash/amount/native currency/merchant, with no unresolved evidence mismatch | `settled` | Atomically post receipt, principal, credit and entitlements once. If fee is known, settle it and release surplus. Otherwise hold fee cap and schedule further reads. |
| Post-dispatch nonterminal | Both roles resolve unpaid with approved terminal evidence and the original invocation can no longer execute | `closed_unpaid` | Release principal and coverage. Reconcile or retain the fee if still unknown. Release payer gate only when no related in-flight effects remain. |
| `settled` with fee pending | Trusted payer fee received and terminal/pending TLC state checked | `settled` with fee final | Finalize only the fee, never replay principal, credit or grants. Release payer gate when terminal and drained. |
| Any uncertain state | Operator review needed, evidence conflicts, or integrity check fails | Same financial state with review flag | Preserve obligations. Pause mutations when needed. Review has no endpoint that grants access without settlement evidence. |

A payer `Failed` and merchant `Open` are insufficient for a new send. Require the original invocation to be quiescent, payer terminal `Failed`, no associated TLCs in the approved channel views, and merchant `Cancelled` or `Expired` for the same invoice under the demo contract. Missing or contradictory evidence remains held for review. The worker must never substitute a different invoice hash. A verified Paid receipt with payer outage can still authorize entitlement. Preserve gate and fee uncertainty independently.

## Prioritized implementation backlog

| Priority | Work | Acceptance gate |
| --- | --- | --- |
| P0 | Confirm product decisions below. Establish workspace boundaries, source-controlled dependency lock and simulated worker. | Clean builds on local Windows and hosted-compatible Linux. Preview and CI cannot access a spending-enabled worker. |
| P0 | Implement schema, RLS and private storage policies on a disposable Supabase project. | Anonymous/user A/user B/server/worker policy matrix passes. Object guesses and stale signed URLs fail as specified. Direct Data API finance writes are denied. |
| P0 | Implement catalog, pure pricing and quote/confirm transaction. | Snapshot stale if scope, catalog version or eligible credit changes. Same key returns same intent. Changed request with reused key conflicts. Competing checkpoint/full-course requests create at most one live scope. Race both budgets across accounts. |
| P0 | Implement job claim, fencing, issuance and send permits with the fake adapter. | Kill the process before/after issuing invoice and before/after send. Drop permit responses and observation acknowledgements. A stale lease cannot write through or authorize a replay. Unknown obligations survive app and worker restart. |
| P0 | Implement merchant verification, atomic settlement and entitlement reads. | Hash, amount, currency, identity and role mismatch tests prevent grants. Concurrent confirmations, duplicate observations, and post-commit crash produce one receipt, one credit entry, and one entitlement per checkpoint. Fee pending holds the cap. Replay content when Fiber is offline. |
| P0 | Implement guarded operator flow and test the hosted worker transport. | Worker credential rotation, lease expiry, payer floor breach, worker offline, stale price, job deadline, explicit checkout pause, and upstream RPC outage all fail safely. A live test requires separate approval and a bounded job. |
| P1 | Build the Customer Churn Analysis course, seeded demo learners, discovery, checkpoints, spending UI, upgrade and receipts. | Previews show freely. Prerequisites guide access. Independent checkpoint ownership persists. Full-price and remaining-price flows grant the intended coverage. Display Testnet custody and reference pricing clearly. |
| P1 | Demo QA and documentation. | Exercise both purchase paths, matched merchant verification, free replay, spending cap rejection, duplicate prevention and disclosed limits. Verify sanitized logs, build dependencies, and operator kill switch before enabling purchases. |

## Decisions requiring product owner approval

| Decision | Recommended disposition |
| --- | --- |
| Budget window, fee inclusion, and resets | Use cumulative spend plus held obligations per demo program, include routing fees in user and global limits, and permit resets only via a new isolated program. No reset can release an unresolved obligation. Limits from the proposal stand pending approval. |
| Shared wallet eligibility and rollout | Permit only allowlisted seeded demo learners to initiate live spending. Public viewers can browse. Restrict preview deployments to simulated payment. Approve the trust boundary, wallet operator and kill switch owner. |
| Upgrade credit and rounding | Freeze paired prices and mapping during the demo, credit only verified principal from the same course/program, and grant course ownership when its pinned paid checkpoints are all owned. If prior entitlements exist outside the active pricing policy, preserve access and block automated upgrade quotes until credit portability is decided. Approve future repricing, commission rounding, refunds and access to later checkpoint additions separately. |
| Pending checkout and safe operator intervention | Approve the customer-facing pending language and bounded queue/review time. Keep reservations on ambiguous payments, allow read-only reconciliation, and require reviewed terminal evidence before releasing or offering a replacement purchase. |
| Live demo and content | Approve synthetic or licensed churn data, asset storage scope, funded-host schedule, credentials owner, and exact live-payment limits for the demo run. Approve sharing or deployment separately. |
