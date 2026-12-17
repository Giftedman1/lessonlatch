import { FragmentLink as Link } from "../fragment-link";
import type { z } from "zod";
import { receiptKinds, type receiptSchema } from "../../lib/library";
import { dollars } from "../../lib/money";
import { MoneyDetails, PaymentDate } from "./payment-details";
import { CopyPaymentHash } from "./copy-payment-hash";
import "./purchase-experience.css";

export function ReceiptView({
  receipt,
  covered,
  courseHref,
  purchaseDate,
  learningHref,
}: {
  receipt: z.infer<typeof receiptSchema>;
  covered?: string[];
  courseHref?: string;
  purchaseDate?: string;
  learningHref?: string;
}) {
  const testnet = receipt.mode === "pudge";
  return (
    <article className="purchase-shell purchase-receipt stack">
      <Link href="/account#history" className="inline-link">
        ← Purchase history
      </Link>
      <header className="stack purchase-header">
        <p className="eyebrow">
          {testnet ? "Fiber Testnet receipt" : "Simulated receipt"}
        </p>
        <h1>Purchase receipt</h1>
        <p>
          {receipt.title} · {receiptKinds[receipt.kind]}
        </p>
      </header>
      <div className="panel stack">
        <p className="notice success" role="status">
          {testnet
            ? "Payment verified. Lessons unlocked."
            : "Simulated settlement verified. Access unlocked."}
        </p>
        <dl className="details-list">
          <dt>Receipt ID</dt>
          <dd className="figure micro purchase-identifier">
            {receipt.receiptId}
          </dd>
          {purchaseDate && (
            <>
              <dt>Purchase date</dt>
              <dd>
                <PaymentDate value={purchaseDate} />
              </dd>
            </>
          )}
          <dt>Settled at</dt>
          <dd>
            <PaymentDate value={receipt.settledAt} />
          </dd>
        </dl>
        <section className="stack" aria-label="Purchased course access">
          <h2>Course access</h2>
          {covered?.length ? (
            <ul className="stack">
              {covered.map((title) => (
                <li key={title}>✓ {title}</li>
              ))}
            </ul>
          ) : (
            <p className="muted">
              See My learning for your current checkpoint access.
            </p>
          )}
          <p>
            Credit toward the full course{" "}
            <strong>{dollars(receipt.referencePriceCents)}</strong>
          </p>
        </section>
        <section className="stack" aria-label="Settled amount">
          <h2>Payment details</h2>
          <MoneyDetails payment={receipt} />
        </section>
        <section className="stack" aria-label="Payment reference">
          <strong>
            {testnet
              ? "Off-chain Fiber payment hash"
              : "Simulation payment reference"}
          </strong>
          <CopyPaymentHash hash={receipt.paymentHash} />
        </section>
        <div className="row receipt-actions">
          {learningHref ? (
            <Link className="btn" href={learningHref}>
              Continue learning
            </Link>
          ) : (
            courseHref && (
              <Link className="btn" href={courseHref}>
                Course overview
              </Link>
            )
          )}
          <Link className="btn alt" href="/account#library">
            My learning
          </Link>
        </div>
      </div>
    </article>
  );
}
