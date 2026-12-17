"use client";
import { FragmentLink as Link } from "../../../fragment-link";
import { useEffect, useState } from "react";
import { MoneyDetails } from "../../payment-details";
import "../../purchase-experience.css";
import { type Purchase, purchaseStatus } from "../../../../lib/purchase-view";

export function PaymentTracker({
  initial,
  courseHref,
  title,
}: {
  initial: Purchase;
  courseHref?: string;
  title?: string;
}) {
  const [order, setOrder] = useState(initial);
  const [offline, setOffline] = useState(false);
  const watch = order.status === "pending" || order.feeState === "pending";
  useEffect(() => {
    if (!watch) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let delay = 1400;
    async function refresh() {
      try {
        const response = await fetch(
          "/api/v1/purchases/" + initial.purchaseId,
          {
            cache: "no-store",
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(8000),
            ]),
          },
        );
        if (!response.ok) throw new Error("Status unavailable");
        setOrder(purchaseStatus.parse(await response.json()));
        setOffline(false);
        delay = 1800;
      } catch {
        if (controller.signal.aborted) return;
        setOffline(true);
        delay = Math.min(delay * 2, 12000);
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, delay);
    }
    timer = setTimeout(refresh, delay);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [initial.purchaseId, watch]);
  const verified = order.status === "fulfilled";
  const closed = order.status === "closed_unpaid";
  const review =
    order.status === "pending" && order.pendingReason === "under_review";
  const queued = order.status === "pending" && order.pendingReason === "queued";
  return (
    <section className="purchase-shell stack">
      <Link className="inline-link" href="/account#history">
        ← Purchase history
      </Link>
      <header className="stack purchase-header">
        <p className="eyebrow">
          {order.mode === "pudge"
            ? "Fiber Testnet payment"
            : "Simulated payment"}
        </p>
        <h1>Payment status</h1>
        {title && <p className="muted">{title}</p>}
      </header>
      <div className="panel stack">
        <p
          role="status"
          className={"notice " + (verified ? "success" : "warning")}
        >
          {verified
            ? order.mode === "pudge"
              ? "Payment verified. Your lessons are ready."
              : "Simulated payment verified. Your lessons are ready."
            : closed
              ? "Closed without payment."
              : review
                ? "Under review. We haven’t verified this purchase."
                : queued
                  ? "Purchase submitted. We’ll check whether payment went through."
                  : "We’re verifying your payment."}
        </p>
        {order.status === "pending" && (
          <p className="muted">
            Check purchase history for updates. Don’t make another payment for
            this purchase while verification is pending.
          </p>
        )}
        {closed && (
          <p className="muted">This purchase did not unlock any new lessons.</p>
        )}
        {offline && (
          <p role="status" className="notice warning">
            The latest status is temporarily unavailable. We’ll keep checking.
          </p>
        )}
        <ol className="purchase-stage-list" aria-label="Payment stages">
          <li data-complete>✓ Submitted</li>
          <li
            data-complete={verified || undefined}
            aria-current={order.status === "pending" ? "step" : undefined}
          >
            {verified
              ? "✓ Verified"
              : closed
                ? "Closed unpaid"
                : review
                  ? "Under review"
                  : "Awaiting verification"}
          </li>
          <li data-complete={verified || undefined}>
            {verified ? "✓ Access unlocked" : "Access locked"}
          </li>
        </ol>
        <MoneyDetails payment={order} />
        <div className="row">
          {verified && order.receiptId && (
            <Link className="btn" href={"/account/receipts/" + order.receiptId}>
              View receipt
            </Link>
          )}
          {courseHref && (
            <Link className="btn alt" href={courseHref}>
              {verified ? "Continue to course" : "Return to course"}
            </Link>
          )}
          <Link className="inline-link" href="/account#history">
            Purchase history
          </Link>
        </div>
      </div>
    </section>
  );
}
