import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { workerJob, mutationPermit } from "@lessonlatch/validation";
import { cloudObservation } from "./pudge-cloud";
import { inspectPudge } from "./pudge";
import {
  runMarketCloudJob,
  type MarketMutationGateway,
} from "./market-cloud-job";
import {
  preparePudgeIssueEvidence,
  retainPudgeIssueEvidence,
} from "./pudge-issue-evidence";
import { marketCloudDatabase } from "./market-cloud-db";

export async function runMarketCloudService(
  env: NodeJS.ProcessEnv,
  state: string,
  stop: AbortSignal,
) {
  const worker = env.LESSONLATCH_MARKET_WORKER_ID ?? "";
  if (
    env.LESSONLATCH_CLOUD_MODE !== "market" ||
    env.LESSONLATCH_PUDGE_EXECUTE !== "0" ||
    env.LESSONLATCH_MARKET_EXECUTE !== "1" ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(worker)
  )
    throw Error("Marketplace worker binding unavailable");
  const { rpc, binding, marketRequest } = cloudObservation(env);
  if (!binding.channel || !binding.outpoint)
    throw Error("Channel binding unavailable");
  const instance = randomUUID();
  const directory = state + "/issue-evidence";
  await preparePudgeIssueEvidence(directory);
  const db = marketCloudDatabase(env, "worker");
  let working = true;

  const callWhileRunning: typeof marketRequest = (role, path, input) => {
    if (stop.aborted) throw Error("Worker stopping");
    return marketRequest(role, path, input);
  };
  const execute: MarketMutationGateway = {
    dryRun: (invoice, fee) =>
      callWhileRunning("payer", "/market/dry-run", { invoice, fee }),
    issue: (payload, context) =>
      callWhileRunning("merchant", "/market/execute", {
        instance,
        job: context.job,
        permit: context.permit,
        hash: context.hash,
        payload: payload.toString("base64"),
      }),
    send: (payload, context) =>
      callWhileRunning("payer", "/market/execute", {
        instance,
        job: context.job,
        permit: context.permit,
        hash: context.hash,
        payload,
      }),
  };

  try {
    while (!stop.aborted) {
      try {
        const channel = await inspectPudge(rpc, false, binding);
        if (
          !(await db.query("heartbeat", [
            worker,
            instance,
            binding.genesis,
            binding.payerIdentity,
            binding.merchantIdentity,
            binding.channel,
            channel.drained ? channel.payerLocal.toString() : "0",
          ]))
        )
          throw Error("Worker not registered");
        if (stop.aborted) break;
        const input = await db.query("claim", [worker, instance]);
        if (input) {
          const job = workerJob.parse(input);
          await runMarketCloudJob(job, {
            binding,
            read: rpc,
            gateway: channel.drained && !stop.aborted ? execute : undefined,
            prepare: async (request, hash) =>
              !stop.aborted &&
              (await db.query("prepare", [
                worker,
                instance,
                request.jobId,
                request.generation,
                hash,
              ])) === true,
            api: {
              async authorize(request, liquidity) {
                if (stop.aborted) return null;
                const permit = await db.query("permit", [
                  worker,
                  instance,
                  request.jobId,
                  request.generation,
                  request.action,
                  liquidity?.local ?? null,
                  liquidity?.fee ?? null,
                ]);
                return !stop.aborted && permit
                  ? mutationPermit.parse(permit)
                  : null;
              },
              async observe(request, observation) {
                await retainPudgeIssueEvidence(directory, request, observation);
                if (
                  !(await db.query("report", [
                    worker,
                    instance,
                    request.jobId,
                    request.generation,
                    randomUUID(),
                    JSON.stringify(observation),
                  ]))
                )
                  throw Error("Observation rejected");
              },
            },
          });
        }
        if (!working) console.info("Marketplace worker ready");
        working = true;
      } catch {
        if (working) console.info("Marketplace worker unavailable");
        working = false;
      }
      await sleep(working ? 2000 : 3000, undefined, { signal: stop }).catch(
        () => undefined,
      );
    }
  } finally {
    await db.query("offline", [worker, instance]).catch(() => undefined);
    await db.close();
  }
}
