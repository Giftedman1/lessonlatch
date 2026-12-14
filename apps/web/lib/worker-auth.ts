import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const workerId = z.uuid();

export function authenticatedWorker(supplied: string, env: NodeJS.ProcessEnv) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const suppliedDigest = digest(supplied);
  const independentWorker = "83000000-0000-4000-8000-000000000003";
  const matches = [
    {
      token: env.LESSONLATCH_WORKER_TOKEN,
      id: env.LESSONLATCH_WORKER_ID,
      real: false,
    },
    {
      token: env.LESSONLATCH_PUDGE_WORKER_TOKEN,
      id: env.LESSONLATCH_PUDGE_WORKER_ID,
      real: true,
    },
    {
      token: env.LESSONLATCH_INDEPENDENT_PUDGE_WORKER_TOKEN,
      id: independentWorker,
      real: true,
    },
  ].filter(
    ({ token }) =>
      token &&
      /^[a-f0-9]{64}$/.test(token) &&
      timingSafeEqual(digest("Bearer " + token), suppliedDigest),
  );
  const match = matches.length === 1 ? matches[0] : undefined;
  const id = workerId.safeParse(match?.id);
  if (
    !match ||
    !id.success ||
    (match.token !== env.LESSONLATCH_INDEPENDENT_PUDGE_WORKER_TOKEN &&
      id.data === independentWorker)
  ) {
    return null;
  }
  return { id: id.data, real: match.real };
}
