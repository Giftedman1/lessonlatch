import { createMarketMutation } from "./market-mutation.mjs";
import { decodeInvoiceResult } from "@lessonlatch/fiber";
import { genesis } from "./gateway.mjs";

export function marketGatewayRoute({
  role,
  worker,
  channel,
  outpoint,
  peer,
  identity,
  merchant,
  call,
  consume,
}) {
  async function rpc(method, params) {
    const reply = await call({ jsonrpc: "2.0", id: 1, method, params });
    if (
      reply?.jsonrpc !== "2.0" ||
      reply.id !== 1 ||
      reply.error ||
      !reply.result
    )
      throw Error("Fiber RPC unavailable");
    return reply.result;
  }
  async function aBoundNode() {
    const node = await rpc("node_info", []);
    if (
      node.pubkey !== identity ||
      node.chain_hash !== genesis ||
      node.version !== "0.10.1"
    )
      throw Error("Fiber node binding unavailable");
    const { channels } = await rpc("list_channels", [{}]);
    if (
      !Array.isArray(channels) ||
      channels.length !== 1 ||
      channels[0]?.channel_id !== channel ||
      channels[0].channel_outpoint !== outpoint ||
      channels[0].pubkey !== peer ||
      channels[0].state?.state_name !== "ChannelReady" ||
      channels[0].is_public !== false ||
      channels[0].enabled !== true ||
      channels[0].funding_udt_type_script !== null ||
      !Array.isArray(channels[0].pending_tlcs) ||
      channels[0].pending_tlcs.length !== 0
    )
      throw Error("Fiber channel binding unavailable");
  }
  async function inspectInvoice(address) {
    const { invoice } = await rpc("parse_invoice", [{ invoice: address }]);
    if (!invoice?.signature) throw Error("Encoded invoice is unsigned");
    return decodeInvoiceResult(
      { invoice_address: address, invoice },
      { merchantIdentity: merchant, genesis },
      true,
    );
  }
  const execute = createMarketMutation({
    role,
    inspectInvoice,
    consume,
    call: async (request) => rpc(request.method, request.params),
  });
  return async function route(path, body) {
    if (!body || typeof body !== "object")
      throw Error("Invalid mutation request");
    await aBoundNode();
    if (path === "/market/dry-run") {
      if (
        role !== "payer" ||
        typeof body.invoice !== "string" ||
        !/^fibt[!-~]{10,4090}$/.test(body.invoice) ||
        !/^0x[0-9a-f]{1,3}$/.test(body.fee) ||
        BigInt(body.fee) > 1000n
      )
        throw Error("Invalid fee estimate");
      const invoice = await inspectInvoice(body.invoice);
      if (invoice.expiresAt <= Date.now() || invoice.hashAlgorithm !== "sha256")
        throw Error("Invalid invoice for fee estimate");
      return rpc("send_payment", [
        { invoice: body.invoice, max_fee_amount: body.fee, dry_run: true },
      ]);
    }
    if (path !== "/market/execute") throw Error("Invalid mutation path");
    const payload =
      role === "merchant" &&
      typeof body.payload === "string" &&
      /^[A-Za-z0-9+/=]{1,684}$/.test(body.payload)
        ? Buffer.from(body.payload, "base64")
        : body.payload;
    return execute({
      worker,
      instance: body.instance,
      job: body.job,
      permit: body.permit,
      paymentHash: body.hash,
      payload,
    });
  };
}
