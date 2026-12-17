import { FragmentLink as Link } from "../fragment-link";
import type { z } from "zod";
import type { purchaseActivity } from "../../lib/account-data";
import { receiptKinds } from "../../lib/library";
import { ckb, dollars } from "../../lib/money";
import { PaymentDate } from "./payment-details";
import "./purchase-experience.css";

type Orders = z.infer<typeof purchaseActivity>;
type ReceiptKind = keyof typeof receiptKinds;

export function PurchaseHistory({
  orders,
  kinds = {},
}: {
  orders?: Orders;
  kinds?: Record<string, ReceiptKind>;
}) {
  return (
    <section
      id="history"
      className="section stack"
      aria-labelledby="history-heading"
    >
      <h2 id="history-heading">Purchase history</h2>
      {!orders ? (
        <p role="status" className="notice">
          Purchase history is temporarily unavailable.
        </p>
      ) : orders.length === 0 ? (
        <p className="panel">You haven’t purchased any courses yet.</p>
      ) : (
        <ul className="panel purchase-table">
          {orders.map((order) => {
            const kind = order.checkpointId
              ? "checkpoint"
              : order.receiptId
                ? kinds[order.receiptId]
                : undefined;
            return (
              <li key={order.purchaseId}>
                <div>
                  <strong>{order.title}</strong>
                  <p className="micro muted history-meta">
                    {kind ? receiptKinds[kind] : "Course access purchase"}
                    {order.checkpointId ? " · " + order.item : ""}
                  </p>
                  <p className="micro muted history-meta">
                    <PaymentDate value={order.createdAt} /> ·{" "}
                    {dollars(order.referencePriceCents)} reference ·{" "}
                    {ckb(order.principalShannons)}{" "}
                    {order.mode === "pudge" ? "Testnet" : "simulated"}
                  </p>
                </div>
                <div className="row">
                  <span
                    className={
                      order.status === "fulfilled" ? "tag owned" : "tag"
                    }
                  >
                    {order.status === "fulfilled"
                      ? "Verified"
                      : order.status === "closed_unpaid"
                        ? "Closed unpaid"
                        : order.pendingReason === "under_review"
                          ? "Under review"
                          : "Pending verification"}
                  </span>
                  <Link
                    className="inline-link"
                    href={
                      order.receiptId
                        ? "/account/receipts/" + order.receiptId
                        : "/account/payments/" + order.purchaseId
                    }
                  >
                    {order.receiptId ? "View receipt" : "View status"}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
