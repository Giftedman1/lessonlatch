import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import { createGateway, genesis } from "../infrastructure/railway/gateway.mjs";
import { marketGatewayRoute } from "../infrastructure/railway/market-gateway.mjs";
import { cloudObservation } from "../apps/worker/src/pudge-cloud.ts";
import { runMarketCloudJob } from "../apps/worker/src/market-cloud-job.ts";

function syntheticAddress() {
  const alphabet = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
  const hrp = "fibt2000000",
    body = "p" + "q".repeat(120);
  const letters = [...hrp].map((c) => c.charCodeAt(0));
  const poly = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  const checksum =
    [
      ...letters.map((i) => i >>> 5),
      0,
      ...letters.map((i) => i & 31),
      1,
      ...Array(126).fill(0),
    ].reduce(
      (acc, i) =>
        poly.reduce(
          (n, p, j) => ((acc >>> 25) & (1 << j) ? n ^ p : n),
          ((acc & 0x1ffffff) << 5) ^ i,
        ),
      1,
    ) ^ 0x2bc830a3;
  return (
    hrp +
    "1" +
    body +
    Array.from(
      { length: 6 },
      (_, i) => alphabet[(checksum >>> (5 * (5 - i))) & 31],
    ).join("")
  );
}

test("connected worker and two authenticated private gateways recover a lost invoice response and settle through controlled RPC doubles", async () => {
  const payer = "02" + "a".repeat(64),
    merchant = "03" + "b".repeat(64);
  const channel = "0x" + "1".repeat(64),
    outpoint = "0x" + "2".repeat(72);
  const worker = "00000000-0000-4000-8000-000000000001",
    instance = "00000000-0000-4000-8000-000000000002";
  const intent = "00000000-0000-4000-8000-000000000003";
  const address = syntheticAddress();
  const tokens = { payer: "a".repeat(64), merchant: "b".repeat(64) };
  const consumed = new Set(),
    reports = [],
    mutations = [];
  let hash,
    permitted,
    settled = false,
    issuedAt,
    dropped = false;
  const invoice = () => ({
    currency: "Fibt",
    amount: "0x1e8480",
    signature: "synthetic-signature",
    data: {
      timestamp: "0x" + issuedAt.toString(16),
      payment_hash: hash,
      attrs: [
        { expiry_time: "0x258" },
        { payee_public_key: merchant },
        { hash_algorithm: "sha256" },
      ],
    },
  });
  const servers = [];
  const urls = {};
  try {
    for (const role of ["payer", "merchant"]) {
      const identity = role === "payer" ? payer : merchant;
      async function call({ method, params }) {
        let result;
        switch (method) {
          case "node_info":
            result = {
              pubkey: identity,
              version: "0.10.1",
              chain_hash: genesis,
            };
            break;
          case "list_channels":
            result = {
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
            break;
          case "new_invoice":
            assert.equal(role, "merchant");
            assert.equal(
              "0x" +
                createHash("sha256")
                  .update(
                    Buffer.from(params[0].payment_preimage.slice(2), "hex"),
                  )
                  .digest("hex"),
              hash,
            );
            issuedAt = Date.now();
            mutations.push(method);
            dropped = true;
            throw Error("lost reply fixture");
          case "get_invoice":
            assert.ok(dropped);
            result = {
              invoice_address: address,
              invoice: invoice(),
              status: settled ? "Paid" : "Open",
            };
            break;
          case "parse_invoice":
            assert.equal(params[0].invoice, address);
            result = { invoice: invoice() };
            break;
          case "send_payment":
            assert.equal(role, "payer");
            if (!params[0].dry_run) {
              mutations.push(method);
              settled = true;
            }
            result = { status: "Success", fee: "0x0", payment_hash: hash };
            break;
          case "get_payment":
            result = { status: "Success", fee: "0x0", payment_hash: hash };
            break;
          default:
            assert.fail("Unexpected Fiber response fixture");
        }
        return { result, jsonrpc: "2.0", id: 1 };
      }
      const market = marketGatewayRoute({
        role,
        worker,
        channel,
        outpoint,
        peer: role === "payer" ? merchant : payer,
        identity,
        merchant,
        call,
        async consume(request) {
          assert.equal(request.instance, instance);
          if (
            request.hash !== hash ||
            permitted?.action !== request.action ||
            permitted?.generation !== request.fence ||
            consumed.has(request.action)
          )
            return false;
          consumed.add(request.action);
          return true;
        },
      });
      const server = createGateway({
        role,
        token: tokens[role],
        identity,
        volumeUsage: () => 0,
        call,
        market,
      });
      servers.push(server);
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      urls[role] = "http://127.0.0.1:" + server.address().port;
    }
    assert.equal(
      (await fetch(urls.merchant + "/market/execute", { method: "POST" }))
        .status,
      401,
    );
    const env = {
      LESSONLATCH_CLOUD_MODE: "market",
      LESSONLATCH_PUDGE_EXECUTE: "0",
      LESSONLATCH_CLOUD_CHANNEL: channel,
      LESSONLATCH_CLOUD_OUTPOINT: outpoint,
      LESSONLATCH_CLOUD_PAYER_IDENTITY: payer,
      LESSONLATCH_CLOUD_MERCHANT_IDENTITY: merchant,
      LESSONLATCH_CLOUD_PAYER_RPC:
        "http://lessonlatch-payer.railway.internal:8230",
      LESSONLATCH_CLOUD_MERCHANT_RPC:
        "http://lessonlatch-merchant.railway.internal:8230",
      LESSONLATCH_CLOUD_PAYER_TOKEN: tokens.payer,
      LESSONLATCH_CLOUD_MERCHANT_TOKEN: tokens.merchant,
    };
    const adapter = () =>
      cloudObservation(env, (url, init) => {
        const target = new URL(url);
        const role = target.hostname.startsWith("lessonlatch-payer.")
          ? "payer"
          : "merchant";
        return fetch(urls[role] + target.pathname, init);
      });
    const { rpc, binding, marketRequest } = adapter();
    const gateway = {
      dryRun: (invoice, fee) =>
        marketRequest("payer", "/market/dry-run", { invoice, fee }),
      issue: (payload, ctx) =>
        marketRequest("merchant", "/market/execute", {
          instance,
          job: ctx.job,
          permit: ctx.permit,
          hash: ctx.hash,
          payload: payload.toString("base64"),
        }),
      send: (payload, ctx) =>
        marketRequest("payer", "/market/execute", {
          instance,
          job: ctx.job,
          permit: ctx.permit,
          hash: ctx.hash,
          payload,
        }),
    };
    const deps = {
      binding,
      read: rpc,
      gateway,
      prepare: async (_request, expected) => {
        hash = expected;
        return true;
      },
      api: {
        async authorize(job) {
          return (permitted = {
            jobId: intent,
            attemptId: intent,
            generation: job.generation,
            action: job.action,
            executeBy: new Date(Date.now() + 8000).toISOString(),
          });
        },
        async observe(_job, report) {
          reports.push(report);
        },
      },
    };
    const lease = (generation) => ({
      jobId: intent,
      attemptId: intent,
      generation,
      expiresAt: new Date(Date.now() + 25000).toISOString(),
    });
    await runMarketCloudJob(
      {
        ...lease("1"),
        action: "issue",
        amountShannons: "2000000",
        invoiceSeconds: 600,
      },
      deps,
    );
    assert.equal(reports[0]?.kind, "ambiguous");
    await runMarketCloudJob(
      {
        ...lease("2"),
        action: "recover_issue",
        amountShannons: "2000000",
        invoiceSeconds: 600,
        paymentHash: hash,
      },
      { ...deps, read: adapter().rpc, gateway: undefined },
    );
    assert.equal(reports[1]?.receipt?.status, "Open");
    await runMarketCloudJob(
      {
        ...lease("3"),
        action: "send",
        amountShannons: "2000000",
        feeCapShannons: "1000",
        paymentHash: hash,
      },
      deps,
    );
    assert.equal(reports[2]?.state, "Success");
    await runMarketCloudJob(
      { ...lease("4"), action: "observe", paymentHash: hash },
      { ...deps, gateway: undefined },
    );
    assert.equal(reports[3]?.receipt?.status, "Paid");
    assert.equal(reports[4]?.drained, true);
    assert.deepEqual(mutations, ["new_invoice", "send_payment"]);
  } finally {
    await Promise.all(
      servers.map(
        (s) =>
          new Promise((done) => {
            s.close(done);
            s.closeAllConnections();
          }),
      ),
    );
  }
});

test("market gateway rejects a wrong outpoint or peer before checking a permit", async () => {
  const identity = "02" + "a".repeat(64);
  const peer = "03" + "b".repeat(64);
  const channel = "0x" + "1".repeat(64);
  const outpoint = "0x" + "2".repeat(72);
  for (const changed of [
    { channel_outpoint: "0x" + "3".repeat(72) },
    { pubkey: "02" + "c".repeat(64) },
  ]) {
    const route = marketGatewayRoute({
      role: "payer",
      identity,
      peer,
      merchant: peer,
      channel,
      outpoint,
      async consume() {
        assert.fail("Permit was reached");
      },
      async call({ method }) {
        if (method === "node_info")
          return {
            jsonrpc: "2.0",
            id: 1,
            result: {
              pubkey: identity,
              chain_hash: genesis,
              version: "0.10.1",
            },
          };
        if (method === "list_channels")
          return {
            jsonrpc: "2.0",
            id: 1,
            result: {
              channels: [
                {
                  channel_id: channel,
                  channel_outpoint: outpoint,
                  pubkey: peer,
                  state: { state_name: "ChannelReady" },
                  is_public: false,
                  enabled: true,
                  funding_udt_type_script: null,
                  pending_tlcs: [],
                  ...changed,
                },
              ],
            },
          };
        assert.fail("Gateway forwarded an operation on the wrong route");
      },
    });
    await assert.rejects(
      route("/market/execute", {}),
      /Fiber channel binding unavailable/,
    );
  }
});
