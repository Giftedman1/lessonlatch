import { readFile } from "node:fs/promises";
import {
  dockerFiber,
  inspectPudge,
  pudge,
  verifiedPudge,
} from "../apps/worker/src/pudge";

try {
  const input = process.argv[2];
  if (!input) throw new Error("Sanitized evidence JSON path required");
  const data = JSON.parse(
    (await readFile(input, "utf8")).replace(/^\uFEFF/, ""),
  );
  const expected = ["3000000", "9000000", "12000000"];
  const amountsBefore = 9999000000n;
  const rpc = dockerFiber();
  const adapter = verifiedPudge(rpc);
  const channel = await inspectPudge(rpc);
  const payments = [];
  let principal = 0n;
  let fees = 0n;
  for (const [index, amount] of expected.entries()) {
    const slot = data.slots.find(
      (row: Record<string, unknown>) => row.slot === index + 1,
    );
    if (!slot?.receipt_reference) continue;
    if (
      slot.genesis !== pudge.genesis ||
      slot.principal_shannons !== amount ||
      slot.send_permits !== 1
    )
      throw new Error("Application evidence mismatch");
    const [invoice, payer] = await Promise.all([
      adapter.invoice(slot.payment_hash),
      adapter.payment(slot.payment_hash),
    ]);
    if (
      invoice?.status !== "Paid" ||
      invoice.amount !== BigInt(amount) ||
      payer?.status !== "Success"
    )
      throw new Error("Independent payer or merchant proof mismatch");
    if (slot.routing_fee_shannons !== String(payer.fee))
      throw new Error(
        "Application fee differs from authoritative payer observation",
      );
    principal += invoice.amount;
    fees += payer.fee;
    payments.push({
      ...slot,
      payerStatus: payer.status,
      merchantStatus: invoice.status,
      readObservedAt: new Date().toISOString(),
      actualFeeShannons: String(payer.fee),
    });
  }
  console.log(
    JSON.stringify(
      {
        network: "CKB Pudge Testnet",
        genesis: pudge.genesis,
        channelId: pudge.channel,
        labBaselinePayerShannons: String(amountsBefore),
        payerDirectionalShannons: String(channel.payerLocal),
        merchantDirectionalShannons: String(channel.merchantLocal),
        nativeCKB: true,
        drained: channel.drained,
        verifiedPrincipalShannons: String(principal),
        verifiedRoutingFeeTotalShannons: payments.length ? String(fees) : null,
        payments,
      },
      null,
      2,
    ),
  );
} catch {
  console.error(
    "Could not independently corroborate settled Pudge receipts. No payment was submitted.",
  );
  process.exitCode = 1;
}
