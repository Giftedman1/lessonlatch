# Phase 7F marketplace Storage replacement

This candidate uses the existing Supabase public project URL, publishable key and authenticated cookie session. It removes the application's marketplace Storage secret. It leaves Customer Churn, the Fiber course, the legacy Storage bucket, course seals, worker configuration and financial processing on their existing paths.

## Authorization

| Caller | Download | Upload and mutation |
| --- | --- | --- |
| Visitor with the publishable key | Only the exact cover or explicit preview asset of a currently listed release | Denied |
| Active learner | Public assets and exact resources covered by their checkpoint entitlements, including after a release is delisted | Denied |
| Educator | Own review materials, public assets and any separately entitled resources | Create-only with a five-minute permit for the exact object, current editable draft revision and owner |
| Marketplace administrator | Submitted review materials, public assets and separately entitled resources | No cross-educator uploads or published-object mutation |
| Suspended or unrelated user | Public assets only | Denied |

The Storage operation policies reject listing, signed download and upload URLs, copies, moves, replacements and deletions. The app verifies file size and SHA-256 before returning an attachment and sets private, no-store responses. Draft resource removal removes the draft metadata reference. Bytes are retained so failed uploads can be cleaned up by a separate audited operator procedure. Upload permits are rate-limited to 60 per educator per hour and expire after five minutes. The marketplace bucket stays private and accepts PNG and plain text up to 512,000 bytes.

## Approval and deployment order

1. Review migration 202612120023 and the candidate commit. Confirm the ten cutover migrations still match their approved checksums and the new migration is absent. Confirm the target's authenticated Storage API implements operation-aware policies. Confirm its bucket is private, the demo URLs remain disabled, signup and checkout remain closed, and the backup integrity and historical baseline still match the committed cutover.
2. Obtain separate approval to apply only migration 202612120023 to the cutover target. Apply in one transaction with a short lock timeout. Confirm the full before-and-after protected row fingerprints, bucket isolation, authenticated execute grants, anonymous prepare/attach denial and no legacy object or financial mutations before committing. Reload the PostgREST schema cache using the existing reviewed procedure, then verify access with authorized fixtures only.
3. Obtain approval for the exact source push and a single owner-only canonical Netlify Production build on the existing Free project. Keep automatic builds stopped outside this attempt and verify available included credits. Use the existing release and project binding, with both payment switches and public registration off. There is no replacement Storage secret or paid plan requirement. Leave the frozen Railway branch and the historical deployment unchanged.
4. Verify the exact deployed SHA, OpenNext SSR and Proxy handlers, real static inventory, owner-only denial and protected marketplace Auth, authoring and access checks. Reconfirm release seals, 59 retained private objects, 11 historical sandbox orders, 10 receipts and 25 entitlements, plus the untouched historical project and its 3,001,000-shannon hold.

If authorization or preservation fails inside the transaction, roll back immediately. If a deployed issue requires containment, restore the pinned private canonical deployment or stop serving, keep registration and payment switches closed, and retain the existing assets and committed cutover. A database recovery should restore exact policy and routine definitions from the pre-change checkpoint in a reviewed transaction. Preserve objects and successful post-migration audit records. Keep separate snapshots of the marketplace bucket settings and the pre-change market_attach definition, which are the only existing data-row settings and routine replaced by this migration.

No hosted policy change, build, payment, funding, public launch or Auth email is authorized by this review candidate.


## Local evidence

- The real disposable Edge, Auth, PostgreSQL and Storage acceptance passed at 390 px and 1440 px. It exercised authoring and administrator publication, anonymous public preview, cross-account and unauthorized upload denial, rejection of signed upload/download URLs and encoded traversal, published object mutation denial, retained protected access after delisting and suspension denial.
- A disconnected restore of the encrypted backup matched all 59 Storage metadata rows, original bucket rows apart from the reviewed marketplace limits, 10 receipt rows, 25 entitlement rows and all historical Auth fields before and after the migration. Auth and external network were disabled during the sensitive restore.
- The prior release's ten migration files, existing course packages, payment implementation and Netlify OpenNext configuration are unchanged.
- Migration SHA-256 is a4d913ea956a35366d62923cec90470d307d1da1c4dd51fe1408eee0b509817c.
