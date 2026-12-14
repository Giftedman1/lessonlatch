# Phase 4F browser evidence

Sanitized browser excerpts and independently checked hosted records for 13 December 2026. The storefront screenshots were captured from the active learner view before confirmation and from a separate read-only review session after settlement. The founder's private Incognito window was left untouched.

## Initial state and founder actions

- Initial course panel displayed **0 of 3 owned**, **$0.00 credit**, **$12.00 / 0.12 CKB remaining**, and **Buy full course** in the Learn-to-Own panel.
- The first window stopped without an order or permit after a same-host cross-port cookie collision routed budget saves to the legacy account. The authenticated legacy page displayed its existing unresolved purchase. The founder signed in manually in a fresh Incognito profile and verified zero reserved funds and empty purchase history before the new window opened.
- Hosted records show separate explicit consent for **15,000,000 shannons** at **12:21:02.304 WAT**, followed by purchase confirmation at **12:22:38.625 WAT**. The committed quote covers exactly all three paid checkpoints at **$12.00 / 0.12 CKB**, starting credit **$0.00**, maximum routing fee **0.00001 CKB** and maximum aggregate **0.12001 CKB**. These terms agree with the founder's checkout observation.

## Payment, receipt and ownership

- Payment status showed **Merchant settlement verified. Your access is ready**, followed by **Submitted**, **Verified**, and **Access unlocked**. Principal was **0.12 CKB**, routing fee **0 CKB**.
- Receipt **Full course purchase** showed **Merchant settlement verified**, **$12.00**, **0.12 CKB**, and **0 CKB routing fee**. The Learn-to-Own panel showed **Full ownership**, **$12.00 credit** and **$0.00 remaining**.
- The learner dashboard from a fresh sign-in showed **Full course access**, one receipt and **0.03 CKB available**. Purchase and receipt ID `26b88811-9a42-435c-80be-09f6e1428aef`.

## Protected workspace and replay

- preparation: 3 protected lessons rendered.
- analysis: 3 protected lessons rendered.
- dashboard: 3 protected lessons rendered.

The Dashboard and recommendations workspace exposed its Power BI lessons, Resources section and the separate **Mark checkpoint complete** action. All 22 authenticated downloads matched the v1.0.0 SHA-256 digests. An anonymous request returned HTTP 401. Replay did not change purchases, receipts, budget, ownership or persisted learning progress.

## Educator dashboard

The authenticated educator page rendered the **Actual Fiber Testnet earnings** section. Its read model reported **2 learners**, **3 settlements**, one of each purchasing model, gross **$24.00 / 0.24 CKB**, illustrative commission **$2.88 / 0.0288 CKB**, and illustrative net **$21.12 / 0.2112 CKB**. The five simulated settlements remained in their separate report.

Actual Incognito consent and quote screenshots were unavailable. This record uses the founder-reported browser observations and hosted timestamps to document those two actions. Settlement and access were independently corroborated after confirmation.
