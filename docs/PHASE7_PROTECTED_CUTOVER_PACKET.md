# Phase 7 protected cutover approval packet

## What is verified

The canonical Netlify site [lessonlatch](https://lessonlatch.netlify.app), Project ID 877844c8-dc70-4bd6-8b35-7f3b444392bf, has Private Production and Private Deploy Preview visibility with builds stopped. Its currently assigned rollback deploy is `6b207f0a1033a130ca98c474` at `d45ab5d893befe0ea0cc9670109be24077cc55e4`. The dashboard reports one SSR function, one edge function, 63 files and 4.5 MB for that artifact. Keep the separate Churn-only fallback `6b2075e025f5f39b7835f395` at `5bd7fa2d8b7523bd9e7e7264d0d8eb568af5c697` available as a second-line fallback. The overview displayed 193 credits. Verify actual usage/billing headroom immediately before an approved build. A clean external probe returned 401 on the canonical alias and 200 on the separate simulator alias. [Current deploy](https://app.netlify.com/projects/lessonlatch/deploys/6b207f0a1033a130ca98c474)

A CA-verified, repeatable-read, read-only query of `ngkowcpbshepxeyvoajs` showed 6 Auth users and 6 identities, 11 orders, 10 receipts, 25 entitlements, 11 historical reservation rows with **zero positive reservations**, zero active or unfinished jobs, two published courses and 59 Storage objects with zero public buckets. The only program was simulation and its checkout flag was still on. Its aggregate holds were zero and settled amount was 92,000,000 shannons. The sandbox must be contained and simulation admission closed before any migration. It is separate from `lessonlatch-dev`, where a fresh, separate read-only query confirmed eight receipts, 15 entitlements, zero armed Pudge programs and exactly one positive 3,001,000-shannon reservation. The target Auth Settings API reported public signup disabled and mailer_autoconfirm=false. Keep signup disabled throughout protected testing. Before any separately approved public rollout, configure immediate signup according to the accepted Phase 7 auth policy without enabling external mail workflows.

On the sandbox, both `lessonlatch_setup.migrations` and `supabase_migrations.schema_migrations` were absent. The expected scoped-slot column, write-ahead table and marketplace control table were also absent. **Hosted predecessor checksum verification is unavailable.** Use approved schema provenance as described below. Do not create historical checksum entries based on filenames or inferred application history.

The Railway payer reached `lessonlatch-merchant.railway.internal:8228` in three seconds or less using a TCP connection with no application payload. No peer handshake, channel negotiation or RPC write was part of the check. The trial banner still showed $4.99 and 30 days. Keep the deployment branch frozen, run the 24-hour read-only usage assessment in parallel, keep the USD 4 trial operating ceiling and USD 1 trial reserve, and incur no monetary expenditure.

The current Routine/ACL inventory (53 rows), Auth users and identities, and Storage bucket and object metadata all matched their encrypted snapshot digests. The combined disconnected restore then passed again on Docker with historical Auth stopped and data preserved. All 59 byte payloads were checksum-verified in the prior separate disconnected asset rehearsal. This establishes the inspected snapshot baseline. The original migration-file checksums on the host remain unavailable.

## Supabase cutover and rollback

1. **Pin the target and provenance.** Record the project ref, TLS hostname, restore custody, cloned migration history, both Netlify deploy IDs and current alias. Compare the exported application and public function definitions, grants, tables, columns, ledger constraints, trigger functions and Storage/Auth policies with a disconnected restore of the current snapshot and a clean replay of expected predecessors. Read-only SQL verified both legacy budget and progress RPCs denied to anonymous and authenticated roles, with only the trusted app role allowed to execute the internal counterparts. Recheck these 014/015 protections before commit and complete direct HTTP denial tests during protected acceptance rather than assuming them from history. Record any difference and its reviewed disposition. Where hosted historical migration hashes do not exist, retain the verified local checksums and report exactly what the live schema proves. Founder approval of that provenance is required before any SQL. Create an auditable ledger for new steps only if covered by the cutover approval.
2. **Freeze the simulator and take the cutover checkpoint.** Contain the public demo site and immutable deployment URLs, close simulation admission and recheck zero leases and unresolved reservations before retiring the scoped simulator credential. Record Auth flags, redirect allowlist, sample access policies and fingerprints for orders, budgets, receipts, entitlements, completion, both course releases, private object metadata and all object hashes. Make fresh read-only exports using the established DPAPI CurrentUser destination and record encrypted archive checksums. Preserve existing Auth UUIDs and history. Verify disconnected read-back and a recovery rehearsal with Auth and outbound delivery stopped. [Verified backup custody and restore commands](PHASE7_BACKUP_REHEARSAL.md) · [Supabase backup and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
3. **Apply with all payment gates closed.** Apply the compatibility files 009–011 and marketplace files 016–022 in the stated order, only after exact input hashes, dependency checks and the disconnected migration rehearsal pass. Use a controlled transaction for each approved atomic batch and record the exact SHA alongside successful application. Recheck data fingerprints and privileges in the transaction before commit. Require zero new actual orders, budgets, holds, permits and entitlements. Confirm that 011's compatibility program and both marketplace switches remain closed. No Auth UUID is seeded as administrator. Provision the founder UUID and quarantine eligible historical demo identities only under the approved identity plan. Preserve all Auth rows and ownership. Verify that existing sessions cannot reach mutable marketplace RPC after quarantine.
4. **Use scoped credentials.** Use the owner migration account only for approved SQL and backup operations. Use a dedicated project key for server-side Storage access on the canonical site only. The existing Storage client expects a privileged Supabase secret. Provider scope is still project-wide, so keep the key in server runtime only and retain app-level bucket, object and entitlement checks. Keep it out of the browser bundle, Git, logs, previews and Railway. Use three distinct Session pooler logins with TLS certificate and hostname verification, one for the worker and one per gateway, granting only `lessonlatch_market_worker`, `lessonlatch_market_payer_gateway` and `lessonlatch_market_merchant_gateway` respectively. Seal their connection strings on the corresponding Railway services. Verify positive permissions and cross-role denies on the disposable stack. Deploy them and bind the worker/channel only under the separately approved funded payment phase.
5. **Rollback.** Before commit, roll back the batch on the first discrepancy. After commit, close signup and both payment switches, preserve read-only reconciliation and holds, and reassign the verified prior private Netlify deploy. Restore the previous approved Auth configuration without reopening the simulator. Keep the demo site contained and finish reconciling any concurrent or uncertain observations by exact hash. Use isolated restore or an audited forward correction for database recovery. A production data restore requires separate approval and reconciliation of all writes since the checkpoint.

### Approved-source checksums to lock before migration

SHA-256 over UTF-8 file content with LF normalization and no BOM. Verify directly from the approved local source revision and repeat from the actual execution checkout.

```text
8761df37b7495819dd16e12cc1b1628d06a5f03f02508342013fb85eb90d28e4  supabase/migrations/202612120009_pudge_review_evidence_binding.sql
cf72fe5fc33dcc559df1bb4f8fc07cc142a0e7064000a6080097f50519c64f30  supabase/migrations/202612120010_pudge_write_ahead_identity.sql
69175697a39e1293d001d949f0e45871d8c05dab8f84b8e2f2e1b0448a5dceaa  supabase/migrations/202612120011_independent_pudge_acceptance.sql
87fd108a49e068e23e2a780deaa652cccb7bf6b245cd588c82c734c20fc1a85f  supabase/proposed/202612120016_public_identity.sql
9a550cd18db8bb0728b80fb01a8d9b54d92bda196a755d476f48c3af2beaabae  supabase/proposed/202612120017_marketplace_catalogue.sql
361614194fa239ec916e0d13131580aa7ba677762dce57c53d131d362e72e617  supabase/proposed/202612120018_marketplace_publication.sql
59638b07c1294c2cdb9b3b7578c626f6f7523329962dc279abae165dd71fa430  supabase/proposed/202612120019_lesson_progress.sql
3d32e5b8b8956d3c553572de87b1e80434186e4c84d7eccb7aeba3dc503c9e47  supabase/proposed/202612120020_sponsored_checkout.sql
190014646d11b819dfced3992143bb12bca8d1a8920c883f3050c5dd60013813  supabase/proposed/202612120021_market_worker.sql
29328f2b9ad0de2d441d296474941eaaa69a47a520ad105fb4145347e44dcbcb  supabase/proposed/202612120022_market_gateway_roles.sql
```

## Owner-only Netlify release sequence

The offline Linux Production build of the reviewed web source succeeded with SSR and Proxy. The scan used the adapter's resolved publish path inside the post-build hook and observed 62 static files, 46 under _next/static, and zero prohibited artifacts. The same predicate is now included in the candidate build guard. Its direct fixture accepted one safe tree and rejected seven unsafe or empty trees. The hosted replacement remains pending approval, so repeat the inventory check using its new immutable deploy ID.

Use the existing site [configuration](https://app.netlify.com/projects/lessonlatch/configuration/general). Confirm Project ID 877844c8-dc70-4bd6-8b35-7f3b444392bf immediately before any API or build operation. Prepare one exact agreed SHA on a branch outside the frozen Railway deploy branch. Confirm GitHub visibility, remote ref, no unreviewed code and no second build queued. Keep Production and previews private. Use repository root as base, `apps/web` package path, Node `22.23.3`, npm `10.9.9`, root `netlify.toml` and OpenNext `5.16.11`. Confirm the site serves the canonical origin and owner-only denial. After the approved cloud build, restore stopped builds and confirm both deploy ID and source SHA.

Use the following exact Production bindings once the target schema is ready and before the owner-only build.

| Variable | Production value or handling |
| --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | https://ngkowcpbshepxeyvoajs.supabase.co |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Production target publishable key |
| LESSONLATCH_PUBLIC_AUTH_PROJECT | ngkowcpbshepxeyvoajs |
| LESSONLATCH_MARKETPLACE_PRODUCTION, LESSONLATCH_PUBLIC_AUTH, LESSONLATCH_MARKETPLACE, LESSONLATCH_HOSTED_COURSE_RELEASE | 1 |
| LESSONLATCH_SIMULATION_ENABLED, LESSONLATCH_HOSTED_READ_ONLY, LESSONLATCH_AUTH_EMAIL_WORKFLOWS | 0 |
| LESSONLATCH_FIBER_RELEASE_SEAL | 9c2fcb333abfb1e52a6033b9e33196b6fa997bcfc39d21cc644bc3ec1c88521b |
| LESSONLATCH_MARKETPLACE_STORAGE_KEY | Target server-side Storage credential, runtime scope |
| LESSONLATCH_SANDBOX_PROJECT_REF, LESSONLATCH_DATABASE_URL | Unset |
| NODE_VERSION | 22.23.3 |

The existing read-only flag and exact Auth project are hard checks in the application. A stale flag or missing binding would leave marketplace routes disabled even though the web build compiles.

 Keep provider public signup disabled. Keep `LESSONLATCH_MARKETPLACE_STORAGE_KEY` server-side and keep sandbox, legacy privileged database and payment-execution settings out of Netlify. Configure Supabase Auth with the exact canonical origin and approved callback URLs. Hold both payment switches closed. Compare the deployed file inventory and counts with the locally verified *resolved* publish directory. Require SSR and Proxy entries, and reject raw server paths, maps, traces, credentials, recovery files and protected educational source. Run negative checks on both public alias and immutable deploy from a clean browser. [Runtime and packaging](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/) · [Auth redirects](https://supabase.com/docs/guides/auth/redirect-urls)

## Bounded actual Pudge funding proposal

- Proposed approval F1 is **one official 10,000 CKB Pudge faucet claim for each of the two independently verified fresh funding locks**. Maximum total test funding is 20,000 CKB. Both addresses were captured as funding-lock arguments through the node-local read-only `node_info` path and separately decoded back to the same public lock arguments with CKB CLI. Both independent Pudge endpoints reported zero current live capacity under their exact locks. Attach the addresses below to the approval. Never substitute the historical wallets or request duplicate claims. [Pudge network and faucet](https://docs.nervos.org/docs/getting-started/ckb-networks) · [Faucet claim denomination](https://faucet-api.nervos.org/)
| Wallet | Exact Pudge Testnet faucet address |
| --- | --- |
| Railway payer | ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqtne76z7jxp79ddnvau0anwthy5f6yj7cg2dv0fn |
| Railway merchant | ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqwahlwkw985ga28lelc5a8c8tapewnaw2caqy353 |

- Proposed F2 is **one private native CKB channel** with 200 CKB payer contribution, 100 CKB merchant contribution, exactly the two independently confirmed 10,000 CKB faucet outpoints, and total miner fee from 1 to 2,000 shannons. Payer change is 9,800 CKB minus its fee share and merchant change is 9,900 CKB minus its fee share. Both changes go to their own verified locks. Freeze the funding output lock arguments and exact cell dependencies independently before signing. Extra inputs, mismatched change, dependency changes, the wrong chain, new negotiations and automatic replenishment fall outside this proposal.
- The historical transaction is evidence of the v0.10.1 RPC path only. The local funding manifest fixture uses a real CKB CLI signer with ephemeral keys and an isolated mock CKB cell source. Its guard verified a 1,500-shannon fixture fee and two real ephemeral signatures, and rejected alternate inputs, wrong change, excessive fees, changed dependencies, unexpected transaction fields and swapped witnesses. Before any live signature, verify both cloud wallet addresses and independently confirmed outpoints, complete the pinned-Fiber peer handshake and prove custody-compatible signing for each approved key inside its service or approved signer. The existing Railway image has no verified path for using its encrypted resident key with the external signing guard. A valid fixture signature does not authorize changing or exporting a real key. Keep the frozen revision, private gateway allowlists and current volumes until a narrowly scoped operator path and rollback pass review. Only the separately approved supported `submit_signed_funding_tx` call may broadcast after independent final verification. Stop and reconcile by transaction hash if submission is uncertain. [Fiber funding flow and recovery](https://www.fiber.world/docs/concept/channels/external-funding)

## Product and submission acceptance

This comparison uses the accepted engineering trace, founder directives and published hackathon rules. The approved standalone BRD, PRD and FRD were not available in the accessible checkout or attachments. Reconcile their requirement identifiers before declaring formal document signoff.

| Area | Existing evidence | Remaining |
| --- | --- | --- |
| Two-sided marketplace, browse, course creation and moderated publication | Disposable role/onboarding, authoring, private asset, moderation and public catalogue fixtures | Protected hosted end-to-end with fresh restricted learner and educator, audited founder administrator |
| Authentication and access | Provider-backed signup and password change locally, role and asset isolation, free preview and retained-access coverage | Hosted registration, direct-provider rate limits, quarantine of existing sessions and protected resource smoke checks. External email verification and recovery are already deferred by the approved Phase 7 directive |
| Learning budget, retained progress, Learn-to-Own and receipts | Disposable browser check for inline decimal budget consent and fresh quote, separate confirmation, no order on budget save. Fee-inclusive cap, entitlement and recovery regressions, and historical real Testnet evidence for three purchase types | Cloud marketplace checkout on the new bound channel and durable receipt/access after restart |
| Fiber payments without the laptop | Railway nodes and observer run independently, gateways and TCP reachability pass, write-ahead and permit workflows tested in fixtures | Cloud peer identity handshake, guarded resident-key operator path, approved funding and verified cloud settlement. No cloud settlement is claimed |
| Educator earnings, support and continuity | Scoped earnings attribution exists; published browser report and known rollback artifact | Actual cloud earnings, monitored support, trial retention and service plan beyond Trial. Real educator payouts remain excluded under the approved Phase 7 directive |
| Hackathon submission | Private source and prior product demo exist. Published rules accept a public interface plus video of real Fiber functionality | Canonical URL publicly reachable under release approval, refreshed demo with explicit cloud evidence, judge source access, team and audience summary, market validation/acquisition, technical explanation, roadmap and eligible allowance decision. Submit through CKBoost by 18 December 23:59 UTC |

The organizer's minimum evidence is separate from the product goal. The release target remains public two-sided onboarding and actual cloud-based Fiber payments. [Approved Phase 7 marketplace trace](PHASE7CD_MARKETPLACE.md) · [Phase 7 acceptance matrix](PHASE7F_CLOUD_ACCEPTANCE.md) · [Official hackathon rules](https://talk.nervos.org/t/show-me-the-use-case-fiber-network-product-hackathon-announcement/11371)

## Acceptance run evidence

The fresh disposable browser run passed at 390px and 1440px using Auth, PostgreSQL and Storage, covering authoring, admin publication, catalogue, preview, access denial and learner checkout visibility. The disconnected transition rehearsal applied the proposed changes and verified preservation and closed payment boundaries. The 67-test repository suite and standalone offline signer check passed. The founder-approved budget presets are 0.15 and 0.30 CKB, the maximum per learner is 0.50 CKB and the atomic global exposure cap is 10 CKB. These limits still require real directional cloud liquidity at activation, including fees and unresolved liabilities. No hosted registration, migration, deploy, faucet claim, channel negotiation or payment execution was used for these results.

## Ordered founder checklist

**Approval decisions**

1. Approve the protected Supabase cutover after reviewing the provenance procedure for the missing historical ledgers, current simulator containment, cutoff checkpoint and verified recovery. Approve named administrator provisioning and historical-account quarantine separately within that packet.
2. Approve one SHA-pinned owner-only Netlify build with included credits. Confirm the isolated deployment branch or controlled source-upload path and no change to the frozen Railway source branch.
3. Approve the exact faucet recipients and amounts as a separate intake-only gate. After cloud signer custody and peer handshake are verified, review the two confirmed outpoints and independently approve the one 200/100 CKB channel under the 2,000-shannon cap. Approve any required Railway config or build separately.
4. After ChannelReady and protected end-to-end readiness, approve a bounded actual cloud checkout acceptance window. After successful settlement and preservation verification, separately approve public visibility and provider signup.

**Dashboard actions only if owner access is required**

1. At the approved cutover window, confirm Netlify project ID/usage and protection, contain the simulator aliases, and confirm Supabase signup stays closed and the canonical callback settings are correct. These controls take effect only under the respective approval.
2. Capture the 24-hour Railway usage snapshot and verify the Git trigger configuration. A fresh Git push to the frozen branch waits for the verified trigger state. No networking or dashboard configuration is required merely for the successful TCP probe.
3. At public release, apply only the approved visibility and Auth changes. Review fresh anonymous and protected probes, invite verified judge identities to the private source as approved, and submit the final package.

Run protected cutover and cloud signer prep in parallel on December 16. Make the December 17 launch decision based on verified protected and actual-cloud acceptance. Treat trial usage as a parallel observation until it reaches its operating stop threshold.
