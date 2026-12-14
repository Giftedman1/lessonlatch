import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { createWorkerHttp } from "../apps/worker/src/http.ts";
import {
  dockerFiber,
  independentPudgeRoute,
  inspectPudge,
  verifyMerchantStdin,
} from "../apps/worker/src/pudge.ts";

const legacyOrder = "b8b422d6-912f-4b1b-9289-74a17495079f";
const webDir = resolve("apps/web");
const worker = parseEnv(
  readFileSync("apps/worker/.env.pudge-independent.local", "utf8"),
);
const web = parseEnv(readFileSync(join(webDir, ".env.local"), "utf8"));
const learner = parseEnv(readFileSync(".env.supabase-test.local", "utf8"));

async function loopbackPort() {
  const socket = createServer();
  try {
    await new Promise((resolve, reject) => {
      socket.once("error", reject);
      socket.listen(0, "127.0.0.1", resolve);
    });
    return socket.address().port;
  } finally {
    socket.close();
  }
}

let service;
let step = "disarmed dedicated credentials";
try {
  const token = worker.LESSONLATCH_PUDGE_WORKER_TOKEN;
  assert.match(token ?? "", /^[a-f0-9]{64}$/);
  assert.ok(token === web.LESSONLATCH_INDEPENDENT_PUDGE_WORKER_TOKEN);
  assert.ok(
    token !== web.LESSONLATCH_PUDGE_WORKER_TOKEN &&
      token !== web.LESSONLATCH_WORKER_TOKEN,
  );
  assert.equal(worker.LESSONLATCH_PUDGE_ROUTE, "independent");
  assert.equal(worker.LESSONLATCH_PUDGE_EXECUTE, "0");
  assert.ok(web.LESSONLATCH_PUDGE_ADMISSION !== "1");
  assert.equal(
    web.NEXT_PUBLIC_SUPABASE_URL,
    "https://jrnwogugiyeofmuzmwtx.supabase.co",
  );

  step = "pinned funded channel and merchant's private stdin";
  const route = independentPudgeRoute(process.env.LOCALAPPDATA);
  const channel = await inspectPudge(
    dockerFiber(undefined, undefined, route),
    true,
    route,
  );
  assert.equal(channel.payerLocal, 10_000_000_000n);
  assert.equal(channel.merchantLocal, 0n);
  assert.ok(channel.drained && channel.payerLocal >= 503_001_000n);
  await verifyMerchantStdin(route);

  step = "dedicated learner sign-in and absence of consent or orders";
  const browser = createClient(
    web.NEXT_PUBLIC_SUPABASE_URL,
    web.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { error: loginError } = await browser.auth.signInWithPassword({
    email: learner.LESSONLATCH_TEST_PUDGE_INDEPENDENT_EMAIL,
    password: learner.LESSONLATCH_TEST_PUDGE_INDEPENDENT_PASSWORD,
  });
  assert.ok(!loginError);
  const [mode, budget, activity] = await Promise.all([
    browser.rpc("my_checkout_mode"),
    browser.rpc("my_budget"),
    browser.rpc("my_purchase_activity"),
  ]);
  assert.ok(!mode.error && !budget.error && !activity.error);
  assert.equal(mode.data, "pudge");
  assert.equal(budget.data.authorized, false);
  assert.equal(budget.data.suggested, "15000000");
  assert.equal(budget.data.maximum, "15000000");
  assert.deepEqual(activity.data, []);

  step = "local production server with actual flags disabled";
  const port = await loopbackPort();
  const origin = "http://127.0.0.1:" + port;
  service = spawn(
    process.execPath,
    [
      resolve("node_modules/next/dist/bin/next"),
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      cwd: webDir,
      env: {
        ...process.env,
        LESSONLATCH_PUDGE_ADMISSION: "0",
        LESSONLATCH_PUDGE_EXECUTE: "0",
        LESSONLATCH_INDEPENDENT_PUDGE_WORKER_TOKEN: token,
      },
      windowsHide: true,
      stdio: ["ignore", "ignore", "ignore"],
    },
  );
  let ready = false;
  for (let n = 0; n < 50; n++) {
    if (service.exitCode !== null) break;
    try {
      const response = await fetch(origin + "/preview", {
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      /* Wait for our local production process. */
    }
    await sleep(300);
  }
  assert.ok(ready && service.exitCode === null);

  step = "authenticated hosted heartbeat and empty lease";
  const instanceId = randomUUID();
  const statuses = [];
  const api = createWorkerHttp(
    { apiOrigin: origin, token, instanceId, allowLoopbackSimulation: true },
    async (...args) => {
      const response = await fetch(...args);
      statuses.push(response.status);
      return response;
    },
  );
  await api.heartbeat();
  assert.equal(await api.claim(), null);
  assert.deepEqual(statuses, [200, 204]);

  step = "cross-program worker and disarmed mutation denials";
  async function status(path, submitted, secret = token) {
    const r = await fetch(origin + "/internal/v1/payment-jobs/" + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + secret,
      },
      body: JSON.stringify({ instanceId, ...submitted }),
      signal: AbortSignal.timeout(8000),
    });
    return r.status;
  }
  assert.equal(
    await status("heartbeat", {}, randomBytes(32).toString("hex")),
    401,
  );
  assert.equal(
    await status(legacyOrder + "/observations", {
      generation: "1",
      eventId: randomUUID(),
      observation: { kind: "ambiguous", action: "observe" },
    }),
    409,
  );
  const absentOrder = randomUUID();
  assert.equal(
    await status(absentOrder + "/issue-identity", {
      generation: "1",
      expectedHash: "0x" + "c".repeat(64),
    }),
    503,
  );
  assert.equal(
    await status(absentOrder + "/actions", {
      generation: "1",
      action: "send",
      liquidity: { local: "10000000000", fee: "0" },
    }),
    503,
  );
  console.log(
    JSON.stringify({
      learnerMode: "pudge",
      budgetAuthorized: false,
      learnerOrders: 0,
      channel: route.channel,
      payerLiquidityShannons: String(channel.payerLocal),
      merchantLiquidityShannons: String(channel.merchantLocal),
      drained: true,
      privateStdin: true,
      hostedHeartbeat: 200,
      emptyLease: 204,
      invalidToken: 401,
      legacyOrderObservation: 409,
      disarmedIdentityAndSend: 503,
    }),
  );
} catch {
  console.error("Disarmed readiness probe failed at " + step + ".");
  process.exitCode = 1;
} finally {
  if (service && service.exitCode === null) service.kill();
}
