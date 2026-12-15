# Phase 7A Railway rehearsal

This runbook is for the unfunded, private three-service rehearsal in `lessonlatch-fiber`. Cloud deployment and fresh cloud identity provisioning require founder approval. The worker runs a read-only readiness probe and has no worker API credential or payment authority. It requires both nodes to have zero channels. The existing local worker and signed-off payment routes still use their original Docker transport.

## Founder preflight

1. Open Railway project `006b986b-526a-435e-98fb-e14f204f37a3`. Confirm the remaining trial credit, expiry, Full or Limited verification, single-replica limits, and availability of three 0.5 GB volumes. Keep the Free Trial and no payment method. Do not submit a deploy or link a branch before approving a rehearsal.
2. After approval, stage the reviewed branch in the existing project. Use the repository root and the service variables below. Disable Git autodeploys. Use a single region and one replica per service. Omit public domains, TCP proxies, PR environments and a public HTTP healthcheck. The authenticated worker checks readiness over Railway private DNS.
3. Use 512 MiB and one shared vCPU for each FNN and 256 MiB and 0.5 vCPU for the worker where available. Set `RAILWAY_DEPLOYMENT_OVERLAP_SECONDS=0` and `RAILWAY_DEPLOYMENT_DRAINING_SECONDS=30`. Choose restart on failure with a bounded retry count. Mount an independent empty volume at `/state` for each service.
4. Approve a fresh unfunded identity bootstrap procedure before staging identities. Each FNN requires its own encrypted `/state/ckb/key`, persistent Fiber state and pinned public node identity. Bootstrap with no published port or peers, record only the public node identity, then stop the bootstrap process cleanly. Never copy historical keys or snapshots. Keep the decryption password separate from the volume.
5. Start both nodes, then the worker. Check private authenticated readiness, denied unauthenticated and mutating calls, correct version and Pudge genesis, two independent node identities, zero channels, and preserved state across restart. From Railway, also verify the approved external CKB HTTPS RPC and its block-zero hash. A Limited Trial that blocks required traffic fails the rehearsal.

| Service | Dockerfile and runtime settings |
| --- | --- |
| `lessonlatch-payer` | `RAILWAY_DOCKERFILE_PATH=infrastructure/railway/Fiber.Dockerfile`. Set `LL_FNN_ROLE=payer`, `LL_FNN_IDENTITY`, `LL_FNN_RPC_TOKEN`, `LL_FNN_KEY_PASSWORD`. Optional `LL_FNN_P2P_LISTEN` selects private-environment IPv4 or IPv6 binding. |
| `lessonlatch-merchant` | Same Dockerfile with `LL_FNN_ROLE=merchant` and a separate identity, password and RPC token. |
| `lessonlatch-worker` | `RAILWAY_DOCKERFILE_PATH=infrastructure/railway/Worker.Dockerfile`. Set `LESSONLATCH_PUDGE_EXECUTE=0`. Set `LESSONLATCH_CLOUD_PAYER_RPC=http://lessonlatch-payer.railway.internal:8230` and the equivalent merchant endpoint. Set `LESSONLATCH_CLOUD_PAYER_TOKEN`, `LESSONLATCH_CLOUD_MERCHANT_TOKEN`, `LESSONLATCH_CLOUD_PAYER_IDENTITY` and `LESSONLATCH_CLOUD_MERCHANT_IDENTITY`. |

The node gateway accepts authenticated read requests on port 8230 and forwards a role-specific allowlist to loopback FNN RPC on port 8227. P2P uses port 8228. Pudge config pins the external HTTPS RPC, disables auto-accept and gossip sync for the private rehearsal, and enables synchronous store writes. Credential-bearing requests and FNN process output are excluded from logs. The worker emits readiness changes and checks again every 60 seconds when healthy or 10 seconds when unhealthy.

## Credit and recovery gates

Use the $4 operating envelope and preserve $1 for recovery. Track actual usage against $0.13 / $0.40 / $0.93 / $1.87 / $2.80 / $4.00 on days 1 / 3 / 7 / 14 / 21 / 30. The trial clock starts when granted. Check the first hour, then day one, and revise the forecast using actual Railway RAM, CPU, disk and egress. A local memory measurement is not a billed reading. Alert at 250 MB and treat a node volume at 350 MB as unready. Stop for founder review if projections exceed the envelope.

Before funding, prove a full encrypted recovery drill. Shut new admission, revoke mutation authority, keep the nodes and observer available for reconciliation, and preserve every unresolved reservation. After the operator verifies the settlement or hold status of each attempt, gracefully stop processes and take a consistent encrypted backup of both FNN data directories and worker recovery state. Preserve password recovery material separately, test checksums and recovery in isolated unfunded fixtures, and never start cloned funded identities concurrently. Document any unresolved attempt and the restart order before teardown. The current implementation has no live cloud jobs or funded backup test.

## Remaining implementation gate

The rehearsal transport cannot issue or send payments. The connected cloud worker, application-backed short admission lease, gateway verification of fenced mutation authority, adaptive queue polling with prompt uncertain-payment recovery, and separate marketplace payment program and funding limits remain required for Phase 7F. Existing local stale-lease, write-ahead and observe-only recovery tests cover the accepted local route. They do not establish cloud mutation readiness.

[Railway Dockerfiles](https://docs.railway.com/builds/dockerfiles) · [Private networking](https://docs.railway.com/networking/private-networking/how-it-works) · [Deployment teardown](https://docs.railway.com/deployments/deployment-teardown) · [Pricing](https://docs.railway.com/pricing/plans)
