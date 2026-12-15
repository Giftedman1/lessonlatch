import { randomUUID } from "node:crypto";
import {
  mutationPermit,
  workerJob,
  type WorkerJob,
} from "@lessonlatch/validation";
import type { WorkerApi } from "./worker";

const safeErrorCodes = new Set([
  "worker_unauthorized",
  "worker_not_registered",
  "checkout_paused",
  "simulation_unavailable",
  "stale_lease",
  "coverage_busy",
  "already_authorized",
  "observation_conflict",
  "identity_conflict",
  "job_not_found",
  "invalid_heartbeat",
  "invalid_claim",
  "invalid_action",
  "invalid_observation",
]);

export class WorkerHttpError extends Error {}

async function failure(operation: string, response: Response) {
  const body: unknown = await response.json().catch(() => null);
  const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
  return new WorkerHttpError(
    operation +
      " (HTTP " +
      response.status +
      (typeof code === "string" && safeErrorCodes.has(code)
        ? ", " + code
        : "") +
      ")",
  );
}

export function createWorkerHttp(
  config: {
    apiOrigin: string;
    token: string;
    instanceId: string;
    allowLoopbackSimulation?: boolean;
  },
  fetcher = fetch,
) {
  const origin = new URL(config.apiOrigin);
  if (
    (origin.protocol !== "https:" &&
      !(
        config.allowLoopbackSimulation &&
        origin.protocol === "http:" &&
        origin.hostname === "127.0.0.1"
      )) ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash ||
    origin.username ||
    origin.password ||
    !config.token
  ) {
    throw new Error("An HTTPS worker API origin and credential are required");
  }

  async function post(path: string, body: object): Promise<Response> {
    try {
      return await fetcher(new URL("/internal/v1/" + path, origin), {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + config.token,
        },
        body: JSON.stringify({ ...body, instanceId: config.instanceId }),
        signal: AbortSignal.timeout(8_000),
      });
    } catch (error) {
      const code =
        error instanceof Error && error.name === "TimeoutError"
          ? "transport_timeout"
          : "transport_error";
      throw new WorkerHttpError(
        "Worker API request unavailable (" + code + ")",
      );
    }
  }

  const api: WorkerApi = {
    async authorize(job, liquidity) {
      const response = await post("payment-jobs/" + job.jobId + "/actions", {
        generation: job.generation,
        action: job.action,
        ...(liquidity && { liquidity }),
      });
      if (response.status === 409) return null;
      if (response.status !== 201)
        throw await failure("Mutation permit unavailable", response);
      return mutationPermit.parse(await response.json());
    },
    async observe(job, observation) {
      const response = await post(
        "payment-jobs/" + job.jobId + "/observations",
        {
          generation: job.generation,
          eventId: randomUUID(),
          observation,
        },
      );
      if (!response.ok)
        throw await failure("Observation could not be recorded", response);
    },
  };

  return {
    ...api,
    async prepareIssue(
      job: Extract<WorkerJob, { action: "issue" }>,
      expectedHash: string,
    ) {
      const response = await post(
        "payment-jobs/" + job.jobId + "/issue-identity",
        {
          generation: job.generation,
          expectedHash,
        },
      );
      if (response.status === 409) return false;
      if (!response.ok)
        throw await failure("Issue identity could not be recorded", response);
      const acknowledgement = await response.json();
      return (
        acknowledgement !== null &&
        typeof acknowledgement === "object" &&
        "recorded" in acknowledgement &&
        acknowledgement.recorded === true
      );
    },
    async heartbeat() {
      const response = await post("payment-jobs/heartbeat", {});
      if (!response.ok)
        throw await failure("Worker heartbeat unavailable", response);
    },
    async claim() {
      const response = await post("payment-jobs/claim", {});
      if (response.status === 204) return null;
      if (response.status !== 200)
        throw await failure("Worker job unavailable", response);
      return workerJob.parse(await response.json());
    },
  };
}
