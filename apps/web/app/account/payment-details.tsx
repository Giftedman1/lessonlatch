import { ckb, dollars } from "../../lib/money";
import type { Purchase } from "../../lib/purchase-view";

export function MoneyDetails({
  payment,
}: {
  payment: Pick<
    Purchase,
    | "mode"
    | "feeState"
    | "feeShannons"
    | "principalShannons"
    | "referencePriceCents"
  >;
}) {
  const fee = payment.feeState === "final" ? payment.feeShannons : null;
  return (
    <dl className="details-list">
      <dt>USD reference price</dt>
      <dd className="figure">{dollars(payment.referencePriceCents)}</dd>
      <dt>
        {payment.mode === "pudge"
          ? "Testnet purchase amount"
          : "Simulated purchase amount"}
      </dt>
      <dd className="figure">{ckb(payment.principalShannons)}</dd>
      <dt>Routing fee</dt>
      <dd className="figure">
        {fee !== null
          ? ckb(fee)
          : payment.feeState === "pending"
            ? "Final fee being verified"
            : "Fee not yet known"}
      </dd>
      {fee !== null && (
        <>
          <dt className="purchase-total">Total settled</dt>
          <dd className="figure purchase-total">
            {ckb((BigInt(payment.principalShannons) + BigInt(fee)).toString())}
          </dd>
        </>
      )}
    </dl>
  );
}

export function PaymentDate({ value }: { value: string }) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? (
    "Date unavailable"
  ) : (
    <time dateTime={value}>
      {new Intl.DateTimeFormat("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(date)}{" "}
      UTC
    </time>
  );
}
