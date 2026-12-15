import { randomBytes } from "node:crypto";
import { FiberFault, pudgeInvoiceAddressAmount } from "./invoice-address";
export { FiberFault, pudgeInvoiceAddressAmount } from "./invoice-address";
import type { MerchantObservation } from "@lessonlatch/domain";

export interface Invoice extends MerchantObservation {
  encodedInvoice: string;
  expiresAt: number;
  hashAlgorithm?: "sha256";
}

export interface PayerObservation {
  hash: string;
  status: "Created" | "Inflight" | "Success" | "Failed";
  fee: bigint;
}

export interface FiberTransport {
  issue(amount: bigint, expirySeconds: number): Promise<Invoice>;
  send(invoice: Invoice, maxFee: bigint): Promise<PayerObservation>;
  invoice(hash: string): Promise<Invoice | null>;
  payment(hash: string): Promise<PayerObservation | null>;
}

export function decodeShannons(value: unknown): bigint {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{1,32}$/.test(value)) {
    throw new Error("Invalid Fiber amount");
  }
  return BigInt(value);
}

function payload(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid Fiber result");
  return value as Record<string, unknown>;
}

function hash(value: unknown): string {
  if (typeof value !== "string" || !/^0x[0-9a-f]{64}$/.test(value))
    throw new Error("Invalid Fiber payment hash");
  return value;
}

export function decodePayerResult(result: unknown): PayerObservation {
  const row = payload(result);
  const status = row.status;
  if (
    status !== "Created" &&
    status !== "Inflight" &&
    status !== "Success" &&
    status !== "Failed"
  ) {
    throw new Error("Unsupported Fiber payment status");
  }
  return { hash: hash(row.payment_hash), status, fee: decodeShannons(row.fee) };
}

function invoiceObject(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new FiberFault("invoice_shape");
  return value as Record<string, unknown>;
}

function invoiceInteger(
  value: unknown,
  code: "invoice_amount" | "invoice_expiry",
) {
  try {
    return decodeShannons(value);
  } catch {
    throw new FiberFault(code);
  }
}

export function decodeInvoiceResult(
  result: unknown,
  identity: { merchantIdentity: string; genesis: string },
  issued = false,
  expected?: {
    amount: bigint;
    expirySeconds: number;
    observedAt: number;
    hash?: string;
  },
): Invoice {
  const row = invoiceObject(result);
  const invoice = invoiceObject(row.invoice);
  const data = invoiceObject(invoice.data);
  if (invoice.currency !== "Fibt") throw new FiberFault("invoice_currency");
  if (!Array.isArray(data.attrs)) throw new FiberFault("invoice_shape");

  const encodedInvoice = row.invoice_address;
  if (typeof encodedInvoice !== "string")
    throw new FiberFault("invoice_address");
  const amount = invoiceInteger(invoice.amount, "invoice_amount");
  if (amount <= 0n || (expected && amount !== expected.amount))
    throw new FiberFault("invoice_amount");
  if (pudgeInvoiceAddressAmount(encodedInvoice) !== amount)
    throw new FiberFault("invoice_amount");

  const attributes = data.attrs.map(invoiceObject);
  const payees = attributes.filter((entry) => "payee_public_key" in entry);
  if (
    payees.length !== 1 ||
    payees[0]?.payee_public_key !== identity.merchantIdentity
  )
    throw new FiberFault("invoice_merchant");
  if (attributes.some((entry) => "udt_script" in entry))
    throw new FiberFault("invoice_asset");
  if (
    typeof data.payment_hash !== "string" ||
    !/^0x[0-9a-f]{64}$/.test(data.payment_hash)
  )
    throw new FiberFault("invoice_hash");

  const algorithms = attributes.filter((entry) => "hash_algorithm" in entry);
  const sha256 =
    algorithms.length === 1 && algorithms[0]?.hash_algorithm === "sha256";
  if (expected?.hash && data.payment_hash !== expected.hash)
    throw new FiberFault("invoice_hash");
  if (expected?.hash && !sha256) throw new FiberFault("invoice_algorithm");
  const status = issued ? "Open" : row.status;
  if (
    status !== "Open" &&
    status !== "Received" &&
    status !== "Paid" &&
    status !== "Expired" &&
    status !== "Cancelled"
  )
    throw new FiberFault("invoice_status");

  const expiries = attributes.filter((entry) => "expiry_time" in entry);
  if (expiries.length !== 1) throw new FiberFault("invoice_expiry");
  const duration = invoiceInteger(expiries[0]?.expiry_time, "invoice_expiry");
  const createdAt = invoiceInteger(data.timestamp, "invoice_expiry");
  const expiresAt = createdAt + 1000n * duration;
  if (
    createdAt <= 0n ||
    duration <= 0n ||
    duration > 600n ||
    expiresAt > BigInt(Number.MAX_SAFE_INTEGER) ||
    (expected &&
      (duration !== BigInt(expected.expirySeconds) ||
        expiresAt <= BigInt(expected.observedAt) ||
        createdAt > BigInt(expected.observedAt) + 5000n))
  )
    throw new FiberFault("invoice_expiry");
  return {
    ...identity,
    hash: data.payment_hash,
    status,
    encodedInvoice,
    currency: "Fibt",
    nativeCkb: true,
    amount,
    expiresAt: Number(expiresAt),
    ...(sha256 && { hashAlgorithm: "sha256" as const }),
  };
}

export function decodeIssuedInvoice(
  raw: unknown,
  identity: { merchantIdentity: string; genesis: string },
  expected: {
    amount: bigint;
    expirySeconds: number;
    observedAt: number;
    hash?: string;
  },
) {
  try {
    return decodeInvoiceResult(raw, identity, true, expected);
  } catch (error) {
    if (error instanceof FiberFault) {
      let candidateHash: string | undefined;
      try {
        candidateHash = hash(
          invoiceObject(invoiceObject(invoiceObject(raw).invoice).data)
            .payment_hash,
        );
      } catch {
        /* Malformed metadata cannot supply a lookup candidate. */
      }
      if (candidateHash) throw new FiberFault(error.code, candidateHash);
    }
    throw error;
  }
}

export type FiberRpc = (
  role: "payer" | "merchant",
  method: string,
  params: Record<string, unknown>,
) => Promise<unknown>;

/** Typed v0.10.1 codec. No live executor is registered in Phase 1. */
export function fiberV0101(
  rpc: FiberRpc,
  identity: { merchantIdentity: string; genesis: string },
): FiberTransport {
  const hex = (amount: bigint) => "0x" + amount.toString(16);
  return {
    async issue(amount, expirySeconds) {
      if (
        amount <= 0n ||
        !Number.isSafeInteger(expirySeconds) ||
        expirySeconds <= 0 ||
        expirySeconds > 600
      ) {
        throw new Error("Invalid invoice terms");
      }
      const raw = await rpc("merchant", "new_invoice", {
        currency: "Fibt",
        amount: hex(amount),
        expiry: hex(BigInt(expirySeconds)),
      });
      return decodeIssuedInvoice(raw, identity, {
        amount,
        expirySeconds,
        observedAt: Date.now(),
      });
    },
    async send(invoice, maxFee) {
      if (
        maxFee < 0n ||
        invoice.merchantIdentity !== identity.merchantIdentity ||
        invoice.genesis !== identity.genesis ||
        !invoice.nativeCkb ||
        invoice.currency !== "Fibt" ||
        invoice.status !== "Open" ||
        invoice.amount === null ||
        invoice.amount <= 0n ||
        invoice.expiresAt <= Date.now()
      ) {
        throw new Error("Unexpected invoice or fee");
      }
      const result = decodePayerResult(
        await rpc("payer", "send_payment", {
          invoice: invoice.encodedInvoice,
          max_fee_amount: hex(maxFee),
          dry_run: false,
        }),
      );
      if (result.hash !== invoice.hash)
        throw new Error("Payment hash mismatch");
      return result;
    },
    async invoice(paymentHash) {
      const result = decodeInvoiceResult(
        await rpc("merchant", "get_invoice", {
          payment_hash: hash(paymentHash),
        }),
        identity,
      );
      if (result.hash !== paymentHash) throw new FiberFault("invoice_hash");
      return result;
    },
    async payment(paymentHash) {
      const result = decodePayerResult(
        await rpc("payer", "get_payment", { payment_hash: hash(paymentHash) }),
      );
      if (result.hash !== paymentHash) throw new Error("Payment hash mismatch");
      return result;
    },
  };
}

export class SimulatedFiber implements FiberTransport {
  readonly #invoices = new Map<string, Invoice>();
  readonly #payments = new Map<string, PayerObservation>();
  #sequence = 0;

  constructor(
    private readonly now: () => number,
    private readonly fee = 0n,
    serialized?: string,
  ) {
    if (serialized === undefined) return;
    const data = JSON.parse(serialized) as {
      sequence: number;
      invoices: Array<Omit<Invoice, "amount"> & { amount: string }>;
      payments: Array<Omit<PayerObservation, "fee"> & { fee: string }>;
    };
    if (
      !Number.isSafeInteger(data.sequence) ||
      data.sequence < 0 ||
      !Array.isArray(data.invoices) ||
      !Array.isArray(data.payments)
    )
      throw new Error("Invalid simulator journal");
    this.#sequence = data.sequence;
    for (const invoice of data.invoices) {
      const invoiceHash = hash(invoice.hash);
      if (this.#invoices.has(invoiceHash))
        throw new Error("Duplicate simulated invoice hash in journal");
      this.#invoices.set(invoiceHash, {
        ...invoice,
        amount: BigInt(invoice.amount),
      });
    }
    for (const payment of data.payments) {
      const paymentHash = hash(payment.hash);
      if (this.#payments.has(paymentHash))
        throw new Error("Duplicate simulated payer hash in journal");
      this.#payments.set(paymentHash, { ...payment, fee: BigInt(payment.fee) });
    }
  }

  serialize(): string {
    return JSON.stringify({
      sequence: this.#sequence,
      invoices: [...this.#invoices.values()].map((row) => ({
        ...row,
        amount: row.amount?.toString(),
      })),
      payments: [...this.#payments.values()].map((row) => ({
        ...row,
        fee: row.fee.toString(),
      })),
    });
  }

  async issue(amount: bigint, expirySeconds: number): Promise<Invoice> {
    if (
      amount <= 0n ||
      !Number.isSafeInteger(expirySeconds) ||
      expirySeconds <= 0
    ) {
      throw new Error("Invalid simulation invoice");
    }
    const hash = "0x" + randomBytes(32).toString("hex");
    if (this.#invoices.has(hash) || this.#payments.has(hash))
      throw new Error("Duplicate generated simulated invoice hash");
    // Keep the existing journal field for older readers. It is not used for identity.
    this.#sequence++;
    const row: Invoice = {
      hash,
      amount,
      expiresAt: this.now() + expirySeconds * 1000,
      encodedInvoice: "simulation:" + hash,
      status: "Open",
      currency: "Fibt",
      nativeCkb: true,
      merchantIdentity: "simulation-merchant",
      genesis: "simulation-network",
    };
    this.#invoices.set(hash, row);
    return { ...row };
  }

  async invoice(hash: string): Promise<Invoice | null> {
    const row = this.#invoices.get(hash);
    if (!row) return null;
    return {
      ...row,
      status:
        row.status === "Open" && this.now() >= row.expiresAt
          ? "Expired"
          : row.status,
    };
  }

  async payment(hash: string): Promise<PayerObservation | null> {
    const result = this.#payments.get(hash);
    return result ? { ...result } : null;
  }

  async send(invoice: Invoice, maxFee: bigint): Promise<PayerObservation> {
    const stored = await this.invoice(invoice.hash);
    if (this.#payments.has(invoice.hash))
      throw new Error("Duplicate simulated send");
    if (
      !stored ||
      stored.encodedInvoice !== invoice.encodedInvoice ||
      stored.status !== "Open" ||
      this.fee > maxFee
    ) {
      throw new Error("Simulated payment refused");
    }
    const result = {
      hash: stored.hash,
      status: "Inflight",
      fee: this.fee,
    } as const;
    this.#payments.set(stored.hash, result);
    return { ...result };
  }

  settle(hash: string): void {
    const payer = this.#payments.get(hash);
    const invoice = this.#invoices.get(hash);
    if (!invoice || payer?.status !== "Inflight")
      throw new Error("No in-flight simulated payment");
    this.#invoices.set(hash, { ...invoice, status: "Paid" });
    this.#payments.set(hash, { ...payer, status: "Success" });
  }
}
