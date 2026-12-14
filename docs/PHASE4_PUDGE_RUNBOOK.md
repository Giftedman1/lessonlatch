# Controlled Pudge Testnet integration

The local outbound worker uses the existing Fiber v0.10.1 Compose services and their loopback RPCs. Its fixed allowlist calls the pinned CLI through Docker argument arrays. Neither the web app nor inbound network clients receive Fiber RPC access. The pinned node public keys, Pudge genesis, channel ID and funding outpoint are verified on both sides. Channel readiness, native asset, pending TLCs, and a dry-run fee estimate gate dispatch. The historical image's dirty build marker remains unresolved.

## Controls and prerequisites

- `LESSONLATCH_PUDGE_ADMISSION=1` belongs only in the local acceptance app process. Default/unset disables new Testnet admission on HTTP. The database also requires an armed, expiring window and one of exactly three immutable authorized slots.
- `LESSONLATCH_PUDGE_EXECUTE=1` belongs only in the acceptance worker process. Default/unset permits observations without Fibre issue/send execution. Worker connectivity uses HTTPS or explicitly permitted local process-to-process IPv4 loopback HTTP.
- `LESSONLATCH_PUDGE_WORKER_TOKEN` and `LESSONLATCH_PUDGE_WORKER_ID` designate the dedicated machine scope. Keep the token in ignored local environment files. `LESSONLATCH_PUDGE_WORKER_API_URL` points to the private local app. Keep simulation and Testnet worker credentials distinct.
- The controlled worker verifies both nodes before observation and checks fresh drained directional liquidity before applying for send. The database compares it with the 5 CKB floor and all outstanding program reservations. Each request uses the 1,000-shannon maximum fee. The global 10 CKB guard is additional to the 24003000-shannon acceptance ceiling.
- The separate test cohort, existing immutable pricing versions and exact three purchase slots are database-enforced. A pending or unfinished preceding slot blocks the next slot. Real and simulated observation storage and educator aggregates are separate. A simulator account cannot enroll in a Pudge slot. A registered account receives zero authorized Pudge offers until separately provisioned.

## Acceptance sequence

1. Run `npm exec -- tsx scripts/verify-pudge-lab.ts` without mutation flags. Match both live channel snapshots and the archived lab proof before arming.
2. Run `node scripts/configure-supabase-dev.mjs --configure-pudge` to create or verify the two dedicated learners, register the machine, and keep the program disabled.
3. Build the existing app. Start it locally with its acceptance admission flag and start `npm -w @lessonlatch/worker run pudge` with its execution flag. Arm with `node scripts/configure-supabase-dev.mjs --arm-pudge` only for the founder-approved first window. Arming requires a fresh authenticated worker heartbeat. Always run `node scripts/configure-supabase-dev.mjs --disarm-pudge` in a finally or equivalent cleanup path.
4. Run `node scripts/accept-phase3-browser.mjs <local-evidence-dir> --pudge` with the `LESSONLATCH_ALLOW_PHASE4_BROWSER` value `AUTHORIZED_THREE_PURCHASES`. The browser explicitly confirms each amount in sequence. A failure or uncertain payment stops the acceptance run. It does not authorize a retry. Never re-arm a completed or uncertain run.
5. After disarming, save the sanitized slot output from `node scripts/configure-supabase-dev.mjs --phase4-evidence`. Recheck each settled hash read-only with `npm exec -- tsx scripts/verify-pudge-settlements.ts <sanitized-json>`. The off-chain payment hashes are distinct from the channel's CKB funding transaction.
6. Clear the local execution and admission flags. Read-only observation remains permitted for already-bound hashes. Screenshots are browser observations and should be kept separate from credentials and protected download links.

## Restricted resolution

The private `lessonlatch.pudge_review` routine is accessible to the database owner and the dedicated no-login operator role, with no grant to web or worker callers. It requires the expected generation, an explanatory reason and, when supplied, a stored observation event ID. Review actions are audited. Hold invalidates the lease and retains funds. Resume can schedule observation only when the original hash is known and an actual send may already have occurred. Unpaid closure is automated only for an unissued reservation with no permit. If issuance was permitted or any send is uncertain, it retains the reservation and does not issue another permit. Merchant `Received` is unsettled. Merchant `Paid` can grant access while the fee hold remains. The final payer fee is recorded only from a separate terminal read with both directions drained. Excess fee liability is recorded and pauses admission.

The operator workflow offers no force-paid, entitlement grant, payout or arbitrary balance operation. Full unresolved-payment resolution after a possibly executed send requires more reliable terminal evidence and a separate policy approval. For judging, use the screenshots and read-only proof of the three original payments. Additional spending requires explicit founder approval.
