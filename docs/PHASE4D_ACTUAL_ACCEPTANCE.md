# Phase 4D actual Fiber acceptance · approval request

**Current status on 12 December 2026: funded independent route and hosted disarmed readiness verified.** Migration 011, the dedicated learner and worker, and the shared cap are in place. The first application purchase awaits explicit approval.

## 1. Approve isolated Pudge provisioning and funding

| Item | Requested scope |
| --- | --- |
| Identities | Two new v0.10.1 nodes and two new Testnet CKB wallets. Role names are `learner` and `merchant`. Both the payer and merchant Fiber pubkeys and funding lock arguments must be distinct from one another and from the legacy route. Generate keys only after approval. Record only the resulting public IDs. The merchant is independent. |
| Compose and volumes | `lessonlatch-fiber-acceptance` with its own network, private staging directory, and four fresh volumes. Names are `lessonlatch-fiber-acceptance_learner-data`, `lessonlatch-fiber-acceptance_merchant-data`, `lessonlatch-fiber-acceptance-learner-password`, and `lessonlatch-fiber-acceptance-merchant-password`. Use the existing frozen `fiber:local` image, no pull, no rebuild, and the working CKB fallback `https://testnet.ckb.dev/`. RPC stays on each container's loopback with no host ports. |
| Capital | Target at least **300 Testnet CKB in the new payer wallet and 200 in the new merchant wallet**. Use one private native CKB channel funding transaction with **200 CKB payer + 100 CKB merchant**. Keep remaining wallet capacity in the new wallets. |
| Miner fee | The previous equivalent funding transaction cost **710 shannons**. Use this as an estimate at a proposed rate of **1,000 shannons/kB** with an equivalent input shape. Approve a total maximum of **2,000 shannons** for the one funding transaction. The installed CLI specifies a rate only. Before signing or broadcast, reproduce or independently bound transaction size and total fee from confirmed input shape and the pinned builder. Stop before opening if the absolute bound cannot be verified. Any replacement, additional on-chain transaction or higher fee requires review. [Historical funding evidence](../infrastructure/fiber/PROGRESS.md) · [Nervos fee calculation](https://github.com/nervosnetwork/ckb/wiki/Transaction-%C2%BB-Transaction-Fee) |
| Directional liquidity | Expect approximately **100 CKB payer-to-merchant and 0 CKB in reverse** before payment, based on the original contribution pattern and v0.10.1 reserves. Verify both channel sides, funding outpoint and zero pending TLCs. [Historical channel evidence](../infrastructure/fiber/payment-evidence.json) |
| Financial isolation | Preserve the **3,001,000-shannon** legacy hold. Proposed singleton limit is **3,001,000 shannons**. Combined exposure at this baseline would be **6,002,000 shannons**, counted under the existing **1,000,000,000-shannon** aggregate ceiling. Enforce the global and route caps under the common transaction lock. The capital and miner fee above are separately bounded. |
| Timing and recovery | Budget **20–45 minutes after both faucet credits confirm**. Faucet availability and confirmations can extend this. If provisioning fails, preserve the new volumes and check both peers, pending channel state, outpoint, transaction status and input liveness before deciding what failed. Uncertain funding blocks another attempt. Any retry requires a separate decision. [Nervos transaction status guide](https://docs.nervos.org/docs/how-tos/how-to-query-tx-state) |

### Proposed commands · do not run before approval

Use a private non-synced staging path with restrictive ACLs. First verify the intended four volume names are absent and the frozen image ID matches. Inspect the staging configuration before starting anything.

```powershell
$ErrorActionPreference = 'Stop'
$source = 'C:\Users\USER\learnflow\infrastructure\fiber'
$stage = Join-Path $env:LOCALAPPDATA 'LessonLatch\pudge-acceptance'
if (Test-Path -LiteralPath $stage) { throw 'Staging path already exists.' }
$image = docker image inspect fiber:local --format '{{.Id}}'
if ($LASTEXITCODE -ne 0 -or $image -ne 'sha256:f20c9fe0c372f0160eb93d285528b067d1eac1cad5208bf6902345f212ce1e73') { throw 'Image mismatch.' }
$volumes = @('lessonlatch-fiber-acceptance_learner-data','lessonlatch-fiber-acceptance_merchant-data','lessonlatch-fiber-acceptance-learner-password','lessonlatch-fiber-acceptance-merchant-password')
$existing = docker volume ls --format '{{.Name}}'
if ($LASTEXITCODE -ne 0 -or ($volumes | Where-Object { $_ -in $existing })) { throw 'Volume inventory failed or target names overlap.' }
New-Item -ItemType Directory -Path $stage | Out-Null
foreach ($file in @('compose.yml','compose.ckb-fallback.yml','testnet.yml','node.sh')) {
    Copy-Item -LiteralPath (Join-Path $source $file) -Destination $stage
}
Set-Location -LiteralPath $stage
$config = Join-Path $stage 'compose.yml'
[IO.File]::WriteAllText($config, [IO.File]::ReadAllText($config).Replace('lessonlatch-fiber','lessonlatch-fiber-acceptance'), [Text.UTF8Encoding]::new($false))
$compose = @('compose','-p','lessonlatch-fiber-acceptance','-f','compose.yml','-f','compose.ckb-fallback.yml')
function Invoke-Compose([string[]]$Parameters) {
    docker @compose @Parameters
    if ($LASTEXITCODE -ne 0) { throw 'Independent Compose command failed.' }
}
Invoke-Compose @('config','--quiet')
Invoke-Compose @('config','--volumes')
```

Confirm the staged configuration has no original mounts, published RPC, or changed image. Under the private staging ACL, generate two valid CSPRNG scalars and write their hex encodings with exclusive creation. The provision commands generate two independent volume passwords.

```powershell
@'
import { createECDH, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
for (const role of ["learner", "merchant"]) {
  const dir = role + "/ckb";
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const key = randomBytes(32);
  const hex = Buffer.alloc(64);
  const digits = Buffer.from("0123456789abcdef");
  try {
    createECDH("secp256k1").setPrivateKey(key);
    for (const [index, byte] of key.entries()) {
      hex[index * 2] = digits[byte >> 4];
      hex[index * 2 + 1] = digits[byte & 15];
    }
    writeFileSync(dir + "/key", hex, { flag: "wx", mode: 0o600 });
  } finally {
    key.fill(0);
    hex.fill(0);
  }
}
'@ | node --input-type=module
if ($LASTEXITCODE -ne 0) { throw 'Private key preparation failed.' }
```

```powershell
foreach ($role in @('learner','merchant')) {
    $seed = Join-Path $stage "$role/ckb/key"
    $passwordVolume = "lessonlatch-fiber-acceptance-$role-password"
    Invoke-Compose @('run','--rm','--no-deps','-T','--volume',"${passwordVolume}:/lab-provision",'--volume',"${seed}:/lab-seed:ro",$role,'provision')
}
Invoke-Compose @('up','-d','--wait','--wait-timeout','120')
Invoke-Compose @('ps')
function Invoke-Fiber([string]$Role, [string[]]$RpcArgs) {
    $lines = Invoke-Compose (@('exec','-T',$Role,'fnn-cli','--color','never','-o','json','--raw-data') + $RpcArgs)
    ($lines -join [Environment]::NewLine) | ConvertFrom-Json
}
$learner = Invoke-Fiber learner @('info','node_info')
$merchant = Invoke-Fiber merchant @('info','node_info')
$learner, $merchant | Select-Object version,pubkey,chain_hash
```

Compare the public identities and wallet locks with the archived originals and pin Pudge genesis `0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606`. Confirm that both nodes report 0.10.1. Request approved funding via the Pudge faucet for the new addresses, complete its human verification, and wait for committed credits. Confirm sufficient native CKB inputs, output shape and fee bound before opening.

```powershell
$ckb = 'C:\Users\USER\tools\ckb-cli\ckb-cli_v2.0.0_x86_64-pc-windows-msvc\ckb-cli.exe'
foreach ($node in @($learner,$merchant)) {
    & $ckb --url 'https://testnet.ckb.dev/' wallet get-capacity --lock-arg $node.default_funding_lock_script.args
    if ($LASTEXITCODE -ne 0) { throw 'Wallet capacity query failed.' }
}
$null = Invoke-Fiber learner @('peer','connect_peer','--address','/dns4/merchant/tcp/8228')
Invoke-Fiber learner @('peer','list_peers')
Invoke-Fiber merchant @('peer','list_peers')
foreach ($role in @('learner','merchant')) {
    Invoke-Fiber $role @('channel','list_channels')
    Invoke-Fiber $role @('channel','list_channels','--only-pending','true')
}
```

Proceed only once both peer lists match, both channel lists are empty, and the on-chain fee bound is verified.

```powershell
$opened = Invoke-Fiber learner @('channel','open_channel','--pubkey',$merchant.pubkey,'--funding-amount','20000000000','--funding-fee-rate','1000','--public','false')
$pending = (Invoke-Fiber merchant @('channel','list_channels','--only-pending','true')).channels |
    Where-Object channel_id -eq $opened.temporary_channel_id
if (@($pending).Count -ne 1 -or $pending.pubkey -ne $learner.pubkey -or -not $pending.is_acceptor -or
    $pending.is_public -ne $false -or $pending.state.state_name -ne 'NegotiatingFunding' -or
    $pending.local_balance -ne '0x0' -or $pending.channel_outpoint) { throw 'Unexpected inbound funding proposal.' }
$accepted = Invoke-Fiber merchant @('channel','accept_channel','--temporary-channel-id',$opened.temporary_channel_id,'--funding-amount','10000000000')
$accepted | Select-Object channel_id
Invoke-Fiber learner @('channel','list_channels')
Invoke-Fiber merchant @('channel','list_channels')
```

Verify a committed funding transaction using both verified Pudge endpoints, a live 300 CKB funding output, the actual fee by input/output capacity difference, and the same private, native, drained `ChannelReady` entry on both sides. Preserve the funding transaction hash separately from any future off-chain payment hash.

## 2. Approve migration 202612120010 on lessonlatch-dev

- **File and checksum.** `supabase/migrations/202612120010_pudge_write_ahead_identity.sql`. SHA-256 under the LF-normalised rule is `cf72fe5fc33dcc559df1bb4f8fc07cc142a0e7064000a6080097f50519c64f30`. Read-only verification found nine matching applied checksums and agreement between both migration ledgers. Migration 010 is the only pending migration and its target table is absent.
- **Effects.** Adds an initially empty, private, RLS-enabled table with one row per intent/attempt and unique `(genesis, expected_hash)`. A later fenced lease may replace an unused plan. Once a permit exists, the scoped function cannot change the hash or assign an identity to a legacy permit. Updates the existing permit, claim and report routines to apply the identity fence and support read-only recovery. No backfill or data changes to legacy orders, simulation, entitlements or receipts. The existing authenticated and anonymous roles cannot call the permit routine and the app role lacks raw purchase access.
- **Verification.** Migration 010 passed the Phase 4C disposable PostgreSQL suite. Recheck hosted history under the migration lock and assert 010 is the only eligible file. Keep checkout disarmed. Apply schema and history together in one transaction. Verify empty identity table, its RLS and uniqueness, existing role boundaries, the original hold and the read-only baseline of **5 simulated purchases, 5 simulated receipts, 9 simulated entitlements**. Verify both history records and recheck original and simulation baselines after commit. The setup runner implements checksum and transaction handling via `node scripts/configure-supabase-dev.mjs` without setup or arming flags. The current runner has general permission checks. Add the migration-specific baseline assertions to its precommit validation before using it for the hosted rollout.
- **Recovery.** Roll back the transaction on failed verification before commit. After commit keep live admission disabled and use a reviewed forward fix if needed, preserving identity records and all financial history. The singleton route and shared aggregate-cap enforcement still need review and fixture verification. They are outside migration 010.

## Verified original state and execution boundary

The original application purchase remains `issuance_unknown`, with one issue permit, zero send permits, no payment hash, no receipt, and no entitlement. **3,001,000 shannons remain held and zero settled.** The original program is disarmed and no slot is eligible. Both original Fiber nodes are ready and drained, with payer 9,999,000,000 shannons and merchant 1,000,000. The earlier, unrelated lab payment still reads payer Success and merchant Paid.

No provisioning, funding, migration, activation, invoice or payment was performed. There is no new fee, merchant settlement, receipt, entitlement, credit, educator result or screenshot. The historical Phase 4C results were 28 unit and worker tests, disposable PostgreSQL, formatting, lint, strict TypeScript and production build. Run the applicable Phase 4D regressions and evidence checks once the approved independent route exists.

After infrastructure and migration readiness, return for separate approval for exactly one browser purchase of **Customer Churn Analysis → Data preparation**. Reference price **$3.00**. Actual principal **3,000,000 shannons**, fee ceiling **1,000**, total maximum **3,001,000**. Readiness must cover both caps, channel and identities, isolated learner and worker membership, private stdin and durable identity, and the original hold. Following approval, collect independent Paid and payer fee evidence, verify one receipt and checkpoint entitlement, test replay after reauthentication, verify $3 credit and $9 remaining and the one-purchase educator totals, and immediately disarm on completion or uncertainty. Upgrade, full course and payouts are outside the proposed window.

Related records [Phase 4C design](PHASE4C_WRITE_AHEAD_IDENTITY.md) · [Phase 4B recovery](PHASE4B_RECOVERY_AND_RESILIENCE.md) · [Phase 4A diagnosis](PHASE4A_RECOVERY_REPORT.md) · [Phase 4 verification](PHASE4_VERIFICATION.md) · [Phase 4 evidence](PHASE4_PAYMENT_EVIDENCE.json) · [Pudge runbook](PHASE4_PUDGE_RUNBOOK.md).


## 12 December 2026 execution record · funding blocked

The independent Compose project `lessonlatch-fiber-acceptance` has two healthy Fiber v0.10.1 nodes on `lessonlatch-fiber-acceptance_default`. Both report the pinned Pudge genesis and are distinct from both legacy nodes. Docker inspection confirmed the four approved volume names, each data volume writable, each password volume read-only, and neither container port published. The private staging directory has a protected ACL for the local user and SYSTEM. The independent merchant passed the exact Docker stdin-to-container-loopback path using read-only `node_info`. The probe carried no preimage or invoice.

| Role | Verified public Fiber key | Public Pudge address | Confirmed wallet capacity |
| --- | --- | --- | --- |
| Payer | `03090829a9507477e6c6fd52ffebe64a6482c91cf0cbd554ef81f4ca42b4837eff` | `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqvqnxp5hg70zww6hwndr0nhmm44c4flk7cm9p7kg` | 0 CKB |
| Merchant | `02dcbbc83e613b8e37e93a4d891b2f7d4de3f2f25433e72a23257fa092e8594719` | `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq0mw44rm8d8vj67cvqammedh02nxnnsztqmdjgtz` | 0 CKB |

After entering the fresh public payer address, the official faucet offered **10,000 CKB** and **100,000 CKB**. Neither matches the approved 300 CKB and 200 CKB requests. No claim was submitted. Both independent nodes list zero channels, so there is no new funding transaction, funding fee, or directional channel balance to report. The 710-shannon fee belongs to the original lab. A funded route and evidence that the proposed transaction stays within **2,000 shannons before broadcast** are still required. [Official Pudge faucet](https://faucet.nervos.org/)

### Hosted migration and preservation

Migration `202612120010` committed on `lessonlatch-dev` using the pinned digest in this report. The `--apply-phase4d-010` runner checked all nine predecessor digests and both history ledgers, schema dependencies, the disarmed state, and the baseline before issuing the SQL. It compared fingerprints of the complete simulation purchase, receipt and entitlement row sets and the legacy intent, attempt, reservation and permit records before commit. The migration and both history records committed together. Postcommit read-only checks passed for the empty identity table, RLS, primary key, per-genesis expected-hash uniqueness, attempt foreign key, raw table permissions and the scoped preparation grant.

Hosted simulation still has **5 purchases, 5 receipts and 9 entitlements**. The original purchase still has **3,001,000 shannons held**, **zero settled**, one issue permit, zero send permits, and no bound hash, receipt or entitlement. It remains parked and the old program is disarmed. The original lab remained healthy and drained. The payer still had 9,999,000,000 shannons and the merchant 1,000,000. The separate historical lab payment still verified as payer Success and merchant Paid.

### Regression and readiness checks

All **28 unit and worker tests**, disposable PostgreSQL including independently connected concurrency tests, formatting, lint, strict TypeScript, production build, and migration script syntax/format checks passed. The disposable fixtures verified expected-hash persistence and immutability, one-time permit fencing, wrong-scope and wrong-hash rejection, and retained reservations. The hosted identity table remains empty by design. The Git index contains no tracked paths, and the protected wallet files are outside the checkout.

The new route has no funded channel. Worker admission for an independent singleton, aggregate cap enforcement on that route, and funded end-to-end readiness remain unverified. No new acceptance program was enabled, no application invoice or send permit was created, and no Fiber payment occurred. The next founder decision is whether to approve the available **10,000 CKB Testnet faucet claim per new wallet** while preserving the existing contributions and miner fee ceiling, or supply a funding source that meets the original amounts. The single-purchase approval follows completed readiness.


## Revised funding approval follow-up · paused on unexpected payer credits

Before any claim submission in this session, the official faucet history for the independent payer showed **four 10,000 CKB claims**. It displayed two as processed and two as pending. A later read independently verified all requested capacities on Pudge. The last two entries were batched into one 20,000 CKB output at the same transaction hash. The faucet and blockchain records do not identify who submitted the requests. The independent merchant address showed no faucet claim in its filtered history and no confirmed spendable cells. No additional claim was submitted in this session. [Official Pudge faucet](https://faucet.nervos.org/)

Both Pudge endpoints, `https://testnet.ckb.dev/` and `https://testnet.ckbapp.dev/`, matched genesis, confirmed the same transactions, and returned the same three live native CKB payer cells. Confirmations are as observed during the verification snapshot.

| Payer faucet transaction | Output index | CKB | Block | Confirmations |
| --- | --- | ---: | --- | ---: |
| `0x15c6f621c89d5e353db6129d83a520b35b68a40160896ee2a7798a5fe61d955e` | `0x0` | 10,000 | `0x1648068` | 45 |
| `0xf5a29f199ac805f65b017aaf5475715b29683582298e4796d7ccba6725074d1d` | `0x0` | 10,000 | `0x1648089` | 12 |
| `0x56a612e0afc5994b9e0b890e66ca171daa7c6fe293e41d8459dfc2186b1fafdb` | `0x0` | 20,000 | `0x164808e` | 7 |

The observed independent wallet balances are **40,000 CKB payer and 0 CKB merchant**. Both nodes remain healthy with empty active and pending channel lists. The requested one-claim payer funding scope was exceeded before any claim submission by this session, so funding work stopped. There is no new channel funding hash, fee or directional liquidity. The standard CLI exposes a funding fee rate. An absolute 2,000-shannon prebroadcast fee check and input selection that excludes the extra payer outputs are still required before using the proposed route. The existing worker enforces a 5 CKB payer liquidity floor plus the relevant outstanding exposure; the independent route has no channel on which to verify that floor.

A read-only hosted check confirmed one existing Pudge program, zero enabled Pudge programs, a **1,000,000,000-shannon** current program cap, **3,001,000 shannons** total held and zero settled. The legacy attempt remains parked with one issue permit, zero send permits, no bound hash, receipt or entitlement. The hosted identity table is empty. The simulation totals remained **5 purchases, 5 receipts and 9 entitlements**. The original lab independently remained ready and drained with unchanged payer and merchant directional balances of 9,999,000,000 and 1,000,000 shannons. The previous read-only private stdin probe on the new merchant is still the latest transport readiness evidence. Independent worker authentication, aggregate enforcement on an independent singleton program and funded readiness remain pending. No migration, invoice, payment, or program activation occurred.

The next decision is whether to proceed with one merchant faucet claim and restrict eventual payer funding to the first confirmed 10,000 CKB cell, leaving the other two outputs untouched. A separate final purchase approval remains dependent on funded-route readiness.


## Approved outpoint and merchant claim · unsigned channel funding stopped

Both Pudge endpoints independently identified the first confirmed payer cell as `0x15c6f621c89d5e353db6129d83a520b35b68a40160896ee2a7798a5fe61d955e:0x0`, block `0x1648068`. The official faucet history ties this transaction to a 10,000 CKB payer claim. Its source input used faucet lock args `0x3f1573b44218d4c12a91919a58a863be415a2bc3`, also present in both later payer transactions. Output zero is a live native cell with 10,000 CKB under payer lock args `0x8099834ba3cf139dabba6d1be77deeb5c553fb7b`, which independently match the locally derived wallet and the pinned learner's node information. The four 10,000-CKB entries appear as three outputs because the last two claims share the batch transaction's single 20,000 CKB output. [Official Pudge faucet](https://faucet.nervos.org/)

Submitted **one 10,000 CKB merchant faucet claim**. Both Pudge endpoints confirmed `0xdd622f9094c7115f1f16e0c67dd0c0edac38d53a1e6045a99ac7fbd91adbc88e:0x0`, block `0x16480b0`, with 15 confirmations at the initial cross-check. The output matches the approved merchant lock `0xfb756a3d9da764b5ec301ddef2dbbd5334e7012c`. No payer claim was submitted. Live wallet capacities remain **40,000 CKB payer and 10,000 CKB merchant**.

The isolated agents connected to each other on their private Docker network. The installed v0.10.1 external funding RPC negotiated exactly one private channel and returned the final unsigned transaction. The guard validated it before signing. [Fiber v0.10.1 funding RPC source](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-lib/src/rpc/channel.rs)

| Prebroadcast field | Verified unsigned transaction |
| --- | --- |
| Channel ID | `0x5d2bb982f9ab6ea7a6892a9443785c8e5febe4847d2d048f69a1184f7faf4228` |
| Proposed CKB funding transaction hash | `0x1e71c509b19feaa6557659fbc58f92e267cba360a7a0efddf3b2c9107e9e95e8`. Both chain endpoints returned `unknown`. |
| Inputs | Exactly the approved 10,000 CKB payer and 10,000 CKB merchant outpoints above. The later 30,000 CKB payer outputs and legacy lab inputs were absent. |
| Funding output and contribution | 300 CKB, with 200 CKB from the payer and 100 CKB from the merchant. |
| Change | 9,799.99999536 CKB to the approved payer lock and 9,899.99999754 CKB to the approved merchant lock. These outputs are proposed only. |
| Fee | 710 shannons by input minus output capacity, below the 2,000-shannon ceiling. No miner fee was paid. |
| Channel state | Both peers last reported `SigningCommitment` for the same pending channel. No usable directional liquidity or `ChannelReady` status. |

The local signer rewrote its helper manifest. The funding script used serialized JSON equality, so the manifest check failed before the script could submit any signature to Fiber. The signer output was not retained for further diagnosis. The guard now compares structured values, ignoring object-field order while rejecting changed transaction values, input order or witnesses. It also saves future validated unsigned proposals privately before signing so a local failure does not lose the proposal. Syntax, formatting, and comparison fixtures passed. The updated guard has not been used for a second negotiation. Both chain endpoints still reported all four wallet outputs live, including the untouched 30,000 CKB. The original attempt's unsigned transaction was not retained and the pinned release exposes no supported lookup to retrieve an existing unsigned funding proposal by channel ID. Wait for the provisional channel to expire or obtain separate approval for any operator mutation. A retry should be considered only after proving no signed transaction was submitted and neither node has an active or pending channel.

The original lab remains ready and drained with its same historical control. Hosted reads reconfirmed **3,001,000 shannons held, zero settled, one issue permit, zero send permits**, no identity backfill, and unchanged **5 simulated purchases, 5 receipts, and 9 entitlements**. No Pudge program is enabled, and the new singleton route's worker authentication and aggregate-cap enforcement remain unverified. No application invoice, send permit, payment, hosted migration, deployment or push occurred. Final approval for the 3,001,000-shannon checkpoint purchase remains downstream of actual funded readiness.


## Single authorized retry · independent channel funded

Before the retry, both Pudge endpoints reported the original proposed transaction `0x1e71c509b19feaa6557659fbc58f92e267cba360a7a0efddf3b2c9107e9e95e8` as unknown and all four wallet inputs as live. The old proposal still showed `SigningCommitment` beyond the funding timeout. Fiber's supported cancellation terminated that exact unsigned proposal on both independent nodes. The default channel lists were then empty. The pending-query view retained the documented failed opening history with `Closed/FUNDING_ABORTED`, an empty outpoint and the abandonment reason. No active or pending actor remained. No node, wallet or volume was reset.

The installed CKB CLI reproduced the earlier manifest issue using a public historical transaction and no private key. Its rewritten JSON differed byte-for-byte yet had identical structured values. Fixtures verified the corrected comparison accepts object-field reordering and rejects changes to inputs, output locks and values, dependencies, and witness contents. The retry froze the unsigned transaction privately, verified its approved input set and change, signed locally, rechecked the full raw transaction and role-specific witness structures, confirmed both nodes agreed on the private pending channel and outpoint, and verified all approved and excluded inputs were live immediately before submission. The retry marker permits only one negotiation.

| Committed funding evidence | Verified result |
| --- | --- |
| Pudge transaction | `0x2dab92b58b358c3cabd7343f3304a3d935a78a18f70e0c3104dd55d80ffed060` at block **23,363,891**, block hash `0xbca832b3b5cf0c521524fb4dc28e5dccdf9abe4cf8b71d02410a12ef205d064a`, **6 confirmations** at the verification snapshot on both `testnet.ckb.dev` and `testnet.ckbapp.dev`. |
| Consumed payer input | `0x15c6f621c89d5e353db6129d83a520b35b68a40160896ee2a7798a5fe61d955e:0x0`, the exact first approved 10,000 CKB payer output. |
| Consumed merchant input | `0xdd622f9094c7115f1f16e0c67dd0c0edac38d53a1e6045a99ac7fbd91adbc88e:0x0`, the exact approved 10,000 CKB merchant output. No legacy lab input or other wallet input was consumed. |
| Output 0 | **300 CKB** in the live channel funding cell. Payer contribution **200 CKB**, merchant contribution **100 CKB**. |
| Output 1 | **9,799.99999536 CKB** returned to payer lock `0x8099834ba3cf139dabba6d1be77deeb5c553fb7b`. |
| Output 2 | **9,899.99999754 CKB** returned to merchant lock `0xfb756a3d9da764b5ec301ddef2dbbd5334e7012c`. |
| Miner fee | **710 shannons** (0.00000710 CKB). Computed independently from confirmed input and output capacities and matched the prebroadcast fee. |
| Excluded funds | Both endpoints confirmed the 10,000 CKB output `0xf5a29f199ac805f65b017aaf5475715b29683582298e4796d7ccba6725074d1d:0x0` and 20,000 CKB output `0x56a612e0afc5994b9e0b890e66ca171daa7c6fe293e41d8459dfc2186b1fafdb:0x0` remain live under the approved payer lock. **30,000 CKB untouched.** |

The two isolated v0.10.1 nodes reported **ChannelReady** for private native channel `0x7ee9ce0e88ff2d20019d65ad7cb0cecc8d20eced3a2ca270f46d6a6d05b68b63` at funding output 0. They independently agreed on **100 CKB payer-to-merchant and 0 CKB merchant-to-payer**, with zero offered, received or pending TLCs. The payer liquidity exceeds the proposed 5 CKB floor plus the 3,001,000-shannon maximum charge. The new merchant passed the same private stdin-to-loopback probe via `node_info`, with no invoice or preimage. [Fiber v0.10.1 external funding contract](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-lib/src/rpc/channel.rs)

### Application readiness boundary

The original lab still reported the ready drained channel and the unrelated archived payment. Hosted reads verified **3,001,000 shannons held**, zero settled, one original issue permit, zero send permits, and the unchanged **5 simulated purchases, 5 receipts and 9 entitlements**. The write-ahead identity table is empty, as expected. No actual Pudge program is enabled.

The worker adapter currently pins the original Docker route and channel. The hosted database contains **zero programs and zero registered workers** for the independent payer. The existing Pudge enforcement still selects a single hardcoded program and ordered three-slot policy. Its **1,000,000,000-shannon** cap is scoped to that program. Neither independent worker authentication nor cross-program aggregate enforcement can be verified until the independent singleton binding is implemented and provisioned. The architecture must count the full legacy hold and the proposed new maximum in one guarded calculation, for **6,002,000 shannons** at the first new reservation. Reusing the old program or its arming command is outside the accepted scope.

Next approval concerns the minimum independent singleton program and worker binding, with aggregate-cap verification while admission remains off. After those checks, the requested spend will be exactly one **Customer Churn Analysis → Data preparation** purchase. **3,000,000 shannons principal, 1,000 maximum routing fee, 3,001,000 maximum total.** No faucet claim, acceptance invoice, send permit, application payment, hosted change, deployment or push occurred during the retry.


## Independent checkout program · proposed hosted migration

The funded route still reports ready, private, native and drained on both pinned nodes. The payer has **10,000,000,000 shannons of directional liquidity (100 CKB)** and the merchant has zero in reverse. The independent worker's route bindings passed a real read-only `node_info` probe through the merchant's private stdin path. No actual invoice, send permit, payment, worker enrolment, program activation or hosted migration occurred.

### Request to apply only migration 202612120011

Review [the exact SQL](../supabase/migrations/202612120011_independent_pudge_acceptance.sql) before authorizing it on `lessonlatch-dev`. The LF-normalised SHA-256 is:

`69175697a39e1293d001d949f0e45871d8c05dab8f84b8e2f2e1b0448a5dceaa`

The hosted migration ledgers agree at ten applied migrations, all with matching digests. The legacy program is the only hosted Pudge program, it is disabled, and the proposed exposure table is absent. There are **5 simulated purchases, 5 receipts, 9 entitlements**, and no actual write-ahead identity rows. The original order still has **3,001,000 shannons held**, **zero settled**, one issue permit and zero send permits. The original lab remains drained with the original historical settlement.

Migration 011 makes the following scoped changes.

- Inserts one disabled independent Pudge program pinned to the verified network, payer, merchant and private channel. Its sole allowed slot is **Customer Churn Analysis → Data preparation**, with **3,000,000** principal, **1,000** fee ceiling and **3,001,000** local maximum exposure. The suggested and maximum learner budget are **15,000,000 shannons**. Consent remains a learner action. Membership and the dedicated worker are registered afterward by a guarded command.
- Keys the existing slots and windows by program. Existing rows retain their legacy ID, ordering, window and financial history. The original three-slot route retains the legacy administrative interface and unresolved-order block. Independent admission, cohort membership, claim, permit, evidence and read models are fenced by program and the dedicated worker ID. The legacy checkout is not rearmed. The existing hash-only journal and once-only permit semantics continue to apply. The actual educator projection includes Pudge programs and the simulation projection stays isolated.
- Creates one private RLS-enabled aggregate exposure row with a **1,000,000,000-shannon** ceiling over all Pudge programs. It first reconciles each program's existing counters against reservations and receipts. It then initializes the aggregate from their balances. Existing holds count reserved principal and reserved fee, and settled amounts count principal and exact recorded fees. The shared row is locked before reservation and permit decisions. Existing program accounting changes update it atomically by delta, including replacing a fee hold with the verified fee. A delayed `Paid` observation moves principal from reserved to settled with no net change in exposure, and the fee hold remains until the payer confirms the fee. An actual excess fee remains collectible ledger evidence and blocks further admission if the shared ceiling is exceeded. Infrastructure funding and simulated amounts stay outside this aggregate. [PostgreSQL application-level consistency documentation](https://www.postgresql.org/docs/17/applevel-consistency.html)

The approved hosted procedure should check the ten predecessor digests, disabled flags, original holder and simulated counts under the same ledger transaction lock. Apply only this exact file and write both migration history records in the same transaction. Before commit, require the independent program disabled, no independent window or intent, aggregate initialization at **3,001,000**, unchanged legacy attempts and permits, unchanged simulated and receipt baselines, and private role grants. Roll back on any discrepancy. After commit recheck those invariants read-only. If a problem appears after commit, keep both routes disarmed and preserve the ledger for a forward fix. The generic setup runner refuses to apply migration 011 implicitly.

After migration approval and verification, `node scripts/configure-supabase-dev.mjs --configure-independent-pudge` registers the separate learner and worker with ignored local credentials. The command requires the exact applied checksum, the disarmed independent slot, no independent order, and disabled execution. It records no budget consent. Run the worker in observation-only mode, verify its authenticated heartbeat and empty lease response while disarmed, and recheck the funded route. No purchase activation or live spending is included in this migration request.


### Completed local verification and remaining hosted gate

All **29 unit and worker tests**, disposable PostgreSQL suites, formatting, lint, strict TypeScript and the production build passed. The independent database fixture exercised the successfully authenticated worker mapping and heartbeat, rejected an unknown heartbeat and a worker from the other program attempting to claim, prepare, report or get a permit, enforced the learner's explicit consent and 15,000,000-shannon ceiling, and rejected an upgrade, another slot, a wrong hash, and duplicate issue and send permits. It separately verified Pudge educator totals against the simulated projection.

Two disposable PostgreSQL connections raced a legacy and an independent **3,001,000-shannon** checkout against **996,999,000 shannons** of already occupied aggregate capacity. Exactly one request was admitted, and total exposure reached **1,000,000,000**. A delayed merchant `Received` left the same aggregate and granted no entitlement. Merchant `Paid` and a replay shifted principal into settled without changing the aggregate, retained the 1,000-shannon fee hold, and produced one receipt and entitlement. Finalizing an actual fixture fee of **50** dropped aggregate exposure to **999,999,050**, releasing only the unused **950**.

The local verification does not establish a hosted worker heartbeat or learner registration. Those actions require the approved hosted schema before they can be carried out safely. Request migration approval now. Purchase activation approval comes after the disarmed hosted registration, worker checks and aggregate replay against the approved program. The purchase scope remains one Data preparation checkpoint up to **3,001,000 shannons inclusive**.

## Hosted readiness · migration 202612120011 applied and independent scope verified

The approved independent acceptance migration committed on `lessonlatch-dev` together with both migration history records. The migration runner matched all ten predecessor checksums, the pending SQL's approved LF-normalised SHA-256 `69175697a39e1293d001d949f0e45871d8c05dab8f84b8e2f2e1b0448a5dceaa`, the dependency and primary-key layout, and the original financial and educational baseline. It compared complete fingerprints of the simulation purchases, receipts and entitlements and the original purchase, attempt, reservation and permits inside the locked transaction. It also compared the legacy slots, window and program record. The recovery procedure is rollback of both schema and history before commit, or disarmed forward correction after a verified commit. [Migration](../supabase/migrations/202612120011_independent_pudge_acceptance.sql) · [Guarded runner](../scripts/migrate-independent-pudge.mjs)

| Hosted check | Verified result |
| --- | --- |
| Pudge programs | Two programs, both disabled and disarmed. The independent route has one dedicated Data preparation slot, one dedicated worker, no independent window and no independent orders. |
| Learner | Real Supabase Auth sign-in reported Pudge mode, the 15,000,000-shannon suggested and maximum budget, no budget consent and empty purchase activity. |
| Shared exposure | **1,000,000,000 shannons** maximum, **3,001,000 committed exposure**, **996,999,000 remaining**. The precommit transaction explicitly accepted exactly the remaining capacity and rejected one shannon more. |
| Legacy obligation | **3,001,000 shannons held**, one issue permit, zero send permits, zero settled and no receipt or entitlement. The original program and wallet route were preserved. |
| Simulated records | **5 purchases, 5 receipts and 9 entitlements**, with identical pre/post fingerprints. |
| Database permissions and constraints | Verified the private RLS-enabled singleton exposure row and trigger, program-scoped slot and window keys, worker role boundaries and hash table RLS, primary key, uniqueness and attempt foreign key. The hash table remains empty. |
| Scoped worker | Production Next.js on loopback used the limited hosted DB path and registered worker's unique credential. Heartbeat returned **200** and the database recorded the heartbeat. The worker lease request returned **204**. An invalid credential returned **401**, a scoped independent worker observation of the legacy purchase returned **409**, and write-ahead preparation and send-permit requests were blocked with **503** while disarmed. No test request produced a permit, stored identity, invoice or payment. |
| Funded route | Pinned Pudge genesis, independent payer and merchant, and exact private channel validated read-only. Both v0.10.1 nodes are `ChannelReady`, with **100 CKB payer-to-merchant**, **0 CKB reverse**, and zero pending TLCs. The private merchant stdin probe used `node_info` only. |
| Local operation | The temporary production readiness server was stopped after the probe. Credential files remain ignored. Admission and payment execution are disabled. A fresh worker heartbeat and network checks are part of the later acceptance preflight. |

All **29 unit and worker tests**, disposable PostgreSQL suites, formatting, lint, strict TypeScript and the production build passed. The disposable suites include concurrent cross-program reservations, wrong-scope rejection, immutability, one-time permits and delayed settlement accounting. The original Fiber lab remains ready and drained, with its independent historical payment unchanged. There are zero new actual invoices, sends or settlements.

The next approval is for **exactly one actual browser purchase of Customer Churn Analysis → Data preparation**, reference **$3.00**, **3,000,000 shannons principal**, at most **1,000 routing fee**, and **3,001,000 maximum total**. After separate approval, the browser must record explicit learner budget consent. Only the independent slot may be armed. On success or uncertainty, disable admission and execution and disarm. Merchant Paid, a separate payer fee observation, one receipt and one checkpoint entitlement are required for acceptance. Upgrades and full-course purchases remain outside the window.


## Approved browser run · awaiting learner confirmation

The independent route passed the final preflight with a fresh hosted heartbeat, empty disarmed lease, private merchant stdin, and a drained payer balance of **10,000,000,000 shannons**. The original **3,001,000-shannon** reservation and the simulated baseline of **5 purchases, 5 receipts and 9 entitlements** were verified before arming. Only the independent window was opened. Its maximum deadline was **12 December 2026 at 16:54:04 Lagos** (15:54:04 UTC).

The local operator watches the window, closes admission and disarms on expiry, unexpected execution or a final result. The independent worker latches execution off after its single send or on uncertainty. The browser is handed over for the learner's explicit budget consent and the single confirm action. This entry records readiness and arming only. It contains no independent settlement evidence.

## Browser window closed and dashboard order reconciled

At 16:42:31 WAT on 12 December 2026, the independent window closed. The independent execution worker was stopped and both hosted Pudge programs are disarmed with checkout disabled. The independent worker's last hosted heartbeat was 16:42:30 WAT. The supervisor recorded “stopped on uncertain or unexpected execution.” The hosted independent slot is empty, with zero orders, expected hashes, issue permits, send permits or purchase observations. No independent invoice or payment was recorded. Application settlement, receipts and entitlements are zero for this run.

The authenticated learner-facing purchase RPC and budget match the reported dashboard. The displayed Data preparation order is legacy purchase `b8b422d6-912f-4b1b-9289-74a17495079f`, confirmed at 06:21:31 WAT. Its legacy issuance permit was granted at 06:21:33 WAT in generation 1. At 06:21:35 WAT the worker recorded `ambiguous` for `issue` with no diagnostic code or candidate hash. This attempt predates write-ahead identity. The expected hash and bound hash are absent. Zero send permits were granted. Merchant invoice creation and order-specific RPC statuses remain unverified because there is no authentic hash to query. The application maps the pending attempt state `issuance_unknown` to `under_review`.

Both independent v0.10.1 nodes returned `ChannelReady` on the pinned private Pudge channel. Payer local and remote balances were 10,000,000,000 and 0 shannons respectively. The merchant view mirrored them. Each node reported zero pending TLCs and zero offered and received TLC balances. These totals match preflight. The original hold remains 3,001,000 shannons and total actual exposure remains 3,001,000, leaving 996,999,000 under the shared cap. The five simulated purchases, five simulated receipts and nine simulated entitlements are intact. See [sanitized evidence](PHASE4_PAYMENT_EVIDENCE.json).


## Independent learner session correction

Supabase password sign-in with the dedicated local test fixture verified learner `714b3c03-e924-47d7-a304-b85d8f14ab54` (`lessonlatch-pudge-independent@example.invalid`). The confirmed Auth account is different from the legacy order owner and maps only to independent program `50000000-0000-4000-8000-000000000003`, slot 1. The slot is unused. The earlier dashboard values came from the legacy account. The available browser evidence does not establish whether an existing session or the selected sign-in credentials caused that account to be used.

The independent learner's authenticated read models returned no orders or owned courses, zero held and settled shannons and no budget consent. SQL confirmed no reservations, entitlements or budget row for the learner. Learn-to-Own credit is $0.00. The permitted budget is 15,000,000 shannons. Explicit consent would make the full 0.15 CKB available before checkout. Checkout is disabled while disarmed.

The previous supervisor's generic stop message also covers child exit. The operator closed the gate and stopped the execution worker during shutdown. Its final hosted snapshot contains no independent job, hash, permit or diagnostic, so it provides no evidence of a payment worker fault. The precise triggering branch was not logged. A new disarmed worker run with execution set to zero renewed its hosted heartbeat at 22:10:01 WAT. The readiness probe received authenticated heartbeat HTTP 200 and empty lease 204. The independent channel remained ChannelReady on both nodes with 100 CKB payer-to-merchant, 0 CKB reverse and zero pending TLCs. Private merchant stdin passed the read-only probe. The test worker was stopped after verification.

Pre- and post-restart ledger fingerprints were identical. The original 3,001,000-shannon reservation, one issuance permit, zero send permits and zero settled were preserved, along with five simulated purchases, five receipts and nine entitlements. Both programs remained disarmed. The closed historical window row was left in place. The local runner previously rejected any prior window row. Its locked conditional upsert now permits an expired independent row and rejects a still-active one. Node syntax, ESLint, Prettier and the read-only hosted SQL plan passed. No hosted window write was performed.

For browser verification use the disarmed loopback sign-in at `http://localhost:3215/sign-in` on the separate localhost hostname. Sign in with the dedicated fixture above. The password is stored locally in the Git-ignored `.env.supabase-test.local` entry `LESSONLATCH_TEST_PUDGE_INDEPENDENT_PASSWORD`. The live dashboard identity still needs verification after manual credential entry. Verify the account and zero balances and history before requesting separate approval to reopen the bounded window.


### Final disarmed readiness after learner sign-in

Supabase Auth recorded a browser session for independent learner `714b3c03-e924-47d7-a304-b85d8f14ab54` at 22:15:57 WAT on 12 December 2026. The hosted mapping still points to independent program `50000000-0000-4000-8000-000000000003`, unused slot 1. Authenticated read models confirmed an empty learning library and purchase history, zero held and settled shannons, and no budget authorization. The learner reported the same dashboard values. The automation tab showed sign-in, so browser identity was verified from the hosted Auth session record.

The disarmed readiness probe passed. The dedicated worker heartbeat returned HTTP 200, the lease returned 204, a cross-program observation returned 409, and disarmed identity and send requests returned 503. The pinned Fiber v0.10.1 channel is ChannelReady on both sides with 100 CKB payer liquidity, zero reverse liquidity, zero pending TLCs and private merchant stdin ready. The historical ledger fingerprint still matches. The original reservation remains 3,001,000 shannons with one issue permit, zero send permits and zero settled. Shared exposure is 3,001,000 shannons with 996,999,000 remaining. Five simulated purchases, five simulated receipts and nine simulated entitlements remain intact.

Both programs remain disarmed. Reopening the 25-minute window needs separate approval for one actual Data preparation checkout. The learner must first grant the 0.15 CKB budget and separately confirm the single 3,001,000-shannon fee-inclusive purchase in the verified session.


### Approved window reopened

On 12 December 2026 the local admission gate opened at **22:18:44.787 WAT**. The hosted expiry is **22:43:43.661 WAT**. The 25-minute deadline is calculated before the hosted arm transaction and the local gate opens after that transaction commits. Verified only the independent program was armed, the dedicated worker authenticated, and slot 1 was empty with no spending consent. The original program remains disarmed and its reservation remains the full 3,001,000-shannon shared exposure. The runner required its TypeScript loader and an idempotent local state-directory creation. Both initial launch failures preceded admission.

Use the verified independent account at `http://localhost:3214/account`. The learner must authorize 0.15 CKB, then separately confirm Customer Churn Analysis → Data preparation at 3,000,000 shannons principal and at most 1,000 routing fee. The local supervisor closes admission, stops execution and disarms after success, uncertainty or expiry. Settlement is pending learner action.


## Final acceptance result · passed on 12 December 2026

The independent learner confirmed **Customer Churn Analysis → Data preparation** once. Purchase and receipt `c327765b-7f38-4c63-b0a5-e8598af9def8` are fulfilled and durable. Pudge Testnet Fiber v0.10.1 payer `get_payment` returned **Success** and merchant `get_invoice` independently returned **Paid** for the same off-chain payment hash.

```text
0xc7376e016cf6845dfad25e16911a8016f0b0b76b1e2caf409c779f6f118f6612
```

| Hosted event on 12 December | WAT |
| --- | --- |
| Browser confirmation | 22:31:25.593 |
| Expected SHA-256 hash persisted | 22:31:26.658 |
| Single issue permit, generation 1 | 22:31:26.900 |
| Merchant invoice observed Open | 22:31:29.325 |
| Single send permit, generation 2 | 22:31:37.034 |
| Merchant Paid recorded on receipt | 22:31:41.997 |
| Payer Success observed and fee finalized | 22:31:43.323 |
| Independent program disarmed | 22:31:44.572 |

The expected SHA-256, bound invoice, payer session, merchant invoice and receipt all carry the same hash. Browser confirmation to merchant Paid took **16.404 seconds** in the hosted timestamps. Confirmation to the final payer observation took **17.729 seconds**. The payer node reported **276 ms** between its own payment-session timestamps. The two durations use different clocks and measure different parts of the flow.

| Accounting | Verified shannons |
| --- | ---: |
| Principal | 3,000,000 |
| Authorized routing ceiling | 1,000 |
| Actual routing fee | 0 |
| Unused fee reservation released | 1,000 |
| Independent principal and fee still reserved | 0 |
| Original unresolved reservation | 3,001,000 |
| Total shared exposure | 6,001,000 |
| Shared capacity remaining of 1,000,000,000 | 993,999,000 |
| Learner budget remaining of 15,000,000 | 12,000,000 |

Both nodes reported **ChannelReady** on the same private route before and after. Payer-side liquidity moved from **100.00 to 99.97 CKB** and merchant-side liquidity from **0.00 to 0.03 CKB**. Both sides reported zero pending TLCs after settlement. The channel funding transaction is `0x2dab92b58b358c3cabd7343f3304a3d935a78a18f70e0c3104dd55d80ffed060`.

The browser showed one successful receipt, one Data preparation entitlement, **$3.00 Learn-to-Own credit**, and **$9.00 / 0.09 CKB** remaining to own. Both other paid checkpoints remained locked. A fresh authenticated session recovered the receipt, credit and entitlement. The completed-progress count for Data preparation remained zero. Two browser replay grants succeeded. Two authenticated API replays returned the expected 220-byte protected CSV with a 60-second link and an unchanged payment ledger and budget. Anonymous asset and receipt requests returned 401. The unentitled educator account received 404 for those resources.

The actual educator report showed **one learner, one settlement, one checkpoint purchase, zero full-course purchases and zero upgrades**. Gross was **$3.00 / 0.03 CKB**. Illustrative commission was **$0.36 / 0.0036 CKB** and illustrative educator net was **$2.64 / 0.0264 CKB**. The simulated dashboard remained separate at five settlements. No educator or commission transfer was executed.

The local gate is closed, both programs are disarmed, the independent execution worker is stopped, and the payment-specific payer gate is clear. The historical fingerprint matched after accounting for the single new actual settlement. The legacy order remains unresolved with one issue permit, zero send permits and zero settled. Its hold, five simulated purchases, five receipts and nine entitlements remain intact. The 29 unit and worker tests passed. No further purchase, upgrade or payment retry was attempted.

**Submission evidence** · [Browser payment status](evidence/phase4d/payment-status.jpg) · [Receipt](evidence/phase4d/receipt.jpg) · [Course ownership](evidence/phase4d/course-ownership.jpg) · [Protected replay](evidence/phase4d/protected-replay.jpg) · [Learner dashboard](evidence/phase4d/learner-dashboard.jpg) · [Sanitized technical evidence](PHASE4_PAYMENT_EVIDENCE.json)

The screenshots cover post-settlement state. The pre-confirmation quote and consent are supported by the hosted budget, quote and permit records.
