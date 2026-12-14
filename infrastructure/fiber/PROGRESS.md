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
