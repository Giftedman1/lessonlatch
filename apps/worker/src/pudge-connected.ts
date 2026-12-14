import { readFileSync } from "node:fs";
import { livePudgeAdmission } from "@lessonlatch/validation";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { decodePayerResult } from "@lessonlatch/fiber";
import { createWorkerHttp } from "./http";
import {
  dockerFiber,
  inspectPudge,
  independentPudgeRoute,
  pudgeWriteAhead,
  verifiedPudge,
  verifyMerchantStdin,
} from "./pudge";
import { runLeasedJob } from "./worker";
import {
  issueEvidenceDirectory,
  preparePudgeIssueEvidence,
  retainPudgeIssueEvidence,
} from "./pudge-issue-evidence";

let executeUntil = 0;
let preparedHash: string | undefined;
let issueAuthorized = false;
let sendAuthorized = false;
try {
  const origin = process.env.LESSONLATCH_PUDGE_WORKER_API_URL;
  const token = process.env.LESSONLATCH_PUDGE_WORKER_TOKEN;
  let execute = process.env.LESSONLATCH_PUDGE_EXECUTE === "1";
  const route = process.env.LESSONLATCH_PUDGE_ROUTE;
  const routes = {
    independent: "checkpoint",
    "independent-upgrade": "upgrade",
    "independent-full-course": "full-course",
  } as const;
  if (route && !Object.hasOwn(routes, route))
    throw new Error("Invalid Pudge route");
  const binding = route
    ? independentPudgeRoute(
        process.env.LOCALAPPDATA,
        routes[route as keyof typeof routes],
      )
    : undefined;
  const gate = process.env.LESSONLATCH_PUDGE_ADMISSION_GATE;
  const canExecute = () => {
    if (!execute) return false;
    if (!gate) return false;
    try {
      return livePudgeAdmission(readFileSync(gate, "utf8"));
    } catch {
      return false;
    }
  };
  if (execute && !gate) throw new Error("Acceptance admission lease required");
  if (!origin || !token || !/^[a-f0-9]{64}$/.test(token))
    throw new Error("Pudge worker configuration required");
  const api = createWorkerHttp({
    apiOrigin: origin,
    token,
    instanceId: randomUUID(),
    allowLoopbackSimulation: true,
  });
  const rpc = dockerFiber(
    undefined,
    () => {
      const allowed =
        canExecute() && sendAuthorized && executeUntil > Date.now();
      sendAuthorized = false;
      return allowed;
    },
    binding,
  );
  const pauseIndependentExecution = (
    reason: "uncertain" | "send-returned" = "uncertain",
  ) => {
    if (!binding || !execute) return;
    execute = false;
    executeUntil = 0;
    console.error("Independent actual execution paused: " + reason);
  };
  const fiber = verifiedPudge(rpc, binding);
  await inspectPudge(rpc, false, binding);
  if (execute || binding) await verifyMerchantStdin(binding);
  const writeAhead = pudgeWriteAhead(
    rpc,
    (hash) => {
      const allowed =
        canExecute() &&
        issueAuthorized &&
        executeUntil > Date.now() &&
        hash === preparedHash;
      issueAuthorized = false;
      return allowed;
    },
    async (job, hash) => {
      if (!canExecute()) return false;
      if (!(await api.prepareIssue(job, hash))) {
        pauseIndependentExecution();
        return false;
      }
      preparedHash = hash;
      return true;
    },
    undefined,
    binding,
  );
  let stopping = false;
  process.once("SIGINT", () => {
    stopping = true;
  });
  process.once("SIGTERM", () => {
    stopping = true;
  });
  while (!stopping) {
    try {
      await api.heartbeat();
      const job = await api.claim();
      if (
        job &&
        (canExecute() ||
          job.action === "observe" ||
          job.action === "recover_issue")
      ) {
        try {
          await runLeasedJob(
            job,
            {
              async authorize(request) {
                if (!canExecute()) return null;
                if (request.action === "issue")
                  await preparePudgeIssueEvidence(issueEvidenceDirectory);
                let liquidity;
                if (request.action === "send") {
                  const channel = await inspectPudge(rpc, true, binding);
                  const invoice = await fiber.invoice(request.paymentHash);
                  if (
                    !invoice ||
                    invoice.status !== "Open" ||
                    invoice.amount !== BigInt(request.amountShannons) ||
                    BigInt(request.feeCapShannons) !== 1000n ||
                    channel.payerLocal < 500_000_000n + invoice.amount + 1000n
                  ) {
                    pauseIndependentExecution();
                    return null;
                  }
                  const route = decodePayerResult(
                    await rpc("payer", "send_payment", {
                      invoice: invoice.encodedInvoice,
                      max_fee_amount: "0x3e8",
                      dry_run: true,
                    }),
                  );
                  if (route.hash !== invoice.hash || route.fee > 1000n) {
                    pauseIndependentExecution();
                    return null;
                  }
                  liquidity = {
                    local: channel.payerLocal.toString(),
                    fee: route.fee.toString(),
                  };
                }
                if (!canExecute()) return null;
                const permit = await api.authorize(request, liquidity);
                if (
                  permit &&
                  permit.jobId === request.jobId &&
                  permit.generation === request.generation &&
                  permit.attemptId === request.attemptId &&
                  permit.action === request.action
                ) {
                  issueAuthorized = request.action === "issue";
                  sendAuthorized = request.action === "send";
                  executeUntil = Math.min(
                    Date.parse(permit.executeBy),
                    Date.parse(request.expiresAt),
                  );
                }
                if (!permit) pauseIndependentExecution();
                return permit;
              },
              async observe(request, observation) {
                executeUntil = 0;
                if (request.action === "send") {
                  pauseIndependentExecution(
                    observation.kind === "payer" &&
                      observation.state !== "Failed"
                      ? "send-returned"
                      : "uncertain",
                  );
                } else if (
                  request.action === "issue" &&
                  observation.kind === "ambiguous"
                ) {
                  pauseIndependentExecution();
                }
                await retainPudgeIssueEvidence(
                  issueEvidenceDirectory,
                  request,
                  observation,
                );
                if (
                  request.action === "observe" &&
                  observation.kind === "payer" &&
                  observation.state === "Success"
                ) {
                  let drained = false;
                  try {
                    drained = (await inspectPudge(rpc, false, binding)).drained;
                  } catch {
                    /* Retain the fee hold. */
                  }
                  await api.observe(request, { ...observation, drained });
                } else await api.observe(request, observation);
              },
            },
            fiber,
            Date.now,
            writeAhead,
          );
        } finally {
          executeUntil = 0;
          issueAuthorized = false;
          sendAuthorized = false;
          preparedHash = undefined;
        }
      }
    } catch {
      pauseIndependentExecution();
      console.error(
        "Pudge worker could not verify a job. The server retains its permit and reservation state.",
      );
    }
    if (!stopping) await sleep(1700);
  }
} catch {
  console.error(
    "Pudge worker failed to start. Check local worker credentials and read-only lab readiness.",
  );
  process.exitCode = 1;
}
