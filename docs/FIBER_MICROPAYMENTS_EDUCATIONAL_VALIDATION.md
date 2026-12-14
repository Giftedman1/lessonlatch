# Fiber course educational validation

## Verified candidate and local execution

- The course reader and package/preflight tools verified each of the 29 sealed files, all 10 lesson references, the four checkpoint groups, all 19 resource references and access classifications, 240 elapsed study minutes, and the 1,400-cent / 14,000,000-shannon total. The proposed private publication plan contains 27 objects, including four lesson bodies and 23 checkpoint-scoped resource objects. Some shared resources appear under more than one checkpoint.
- The Node.js/SQLite starter ran from extracted text files with no dependency installation or external service. The fixture held 3,001,000 shannons under review and denied access. A later matched simulated merchant observation granted one entitlement, charged 3,000,000 plus a 400-shannon fixture fee, and left no active hold. An unrelated account stayed locked.
- Three starter tests cover idempotency, conflicting reuse, fee-inclusive budget checks, payer-only and `Received` observations, mismatched merchant binding, restart persistence, fee reconciliation and repeated settlement. Artificial RPC example checks cover wire values and expected outputs. The sanitized Compose sample passed configuration parsing only.
- Chromium browser automation used synthetic roles and the actual presentation components and course reader at 390 px and 1,440 px. The catalogue fixture showed both courses and the category filter. Anonymous users saw the public preview and downloaded its worksheet. Protected lesson and resource requests stayed locked or were denied for anonymous users and unrelated entitlements. Authorized requests returned content matching all 19 resource hashes. Cross-course denial worked in both directions.
- Customer Churn's published v1.0.0 remained the active release and its preview worked. The local draft browser screens demonstrate layout and access behaviour, with a neutral review image.

## Actual historical observations

| Phase 4 purchase | Principal, shannons | Routing fee, shannons | Native payer session | Application to verification | Application to final payer observation |
| --- | ---: | ---: | ---: | ---: | ---: |
| Data preparation | 3,000,000 | 0 | 276 ms | 16.404 s | 17.729 s |
| Learn-to-Own upgrade | 9,000,000 | 0 | 215 ms | 15.346 s | 17.042 s |
| Direct full course | 12,000,000 | 0 | 161 ms | 16.824 s | 17.821 s |

The Phase 4 evidence recorded payer `Success` and independently verified merchant `Paid` for each matching identity. Times measure different intervals observed in three purchases on a private Pudge route. The earlier unresolved purchase retained a 3,001,000-shannon hold with one issuance permit, zero send permits and no settlement. Ambiguity alone cannot authorize another invoice, a second send or release of the existing hold. [Phase 4 summary](PHASE4_PAYMENT_ACCEPTANCE_SUMMARY.md) · [Recorded course data](../content/fiber-micropayments/v1.0.0/data/recorded-observations.json)

## Review coverage and limitations

No learner-owned live setup, faucet claim, funding, channel opening or payment was exercised in Phase 5G.4. The offline route is sufficient to grade the starter and capstone. Review of the optional setup should cover clean Pudge provisioning, image/build provenance, infrastructure availability and the actual RPC samples before any claim of fresh end-to-end Testnet validation. Native browser engine coverage beyond Chromium and independent academic and artwork approval remain open.

[Offline verification](evidence/phase5g4/offline-validation.json) · [Local publication preflight](evidence/phase5g4/publication-preflight.json) · [Browser checks](evidence/phase5g4/isolated-browser.json) · [Screenshot index](evidence/phase5g4/capture-index.json) · [Preservation evidence](evidence/phase5g4/preservation.json)
