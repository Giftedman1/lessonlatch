import { SimulatedFiber } from "@lessonlatch/fiber";

const fiber = new SimulatedFiber(Date.now);
const invoice = await fiber.issue(3_000_000n, 600);
await fiber.send(invoice, 1_000n);
fiber.settle(invoice.hash);
console.log(
  JSON.stringify({
    mode: "simulation",
    payer: (await fiber.payment(invoice.hash))?.status,
    merchant: (await fiber.invoice(invoice.hash))?.status,
  }),
);
