import { readFile } from "node:fs/promises";
import {
  dockerFiber,
  inspectPudge,
  pudge,
  verifiedPudge,
} from "../apps/worker/src/pudge";

try {
  const archived = JSON.parse(
    await readFile("infrastructure/fiber/payment-evidence.json", "utf8"),
  );
  const rpc = dockerFiber();
  const snapshot = await inspectPudge(rpc);
  const transport = verifiedPudge(rpc);
  const hash = archived.payment.hash;
  const [merchant, payer] = await Promise.all([
    transport.invoice(hash),
    transport.payment(hash),
  ]);
  if (
    merchant?.status !== "Paid" ||
    merchant.amount !== 1000000n ||
    payer?.status !== "Success" ||
    snapshot.payerLocal < 524_003_000n
  )
    throw new Error("Archived payment or readiness mismatch");
  console.log(
    JSON.stringify(
      {
        evidence: "read-only check of existing lab payment",
        version: "0.10.1",
        genesis: pudge.genesis,
        channelId: pudge.channel,
        payerLocalShannons: String(snapshot.payerLocal),
        merchantLocalShannons: String(snapshot.merchantLocal),
        drained: snapshot.drained,
        paymentHash: hash,
        principalShannons: String(merchant.amount),
        payer: payer.status,
        merchant: merchant.status,
        feeShannons: String(payer.fee),
      },
      null,
      2,
    ),
  );
} catch {
  console.error(
    "Pudge readiness or archived payment verification failed without submitting a payment.",
  );
  process.exitCode = 1;
}
