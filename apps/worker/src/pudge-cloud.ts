import { FiberFault, type FiberRpc } from "@lessonlatch/fiber";
import { independentPudgeRoute, pudge, type PudgeRoute } from "./pudge";

export function cloudObservation(env: NodeJS.ProcessEnv, request = fetch) {
  const roleConfig = (role: "payer" | "merchant") => {
    const prefix = "LESSONLATCH_CLOUD_" + role.toUpperCase();
    const origin = env[prefix + "_RPC"];
    const token = env[prefix + "_TOKEN"] ?? "";
    if (
      origin !== "http://lessonlatch-" + role + ".railway.internal:8230" ||
      !/^[0-9a-f]{64}$/.test(token)
    )
      throw new Error("Invalid private gateway configuration");
    return { origin, token };
  };
  if (env.LESSONLATCH_PUDGE_EXECUTE !== "0" || env.LESSONLATCH_PUDGE_ROUTE)
    throw new Error("Cloud rehearsal is observe-only");
  const payer = roleConfig("payer");
  const merchant = roleConfig("merchant");
  const payerIdentity = env.LESSONLATCH_CLOUD_PAYER_IDENTITY ?? "";
  const merchantIdentity = env.LESSONLATCH_CLOUD_MERCHANT_IDENTITY ?? "";
  const channel = env.LESSONLATCH_CLOUD_CHANNEL;
  const outpoint = env.LESSONLATCH_CLOUD_OUTPOINT;
  const independent = independentPudgeRoute("unused");
  const existing = [
    pudge.payerIdentity,
    pudge.merchantIdentity,
    independent.payerIdentity,
    independent.merchantIdentity,
  ];
  const pubkey = /^0[23][0-9a-f]{64}$/;
  if (
    !pubkey.test(payerIdentity) ||
    !pubkey.test(merchantIdentity) ||
    payerIdentity === merchantIdentity ||
    payer.token === merchant.token ||
    existing.includes(payerIdentity) ||
    existing.includes(merchantIdentity)
  )
    throw new Error("Invalid independent node identities");
  if (
    (channel || outpoint) &&
    (!/^0x[0-9a-f]{64}$/.test(channel ?? "") ||
      !/^0x[0-9a-f]{72}$/.test(outpoint ?? ""))
  )
    throw new Error("Incomplete channel binding");

  const transport = { payer, merchant };
  const rpc: FiberRpc = async (role, method, params) => {
    const allowed =
      method === "node_info" ||
      method === "list_channels" ||
      (role === "payer" && method === "get_payment") ||
      (role === "merchant" &&
        ["get_invoice", "parse_invoice"].includes(method));
    if (!allowed) throw new FiberFault("permit_window");
    const endpoint = transport[role];
    try {
      const response = await request(endpoint.origin + "/rpc", {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + endpoint.token,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method,
          params: method === "node_info" ? [] : [params],
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) throw new Error("unavailable");
      const output = (await response.json()) as {
        jsonrpc?: unknown;
        id?: unknown;
        error?: unknown;
        result?: unknown;
      } | null;
      if (
        output?.jsonrpc !== "2.0" ||
        output.id !== 1 ||
        output.error ||
        !output.result ||
        typeof output.result !== "object" ||
        Array.isArray(output.result)
      )
        throw new Error("unavailable");
      return output.result;
    } catch {
      throw new FiberFault("cloud_rpc_unavailable");
    }
  };
  const binding: PudgeRoute = {
    payerIdentity,
    merchantIdentity,
    genesis: pudge.genesis,
    channel: channel ?? "",
    outpoint: outpoint ?? "",
    amounts: [],
    directory: "",
    compose: [],
  };
  return {
    rpc,
    binding,
    async probe() {
      await Promise.all(
        (["payer", "merchant"] as const).map(async (role) => {
          const { origin, token } = transport[role];
          const response = await request(origin + "/health", {
            redirect: "error",
            headers: { Authorization: "Bearer " + token },
            signal: AbortSignal.timeout(4000),
          }).catch(() => null);
          if (!response?.ok) throw new FiberFault("cloud_rpc_unavailable");
          const node = (await rpc(role, "node_info", {})) as Record<
            string,
            unknown
          >;
          if (
            node.version !== "0.10.1" ||
            node.chain_hash !== binding.genesis ||
            node.pubkey !==
              (role === "payer" ? payerIdentity : merchantIdentity)
          )
            throw new FiberFault("channel_identity");
          const pending = (await rpc(role, "list_channels", {
            only_pending: true,
          })) as Record<string, unknown>;
          const channels = (await rpc(role, "list_channels", {})) as Record<
            string,
            unknown
          >;
          if (
            !Array.isArray(channels.channels) ||
            channels.channels.length !== 0 ||
            !Array.isArray(pending.channels) ||
            pending.channels.length !== 0
          )
            throw new FiberFault("channel_shape");
        }),
      );
    },
  };
}
