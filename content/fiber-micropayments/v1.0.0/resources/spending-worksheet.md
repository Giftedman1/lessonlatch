# Spending-control worksheet

Use integer shannons throughout. Budget = 6,000,000. Resource A principal = 3,000,000. Resource B principal = 3,000,000. Fee cap = 1,000 each.

1. Maximum debit for A: ______. Remaining capacity after authorising A: ______.
2. Could B be admitted while A is uncertain? ______. Explain what happens if two requests each read the original limit at once.
3. After merchant Paid and final fee 400, A's settled debit: ______. Unused fee reserve released: ______. Is B now affordable?
4. At a limit of 6,002,000, are two reservations exactly allowed? ______. Specify operation order for atomic admission.
5. Design two user messages: one for insufficient available capacity and one for fees still under verification.

Self-check: 3,001,000; 2,999,000; no. Settled 3,000,400 and 600 released. Remaining 2,999,600; B still does not fit at its stated maximum. At 6,002,000 exactly, both can fit if eligibility and other constraints pass. Check and reserve inside the same transaction. Avoid implying a cap guarantees that every external channel action is constrained.
