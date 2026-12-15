import { setTimeout as sleep } from "node:timers/promises";
import { stat } from "node:fs/promises";
import { cloudObservation } from "./pudge-cloud";
import { preparePudgeIssueEvidence } from "./pudge-issue-evidence";
import { runMarketCloudService } from "./market-cloud-service";

const state = "/state";
try {
  if ((await stat(state)).dev === (await stat("/")).dev)
    throw new Error("Persistent recovery volume required");
  const shutdown = new AbortController();
  process.once("SIGTERM", () => shutdown.abort());
  process.once("SIGINT", () => shutdown.abort());
  if (process.env.LESSONLATCH_CLOUD_MODE === "market") {
    await runMarketCloudService(process.env, state, shutdown.signal);
  } else {
    if (
      process.env.LESSONLATCH_CLOUD_MODE ||
      process.env.LESSONLATCH_MARKET_DATABASE_URL
    )
      throw Error("Ambiguous worker mode");
    await preparePudgeIssueEvidence(state + "/issue-evidence");
    const rehearsal = cloudObservation(process.env);
    let last: boolean | undefined;
    while (!shutdown.signal.aborted) {
      let ready = false;
      try {
        await rehearsal.probe();
        ready = true;
      } catch {
        /* Report readiness transitions only. */
      }
      if (ready !== last)
        console.log(
          ready ? "Pudge rehearsal ready" : "Pudge rehearsal unavailable",
        );
      last = ready;
      await sleep(ready ? 60_000 : 10_000, undefined, {
        signal: shutdown.signal,
      }).catch(() => undefined);
    }
  }
} catch {
  console.error("Pudge startup configuration failed.");
  process.exitCode = 1;
}
