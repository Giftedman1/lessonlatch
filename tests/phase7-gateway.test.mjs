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
