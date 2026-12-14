# LessonLatch case study · sanitized historical evidence

LessonLatch tested three approved purchase types on one private Pudge Testnet Fiber v0.10.1 route. A payer observation and independent merchant invoice verification matched each durable payment identity. The table uses recorded principal, fees and timings; no new payment was made while producing this course.

| Model | USD reference | CKB principal | Actual routing fee | Native payer session | Confirmation to merchant verification | Confirmation to final payer observation |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Checkpoint | 3.00 | 0.03 | 0 | 276 ms | 16.404 s | 17.729 s |
| Learn-to-Own upgrade | 9.00 | 0.09 | 0 | 215 ms | 15.346 s | 17.042 s |
| Direct full course | 12.00 | 0.12 | 0 | 161 ms | 16.824 s | 17.821 s |

The three principals total 0.24 CKB. The payer metric uses timestamps in the Fiber session. The application metric starts at application confirmation; human quote review and browser display are outside it. There was no fee transfer or educator payout. The zero routing fees on this route are observations, not a network guarantee. CKB chain activity funded the channel; it was not a new on-chain transaction for each course payment.

**Legacy incident.** A separate original order had one issuance permit, no send permit and no settled amount. An unresolved liability of 3,001,000 shannons stayed reserved. A lost or uncertain response could not be treated as proof that issuance never happened. A blind replacement would have introduced another payment identity. Read-only reconciliation, a stop condition and preserved accounting let the team continue a separately authorised route without settling or releasing this reservation.

The public course does not contain private keys, encoded invoices, private endpoints, complete payment hashes, account IDs or operational topology. Reference release behavior is distinct from what the team actually observed.
