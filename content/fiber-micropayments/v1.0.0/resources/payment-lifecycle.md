# Payment lifecycle and access boundary

```mermaid
flowchart TD
    Quote --> Consent[Confirm exact maximum]
    Consent --> Hold[Reserve principal and fee]
    Hold --> Bound[Persist intent and invoice identity]
    Bound --> Send[One authorised submission]
    Send --> Review[If uncertain, keep reserve and observe original]
    Send --> Paid[Independent merchant Paid]
    Review --> Paid
    Paid --> Grant[Grant the exact resource once]
    Paid --> Fee[Verify final payer fee]
    Fee --> Ledger[Post final debit and release remainder]
```

Text alternative: approve and reserve, bind and submit once, then follow the original identity. A valid merchant match controls the grant. Final fee controls when you can release the unused fee reservation. A timeout moves the attempt to review; it does not authorize another invoice or payment. The two stages can finish at different times.
