import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
  matchesFullCourseOrder,
  verifyFullCourseConfiguration,
} from "./phase4f-full-course.mjs";
import { ledgerBaseline } from "./migrate-phase4d.mjs";
import {
  upgradePurchase,
  verifyUpgradeBaseline,
  verifyUpgradeConfiguration,
} from "./migrate-pudge-upgrade.mjs";
import {
  dockerFiber,
  independentPudgeRoute,
  inspectPudge,
  verifiedPudge,
  verifyMerchantStdin,
} from "../apps/worker/src/pudge.ts";

const program = "50000000-0000-4000-8000-000000000003";
const workerId = "83000000-0000-4000-8000-000000000003";
const root = resolve(".");
export function acceptanceDeadline(resumeUntil, now = Date.now()) {
  const maximum = now + 25 * 60 * 1000;
  if (resumeUntil === undefined) return new Date(maximum);
  const requested = Date.parse(resumeUntil);
  if (!Number.isFinite(requested) || requested <= now || requested > maximum)
    throw new Error("The original acceptance deadline cannot be resumed.");
  return new Date(requested);
}

export function acceptanceLease(write, deadline, clock = Date.now) {
  let expiry = null;
  let closed = false;
  return {
    refresh() {
      const now = clock();
      if (closed || now >= deadline || (expiry !== null && now >= expiry))
        throw new Error("Acceptance admission lease expired or was revoked.");
      expiry = Math.min(now + 5000, +deadline);
      write("open:" + expiry);
    },
    close() {
      closed = true;
      write("closed");
    },
  };
}

export function watchAcceptanceChild(child, onFailure) {
  child.once("exit", onFailure);
  child.once("error", onFailure);
}

export function refreshHostedAdmission(admission, state, deadline) {
  if (
    state?.checkout_enabled !== true ||
    +new Date(state.armed_until) !== +deadline
  ) {
    admission.close();
    throw new Error("Hosted acceptance state is uncertain.");
  }
  admission.refresh();
}

export async function disarmAfterConnectionLoss(db, reconnect, disarm, lost) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let client = db;
    try {
      if (lost || attempt > 0) client = await reconnect();
      await disarm(client);
      return client;
    } catch {
      if (client !== db) await client.end().catch(() => undefined);
      if (attempt < 2) await sleep(500);
    }
  }
  return null;
}

export function matchesUpgradeOrder(order) {
  return (
    order.slot === 2 &&
    order.learner_id === upgradePurchase.learner &&
    order.course_id === upgradePurchase.course &&
    order.price_version_id === upgradePurchase.price &&
    order.target_checkpoint === null &&
    order.principal === "9000000" &&
    order.fee_cap === "1000" &&
    Number(order.reference_cents) === 900 &&
    Array.isArray(order.coverage) &&
    order.coverage.length === upgradePurchase.coverage.length &&
    order.coverage.every((id, i) => id === upgradePurchase.coverage[i])
  );
}

async function capture(db, slot) {
  const {
    rows: [result],
  } = await db.query(
    `select
    p.checkout_enabled, w.armed_until, s.slot, s.intent_id, i.status, i.confirmed_at,
    i.learner_id, q.course_id, q.price_version_id, q.target_checkpoint, q.coverage,
    a.state, a.invoice_hash, a.invoice_amount::text, a.invoice_expires_at,
    expected.expected_hash, expected.prepared_at, q.principal::text as principal,
    q.reference_cents, q.fee_cap::text, r.payer_fee::text as fee,
    r.merchant_paid_at, r.intent_id as receipt,
    h.principal_held::text, h.fee_held::text,
    (select amount::text from lessonlatch.pudge_exposure where single) as aggregate,
    (select count(*)::int from lessonlatch.entitlements where receipt_id=i.id) as entitlements,
    (select coalesce(jsonb_agg(jsonb_build_object('action',pe.action,'grantedAt',pe.granted_at,'executeBy',pe.execute_by) order by pe.action),'[]')
      from lessonlatch.permits pe where pe.intent_id=i.id) as permits,
    (select coalesce(jsonb_agg(jsonb_build_object('recordedAt',e.recorded_at,'kind',e.evidence->>'kind',
      'action',e.evidence->>'action','diagnostic',e.evidence->>'diagnostic',
      'status',e.evidence#>>'{receipt,status}','payer',e.evidence->>'state',
      'hash',coalesce(e.evidence#>>'{receipt,hash}',e.evidence->>'hash'),
      'fee',e.evidence->>'feeShannons','drained',e.evidence->>'drained') order by e.recorded_at),'[]')
      from lessonlatch.pudge_observations e where e.intent_id=i.id) as observations,
    (select count(*)::int from lessonlatch.intents where program_id=p.id) as orders
    from lessonlatch.programs p
    left join lessonlatch.pudge_slots s on s.program_id=p.id and s.slot=$2
    left join lessonlatch.pudge_window w on w.program_id=p.id
    left join lessonlatch.intents i on i.id=s.intent_id
    left join lessonlatch.attempts a on a.intent_id=i.id
    left join lessonlatch.quotes q on q.id=i.quote_id
    left join lessonlatch.pudge_issue_identities expected on expected.intent_id=i.id
    left join lessonlatch.receipts r on r.intent_id=i.id
    left join lessonlatch.reservations h on h.intent_id=i.id where p.id=$1`,
    [program, slot],
  );
  return result;
}

async function arm(db, deadline, slot, fullCourseLearner) {
  await db.query("begin");
  try {
    await db.query("select pg_advisory_xact_lock(60421301)");
    if (slot === 3) {
      await verifyFullCourseConfiguration(db, fullCourseLearner);
    } else if (slot === 2) {
      await verifyUpgradeBaseline(db);
      await verifyUpgradeConfiguration(db);
    } else await ledgerBaseline(db);
    const {
      rows: [checks],
    } = await db.query(
      `select
      (lessonlatch.pudge_program($1)).id=$1 and not lessonlatch.pudge_armed($1)
      and not exists(select 1 from lessonlatch.programs where mode='pudge' and checkout_enabled)
      and not exists(select 1 from lessonlatch.pudge_window
        where program_id=$1 and armed_until>clock_timestamp())
      and (select count(*) from lessonlatch.intents where program_id=$1)=$3
      and (select count(*)=1 from lessonlatch.pudge_slots where program_id=$1 and slot=$4 and intent_id is null)
      and exists(select 1 from lessonlatch.workers where id=$2 and program_id=$1 and enabled
        and simulation_heartbeat_at>clock_timestamp()-interval '10 seconds')
      and (select amount=$5 from lessonlatch.pudge_exposure where single) as ready`,
      [
        program,
        workerId,
        slot - 1,
        slot,
        [3001000, 6001000, 15001000][slot - 1],
      ],
    );
    if (checks.ready !== true)
      throw new Error("Independent arm preflight failed.");
    const window = await db.query(
      `insert into lessonlatch.pudge_window as prior(single,armed_until,program_id) values(true,$2,$1)
      on conflict (program_id) do update set armed_until=excluded.armed_until
      where prior.armed_until<=clock_timestamp()`,
      [program, deadline],
    );
    if (window.rowCount !== 1)
      throw new Error("The independent acceptance window is still active.");
    await db.query(
      "update lessonlatch.programs set checkout_enabled=true where id=$1",
      [program],
    );
    await db.query("commit");
  } catch (error) {
    await db.query("rollback").catch(() => {});
    throw error;
  }
}

async function disarm(db) {
  await db.query("begin");
  try {
    await db.query("select pg_advisory_xact_lock(60421301)");
    await db.query(
      "update lessonlatch.programs set checkout_enabled=false where id=$1",
      [program],
    );
    await db.query(
      "update lessonlatch.pudge_window set armed_until=least(armed_until,clock_timestamp()) where program_id=$1",
      [program],
    );
    await db.query("commit");
  } catch (error) {
    await db.query("rollback").catch(() => {});
    throw error;
  }
}

export async function operateIndependentBrowserWindow({
  db,
  snapshot,
  webPath,
  upgrade = false,
  fullCourseLearner,
  reconnect,
  resumeUntil,
}) {
  if (resumeUntil !== undefined) acceptanceDeadline(resumeUntil);
  const fullCourse = fullCourseLearner !== undefined;
  const slot = fullCourse ? 3 : upgrade ? 2 : 1;
  const [stage, principal, payerBefore, merchantBefore, port] = [
    ["checkpoint", 3_000_000n, 10_000_000_000n, 0n, "3214"],
    ["upgrade", 9_000_000n, 9_997_000_000n, 3_000_000n, "3216"],
    ["full-course", 12_000_000n, 9_988_000_000n, 12_000_000n, "3220"],
  ][slot - 1];
  const expectedEntitlements = slot;
  const matches = (order) =>
    fullCourse
      ? matchesFullCourseOrder(order, fullCourseLearner)
      : !upgrade || matchesUpgradeOrder(order);
  const dir = join(
    root,
    fullCourse
      ? ".env.phase4f-browser-window.local"
      : upgrade
        ? ".env.phase4e-browser-window.local"
        : ".env.phase4d-browser-window.local",
  );
  const marker = join(dir, "status.json");
  const gate = join(dir, "admission");
  const origin = "http://127.0.0.1:" + port;
  if (
    process.env.LESSONLATCH_PUDGE_EXECUTE === "1" ||
    process.env.LESSONLATCH_PUDGE_ADMISSION === "1"
  )
    throw new Error("Start from disabled process flags.");
  const web = snapshot(webPath);
  const config = snapshot("apps/worker/.env.pudge-independent.local");
  if (
    web.LESSONLATCH_PUDGE_ADMISSION === "1" ||
    config.LESSONLATCH_PUDGE_EXECUTE !== "0" ||
    config.LESSONLATCH_PUDGE_ROUTE !== "independent" ||
    !/^[a-f0-9]{64}$/.test(config.LESSONLATCH_PUDGE_WORKER_TOKEN ?? "") ||
    config.LESSONLATCH_PUDGE_WORKER_TOKEN !==
      web.LESSONLATCH_INDEPENDENT_PUDGE_WORKER_TOKEN
  )
    throw new Error("Dedicated disarmed configuration did not validate.");
  const route = independentPudgeRoute(process.env.LOCALAPPDATA, stage);
  const rpc = dockerFiber(undefined, undefined, route);
  const before = await inspectPudge(rpc, true, route);
  if (
    before.payerLocal !== payerBefore ||
    before.merchantLocal !== merchantBefore
  )
    throw new Error("Independent channel baseline changed.");
  await verifyMerchantStdin(route);
  if (fullCourse) {
    await verifyFullCourseConfiguration(db, fullCourseLearner);
  } else if (upgrade) {
    await verifyUpgradeBaseline(db);
    await verifyUpgradeConfiguration(db);
  } else await ledgerBaseline(db);
  await mkdir(dir, { recursive: true });
  await writeFile(gate, "closed");
  let app,
    worker,
    armed = false,
    armStarted = false,
    databaseLost = false,
    abort = false,
    workerFault = false,
    sendReturned = false;
  let latest, admission;
  let outcome = "not started";
  const revoke = () => {
    abort = true;
    try {
      if (admission) admission.close();
      else writeFileSync(gate, "closed");
    } catch {
      // A previously published lease still expires on its original short deadline.
    }
    if (worker && worker.exitCode === null) worker.kill();
  };
  const onStop = revoke;
  let childInterrupted = false;
  const onChildInterrupted = () => {
    if (abort) return;
    childInterrupted = true;
    revoke();
  };
  const onDatabaseError = () => {
    databaseLost = true;
    revoke();
  };
  db.on("error", onDatabaseError);
  process.once("SIGINT", onStop);
  process.once("SIGTERM", onStop);
  const record = (phase, extra = {}) =>
    writeFile(
      marker,
      JSON.stringify(
        {
          phase,
          origin,
          before: {
            payer: before.payerLocal.toString(),
            merchant: before.merchantLocal.toString(),
          },
          ...extra,
        },
        null,
        2,
      ) + "\n",
    );
  try {
    app = spawn(
      process.execPath,
      [
        resolve("node_modules/next/dist/bin/next"),
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        port,
      ],
      {
        cwd: join(root, "apps/web"),
        env: {
          ...process.env,
          LESSONLATCH_PUDGE_ADMISSION: "1",
          LESSONLATCH_PUDGE_EXECUTE: "0",
          LESSONLATCH_PUDGE_ADMISSION_GATE: gate,
        },
        stdio: "ignore",
        windowsHide: true,
      },
    );
    watchAcceptanceChild(app, onChildInterrupted);
    let ready = false;
    for (let n = 0; n < 36 && app.exitCode === null; n++) {
      try {
        if (
          (
            await fetch(origin + "/preview", {
              signal: AbortSignal.timeout(1200),
            })
          ).ok
        ) {
          ready = true;
          break;
        }
      } catch {}
      await sleep(350);
    }
    if (!ready || app.exitCode !== null)
      throw new Error("Local production acceptance app is unavailable.");
    worker = spawn(
      process.execPath,
      [
        "--env-file=.env.pudge-independent.local",
        "--import",
        "tsx",
        "src/pudge-connected.ts",
      ],
      {
        cwd: join(root, "apps/worker"),
        env: {
          ...process.env,
          LESSONLATCH_PUDGE_WORKER_API_URL: origin,
          LESSONLATCH_PUDGE_WORKER_TOKEN: config.LESSONLATCH_PUDGE_WORKER_TOKEN,
          LESSONLATCH_PUDGE_ROUTE:
            stage === "checkpoint" ? "independent" : "independent-" + stage,
          LESSONLATCH_PUDGE_EXECUTE: "1",
          LESSONLATCH_PUDGE_ADMISSION_GATE: gate,
        },
        stdio: ["ignore", "ignore", "pipe"],
        windowsHide: true,
      },
    );
    watchAcceptanceChild(worker, onChildInterrupted);
    worker.stderr.on("data", (chunk) => {
      const message = chunk.toString();
      if (message.includes("paused: send-returned")) sendReturned = true;
      if (
        message.includes("paused: uncertain") ||
        message.includes("could not verify a job") ||
        message.includes("failed to start")
      )
        workerFault = true;
    });
    const started = new Date();
    let heartbeat = false;
    for (let n = 0; n < 26 && worker.exitCode === null && !workerFault; n++) {
      const {
        rows: [r],
      } = await db.query(
        "select simulation_heartbeat_at>$2 as ready from lessonlatch.workers where id=$1",
        [workerId, started],
      );
      if (r?.ready) {
        heartbeat = true;
        break;
      }
      await sleep(500);
    }
    if (!heartbeat || workerFault || worker.exitCode !== null)
      throw new Error(
        "Acceptance worker did not authenticate and renew its hosted heartbeat.",
      );
    const deadline = acceptanceDeadline(resumeUntil);
    if (abort) throw new Error("Acceptance stopped before arming.");
    armStarted = true;
    await arm(db, deadline, slot, fullCourseLearner);
    armed = true;
    if (abort || Date.now() >= +deadline)
      throw new Error("Acceptance stopped before opening the local gate.");
    admission = acceptanceLease(
      (value) => writeFileSync(gate, value),
      deadline,
    );
    admission.refresh();
    await record("armed", { deadline });
    console.log(JSON.stringify({ phase: "armed", origin, deadline }));

    outcome = "window expired without confirmation";
    let settlementDeadline;
    while (!abort && Date.now() < deadline.getTime()) {
      latest = await capture(db, slot);
      if (latest?.intent_id && !matches(latest)) {
        outcome = "stopped on pickup outside the authorized scope";
        break;
      }
      if (latest?.status === "fulfilled" && latest.fee !== null) {
        outcome = "ledger final; independent settlement verification pending";
        break;
      }
      if (
        workerFault ||
        worker.exitCode !== null ||
        app.exitCode !== null ||
        latest.orders > slot ||
        BigInt(latest.aggregate) > 1_000_000_000n ||
        latest.state === "issuance_unknown" ||
        latest.observations.some(
          (o) =>
            (o.kind === "ambiguous" && o.action !== "observe") ||
            o.payer === "Failed",
        )
      ) {
        outcome = "stopped on uncertain or unexpected execution";
        break;
      }
      if (sendReturned || latest.permits.some((p) => p.action === "send")) {
        if (!settlementDeadline) settlementDeadline = Date.now() + 120_000;
        if (Date.now() > settlementDeadline) {
          outcome = "settlement remained unverified";
          break;
        }
      }
      if (latest.intent_id)
        outcome = "window expired with an unresolved purchase";
      if (!abort) refreshHostedAdmission(admission, latest, deadline);
      await sleep(1100);
    }
    if (abort)
      outcome = databaseLost
        ? "hosted database connection lost"
        : childInterrupted
          ? "acceptance child process exited"
          : "operator stopped acceptance";
  } catch (error) {
    outcome = databaseLost
      ? "hosted database connection lost"
      : "guarded acceptance stopped";
    console.error(
      databaseLost ? outcome : error instanceof Error ? error.message : outcome,
    );
  } finally {
    const graceful = !abort;
    revoke();
    const reconciliationDb = armStarted
      ? await disarmAfterConnectionLoss(db, reconnect, disarm, databaseLost)
      : db;
    if (!reconciliationDb) {
      await record("closed", {
        outcome: "local execution disabled; hosted window cleanup failed",
        ledger: latest,
      });
      if (app && app.exitCode === null) app.kill();
      throw new Error(
        "Local execution stopped. Hosted window could not be explicitly disarmed.",
      );
    }
    try {
      latest = await capture(reconciliationDb, slot);
      if (
        latest?.receipt &&
        latest?.fee !== null &&
        latest?.invoice_hash &&
        latest.expected_hash === latest.invoice_hash &&
        matches(latest)
      ) {
        const transport = verifiedPudge(rpc, route);
        const [invoice, payer, after] = await Promise.all([
          transport.invoice(latest.invoice_hash),
          transport.payment(latest.invoice_hash),
          inspectPudge(rpc, true, route),
        ]);
        if (
          invoice?.status === "Paid" &&
          payer?.status === "Success" &&
          payer.fee.toString() === latest.fee &&
          invoice.amount === principal &&
          payer.fee <= 1000n &&
          latest.entitlements === expectedEntitlements
        ) {
          outcome = "independently verified settlement";
          await record("closed", {
            outcome,
            ledger: latest,
            merchant: invoice.status,
            payer: payer.status,
            after: {
              payer: after.payerLocal.toString(),
              merchant: after.merchantLocal.toString(),
            },
          });
        }
      }
      if (outcome !== "independently verified settlement")
        await record("closed", { outcome, ledger: latest });
      console.log(JSON.stringify({ phase: "closed", outcome }));
    } catch {
      await record("closed", {
        outcome: "disarmed; final independent verification pending",
        ledger: latest,
      });
    } finally {
      if (reconciliationDb !== db)
        await reconciliationDb.end().catch(() => undefined);
    }
    // Keep the production UI available briefly for the learner's read-only result.
    // The file gate and the database window stay closed throughout this period.
    if (app && app.exitCode === null && armed && graceful) await sleep(600_000);
    if (app && app.exitCode === null) app.kill();
  }
}
