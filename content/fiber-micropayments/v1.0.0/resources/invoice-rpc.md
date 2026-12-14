# Creating and paying invoices · v0.10.1

The requests below are **inert text**. The course is offline-first, and the optional live path has not been freshly executed. The complete course assessment uses the paired synthetic responses. The optional live path uses only learner-owned Pudge nodes. Never call these methods on shared or Mainnet nodes. Keep transport and durable state server-side. `fnn-cli` can run within each container; compare its built-in help with the documented methods. Use the CLI command groups `invoice` and `payment` for their respective methods. Read raw responses locally only long enough to project safe fields.

| Step | Destination | JSON-RPC method and single positional parameter |
| --- | --- | --- |
| 1. Issue once, after recording the intent | Merchant | `new_invoice` — `{"amount":"0xf4240","currency":"Fibt","expiry":"0x258","description":"isolated course exercise"}` |
| 2. Dry-run, after storing the actual hash and scope | Payer | `send_payment` — `{"invoice":"<private owner-generated invoice>","max_fee_amount":"0x3e8","dry_run":true}` |
| 3. Submit once, only after deliberate learner confirmation | Payer | Same request parameters as step 2 with `dry_run:false`. This optional mutation is skipped in the normal course run. |
| 4. Observe session | Payer | `get_payment` — `{"payment_hash":"<same bound hash>"}` |
| 5. Independently verify invoice | Merchant | `get_invoice` — `{"payment_hash":"<same bound hash>"}` |

Wrap the object in params. Example read-only envelope:

```json
{"jsonrpc":"2.0","id":"merchant-lookup","method":"get_invoice","params":[{"payment_hash":"<same bound hash>"}]}
```

0xf4240 is 1,000,000 shannons or 0.01 CKB. 0x3e8 is 1,000 shannons or 0.00001 CKB. 0x258 is 600 seconds of invoice expiry in this request. Record the maximum as 1,001,000 shannons. In an ordinary invoice, leaving both hash and preimage absent lets the node generate the identity. Record the returned `invoice.data.payment_hash` and scope while the encoded invoice remains private. `invoice_address` is the encoded invoice. The result of `new_invoice` has no status field. Check invoice status independently with `get_invoice`. The wire label in the object is exactly `Fibt`. Familiarise yourself with the read-only CLI names `fnn-cli invoice get_invoice --payment-hash` and `fnn-cli payment get_payment --payment-hash`, each followed by the bound hash. Do not put an encoded invoice or a preimage in shell history or process arguments. Use a role-bound container-local adapter that accepts sensitive input through private stdin if you deliberately exercise the optional send. Production write-ahead designs that bind a preimage must manage it independently and securely.

Check matching JSON-RPC response IDs, structured result/error and amount/currency. An estimate does not reserve a route. Record `get_payment` status and actual fee separately; it cannot stand in for the merchant result. Never automate retries after a timeout. Query the existing hash and hold the reservation.

[Pinned merchant RPC implementation](https://github.com/nervosnetwork/fiber/blob/v0.10.1/crates/fiber-lib/src/rpc/invoice.rs) · [Pinned payer fields](https://github.com/nervosnetwork/fiber/blob/d9b6bbd74faf5b168244e3ddea5b6762a04e0a71/crates/fiber-json-types/src/payment.rs).
