# Duplicate prevention and recovery drills

For each row decide what may mutate, what stays reserved, and whether the resource opens. Use the starter tests to verify the decisions.

| Scenario | Expected safe action |
| --- | --- |
| Browser repeats the same confirmation and scope | Return the same durable intent, no second reserve. |
| Same scoped key, different resource | Reject as conflict. |
| Different key, unresolved purchase for same resource | Return a status or conflict and retain the first reserve. |
| Issue timed out before a hash was persisted | Pause issuance, investigate under a bounded operator procedure. Do not create a replacement blindly. |
| Send timed out after a durable bound hash | Recover via original hash and trusted role reads. Keep liability and no extra send. |
| Merchant Received and payer Success | Do not unlock yet. |
| Different amount in merchant Paid response | Reject for reconciliation, hold the reservation. |
| Same-hash matching Paid replay and late payer fee | At most one grant. Finalize verified fee once and release unused hold. |
| Fee exceeds the approved cap | Preserve evidence, stop new admission for the affected flow and escalate. Do not silently adjust the approved maximum. |

Extension: create a timeline with a process restart after send and an audit observation timestamp. Demonstrate that elapsed time alone does not meet a release condition.
