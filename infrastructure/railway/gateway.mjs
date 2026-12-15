import { timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";

export const genesis =
  "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";

export function rpcAllowed(role, request) {
  if (
    !request ||
    typeof request !== "object" ||
    Object.keys(request).sort().join(",") !== "id,jsonrpc,method,params" ||
    request.jsonrpc !== "2.0" ||
    request.id !== 1 ||
    !Array.isArray(request.params)
  )
    return false;
  if (!["payer", "merchant"].includes(role)) return false;
  if (request.method === "node_info") return request.params.length === 0;
  const [arg] = request.params;
  if (request.params.length !== 1 || !arg || typeof arg !== "object")
    return false;
  const key = Object.keys(arg).join(",");
  if (request.method === "list_channels")
    return key === "" || (key === "only_pending" && arg.only_pending === true);
  if (
    (role === "payer" && request.method === "get_payment") ||
    (role === "merchant" && request.method === "get_invoice")
  )
    return (
      key === "payment_hash" &&
      typeof arg.payment_hash === "string" &&
      /^0x[0-9a-f]{64}$/.test(arg.payment_hash)
    );
  return (
    role === "merchant" &&
    request.method === "parse_invoice" &&
    key === "invoice" &&
    typeof arg.invoice === "string" &&
    /^fibt[!-~]{10,4090}$/.test(arg.invoice)
  );
}

export async function boundedJson(stream, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > limit) throw new Error("body too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks, size).toString("utf8"));
}

export function createGateway({
  role,
  token,
  identity,
  volumeUsage,
  call,
  market,
}) {
  const expected = Buffer.from("Bearer " + token);
  const server = createServer(
    { requestTimeout: 5000, headersTimeout: 5000, maxHeaderSize: 4096 },
    async (req, res) => {
      const reply = (status, value) => {
        res.writeHead(status, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(value));
      };
      const presented = Buffer.from(req.headers.authorization ?? "");
      if (
        presented.length !== expected.length ||
        !timingSafeEqual(presented, expected)
      )
        return reply(401, { error: "unauthorized" });
      try {
        if (req.method === "GET" && req.url === "/health") {
          const info = (
            await call({
              jsonrpc: "2.0",
              id: 1,
              method: "node_info",
              params: [],
            })
          )?.result;
          const usedBytes = volumeUsage();
          const ready =
            info?.version === "0.10.1" &&
            info.chain_hash === genesis &&
            info.pubkey === identity &&
            usedBytes < 350_000_000;
          return reply(ready ? 200 : 503, {
            ready,
            usedBytes,
            storageWarning: usedBytes >= 250_000_000,
          });
        }
        if (
          req.method === "POST" &&
          market &&
          ["/market/dry-run", "/market/execute"].includes(req.url)
        ) {
          if (req.headers["content-type"] !== "application/json")
            return reply(415, { error: "body" });
          return reply(200, {
            result: await market(req.url, await boundedJson(req, 8192)),
          });
        }
        if (req.method !== "POST" || req.url !== "/rpc")
          return reply(404, { error: "route" });
        const size = req.headers["content-length"] ?? "";
        if (
          req.headers["content-type"] !== "application/json" ||
          !/^\d{1,4}$/.test(size) ||
          +size > 8192
        )
          return reply(413, { error: "body" });
        const payload = await boundedJson(req, 8192);
        if (!rpcAllowed(role, payload)) return reply(403, { error: "method" });
        const output = await call(payload);
        if (output?.jsonrpc !== "2.0" || output.id !== 1)
          throw new Error("upstream");
        if (output.error) {
          const code = output.error.code;
          if (!Number.isSafeInteger(code)) throw new Error("upstream");
          const message = /not found|not exist/i.test(
            output.error.message ?? "",
          )
            ? "not found"
            : "rpc error";
          return reply(200, {
            jsonrpc: "2.0",
            id: 1,
            error: { code, message },
          });
        }
        return reply(200, { jsonrpc: "2.0", id: 1, result: output.result });
      } catch {
        return reply(502, { error: "rpc_unavailable" });
      }
    },
  );
  server.maxConnections = 12;
  return server;
}
