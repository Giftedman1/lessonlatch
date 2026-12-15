import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import {
  decodeInvoiceResult,
  decodeIssuedInvoice,
  decodeShannons,
  FiberFault,
  fiberV0101,
  pudgeInvoiceAddressAmount,
  type FiberRpc,
  type Invoice,
} from "@lessonlatch/fiber";
import {
  hashPreimage,
  merchantIssueBody,
  merchantStdinRpc,
} from "./pudge-private-rpc";
import type { WriteAheadIssue } from "./worker";

export const pudge = {
  genesis: "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606",
  payerIdentity:
    "03568bbe48ef613d5562fd83d597562d54eccbca860a3edc92bdf28a2f74def7a2",
  merchantIdentity:
    "03736364e1145f718f043bc8bbea00dda9db4f470fcd8302f3267cd5a6d765e8b8",
  channel: "0x31981325e248876bca6621030911fdf7de492056f7512e49fb65c6605594dee7",
  outpoint:
    "0x6c3883a193485b811b179516de4669b3da386d21aafdde0de703a6aabcaec5a900000000",
} as const;

type Command = (args: readonly string[]) => Promise<unknown>;
const invoke = promisify(execFile);
const lab = fileURLToPath(
  new URL("../../../infrastructure/fiber/", import.meta.url),
);
const amounts = [3_000_000n, 9_000_000n, 12_000_000n];

const paymentHash = /^0x[0-9a-f]{64}$/;
const prefix = [
  "compose",
  "-p",
  "lessonlatch-fiber",
  "-f",
  "compose.yml",
  "-f",
  "compose.ckb-fallback.yml",
  "exec",
  "-T",
];

export type PudgeRoute = {
  genesis: string;
  payerIdentity: string;
  merchantIdentity: string;
  channel: string;
  outpoint: string;
  directory: string;
  compose: readonly string[];
  amounts: readonly bigint[];
};
const legacyPudgeRoute: PudgeRoute = {
  ...pudge,
  directory: lab,
  compose: prefix,
  amounts,
};

export function independentPudgeRoute(
  localAppData: string | undefined,
  stage: "checkpoint" | "upgrade" | "full-course" = "checkpoint",
): PudgeRoute {
  if (!localAppData)
    throw new Error("Independent Fiber staging location missing");
  return {
    genesis: pudge.genesis,
    payerIdentity:
      "03090829a9507477e6c6fd52ffebe64a6482c91cf0cbd554ef81f4ca42b4837eff",
    merchantIdentity:
      "02dcbbc83e613b8e37e93a4d891b2f7d4de3f2f25433e72a23257fa092e8594719",
    channel:
      "0x7ee9ce0e88ff2d20019d65ad7cb0cecc8d20eced3a2ca270f46d6a6d05b68b63",
    outpoint:
      "0x2dab92b58b358c3cabd7343f3304a3d935a78a18f70e0c3104dd55d80ffed06000000000",
    directory: join(localAppData, "LessonLatch", "pudge-acceptance"),
    compose: [
      "compose",
      "-p",
      "lessonlatch-fiber-acceptance",
      ...prefix.slice(3),
    ],
    amounts: {
      checkpoint: [3_000_000n],
      upgrade: [9_000_000n],
      "full-course": [12_000_000n],
    }[stage],
  };
}

function terms(params: Record<string, unknown>, route: PudgeRoute) {
  const amount = decodeShannons(params.amount);
  if (
    !route.amounts.includes(amount) ||
    decodeShannons(params.expiry) !== 600n ||
    params.currency !== "Fibt"
  )
    throw new FiberFault("issue_terms");
  return amount.toString();
}

export function parseFiberCliOutput(stdout: string): unknown {
  let value: unknown;
  try {
    value = JSON.parse(stdout);
  } catch {
    throw new FiberFault("cli_json");
  }
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    "jsonrpc" in value
  )
    throw new FiberFault("cli_shape");
  return value;
}

export function dockerFiber(
  command: Command | undefined = undefined,
  allowMutation = () => false,
  binding = legacyPudgeRoute,
): FiberRpc {
  const invokeCli: Command =
    command ??
    (async (args) => {
      const result = await invoke("docker", [...args], {
        cwd: binding.directory,
        windowsHide: true,
        timeout: 3500,
        maxBuffer: 512 * 1024,
      }).catch((error: unknown) => {
        // Preserve only a fixed diagnostic, never subprocess output or error text.
        const timedOut =
          error instanceof Error && "killed" in error && error.killed === true;
        throw new FiberFault(timedOut ? "cli_timeout" : "cli_failed");
      });
      return parseFiberCliOutput(result.stdout);
    });
  return (role, method, params) => {
    const execute = (...args: string[]) =>
      invokeCli([
        ...binding.compose,
        role === "payer" ? "learner" : "merchant",
        "fnn-cli",
        "--color",
        "never",
        "-o",
        "json",
        "--raw-data",
        ...args,
      ]);
    if (method === "node_info") return execute("info", "node_info");
    if (method === "list_channels") return execute("channel", "list_channels");
    if (
      method === "get_invoice" &&
      role === "merchant" &&
      typeof params.payment_hash === "string" &&
      paymentHash.test(params.payment_hash)
    )
      return execute(
        "invoice",
        "get_invoice",
        "--payment-hash",
        params.payment_hash,
      );
    if (
      method === "get_payment" &&
      role === "payer" &&
      typeof params.payment_hash === "string" &&
      paymentHash.test(params.payment_hash)
    )
      return execute(
        "payment",
        "get_payment",
        "--payment-hash",
        params.payment_hash,
      );
    if (
      method === "parse_invoice" &&
      role === "merchant" &&
      typeof params.invoice === "string"
    ) {
      if (!binding.amounts.includes(pudgeInvoiceAddressAmount(params.invoice)))
        throw new FiberFault("invoice_amount");
      return execute("invoice", "parse_invoice", "--invoice", params.invoice);
    }
    if (method === "new_invoice" && role === "merchant") {
      // Pudge issuance is available only via the write-ahead stdin path.
      throw new FiberFault("permit_window");
    }
    if (
      method === "send_payment" &&
      role === "payer" &&
      typeof params.invoice === "string" &&
      decodeShannons(params.max_fee_amount) === 1000n
    ) {
      if (!binding.amounts.includes(pudgeInvoiceAddressAmount(params.invoice)))
        throw new FiberFault("invoice_amount");
      if (params.dry_run === true)
        return execute(
          "payment",
          "send_payment",
          "--invoice",
          params.invoice,
          "--max-fee-amount",
          "1000",
          "--max-parts",
          "1",
          "--dry-run",
          "true",
        );
      if (params.dry_run === false) {
        if (!allowMutation()) throw new FiberFault("permit_window");
        return execute(
          "payment",
          "send_payment",
          "--invoice",
          params.invoice,
          "--max-fee-amount",
          "1000",
          "--max-parts",
          "1",
        );
      }
    }
    throw new Error("Fiber method is outside the approved allowlist");
  };
}

function object(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid Fiber object");
  return value as Record<string, unknown>;
}

export async function inspectPudge(
  rpc: FiberRpc,
  requireDrained = true,
  binding = legacyPudgeRoute,
) {
  const [payer, merchant] = await Promise.all(
    (["payer", "merchant"] as const).map(async (role) => {
      const identity =
        role === "payer" ? binding.payerIdentity : binding.merchantIdentity;
      const peer =
        role === "payer" ? binding.merchantIdentity : binding.payerIdentity;
      const node = object(await rpc(role, "node_info", {}));
      if (
        node.version !== "0.10.1" ||
        node.pubkey !== identity ||
        node.chain_hash !== binding.genesis
      )
        throw new FiberFault("channel_identity");
      const result = object(await rpc(role, "list_channels", {}));
      if (!Array.isArray(result.channels) || result.channels.length !== 1)
        throw new FiberFault("channel_shape");
      const channel = object(result.channels[0]);
      if (
        channel.channel_id !== binding.channel ||
        channel.channel_outpoint !== binding.outpoint ||
        channel.pubkey !== peer ||
        channel.enabled !== true ||
        channel.is_public !== false ||
        channel.funding_udt_type_script !== null ||
        object(channel.state).state_name !== "ChannelReady" ||
        !Array.isArray(channel.pending_tlcs)
      )
        throw new FiberFault("channel_shape");
      return {
        local: decodeShannons(channel.local_balance),
        remote: decodeShannons(channel.remote_balance),
        offered: decodeShannons(channel.offered_tlc_balance),
        received: decodeShannons(channel.received_tlc_balance),
        pending: channel.pending_tlcs.length,
      };
    }),
  );
  if (!payer || !merchant) throw new Error("Missing lab channel");
  const drained =
    payer.pending === 0 &&
    merchant.pending === 0 &&
    payer.offered === 0n &&
    payer.received === 0n &&
    merchant.offered === 0n &&
    merchant.received === 0n;
  if (
    (requireDrained && !drained) ||
    (drained &&
      (payer.local !== merchant.remote || payer.remote !== merchant.local))
  )
    throw new Error("Channel is undrained or directional balances disagree");
  return { payerLocal: payer.local, merchantLocal: merchant.local, drained };
}

async function checkEncodedInvoice(
  rpc: FiberRpc,
  invoice: Invoice,
  binding: PudgeRoute,
) {
  const parsed = object(
    await rpc("merchant", "parse_invoice", { invoice: invoice.encodedInvoice }),
  );
  const decoded = object(parsed.invoice);
  if (typeof decoded.signature !== "string" || !decoded.signature)
    throw new FiberFault("invoice_address", invoice.hash);
  const encoded = decodeInvoiceResult(
    { invoice_address: invoice.encodedInvoice, invoice: decoded },
    binding,
    true,
  );
  if (
    encoded.hash !== invoice.hash ||
    encoded.amount !== invoice.amount ||
    encoded.expiresAt !== invoice.expiresAt
  )
    throw new FiberFault("invoice_hash", invoice.hash);
  if (encoded.hashAlgorithm !== "sha256")
    throw new FiberFault("invoice_algorithm", invoice.hash);
}

export async function verifyMerchantStdin(binding = legacyPudgeRoute) {
  const info = object(
    await merchantStdinRpc(
      binding.compose,
      binding.directory,
      Buffer.from(
        '{"jsonrpc":"2.0","id":1,"method":"node_info","params":[]}\n',
      ),
    ),
  );
  if (
    info.version !== "0.10.1" ||
    info.pubkey !== binding.merchantIdentity ||
    info.chain_hash !== binding.genesis
  )
    throw new FiberFault("channel_identity");
}

export function pudgeWriteAhead(
  rpc: FiberRpc,
  allowIssue: (expectedHash: string) => boolean,
  prepare: WriteAheadIssue["prepare"],
  privateRpc?: (body: Buffer) => Promise<unknown>,
  binding = legacyPudgeRoute,
  encodeIssue = merchantIssueBody,
): WriteAheadIssue {
  return {
    prepare,
    async issue(job, preimage, expectedHash) {
      try {
        const amount = terms(
          {
            amount: "0x" + BigInt(job.amountShannons).toString(16),
            expiry: "0x" + job.invoiceSeconds.toString(16),
            currency: "Fibt",
          },
          binding,
        );
        if (hashPreimage(preimage) !== expectedHash)
          throw new FiberFault("invoice_hash");
        const snapshot = await inspectPudge(rpc, true, binding);
        if (snapshot.payerLocal < 500_000_000n + BigInt(amount) + 1000n)
          throw new FiberFault("channel_liquidity");
        if (!allowIssue(expectedHash)) throw new FiberFault("permit_window");
        const body = encodeIssue(amount, preimage);
        preimage.fill(0);
        try {
          const raw = await (
            privateRpc ??
            ((payload) =>
              merchantStdinRpc(binding.compose, binding.directory, payload))
          )(body);
          const invoice = decodeIssuedInvoice(raw, binding, {
            amount: BigInt(amount),
            expirySeconds: job.invoiceSeconds,
            observedAt: Date.now(),
            hash: expectedHash,
          });
          await checkEncodedInvoice(rpc, invoice, binding);
          return invoice;
        } finally {
          body.fill(0);
        }
      } finally {
        preimage.fill(0);
      }
    },
    async recover(job) {
      await inspectPudge(rpc, false, binding);
      const raw = await rpc("merchant", "get_invoice", {
        payment_hash: job.paymentHash,
      });
      const invoice = decodeInvoiceResult(raw, binding, false, {
        amount: BigInt(job.amountShannons),
        expirySeconds: job.invoiceSeconds,
        observedAt: Date.now(),
        hash: job.paymentHash,
      });
      if (invoice.status === "Open")
        await checkEncodedInvoice(rpc, invoice, binding);
      return invoice;
    },
  };
}

export function verifiedPudge(rpc: FiberRpc, binding = legacyPudgeRoute) {
  const transport = fiberV0101(rpc, binding);
  return {
    ...transport,
    async issue() {
      throw new FiberFault("permit_window");
    },
    async invoice(hash: string) {
      await inspectPudge(rpc, false, binding);
      const invoice = await transport.invoice(hash);
      if (invoice?.status === "Open" && invoice.hashAlgorithm === "sha256")
        await checkEncodedInvoice(rpc, invoice, binding);
      return invoice;
    },
    async payment(hash: string) {
      await inspectPudge(rpc, false, binding);
      return transport.payment(hash);
    },
  };
}
