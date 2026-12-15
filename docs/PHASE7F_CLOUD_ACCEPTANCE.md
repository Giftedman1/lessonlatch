# Phase 7F cloud acceptance and release gates

## Unfunded Railway rehearsal

This record combines founder-reported functional checks and an independent read-only inspection of the signed-in Railway dashboard on 15 December 2026 around 23:15 WAT. All three production services were Online and Unexposed on the reviewed revision eb1dbeee13730a8edb7ba22c55faab80d63f4b1d. The Trial banner showed $4.99 remaining and 30 days. It did not display an exact expiry. The project showed one replica per service and three separate 0.5 GB volumes.

| Check | Result |
| --- | --- |
| Payer, merchant and worker deployed with independent `/state` volumes | Pass, founder verified |
| Both encrypted keys bootstrapped in place and distinct identities survived normal startup | Pass, founder verified |
| Both nodes on Fiber v0.10.1 and Pudge, zero active or pending channels | Pass, founder verified |
| Private port 8230, valid bearer HTTP 200 and ready, missing or invalid bearer HTTP 401 | Pass, founder verified |
| Prohibited RPC and disabled marketplace routes rejected, no public domain or TCP proxy reported | Pass, founder verified |
| Outbound Pudge HTTPS and exact genesis, both gateway storage warnings clear | Pass, founder verified |
| Worker observer restored after trimming leading whitespace from the payer RPC URL | Pass, founder verified |
| Restart recovery and durable worker sentinel | Pass, founder verified |
| Deployment replacements | Dashboard independently showed active and removed deployments for all three services |
| Short resource sample | Dashboard charts checked, 24-hour burn and startup peaks still pending |

| Service | Active deployment | Previous deployment | Approximate idle RAM and stored data |
| --- | --- | --- | --- |
| Payer | 0033562a-bae9-45b6-882c-bb305a0cc2f6 | df4007ee-e0e8-4d48-80db-8fff93e8483b | 78 MB RAM, 35 MB volume |
| Merchant | dcbbfb48-de4a-4ed2-b1dd-a63c52e5925f | f5a4a933-d94f-4b0b-81f6-d255d3db1a34 | 50 MB RAM, 35 MB volume |
| Worker | 83e9182f-8cb6-4890-b09b-f4deac86e8ef | bc683369-ec90-4b1b-b57a-ad2dab17b321 | 60 MB RAM, 32 MB volume |

Active node replacements started around 20:21 WAT and the active worker replacement around 22:17 WAT. The dashboard confirms distinct deployment IDs. The identity and sentinel contents across those replacements were verified by the founder. Chart values are visual estimates from the last 15 minutes. Idle CPU was generally below 0.002 vCPU per service. The merchant chart included a transient of roughly 0.03 vCPU and 145 MB RAM, and the worker chart reached roughly 0.004 vCPU and 100 MB. These are plotted samples without a controlled cold-start measurement. Egress appeared negligible at idle and the dashboard marked the latest network data incomplete. The displayed ceilings were 2 vCPU, 1 GB RAM and about 503 MB volume per service.

Keep the observer entrypoint and `LESSONLATCH_PUDGE_EXECUTE=0`, with no marketplace mutation or database credentials. Keep the deployment source branch frozen while Git autodeploy remains unverified. Readiness of the observer verifies gateway access and the zero-channel baseline. It does not certify a payment route.

### One Railway dashboard handoff

No dashboard configuration change is currently required. After a comparable 24-hour observer interval, capture the project resource costs and remaining trial credit, exact expiry if available, and per-service CPU/RAM, egress and volume trends. Existing deployment history and founder evidence cover replacement persistence. Collect controlled cold-start peaks during the next approved replacement instead of creating a separate deployment.

An optional read-only terminal sample inside each Railway service returns volume usage and cgroup counters without reading keys or printing environment values. Run twice with timestamps. The change in CPU use divided by elapsed microseconds gives average vCPUs over the interval. Dashboard usage remains the billing source.

```sh
date -u
df -Pk /state
du -sk /state
for f in memory.current memory.peak cpu.stat; do
  test ! -r "/sys/fs/cgroup/$f" || cat "/sys/fs/cgroup/$f"
done
```

At roughly 0.19 GB RAM, 0.004 aggregate vCPU, 0.10 GB occupied storage and an assumed 0.10 GB of monthly egress, the idle projection is about $2.00 per 30 days, or $0.07 per day. This is an extrapolation from a short cloud chart sample. Compute the actual daily burn from a 24-hour credit delta, including volume and bootstrap usage. Estimate days to the ceiling with ($4 - cumulative trial use) / daily burn, capped by the actual trial expiry. The full 30-day operating target requires about $0.133/day or less. Set an operator checkpoint at $3.75 used or earlier if the forecast threatens the $4 ceiling. Close admission, stop the worker first, then the nodes, preserve their state, and verify the remaining credit. Railway's documented compute hard-limit minimum exceeds this ceiling. Three mounted volumes satisfy the Trial rehearsal configuration, while the documented one-volume Free allowance and Trial retention rules leave post-Trial operation unresolved. [Railway pricing](https://docs.railway.com/pricing) · [Usage and limits](https://docs.railway.com/cli/usage) · [Volume limits](https://docs.railway.com/volumes/reference) · [Trial expiry](https://docs.railway.com/pricing/free-plan)

## Controlled Pudge funding proposal

**Gate F1 — approve the two fresh wallet addresses, faucet source and maximum amount for each claim, exact maximum inputs, one private CKB channel, contributions and total miner fee.** The historical independent channel used 200 CKB payer and 100 CKB merchant contributions and had 100 CKB payer directional balance immediately after funding. Those contributions and a 2,000-shannon all-in miner fee ceiling are a starting proposal for the fresh route. Check current minimum cell capacity, change and affordability before requesting faucet funds. Stop if any requirement exceeds the approved envelope. No historical wallets, storage or credentials are involved. [Fiber v0.10.1 release](https://github.com/nervosnetwork/fiber/releases/tag/v0.10.1) · [Fiber channel lifecycle](https://www.fiber.world/docs/concept/channels/channel-lifecycle)

1. Reconfirm v0.10.1, Pudge genesis, both distinct identities, zero channels, observer mode, no marketplace leases and the funded recovery plan. From each node use loopback `node_info` to identify its default funding lock. Derive and independently verify the corresponding Testnet address without exporting a private key. After approval request only the authorized claims. Wait for confirmation and retrieve each exact outpoint and live cell directly from Pudge. Record ownership, amount, fee inputs and locked change.
2. Verify private node-to-node P2P on TCP 8228 before opening any negotiation. The successful gateway test on 8230 does not test P2P. The current FNN P2P listener defaults to IPv4 and its peer RPC module is disabled with no bootnodes. The node entrypoint already supports the validated IPv6 listener via LL_FNN_P2P_LISTEN=/ip6/::/tcp/8228 if the private environment requires IPv6. Verify the payer can reach the merchant on a supported private address family and rehearse the required peer configuration on disposable nodes. Enable `connect_peer` only within a reviewed local control path or use an explicitly pinned private bootnode. Preserve loopback RPC port 8227 and keep the existing bearer gateway's admin-method denial. No public domain or TCP proxy. [Railway private networking](https://docs.railway.com/networking/private-networking/how-it-works)
   Run a TCP-only preflight from the payer's Railway console. This checks reachability without negotiating a Fiber channel. A passing TCP probe still requires an identity-checked Fiber peer handshake during the reviewed rehearsal.

   ```sh
   node -e 'const s=require("node:net").connect({host:"lessonlatch-merchant.railway.internal",port:8228});s.setTimeout(3000);s.once("connect",()=>{console.log("Private TCP reachable",s.remoteFamily);s.destroy()});s.once("timeout",()=>{console.log("Private TCP timeout");process.exitCode=1;s.destroy()});s.once("error",e=>{console.log("Private TCP failed",e.code);process.exitCode=1})'
   ```

3. **Gate F2 — obtain separate approval of the exact confirmed inputs and the reviewed signer path.** The Railway image supplies `fnn` and Node.js but contains no reviewed external signer for this operation. Complete a disposable rehearsal with the pinned version that proves input selection, semantic manifest enforcement, final signed transaction verification and recovery from uncertainty. The historical `scripts/fund-phase4d-external.mjs` selects fixed historical addresses and outpoints and assumes local Docker. Use it as source evidence only. Do not change the read-only cloud gateway into an administrative relay or move node keys across services.
4. Park the zero-channel observer before opening negotiation. Use private v0.10.1 loopback RPC for `open_channel_with_external_funding` on the payer and explicit `accept_channel` on the merchant. Require an unsigned proposal. Verify exact live inputs, locks, chain, dep groups, witness layout, contributions, output capacity, returned change and total fee from input capacity minus output capacity. Reject extra inputs or outputs, wrong change and unauthorized witnesses. Sign only the approved semantic manifest. Independently revalidate the final signed transaction and expected hash before the supported `submit_signed_funding_tx` call. If the RPC path or signer can bypass this check, stop before negotiation. An uncertain outcome stops all further attempts until the exact transaction, input liveness and any channel actor state are independently reconciled. Keep the node state and obtain separate approval for any cancellation or recovery that spends an input or closes a channel. [Fiber external funding and recovery](https://www.fiber.world/docs/concept/channels/external-funding)
5. Confirm the transaction on Pudge and match the funding outpoint, consumed inputs, returned change and actual fee. Require matching channel ID and funding outpoint, expected opposite peer, private enabled CKB `ChannelReady` on both nodes, no other active or pending channels and zero pending TLCs. Record directional balances. The payer must retain 5 CKB above the current global holds and the next fee-inclusive reservation. Verify stable readiness across an approved restart and check the funded recovery and shutdown procedure. Resume the revised worker in funded observer mode after the separately approved deployment. Set LESSONLATCH_CLOUD_CHANNEL and LESSONLATCH_CLOUD_OUTPOINT to the confirmed channel identifiers, keep LESSONLATCH_PUDGE_EXECUTE=0, and leave LESSONLATCH_CLOUD_MODE and market database credentials unset. A ready log then requires the pinned drained channel and no pending channel proposals. Keep admission and execution closed. Provision payment authority only under a separate bounded acceptance approval.

## Production cutover

Target the existing `https://lessonlatch.netlify.app` site and the approved production Supabase reference `ngkowcpbshepxeyvoajs`. Keep `lessonlatch-dev` and its original 3,001,000-shannon reservation outside the transition. Use the [production transition runbook](PHASE7_PRODUCTION_TRANSITION.md) and [disconnected backup rehearsal](PHASE7_BACKUP_REHEARSAL.md) as the execution procedure.

1. Before writes, capture immutable rollback site/deploy IDs, exact remote source revision, migration checksums, setting and grants manifest, and financial, Auth, progress, catalogue and Storage fingerprints. Verify the approved encrypted backup and refresh it at the cutover checkpoint. The prior disconnected restore validated six users, six identities, 11 orders, ten simulated receipts, 25 entitlements and 59 private objects.
2. With separate approval, contain `lessonlatch-demo.netlify.app` and its deploy URLs, drain and stop the simulator, verify zero active leases and unhandled reservations, retire simulator write authority and quarantine demo identities while preserving records. Keep Supabase public signup disabled. Keep Netlify previews and the historical environment private.
3. Under approved hosted change control, apply missing compatibility migrations `202612120009`–`011`, then reviewed `016`–`022` in order, verifying each dependency, checksum, supported least-privilege probe and fingerprint. Provision the founder administrator under a separate, audited authorization. Leave `checkout_enabled` and `market_control.payment_open` false. Apply the locked production Supabase binding, release/seal inputs and exact canonical Auth origin. Keep external email and recovery flows deferred. Keep production Netlify owner-only for acceptance, hosted simulation disabled, and actual node execution separately gated.
4. Deploy only the exact approved source after local OpenNext packaging and the static publish guard pass. Check authentication, catalogue and visibility, protected downloads, cross-account denial, learner/educator/admin grants and closed checkout before any public decision. Confirm the old sandbox cannot access live marketplace data or send work. Stop automatic builds again. On any defect, freeze signup and new payment admission and execution first, retain read-only reconciliation and holds, roll back the Netlify artifact by deploy ID, and keep the retired sandbox contained. Preserve new database writes for audited reconciliation. A production restore over new live rows needs separate approval.

### Public release decision

Once protected acceptance passes, obtain separate approval for public Netlify Production visibility and public registration. Keep previews private and check the production and preview aliases from a clean session. Verify provider rate limits, anonymous sign-in disabled, supported password changes, and a monitored support contact before opening signup. Rerun anonymous catalogue and preview access, protected route and download denial, no access to historic demo or financial data, and no checkout admission when the payment gate is closed. Keep signup and payment toggles independent. If a public check fails, return Production to owner-only and close registration and payment admission while preserving read-only reconciliation.

## Final marketplace acceptance

Use two new, separately approved test identities and one reviewed demonstration course on the protected production origin. Leave public access and public registration closed. For browser registration, use a separately authorized supervised signup interval with a documented provider-side restriction or use a disposable clone. If the interval cannot be limited to the intended testers, rehearse signup on the isolated clone and use individually provisioned identities for the protected hosted test. A public signup switch is a separate founder decision. Track every artifact by environment and keep historical actual Testnet evidence distinct from cloud readiness and simulated rehearsal.

| Step | Required evidence |
| --- | --- |
| Educator registers and signs in | Correct application role, educator cannot assign administrator or reviewer capability, learner cannot access educator-only surfaces |
| Educator creates a draft | Immutable price version, lesson and asset classification and checksums, two checkpoint prices, draft hidden and direct URLs denied |
| Founder administrator approves and publishes | Review audit record, only approved version appears publicly, free preview opens and protected content stays locked |
| Separate learner registers | Correct role, empty purchase and ownership history, no budget or mutation before explicit consent |
| Learner authorizes budget | Decimal CKB consent and separate purchase confirmation, fee-inclusive insufficient budget rejection, no hold when offline and duplicate confirmation yields at most one order |
| Bounded actual checkpoint purchase | Suggested 2,000,000-shannon principal and at most 1,000-shannon fee. Require durable expected hash, one issue and one send permit, payer Success and merchant Paid for the same hash, actual fee evidence, unused fee hold release, one receipt and exactly one entitlement |
| Retained access | Private paid lesson/download only for owner, checksum and signed URL expiry, free replay, fresh sign-in, and progress independent from payment |
| Learn-to-Own | Suggested remaining 3,000,000-shannon principal and at most 1,000-shannon fee. Confirm the fresh quote credits the first purchase and only adds missing coverage. Require the same settlement proof and one new receipt. Both purchase examples together require a separately approved maximum of 5,002,000 shannons inclusive of fees |
| Educator earnings and isolation | One distinct learner, two actual sales with correct course and purchase types, $5 illustrative gross, $0.60 commission and $4.40 net for this example, observed Testnet fees and principal, educator cannot read another educator's sales, no payout |
| Shutdown and evidence | Close admission, stop new issue/send permits, leave read-only reconciliation, confirm no pending TLCs or unresolved new holds unless explicitly documented, capture sanitized channel balances, both payout-independent receipts, payer and application timings, account isolation and preservation |

## Local verification

All 67 automated tests passed. The new regression proves that the gateway rejects a wrong channel funding outpoint or peer before reaching permit consumption or forwarding a mutation. Market mode now requires the same LESSONLATCH_CLOUD_CHANNEL, LESSONLATCH_CLOUD_OUTPOINT and both LESSONLATCH_CLOUD_PAYER_IDENTITY and LESSONLATCH_CLOUD_MERCHANT_IDENTITY bindings on the nodes and worker. The node entrypoint checks that its configured identity matches its role. These added checks apply only to market mode and leave the observer path intact.

Lint, TypeScript and formatting passed. The disposable database suites passed, including the Phase 7 migration, immediate signup and fresh login, marketplace publication, cross-account permissions, worker permit fencing and concurrent fee-inclusive spending-cap checks. Both revised Railway images built on Linux. The gateway and worker images had 33 and 27 application files respectively outside node_modules, with zero prohibited paths detected. These were local tests. The read-only funded observer now checks the approved outpoint, matching peer, drained balances and pending proposals without gaining mutation authority. Regression fixtures covered funded readiness, mismatched outpoint and balances, pending TLCs, a pending proposal and send denial. The unfunded Docker restart fixture confirmed readiness recovery, unchanged identities and zero channels and persistence across worker recreation. Cloud funding, channel setup, deployment and settlement remain untested for this revision.

The unchanged web source built in a disposable Linux container using official Netlify CLI 27.29.0 in offline Production mode, OpenNext 5.16.11 and synthetic environment values. SSR and Node Proxy both bundled, and the project static publish guard passed against the adapter's resolved publish directory. A supplemental post-build inventory check targeted the pre-adapter .next location and stopped there. Use the resolved publish directory for the separately required deployed inventory review. No cloud build or deployment occurred.

## Deadline path

Run the dashboard evidence capture and protected database/cutover approval preparation in parallel. Treat private P2P, enforceable funding signing, trial headroom and published worker/gateway compatibility as prerequisites for funded cloud operations. If the signing workflow or trial recovery cannot be safely verified before submission, show the protected marketplace rehearsal and existing verified three-model Pudge Testnet evidence, clearly identifying Railway as unfunded. Use the [trial handover](PHASE7_RAILWAY_TRIAL_HANDOVER.md) and [connected release evidence](PHASE7F_CONNECTED_RELEASE.md) for the founder approval packets.
