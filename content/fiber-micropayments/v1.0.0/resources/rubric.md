# Assessment rubric · 20 points

Score each criterion from 0 to 4. Award 0 for no evidence, 1 for a description without a runnable check, 2 for a happy-path check, 3 for working proof with a minor gap, and 4 for all listed evidence.

| Criterion | Evidence for 4 |
| --- | --- |
| Use case and architecture | Clear unit, fee trade-off, explicit trust boundaries and simulated/Testnet distinction. |
| Intent and invoice identity | Exact integer principal/cap, one approval, durable association and replay proof. |
| Merchant verification and access | Matched merchant Paid required, wrong amount/role rejected, one grant and another account denied. |
| Spending and reconciliation | Fee-inclusive cap, delayed uncertain state and retained reserve, final fee and unused balance accounting. |
| Reproducibility and caveats | Commands, expected vs actual outputs, meaningful tests, privacy scan and honest production limitations. |

Suggested self-check threshold: 16/20 with at least 3 each in merchant verification and spending/reconciliation. Granting access while merchant settlement remains unverified, or sending again while the original outcome is uncertain, is a critical failure regardless of score. A matched Paid observation can grant access while final fee evidence is still pending. The example starter demonstrates the baseline; additional project design decisions should be explained rather than copied.
