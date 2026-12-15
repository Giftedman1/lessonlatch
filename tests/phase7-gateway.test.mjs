import { createHash } from "node:crypto";
import { createMarketMutation } from "../infrastructure/railway/market-mutation.mjs";
import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createGateway, genesis } from "../infrastructure/railway/gateway.mjs";

test("gateway rejects unauthenticated and administrative requests before reaching FNN", async () => {
  const identity = "02" + "1".repeat(64);
  const token = "2".repeat(64);
  const calls = [];
  let used = 15_000_000;
  const server = createGateway({
    role: "payer",
    identity,
    token,
    volumeUsage: () => used,
    call: async (payload) => {
      calls.push(payload.method);
      return {
        jsonrpc: "2.0",
        id: 1,
        result: { version: "0.10.1", chain_hash: genesis, pubkey: identity },
      };
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const authorization = "Bearer " + token;
  const invoke = (method, params = []) =>
    fetch(base + "/rpc", {
      method: "POST",
      headers: { authorization, "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
  try {
    assert.equal((await fetch(base + "/health")).status, 401);
    assert.equal((await invoke("new_invoice")).status, 403);
    assert.equal((await invoke("send_payment")).status, 403);
    assert.equal((await invoke("disconnect_peer")).status, 403);
    assert.equal(
      (await invoke("get_invoice", [{ payment_hash: "0x" + "a".repeat(64) }]))
        .status,
      403,
    );
    assert.equal(
      (await invoke("node_info", [{ unexpected: true }])).status,
      403,
    );
    assert.equal(
      (await invoke("get_payment", [{ payment_hash: "bad".repeat(3000) }]))
        .status,
      413,
    );
    assert.deepEqual(calls, []);
    assert.equal(
      (await fetch(base + "/health", { headers: { authorization } })).status,
      200,
    );
    used = 350_000_000;
    assert.equal(
      (await fetch(base + "/health", { headers: { authorization } })).status,
      503,
    );
    assert.equal(
      (await invoke("get_payment", [{ payment_hash: "0x" + "a".repeat(64) }]))
        .status,
      200,
    );
    assert.equal((await invoke("list_channels", [{}])).status, 200);
    assert.equal(
      (await invoke("list_channels", [{ only_pending: true }])).status,
      200,
    );
    assert.equal((await invoke("list_channels")).status, 403);
    assert.deepEqual(calls, [
      "node_info",
      "node_info",
      "get_payment",
      "list_channels",
      "list_channels",
    ]);
  } finally {
    server.close();
    await once(server, "close");
  }
});

test("market private gateway consumes a fenced invocation before forwarding, even when the response is lost", async () => {
  const instant = Date.parse("2026-12-15T13:00:00Z");
  const stable = "00000000-0000-4000-8000-000000000001";
  const worker = "00000000-0000-4000-8000-000000000002";
  const instance = "00000000-0000-4000-8000-000000000003";
  const preimage = Buffer.alloc(32, 0x4b);
  const paymentHash =
    "0x" + createHash("sha256").update(preimage).digest("hex");
  const payload = (amount = "0x1e8480") =>
    Buffer.from(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "new_invoice",
        params: [
          {
            amount,
            currency: "Fibt",
            expiry: "0x258",
            hash_algorithm: "sha256",
            payment_preimage: "0x" + preimage.toString("hex"),
          },
        ],
      }),
    );
  const job = {
    jobId: stable,
    attemptId: stable,
    generation: "2",
    action: "issue",
    amountShannons: "2000000",
    invoiceSeconds: 600,
    expiresAt: new Date(instant + 25000).toISOString(),
  };
  const permit = { ...job, executeBy: new Date(instant + 5000).toISOString() };
  let consumed = false;
  const order = [];
  const options = {
    role: "merchant",
    async consume(ref) {
      order.push("consume");
      assert.equal(ref.hash, paymentHash);
      assert.equal(ref.principal, "2000000");
      if (consumed) return false;
      consumed = true;
      return true;
    },
    async call(request) {
      order.push("fiber");
      assert.equal(request.method, "new_invoice");
      throw Error("Fixture RPC timeout");
    },
    now: () => instant,
  };
  const input = { worker, instance, job, permit, paymentHash };
  const first = createMarketMutation(options);
  await assert.rejects(
    first({ ...input, payload: payload("0x1e8481") }),
    /Invalid issue request/,
  );
  await assert.rejects(
    first({
      ...input,
      permit: { ...permit, generation: "1" },
      payload: payload(),
    }),
    /authorization unavailable/,
  );
  const bytes = payload();
  await assert.rejects(
    first({ ...input, payload: bytes }),
    /Fixture RPC timeout/,
  );
  assert.ok(bytes.every((byte) => byte === 0));
  await assert.rejects(
    createMarketMutation(options)({ ...input, payload: payload() }),
    /authorization unavailable/,
  );
  assert.deepEqual(order, ["consume", "fiber", "consume"]);
});

test("payer gateway binds the encoded invoice and exact fee before consuming the send grant", async () => {
  const instant = Date.parse("2026-12-15T13:00:00Z");
  const id = "00000000-0000-4000-8000-000000000004";
  const hash = "0x" + "a".repeat(64);
  const invoice = "fibt-test-double-invoice";
  const job = {
    jobId: id,
    attemptId: id,
    generation: "4",
    action: "send",
    amountShannons: "2000000",
    paymentHash: hash,
    feeCapShannons: "1000",
    expiresAt: new Date(instant + 25000).toISOString(),
  };
  const permit = { ...job, executeBy: new Date(instant + 5000).toISOString() };
  const base = { worker: id, instance: id, job, permit, paymentHash: hash };
  const called = [];
  const gateway = createMarketMutation({
    role: "payer",
    now: () => instant,
    async inspectInvoice(value) {
      called.push("inspect");
      return {
        hash: value === invoice ? hash : "0x" + "b".repeat(64),
        amount: 2000000n,
        currency: "Fibt",
        nativeCkb: true,
        hashAlgorithm: "sha256",
        expiresAt: instant + 10000,
      };
    },
    async consume(value) {
      called.push("consume");
      assert.equal(value.feeCap, "1000");
      return true;
    },
    async call(request) {
      called.push("send");
      return request.params[0].invoice === invoice;
    },
  });
  const payload = { invoice, max_fee_amount: "0x3e8", dry_run: false };
  await assert.rejects(
    gateway({ ...base, payload: { ...payload, max_fee_amount: "0x3e9" } }),
    /Invalid fee/,
  );
  await assert.rejects(
    gateway({
      ...base,
      payload: { ...payload, invoice: "fibt-different-invoice" },
    }),
    /Invalid encoded invoice/,
  );
  assert.equal(await gateway({ ...base, payload }), true);
  assert.deepEqual(called, ["inspect", "inspect", "consume", "send"]);
});
