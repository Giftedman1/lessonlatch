# Merchant payment verification exercise

Load **Offline RPC trace**. It is artificial. Its shaped fields are sufficient to practise role and amount binding. No private messages or funds are used.

1. Start from the expected scope. The merchant connection identity and chain are trusted local adapter configuration in this exercise. They are not browser flags or proof supplied by a callback.
2. Match `invoice.data.payment_hash`, `invoice.amount`, `invoice.currency` and `status`. Confirm native Testnet CKB by excluding a UDT type script attribute in the actual invoice. The synthetic response omits other invoice data fields. On a live optional run, verify the merchant role and pinned node identity independently and check the invoice payee against that identity when present. A different hash, amount, merchant, network or asset fails. Check that status is exactly Paid.
3. Run the offline observation tests or evaluate the cases in the table. Compare the results to the historical Phase 4 projection. Label that projection as recorded.

| Payer | Merchant | Decision |
| --- | --- | --- |
| Created / no lookup yet | Open | Wait, no access |
| Success | Received | Wait, no access |
| Success | Paid with a different amount | Reject the evidence; keep pending |
| Unknown | Matching Paid from trusted role | Grant once; reconcile fee separately |
| Success | Matching Paid and fee within cap | Grant once or replay the existing grant; release unused fee hold |
| Timed out | No authoritative matching result | Review, no automatic resend or release |

Do not share the invoice string, preimage, role endpoints or raw responses. Save only sanitized mode, principal, fee, decisions and measured periods.
