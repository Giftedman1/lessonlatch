# Fiber publication checklist

Updated for Phase 5G.5D on 14 December 2026 WAT. Private staging is complete. Public activation and deployment require separate authorization.

## Verified locally

- [x] Candidate package and seal open with the existing verifier. The amended seal is pinned only in the proposed registration. Ten lessons, one public worksheet and 27 private objects match the plan.
- [x] Stable course, slug and ordered checkpoint identities are internally consistent and showed zero hosted collisions. One preview and four paid checkpoints match the prices and the sealed category/profile.
- [x] Archive records the private bucket keys, owner checkpoint IDs, MIME types and exact SHA-256 values. Repeated logical resources map to separate checkpoint-scoped objects. Archived public download has no Storage key.
- [x] Existing Churn release, controls, pricing and ownership preserved. Existing hosted Pudge checkout scope stays fixed. Simulation and unauthorized-access expectations documented.
- [x] Optional lab reference review and clean offline starter complete. Video deferred and Churn v1.0.1 validation independent.
- [x] Course-specific captions, Fiber offline and capstone disclosures, and course-aware server-rendered checkout verified locally. The 29 previously sealed payload files remain byte-identical.

## Review before publication approval

- [x] Publication proposal retains the existing LessonLatch educator identity and account mapping. The cover is integrated only in the proposed release. Its verified hash is `00c24b57e12550a3e93c4709040cf9facaa2d8b765888cc6831bdc1658e3a7c1`.
- [x] The founder explicitly confirmed distribution rights for course materials, starter code and final artwork and approved the exact Phase 5G.5D staging seal.
- [x] The founder approved $14.00 / 14,000,000 shannons, 1,200 basis points illustrative commission and 8,800 basis points illustrative educator allocation. Price version `7974652f-5b48-44c2-9de8-4d935d0dd538` was recorded before insertion.
- [x] Wire the supplied final 960 × 540 WebP into the proposed release and seal its source, hash and size. The existing CourseArtwork renderer keeps the title in HTML and the cover decorative.
- [ ] Recheck the approved seal, presentation and checkout states in the authorized publication environment before visibility.
- [x] Launch policy restricts checkout to existing eligible simulation members when authorized. Actual Fiber checkout stays unavailable, with no new memberships or Pudge scope changes.
- [ ] Authorize publication, any required hosted operation and the release cutover explicitly.

## Completed private staging and deferred cutover

Steps 1–4 were completed for staging and loopback checks. Step 5 requires independent review and separate activation approval. Use the [coordinated activation and rollback runbook](FIBER_COORDINATED_ACTIVATION_RUNBOOK.md).

1. Record the previously deployed registry and trace configuration plus financial and catalog checksums. Check the hosted project, educator foreign key and no competing use of the proposed IDs. Stage the course as unpublished, five checked checkpoints with ordinals 1–5, an unpublished immutable price version and four positive price rows. Include no paid row for the free preview. Confirm the publish trigger accepts the exact total and ensure the preparation does not grant ownership or create intents.
2. Create only the planned objects in private `lessonlatch-content` under `fiber-micropayments/v1.0.0/`. Use no overwrite. Stage metadata bound to each checkpoint with `published=false`. Read bytes back and compare every hash, MIME and size. Stage against the sealed candidate. A duplicate key is an operator stop unless bytes and identity are already identical.
3. Verify RLS still requires the exact course checkpoint entitlement for paid keys. Test anonymous and wrong-course denies and a permitted synthetic owner on an isolated approved preview or staging fixture. Check invalid ID, mismatched bytes and missing assets fail closed. Review existing Churn URLs, receipts and library separately.
4. Prepare the approved app bundle with the new explicit registry entry, correct approved cover, exact seal, Fiber package trace inclusion and draft exclusion removed only for the reviewed version. Retain the Churn v1.0.0 include and v1.0.1 exclusion. The Fiber runtime now requires both the exact registry entry and a matching published catalogue row. Keep the staged app on protected or loopback infrastructure before the coordinated cutover.
5. When all checks pass, make the reviewed price and asset metadata available as part of the approved cutover, coordinate the published course flag and app pointer, and route live traffic only after both are consistent. Avoid exposing a catalogue entry that points to missing curriculum, or a public preview prematurely via the registry. Confirm the post-cutover read view, public access, expected simulated controls, no actual checkout, entitlement denials and hosted fingerprints. Retain the release record and monitor errors.

## Interruptions and rollback

- Before activation, leave the course and asset rows unpublished and keep the active app unchanged. Resume only after comparing existing staged data with the reviewed IDs and hashes. Do not overwrite a mismatched object or publish incomplete metadata.
- If staging partly succeeded, reconcile object keys and rows against the supplied plan. A newly staged draft can be hidden or abandoned under separate approval. Retain the previous bundle, immutable release hashes, assets and prices.
- If the catalogue is visible before the correct code, hide the new listing and verify all routes. If the preview is visible too early, restore the previously approved registry before ownership has been issued. A catalogue-only rollback does not hide a registry-backed preview.
- If learners have acquired access, preserve the registered protected release, price pins, receipts and entitlements. Hide the listing or close its authorized admission while keeping entitled reads possible. If the preview itself must also disappear, use an approved route-specific visibility change that leaves entitled access intact. Do not delete authorized assets or rewrite published prices.
- Compare post-recovery signatures and authorization outcomes. Record the incident and stop on any unexpected money, ownership or eligibility change.
