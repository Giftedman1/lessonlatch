import assert from "node:assert/strict";
import test from "node:test";
import { cloudObservation } from "../apps/worker/src/pudge-cloud";
import { pudge } from "../apps/worker/src/pudge";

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
