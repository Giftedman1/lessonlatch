import { createHash } from "node:crypto";

const hash = /^0x[0-9a-f]{64}$/;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const decimal = /^(?:0|[1-9][0-9]{0,18})$/;
const hex = /^0x(?:0|[1-9a-f][0-9a-f]{0,7})$/;
const exact = (value, keys) =>
  value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).sort().join(",") === keys;

export function createMarketMutation({
  role,
  consume,
  inspectInvoice,
  call,
  now = Date.now,
}) {
  if (role !== "payer" && role !== "merchant")
    throw Error("Mutation role unavailable");

  // The authenticated gateway supplies the worker identity, independent of the body.
  return async function execute({
    worker,
    instance,
    job,
    permit,
    paymentHash,
    payload,
  }) {
    const action = role === "merchant" ? "issue" : "send";
    if (
      !uuid.test(worker) ||
      !uuid.test(instance) ||
      !hash.test(paymentHash) ||
      !job ||
      !permit ||
      !uuid.test(job.jobId) ||
      job.jobId !== job.attemptId ||
      !decimal.test(job.generation) ||
      permit.jobId !== job.jobId ||
      permit.attemptId !== job.attemptId ||
      permit.generation !== job.generation ||
      job.action !== action ||
      permit.action !== action ||
      !decimal.test(job.amountShannons)
    )
      throw Error("Mutation authorization unavailable");
    const deadline = Math.min(
      Date.parse(permit.executeBy),
      Date.parse(job.expiresAt),
    );
    if (
      !Number.isFinite(deadline) ||
      deadline <= now() ||
      deadline - now() > 10_000
    )
      throw Error("Mutation authorization unavailable");
    const principal = BigInt(job.amountShannons);
    if (principal <= 0n || principal > 50_000_000n)
      throw Error("Invalid payment principal");

    let args,
      fee = null;
    if (action === "issue") {
      if (
        job.invoiceSeconds !== 600 ||
        !Buffer.isBuffer(payload) ||
        payload.length > 512
      )
        throw Error("Invalid issue request");
      try {
        const data = JSON.parse(payload.toString("ascii"));
        args = data.params?.[0];
        if (
          !exact(data, "id,jsonrpc,method,params") ||
          data.id !== 1 ||
          data.jsonrpc !== "2.0" ||
          data.method !== "new_invoice" ||
          data.params?.length !== 1 ||
          !exact(
            args,
            "amount,currency,expiry,hash_algorithm,payment_preimage",
          ) ||
          args.currency !== "Fibt" ||
          args.expiry !== "0x258" ||
          args.hash_algorithm !== "sha256" ||
          !hex.test(args.amount) ||
          BigInt(args.amount) !== principal ||
          !hash.test(args.payment_preimage)
        )
          throw Error("Invalid issue request");
        const preimage = Buffer.from(args.payment_preimage.slice(2), "hex");
        try {
          if (
            "0x" + createHash("sha256").update(preimage).digest("hex") !==
            paymentHash
          )
            throw Error("Invalid issue identity");
        } finally {
          preimage.fill(0);
        }
      } finally {
        payload.fill(0);
      }
    } else {
      args = payload;
      if (
        job.paymentHash !== paymentHash ||
        !decimal.test(job.feeCapShannons) ||
        !exact(args, "dry_run,invoice,max_fee_amount") ||
        args.dry_run !== false ||
        !hex.test(args.max_fee_amount) ||
        !/^fibt[!-~]{10,4090}$/.test(args.invoice)
      )
        throw Error("Invalid send request");
      fee = BigInt(job.feeCapShannons);
      if (fee > 1000n || BigInt(args.max_fee_amount) !== fee)
        throw Error("Invalid fee");
      const invoice = await inspectInvoice(args.invoice);
      if (
        invoice?.hash !== paymentHash ||
        invoice.amount !== principal ||
        invoice.currency !== "Fibt" ||
        invoice.nativeCkb !== true ||
        invoice.hashAlgorithm !== "sha256" ||
        !Number.isFinite(invoice.expiresAt) ||
        invoice.expiresAt <= now()
      )
        throw Error("Invalid encoded invoice");
    }

    if (
      now() >= deadline ||
      !(await consume({
        worker,
        instance,
        intent: job.jobId,
        fence: job.generation,
        action,
        hash: paymentHash,
        principal: principal.toString(),
        feeCap: fee?.toString() ?? null,
      })) ||
      now() >= deadline
    )
      throw Error("Mutation authorization unavailable");
    return call({
      jsonrpc: "2.0",
      id: 1,
      method: action === "issue" ? "new_invoice" : "send_payment",
      params: [args],
    });
  };
}
