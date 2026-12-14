# Fiber v0.10.1 · Testnet setup and preflight

**This course is offline-first.** The simulated RPC fixture, historical Phase 4 data and starter contain everything required for assessment. This optional, learner-owned Pudge Testnet extension was reviewed against pinned sources and **has not been freshly executed**. Use only independently controlled Testnet nodes and balances.

## Prepare the two roles

1. Check Docker and Compose compatibility. The official Docker image is `nervos/fiber:0.10.1`; the Git tag is `v0.10.1`. The Docker Hub OCI index was verified for Linux AMD64 and ARM64, and the course example pins its digest. A tag or manifest check alone does not establish how a running node was built. Record `fnn --version` and the actual image digest if you choose to operate the optional lab. [Docker guide](https://www.fiber.world/docs/quick-start/run-a-node/docker) · [Pinned release](https://github.com/nervosnetwork/fiber/releases/tag/v0.10.1)
2. Create separate `payer-data/ckb` and `merchant-data/ckb` directories outside any existing lab. Generate independent Testnet-only keys. Place each raw, 64-character hex private key without the `0x` prefix in its own `ckb/key` using the official secure key-export procedure. On first successful start Fiber encrypts this file. Create separate `payer.secrets.env` and `merchant.secrets.env` files, each containing only its `FIBER_SECRET_KEY_PASSWORD`. Restrict permissions, ignore the files and state directories in Git, and keep the passwords available for subsequent restarts.
3. Start from the complete pinned `config/testnet/config.yml`, including its CKB contract dependencies. Put one reviewed copy named `config.yml` into each role directory before using the Compose example. It starts with explicit `-c /fiber/config.yml`, which bypasses the image's automatic Testnet config copy. In each copy make the following changes **in the existing sections**. Remove the bundled bootnode entries. Use a verified Pudge chain endpoint and preserve the pinned contracts and service list. [Pinned Testnet template](https://github.com/nervosnetwork/fiber/blob/v0.10.1/config/testnet/config.yml) · [CKB networks](https://docs.nervos.org/docs/getting-started/ckb-networks)

```yaml
# Relevant fields only. Keep the rest of the pinned Testnet config.
fiber:
  chain: testnet
  listening_addr: "/ip4/0.0.0.0/tcp/8228"
  bootnode_addrs: []
  announce_listening_addr: false
  announced_addrs: []
  auto_accept_channel_ckb_funding_amount: 0
rpc:
  listening_addr: "127.0.0.1:8227"
```

4. Save the example as `compose.yml` and run `docker compose -p fiber-course config --quiet`. Do not print resolved configuration. Run `docker compose -p fiber-course up -d` only when deliberately starting your own optional lab. There are no published host ports. The bridge permits P2P between the two roles and outbound access to the chosen CKB RPC. Do not add a third peer or any host port. Inside each container use `fnn --version`, `fnn-cli --version` and `fnn-cli info`. In the `info` response compare the two independent `pubkey` values, the approved `chain_hash`, and zero native CKB auto-accept contribution. Check the chain endpoint's genesis separately against the official Pudge chain and verify the loopback RPC address in both configs.
5. Establish the direct peer connection only in the isolated lab. Run `docker compose -p fiber-course exec -T payer fnn-cli peer connect_peer --address /dns4/merchant/tcp/8228`. If supplying a peer ID from a trusted local source, a `/p2p/{peer-id}` suffix can bind the address. Use `fnn-cli peer list_peers` inside both roles and compare the connected public keys to the trusted `info` observations. An accepted dial by itself does not prove that the intended merchant is connected.

## Route and channel checks

Use an existing verified private route in your isolated lab where possible. A new channel opening can spend on-chain even before the first invoice. Before considering a new channel, require confirmed learner-owned funding inputs, room for funding and shutdown capacity, agreed contributions and independent fee review. Never substitute a wallet balance for channel liquidity. The ordinary internal-funding API can advance funding after mutual acceptance. If your policy requires exact input, change or absolute-fee checks before signing, use a separately reviewed supported funding workflow or take the offline path.

The following v0.10.1 requests are **shape references**. Do not submit placeholders. Use a single positional object, type nonnegative amounts as hex shannons, and review the complete request before making any state change.

| Role | RPC method | Relevant fields and result |
| --- | --- | --- |
| Payer | `open_channel` | `pubkey` from verified peer, `funding_amount`, `public:false`; optional `funding_fee_rate` in shannons per kB. The response supplies `temporary_channel_id`. A rate is not a guaranteed total fee. |
| Merchant | `list_channels` | `{"only_pending":true}` to inspect opening attempts by peer. Do not combine with `include_closed:true`. Match the payer's temporary ID before approving. |
| Merchant | `accept_channel` | `temporary_channel_id` and merchant `funding_amount`. The response supplies the final `channel_id`. Native CKB auto-accept is disabled in this worksheet. |
| Both | `list_channels` | With `{}` or optional `pubkey`, require the same final channel and correct peer, `is_public:false`, native asset, enabled and `ChannelReady`. Check the on-chain funding confirmation separately for a new channel. Require sufficient outgoing payer liquidity above principal plus fee cap and an empty `pending_tlcs` list for this clean-baseline exercise. |

Container-local read commands include `fnn-cli channel list_channels` under either role. If no route is ready, no approved funding procedure is available, a funding result is uncertain, or a peer/version/network check fails, stop the live lane and use the offline observations. A timeout does not authorize a second funding proposal. [Pinned channel RPC](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-lib/src/rpc/channel.rs) · [Pinned CLI guide](https://github.com/nervosnetwork/fiber/blob/v0.10.1/crates/fiber-cli/README.md)
