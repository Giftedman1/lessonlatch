# Entitlement and access-control exercise

Create a table with account, intended resource, maximum authorised debit, expected scope and merchant decision. Consider two fictional accounts, learner-a and learner-b. Only learner-a confirms the toolkit purchase.

1. Confirm learner-a's intent but stop before viewing matching merchant evidence. Verify both readers are denied access.
2. Feed the documented artificial Paid evidence after submission. Repeat the same observation. Check that learner-a can read, learner-b cannot, and replay did not create another grant. The unique constraint enforces one grant per account and resource.
3. Change amount, network, asset or merchant. All must be rejected without revealing what a different buyer purchased.
4. Sketch a future authenticated download. The server derives the user from the authenticated session, checks the grant at each request, maps the resource ID through a trusted catalogue and only then produces an authorised response or short-lived link.

Reference outcome: access belongs to the account and scope. It is independent of learning completion, redistribution rights, payment timestamps and receipt presentation.
