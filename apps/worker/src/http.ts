import { randomUUID } from "node:crypto";
import {
  mutationPermit,
  workerJob,
  type WorkerJob,
} from "@lessonlatch/validation";
import type { WorkerApi } from "./worker";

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
    const response = await fetcher(new URL("/internal/v1/" + path, origin), {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + config.token,
      },
      body: JSON.stringify({ ...body, instanceId: config.instanceId }),
      signal: AbortSignal.timeout(8_000),
    });
    return response;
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
        throw new Error("Mutation permit unavailable");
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
      if (!response.ok) throw new Error("Observation could not be recorded");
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
      if (!response.ok) throw new Error("Issue identity could not be recorded");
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
      if (!response.ok) throw new Error("Worker heartbeat unavailable");
    },
    async claim() {
      const response = await post("payment-jobs/claim", {});
      if (response.status === 204) return null;
      if (response.status !== 200) throw new Error("Worker job unavailable");
      return workerJob.parse(await response.json());
    },
  };
}
