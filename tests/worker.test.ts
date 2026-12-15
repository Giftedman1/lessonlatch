import { createHash } from "node:crypto";
import { authenticatedWorker } from "../apps/web/lib/worker-auth";
import assert from "node:assert/strict";
import { createWorkerHttp } from "../apps/worker/src/http";
import test from "node:test";
import {
  decodePayerResult,
  decodeShannons,
  SimulatedFiber,
} from "@lessonlatch/fiber";
import { runLeasedJob, type WorkerApi } from "../apps/worker/src/worker";

const clock = () => Date.parse("2026-12-11T12:00:00.000Z");
const lease = {
  jobId: "11000000-0000-4000-8000-000000000001",
  attemptId: "12000000-0000-4000-8000-000000000001",
  generation: "1",
  expiresAt: "2026-12-11T12:01:00.000Z",
};

test("simulated payer and merchant settle by hash, reject duplicate sends, and expire new invoices", async () => {
  let time = clock();
  const fiber = new SimulatedFiber(() => time, 19n);
  const invoice = await fiber.issue(5_000_000n, 600);
  assert.equal((await fiber.invoice(invoice.hash))?.status, "Open");
  await assert.rejects(fiber.send(invoice, 18n));
  await fiber.send(invoice, 19n);
  fiber.settle(invoice.hash);
  assert.equal((await fiber.payment(invoice.hash))?.status, "Success");
  assert.equal((await fiber.invoice(invoice.hash))?.status, "Paid");
  await assert.rejects(fiber.send(invoice, 19n), /Duplicate/);
  const next = await fiber.issue(1n, 1);
  time += 1000;
  assert.equal((await fiber.invoice(next.hash))?.status, "Expired");
});

test("worker lost report leaves permit consumed and replacement reconciles by read only", async () => {
  const fiber = new SimulatedFiber(clock);
  const invoice = await fiber.issue(3_000_000n, 600);
  let permits = 0;
  let reportLost = true;
  const seen: string[] = [];
  const api: WorkerApi = {
    async authorize(job) {
      permits++;
      if (permits !== 1) return null;
      return {
        jobId: lease.jobId,
        attemptId: lease.attemptId,
        generation: lease.generation,
        action: job.action,
        executeBy: lease.expiresAt,
      };
    },
    async observe(_job, message) {
      if (reportLost) throw new Error("Lost HTTP report");
      seen.push(JSON.stringify(message));
    },
  };
  const send = {
    ...lease,
    action: "send",
    paymentHash: invoice.hash,
    amountShannons: "3000000",
    feeCapShannons: "1000",
  };
  await assert.rejects(
    runLeasedJob(send, api, fiber, clock),
    /Lost HTTP report/,
  );
  assert.equal((await fiber.payment(invoice.hash))?.status, "Inflight");
  reportLost = false;
  fiber.settle(invoice.hash);
  await runLeasedJob(
    { ...lease, generation: "2", action: "observe", paymentHash: invoice.hash },
    api,
    fiber,
    clock,
  );
  assert.equal(permits, 1);
  assert.equal(seen.length, 2);
  assert.match(seen[0] ?? "", /Paid/);
  assert.doesNotMatch(seen.join(""), /encodedInvoice|simulation:/);
});

test("release decoder preserves integer fees and sanitizes payer fields", () => {
  const hash = "0x" + "a".repeat(64);
  assert.deepEqual(
    decodePayerResult({
      payment_hash: hash,
      status: "Success",
      fee: "0x3e8",
      payment_preimage: "fixture",
    }),
    { hash, status: "Success", fee: 1000n },
  );
  for (const value of ["1", "0x", "0x1.1", 42, null])
    assert.throws(() => decodeShannons(value));
});

test("worker uses outbound HTTPS and an already-authorized response cannot grant a permit", async () => {
  assert.throws(() =>
    createWorkerHttp({
      apiOrigin: "http://example.invalid",
      token: "fixture",
      instanceId: lease.jobId,
    }),
  );
  const seen: Array<{
    url: string;
    auth: boolean;
    redirect: string | undefined;
  }> = [];
  const api = createWorkerHttp(
    {
      apiOrigin: "https://example.invalid",
      token: "fixture",
      instanceId: lease.jobId,
    },
    async (input, init) => {
      const headers = new Headers(init?.headers);
      seen.push({
        url: String(input),
        auth: headers.get("Authorization") === "Bearer fixture",
        redirect: init?.redirect,
      });
      return new Response(null, { status: 409 });
    },
  );
  const result = await api.authorize({
    ...lease,
    action: "issue",
    amountShannons: "3000000",
    invoiceSeconds: 600,
  });
  assert.equal(result, null);
  assert.deepEqual(seen, [
    {
      url:
        "https://example.invalid/internal/v1/payment-jobs/" +
        lease.jobId +
        "/actions",
      auth: true,
      redirect: "error",
    },
  ]);
});

test("a restarted simulator retains invoice and settlement state without another send", async () => {
  const first = new SimulatedFiber(clock);
  const invoice = await first.issue(3_000_000n, 600);
  await first.send(invoice, 1000n);
  first.settle(invoice.hash);
  const restarted = new SimulatedFiber(clock, 0n, first.serialize());
  assert.equal((await restarted.invoice(invoice.hash))?.status, "Paid");
  assert.equal((await restarted.payment(invoice.hash))?.status, "Success");
  await assert.rejects(restarted.send(invoice, 1000n), /Duplicate/);
  assert.notEqual((await restarted.issue(3_000_000n, 600)).hash, invoice.hash);
});

test("Pudge CLI and preflight reject unapproved mutation, wrong network and inadequate liquidity", async () => {
  const { dockerFiber, inspectPudge, pudge, verifiedPudge } =
    await import("../apps/worker/src/pudge");
  const calls: readonly string[][] = [];
  const command: Parameters<typeof dockerFiber>[0] = async (args) => {
    (calls as string[][]).push([...args]);
    return {};
  };
  const readonly = dockerFiber(command);
  assert.throws(() =>
    readonly("merchant", "new_invoice", {
      amount: "0x2dc6c0",
      expiry: "0x258",
      currency: "Fibt",
    }),
  );
  const armed = dockerFiber(command, () => true);
  assert.throws(() =>
    armed("merchant", "new_invoice", {
      amount: "0x1",
      expiry: "0x258",
      currency: "Fibt",
    }),
  );
  assert.throws(() =>
    armed("payer", "send_payment", {
      invoice: "-not-allowed",
      max_fee_amount: "0x3e8",
      dry_run: false,
    }),
  );
  assert.throws(() => armed("payer", "close_channel", {}));
  assert.equal(calls.length, 0);
  const rpc: Parameters<typeof inspectPudge>[0] = async (role, method) => {
    const payer = role === "payer";
    if (method === "node_info")
      return {
        version: "0.10.1",
        chain_hash: pudge.genesis,
        pubkey: payer ? pudge.payerIdentity : pudge.merchantIdentity,
      };
    if (method === "list_channels")
      return {
        channels: [
          {
            channel_id: pudge.channel,
            channel_outpoint: pudge.outpoint,
            pubkey: payer ? pudge.merchantIdentity : pudge.payerIdentity,
            enabled: true,
            is_public: false,
            funding_udt_type_script: null,
            state: { state_name: "ChannelReady" },
            pending_tlcs: [],
            offered_tlc_balance: "0x0",
            received_tlc_balance: "0x0",
            local_balance: payer ? "0x1" : "0x0",
            remote_balance: payer ? "0x0" : "0x1",
          },
        ],
      };
    throw new Error("Unexpected payment command");
  };
  await assert.rejects(
    inspectPudge(async (role, method, params) =>
      method === "node_info"
        ? {
            ...((await rpc(role, method, params)) as object),
            chain_hash: "wrong-chain",
          }
        : rpc(role, method, params),
    ),
    /channel_identity/,
  );
  await assert.rejects(
    inspectPudge(async (role, method, params) =>
      method === "node_info"
        ? {
            ...((await rpc(role, method, params)) as object),
            pubkey: "wrong-node",
          }
        : rpc(role, method, params),
    ),
    /identity/,
  );
  await assert.rejects(verifiedPudge(rpc).issue(), /permit_window/);
});

test("independent admission worker token cannot alias the legacy or simulated scope", () => {
  const independent = "83000000-0000-4000-8000-000000000003";
  const legacy = "83000000-0000-4000-8000-000000000002";
  const simulation = "83000000-0000-4000-8000-000000000001";
  const env = {
    LESSONLATCH_WORKER_TOKEN: "a".repeat(64),
    LESSONLATCH_WORKER_ID: simulation,
    LESSONLATCH_PUDGE_WORKER_TOKEN: "b".repeat(64),
    LESSONLATCH_PUDGE_WORKER_ID: legacy,
    LESSONLATCH_INDEPENDENT_PUDGE_WORKER_TOKEN: "c".repeat(64),
  };
  assert.deepEqual(authenticatedWorker("Bearer " + "c".repeat(64), env), {
    id: independent,
    real: true,
  });
  assert.deepEqual(authenticatedWorker("Bearer " + "b".repeat(64), env), {
    id: legacy,
    real: true,
  });
  assert.deepEqual(authenticatedWorker("Bearer " + "a".repeat(64), env), {
    id: simulation,
    real: false,
  });
  assert.equal(authenticatedWorker("Bearer " + "d".repeat(64), env), null);
  assert.equal(
    authenticatedWorker("Bearer " + "b".repeat(64), {
      ...env,
      LESSONLATCH_PUDGE_WORKER_ID: independent,
    }),
    null,
  );
  assert.equal(
    authenticatedWorker("Bearer " + "c".repeat(64), {
      ...env,
      LESSONLATCH_PUDGE_WORKER_TOKEN: "c".repeat(64),
    }),
    null,
  );
});

test("fresh simulator journals generate distinct 256-bit invoice identifiers", async () => {
  const first = await new SimulatedFiber(clock).issue(2_000_000n, 600);
  const second = await new SimulatedFiber(clock).issue(2_000_000n, 600);
  assert.match(first.hash, /^0x[0-9a-f]{64}$/);
  assert.match(second.hash, /^0x[0-9a-f]{64}$/);
  assert.notEqual(first.hash, second.hash);
});

test("legacy journal identity survives restore and duplicate entries fail closed", async () => {
  const hash =
    "0x" + createHash("sha256").update("lessonlatch-sim/1").digest("hex");
  const legacy = {
    hash,
    amount: "2000000",
    expiresAt: clock() + 600_000,
    encodedInvoice: "simulation:" + hash,
    status: "Paid",
    currency: "Fibt",
    nativeCkb: true,
    merchantIdentity: "simulation-merchant",
    genesis: "simulation-network",
  };
  const payer = { hash, status: "Success", fee: "0" };
  const frame = { sequence: 1, invoices: [legacy], payments: [payer] };
  const restored = new SimulatedFiber(clock, 0n, JSON.stringify(frame));
  assert.equal((await restored.invoice(hash))?.status, "Paid");
  assert.equal((await restored.payment(hash))?.status, "Success");
  const fresh = await restored.issue(2_000_000n, 600);
  assert.notEqual(fresh.hash, hash);
  const again = new SimulatedFiber(clock, 0n, restored.serialize());
  assert.deepEqual(await again.invoice(fresh.hash), fresh);
  assert.equal(
    (await again.invoice(hash))?.encodedInvoice,
    legacy.encodedInvoice,
  );
  assert.throws(
    () =>
      new SimulatedFiber(
        clock,
        0n,
        JSON.stringify({
          ...frame,
          invoices: [legacy, legacy],
        }),
      ),
    /Duplicate simulated invoice hash/,
  );
  assert.throws(
    () =>
      new SimulatedFiber(
        clock,
        0n,
        JSON.stringify({
          ...frame,
          payments: [payer, payer],
        }),
      ),
    /Duplicate simulated payer hash/,
  );
});

test("worker HTTP diagnostics allow only a fixed operation, status, and known code", async () => {
  const config = {
    apiOrigin: "http://127.0.0.1:3262",
    allowLoopbackSimulation: true,
    token: "fixture-sensitive-authorization",
    instanceId: lease.jobId,
  };
  const rejected = createWorkerHttp(config, async () =>
    Response.json(
      { error: { code: "coverage_busy", detail: config.token } },
      { status: 409 },
    ),
  );
  await assert.rejects(
    rejected.observe(
      {
        ...lease,
        action: "issue",
        amountShannons: "2000000",
        invoiceSeconds: 600,
      },
      {
        kind: "ambiguous",
        action: "issue",
      },
    ),
    {
      name: "Error",
      message: "Observation could not be recorded (HTTP 409, coverage_busy)",
    },
  );
  const untrusted = createWorkerHttp(config, async () =>
    Response.json(
      { error: { code: "fixture_sensitive_authorization" } },
      { status: 401 },
    ),
  );
  await assert.rejects(untrusted.heartbeat(), {
    message: "Worker heartbeat unavailable (HTTP 401)",
  });
  const offline = createWorkerHttp(config, async () => {
    throw new Error(config.token);
  });
  await assert.rejects(offline.claim(), {
    message: "Worker API request unavailable (transport_error)",
  });
});
