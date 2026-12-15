import { randomUUID } from "node:crypto";
import { open, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { SimulatedFiber, type FiberTransport } from "@lessonlatch/fiber";
import { createWorkerHttp, WorkerHttpError } from "./http";
import { runLeasedJob } from "./worker";

const journal = ".env.simulator-state.local";
const lockPath = journal + ".lock";
let lock: Awaited<ReturnType<typeof open>> | undefined;
try {
  const apiOrigin = process.env.LESSONLATCH_WORKER_API_URL;
  const token = process.env.LESSONLATCH_WORKER_TOKEN;
  if (!apiOrigin || !token) throw new Error("Worker configuration required");
  const api = createWorkerHttp({
    apiOrigin,
    token,
    instanceId: randomUUID(),
    allowLoopbackSimulation:
      process.env.LESSONLATCH_WORKER_LOCAL_SIMULATION === "1",
  });
  lock = await open(lockPath, "wx", 0o600);
  let state: string | undefined;
  try {
    state = await readFile(journal, "utf8");
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !("code" in error) ||
      error.code !== "ENOENT"
    )
      throw error;
  }
  const simulator = new SimulatedFiber(Date.now, 0n, state);
  async function persist() {
    const temporary = journal + ".next";
    await writeFile(temporary, simulator.serialize(), { mode: 0o600 });
    await rename(temporary, journal);
  }
  const fiber: FiberTransport = {
    async issue(amount, ttl) {
      const invoice = await simulator.issue(amount, ttl);
      await persist();
      return invoice;
    },
    async send(invoice, cap) {
      const payment = await simulator.send(invoice, cap);
      simulator.settle(payment.hash);
      await persist();
      return payment;
    },
    invoice: (hash) => simulator.invoice(hash),
    payment: (hash) => simulator.payment(hash),
  };
  let stop = false;
  process.once("SIGINT", () => {
    stop = true;
  });
  process.once("SIGTERM", () => {
    stop = true;
  });
  const once = process.argv.includes("--once");
  do {
    try {
      await api.heartbeat();
      const job = await api.claim();
      if (job) await runLeasedJob(job, api, fiber);
    } catch (error) {
      const diagnostic =
        error instanceof WorkerHttpError
          ? error.message
          : "unclassified_failure";
      console.error(
        "Simulation worker request failed (" +
          diagnostic +
          "). Waiting for a new lease.",
      );
      if (once) {
        process.exitCode = 1;
        break;
      }
    }
    if (!once && !stop) await sleep(1500);
  } while (!once && !stop);
} catch {
  console.error(
    "Cannot start the simulation worker. Check local settings and exclusive journal access.",
  );
  process.exitCode = 1;
} finally {
  if (lock) {
    await lock.close();
    await unlink(lockPath);
  }
}
