import assert from "node:assert/strict";
import test from "node:test";
import { cloudObservation } from "../apps/worker/src/pudge-cloud";
import { pudge } from "../apps/worker/src/pudge";
import { runMarketCloudJob } from "../apps/worker/src/market-cloud-job";
import { hashPreimage } from "../apps/worker/src/pudge-private-rpc";
import type { WorkerApi } from "../apps/worker/src/worker";

const payer = "02" + "a".repeat(64);
const merchant = "03" + "b".repeat(64);
const env = {
  LESSONLATCH_PUDGE_EXECUTE: "0",
  LESSONLATCH_CLOUD_PAYER_RPC: "http://lessonlatch-payer.railway.internal:8230",
  LESSONLATCH_CLOUD_MERCHANT_RPC:
    "http://lessonlatch-merchant.railway.internal:8230",
  LESSONLATCH_CLOUD_PAYER_TOKEN: "c".repeat(64),
  LESSONLATCH_CLOUD_MERCHANT_TOKEN: "d".repeat(64),
  LESSONLATCH_CLOUD_PAYER_IDENTITY: payer,
  LESSONLATCH_CLOUD_MERCHANT_IDENTITY: merchant,
};

test("cloud binding refuses execution, local staging, historic identities and external RPC targets", () => {
  for (const changes of [
    { LESSONLATCH_PUDGE_EXECUTE: "1" },
    { LESSONLATCH_PUDGE_EXECUTE: undefined },
    { LESSONLATCH_PUDGE_ROUTE: "independent" },
    { LESSONLATCH_CLOUD_PAYER_IDENTITY: pudge.payerIdentity },
    { LESSONLATCH_CLOUD_PAYER_RPC: "https://external.invalid:8230" },
    { LESSONLATCH_CLOUD_MERCHANT_TOKEN: env.LESSONLATCH_CLOUD_PAYER_TOKEN },
  ])
    assert.throws(() => cloudObservation({ ...env, ...changes }));
});

test("cloud readiness checks both identities and fails on channel state or unavailable nodes", async () => {
  let badChannel = false;
  let called = 0;
  const mock: typeof fetch = async (url, init) => {
    called += 1;
    const target = new URL(String(url));
    const isPayer = target.hostname === "lessonlatch-payer.railway.internal";
    assert.equal(
      new Headers(init?.headers).get("authorization"),
      "Bearer " +
        (isPayer
          ? env.LESSONLATCH_CLOUD_PAYER_TOKEN
          : env.LESSONLATCH_CLOUD_MERCHANT_TOKEN),
    );
    if (target.pathname === "/health") return Response.json({ ready: true });
    const body = JSON.parse(String(init?.body));
    return Response.json({
      jsonrpc: "2.0",
      id: 1,
      result:
        body.method === "node_info"
          ? {
              version: "0.10.1",
              chain_hash: pudge.genesis,
              pubkey: isPayer ? payer : merchant,
            }
          : { channels: badChannel ? [{}] : [] },
    });
  };
  const adapter = cloudObservation(env, mock);
  await adapter.probe();
  assert.equal(called, 8);
  await assert.rejects(adapter.rpc("payer", "send_payment", {}));
  await assert.rejects(adapter.rpc("merchant", "new_invoice", {}));
  assert.equal(called, 8);
  badChannel = true;
  await assert.rejects(adapter.probe());
  await assert.rejects(
    cloudObservation(
      env,
      async () => new Response(null, { status: 503 }),
    ).probe(),
  );
});

test("bound observer verifies a drained private route without payment authority", async () => {
  const channel = "0x" + "1".repeat(64);
  const outpoint = "0x" + "2".repeat(72);
  let pendingProposal = false;
  let payerChannelOverride: Record<string, unknown> = {};
  const mock: typeof fetch = async (url, init) => {
    const target = new URL(String(url));
    if (target.pathname === "/health") return Response.json({ ready: true });
    assert.equal(target.pathname, "/rpc");
    const isPayer = target.hostname === "lessonlatch-payer.railway.internal";
    const { method, params } = JSON.parse(String(init?.body));
    const respond = (result: object) =>
      Response.json({ jsonrpc: "2.0", id: 1, result });
    if (method === "node_info")
      return respond({
        version: "0.10.1",
        chain_hash: pudge.genesis,
        pubkey: isPayer ? payer : merchant,
      });
    assert.equal(method, "list_channels");
    return respond({
      channels: params[0]?.only_pending
        ? pendingProposal
          ? [{}]
          : []
        : [
            {
              channel_id: channel,
              channel_outpoint: outpoint,
              pubkey: isPayer ? merchant : payer,
              enabled: true,
              is_public: false,
              funding_udt_type_script: null,
              state: { state_name: "ChannelReady" },
              pending_tlcs: [],
              offered_tlc_balance: "0x0",
              received_tlc_balance: "0x0",
              local_balance: isPayer ? "0x3b9aca00" : "0x0",
              remote_balance: isPayer ? "0x0" : "0x3b9aca00",
              ...(isPayer ? payerChannelOverride : {}),
            },
          ],
    });
  };
  assert.throws(() =>
    cloudObservation({ ...env, LESSONLATCH_CLOUD_CHANNEL: channel }, mock),
  );
  const observer = cloudObservation(
    {
      ...env,
      LESSONLATCH_CLOUD_CHANNEL: channel,
      LESSONLATCH_CLOUD_OUTPOINT: outpoint,
    },
    mock,
  );
  await observer.probe();
  await assert.rejects(observer.rpc("payer", "send_payment", {}));
  pendingProposal = true;
  await assert.rejects(observer.probe());
  pendingProposal = false;
  for (const change of [
    { pending_tlcs: [{}] },
    { channel_outpoint: "0x" + "3".repeat(72) },
    { remote_balance: "0x1" },
  ]) {
    payerChannelOverride = change;
    await assert.rejects(observer.probe());
  }
});

test("bound cloud reconciliation never issues permits or replays a mutation after uncertain issuance", async () => {
  const channel = "0x" + "1".repeat(64);
  const outpoint = "0x" + "2".repeat(72);
  const methods: string[] = [];
  const config = {
    ...env,
    LESSONLATCH_CLOUD_CHANNEL: channel,
    LESSONLATCH_CLOUD_OUTPOINT: outpoint,
  };
  function fixture(): typeof fetch {
    return async (url, init) => {
      const { method } = JSON.parse(String(init?.body));
      methods.push(method);
      const isPayer =
        new URL(String(url)).hostname === "lessonlatch-payer.railway.internal";
      const result =
        method === "node_info"
          ? {
              version: "0.10.1",
              chain_hash: pudge.genesis,
              pubkey: isPayer ? payer : merchant,
            }
          : {
              channels: [
                {
                  channel_id: channel,
                  channel_outpoint: outpoint,
                  pubkey: isPayer ? merchant : payer,
                  enabled: true,
                  is_public: false,
                  funding_udt_type_script: null,
                  state: { state_name: "ChannelReady" },
                  pending_tlcs: [],
                  offered_tlc_balance: "0x0",
                  received_tlc_balance: "0x0",
                  local_balance: isPayer ? "0x3b9aca00" : "0x0",
                  remote_balance: isPayer ? "0x0" : "0x3b9aca00",
                },
              ],
            };
      return method === "get_invoice"
        ? new Response(null, { status: 503 })
        : Response.json({ jsonrpc: "2.0", id: 1, result });
    };
  }
  const job = {
    jobId: "1b197bf7-45a8-43f5-943b-e900587d5f98",
    attemptId: "1b197bf7-45a8-43f5-943b-e900587d5f98",
    generation: "1",
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    amountShannons: "2000000",
    invoiceSeconds: 600,
  };
  const observations: unknown[] = [];
  const report = async (_job: unknown, result: unknown) => {
    observations.push(result);
  };
  const first = cloudObservation(config, fixture());
  await assert.rejects(first.reconcile({ ...job, action: "issue" }, report));
  assert.deepEqual(methods, []);
  const hash = "0x" + "4".repeat(64);
  await first.reconcile(
    { ...job, action: "recover_issue", paymentHash: hash },
    report,
  );
  await cloudObservation(config, fixture()).reconcile(
    { ...job, generation: "2", action: "recover_issue", paymentHash: hash },
    report,
  );
  assert.deepEqual(observations, [
    { kind: "ambiguous", action: "recover_issue" },
    { kind: "ambiguous", action: "recover_issue" },
  ]);
  assert.equal(methods.filter((method) => method === "get_invoice").length, 2);
  assert.ok(
    methods.every((method) =>
      ["node_info", "list_channels", "get_invoice"].includes(method),
    ),
  );
});

test("market cloud job persists identity before a fenced attempt and recovery cannot repeat it", async () => {
  const channel = "0x" + "1".repeat(64);
  const outpoint = "0x" + "2".repeat(72);
  const binding = {
    ...pudge,
    payerIdentity: payer,
    merchantIdentity: merchant,
    channel,
    outpoint,
    amounts: [],
    directory: "",
    compose: [],
  };
  const calls: string[] = [];
  let durable: string | undefined;
  const reports: Parameters<WorkerApi["observe"]>[1][] = [];
  const job = {
    action: "issue" as const,
    jobId: "a0000000-0000-4000-8000-000000000001",
    attemptId: "a0000000-0000-4000-8000-000000000001",
    generation: "1",
    expiresAt: new Date(Date.now() + 25_000).toISOString(),
    amountShannons: "2000000",
    invoiceSeconds: 600,
  };
  const api: WorkerApi = {
    async authorize(lease) {
      calls.push("permit");
      assert.ok(durable);
      return {
        jobId: lease.jobId,
        attemptId: lease.attemptId,
        generation: lease.generation,
        action: lease.action,
        executeBy: lease.expiresAt,
      };
    },
    async observe(_lease, report) {
      reports.push(report);
    },
  };
  const deps: Parameters<typeof runMarketCloudJob>[1] = {
    binding,
    api,
    async prepare(_lease, hash) {
      calls.push("persist");
      durable = hash;
      return true;
    },
    async read(role, method) {
      if (method === "node_info")
        return {
          version: "0.10.1",
          pubkey: role === "payer" ? payer : merchant,
          chain_hash: pudge.genesis,
        };
      if (method === "list_channels")
        return {
          channels: [
            {
              channel_id: channel,
              channel_outpoint: outpoint,
              pubkey: role === "payer" ? merchant : payer,
              enabled: true,
              is_public: false,
              funding_udt_type_script: null,
              state: { state_name: "ChannelReady" },
              pending_tlcs: [],
              offered_tlc_balance: "0x0",
              received_tlc_balance: "0x0",
              local_balance: role === "payer" ? "0x3b9aca00" : "0x0",
              remote_balance: role === "payer" ? "0x0" : "0x3b9aca00",
            },
          ],
        };
      assert.equal(method, "get_invoice");
      calls.push("lookup");
      throw Error("Simulated ambiguous lookup");
    },
    gateway: {
      async issue(payload, context) {
        assert.equal(context.hash, durable);
        const request = JSON.parse(payload.toString());
        assert.equal(request.params[0].amount, "0x1e8480");
        assert.equal(
          hashPreimage(
            Buffer.from(request.params[0].payment_preimage.slice(2), "hex"),
          ),
          durable,
        );
        calls.push("issue");
        throw Error("Simulated timeout");
      },
      async dryRun() {
        assert.fail("Unexpected dry run");
      },
      async send() {
        assert.fail("Unexpected send");
      },
    },
  };
  await assert.rejects(runMarketCloudJob(job, { ...deps, gateway: undefined }));
  await runMarketCloudJob(job, deps);
  await runMarketCloudJob(
    { ...job, action: "recover_issue", generation: "2", paymentHash: durable },
    { ...deps, gateway: undefined },
  );
  assert.deepEqual(calls, ["persist", "permit", "issue", "lookup"]);
  assert.deepEqual(reports, [
    { kind: "ambiguous", action: "issue" },
    { kind: "ambiguous", action: "recover_issue" },
  ]);
});
