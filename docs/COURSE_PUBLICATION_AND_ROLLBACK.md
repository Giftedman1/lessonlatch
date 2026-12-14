# Course publication and rollback · proposed operational workflow

Phase 5G.3 performed local validation only. The existing Customer Churn v1.0.0 release is active. The candidate v1.0.1 and future courses are outside publication authority.

## Prepare and review locally

1. Obtain founder approval for the course, educator attribution, rights and artwork, educational QA, required tools, public/protected split, course and checkpoint identifiers and pricing. Actual payment eligibility, deployment and release activation each require their own approval. Drafts may be reviewed independently of pricing or activation.
2. Stage an immutable version folder following the [package contract](COURSE_PACKAGE_CONTRACT.md). Compare prior and new lesson/checkpoint IDs, preview coverage and resource IDs. For an update keep existing course, checkpoint, entitlement, receipt and price-version identities.
3. Create an integrity file and review its seal hash. Prepare a local JSON registration with the fields in the contract. Use the existing flagship's legacy fields only for a compatible Customer Churn release.
4. From the project root run this read-only preflight. Review the planned private object keys, checkpoint IDs and hashes in a private workspace. The command uses no database or Storage credentials and does not publish or edit files.

   ```powershell
   node --import tsx scripts/verify-course-package.ts path/to/reviewed-registration.json
   ```

5. Verify the Next file trace includes the intended sealed package and excludes drafts. For a new registry entry, update active tracing includes and any draft exclusions together. Run a production build and repeat package, catalogue, authorization, receipt and financial tests with isolated data.

## Stage and activate after separate approval

1. Record current content pointer, pricing and financial fingerprints. Verify target project, educator and whether required catalogue/price records already exist. New course records, educator association and prices require explicit authorization.
2. Upload each approved lesson body and protected resource to a fresh version prefix in the existing private bucket. Create the corresponding asset metadata bound to the approved checkpoint IDs under existing RLS. Use create-only writes, read back the exact bytes, compare every hash and stop if any plan entry differs. Retain older version objects.
3. Verify approved public previews from the packaged bytes and test private access with a valid owner, an unrelated learner, an anonymous session and a cross-course resource ID. Check wrong-account receipt denial, resource expiry, preview-only access, enrolment coverage, progress, and no change to checkout or reconciliation gates.
4. Activate the reviewed registry pointer, approved file tracing and catalogue visibility in the separately authorized release. Validate the target runtime and monitor public/paid routes, detailed curriculum, educator totals, and existing receipt and continuation links.

## Rollback and incident handling

Restore the previous reviewed registration version and its seal pin, with its existing runtime file tracing and catalogue visibility. Leave private objects, previous price versions, receipts, completion and entitlements intact. With approval, hide a new catalogue entry while preserving owned content and data. Recheck old and scoped URLs, correct entitlement scope, resource hashes and financial fingerprints. Pause the publish sequence on missing or invalid manifests, hash mismatches, a permission leak or cross-course aliasing. Fix the staged candidate and repeat preflight before reopening publication work.

The existing single-course publisher remains available for its historical job. This phase added a reusable plan verifier and a reviewed manual workflow, not a generic privileged uploader. The approved existing installation and all hosted objects were preserved.
