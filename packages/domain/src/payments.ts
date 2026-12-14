export type PaymentState =
  | "reserved"
  | "issuing"
  | "issuance_unknown"
  | "invoice_bound"
  | "dispatching"
  | "in_flight"
  | "reconciling"
  | "settled"
  | "closed_unpaid";

export type PaymentEvent =
  | "permit_issue"
  | "bind_invoice"
  | "issuance_uncertain"
  | "permit_send"
  | "payer_pending"
  | "submission_uncertain"
  | "merchant_paid"
  | "pre_dispatch_cancelled"
  | "verified_unpaid";

const transitions: Record<
  PaymentState,
  Partial<Record<PaymentEvent, PaymentState>>
> = {
  reserved: {
    permit_issue: "issuing",
    pre_dispatch_cancelled: "closed_unpaid",
  },
  issuing: {
    bind_invoice: "invoice_bound",
    issuance_uncertain: "issuance_unknown",
  },
  issuance_unknown: {
    bind_invoice: "invoice_bound",
    verified_unpaid: "closed_unpaid",
  },
  invoice_bound: {
    permit_send: "dispatching",
    pre_dispatch_cancelled: "closed_unpaid",
  },
  dispatching: {
    payer_pending: "in_flight",
    submission_uncertain: "reconciling",
    merchant_paid: "settled",
    verified_unpaid: "closed_unpaid",
  },
  in_flight: {
    submission_uncertain: "reconciling",
    merchant_paid: "settled",
    verified_unpaid: "closed_unpaid",
  },
  reconciling: { merchant_paid: "settled", verified_unpaid: "closed_unpaid" },
  settled: {},
  closed_unpaid: {},
};

export function transition(
  state: PaymentState,
  event: PaymentEvent,
): PaymentState {
  const next = transitions[state][event];
  if (!next) throw new Error("Invalid payment transition");
  return next;
}

export interface ExpectedPayment {
  hash: string;
  principal: bigint;
  merchantIdentity: string;
  genesis: string;
}

export interface MerchantObservation {
  hash: string;
  amount: bigint | null;
  merchantIdentity: string;
  genesis: string;
  currency: string;
  nativeCkb: boolean;
  status: "Open" | "Received" | "Paid" | "Expired" | "Cancelled";
}

export function isVerifiedMerchantSettlement(
  expected: ExpectedPayment,
  evidence: MerchantObservation,
): boolean {
  return (
    evidence.status === "Paid" &&
    evidence.hash === expected.hash &&
    evidence.amount === expected.principal &&
    evidence.currency === "Fibt" &&
    evidence.nativeCkb &&
    evidence.genesis === expected.genesis &&
    evidence.merchantIdentity === expected.merchantIdentity
  );
}
