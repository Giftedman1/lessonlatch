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
