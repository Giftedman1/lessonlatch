import {
  decodePayerResult,
  FiberFault,
  type FiberRpc,
} from "@lessonlatch/fiber";
import {
  mutationPermit,
  workerJob,
  type MutationPermit,
  type WorkerJob,
} from "@lessonlatch/validation";
import {
  inspectPudge,
  pudge,
  pudgeWriteAhead,
  verifiedPudge,
  type PudgeRoute,
} from "./pudge";
import { marketMerchantIssueBody } from "./pudge-private-rpc";
import { runLeasedJob, type WorkerApi, type WriteAheadIssue } from "./worker";

type ExecutionJob = Extract<WorkerJob, { action: "issue" | "send" }>;
type GatewayContext = {
  job: ExecutionJob;
  permit: MutationPermit;
  hash: string;
};

export interface MarketMutationGateway {
  dryRun(invoice: string, fee: string): Promise<unknown>;
  issue(payload: Buffer, context: GatewayContext): Promise<unknown>;
  send(
    params: { invoice: string; max_fee_amount: string; dry_run: false },
    context: GatewayContext,
  ): Promise<unknown>;
}

export async function runMarketCloudJob(
  input: unknown,
  deps: {
    binding: PudgeRoute;
    read: FiberRpc;
    api: WorkerApi;
    prepare: WriteAheadIssue["prepare"];
    gateway?: MarketMutationGateway;
  },
  now = Date.now,
) {
  const job = workerJob.parse(input);
  if (
    deps.binding.genesis !== pudge.genesis ||
    !/^0x[0-9a-f]{64}$/.test(deps.binding.channel) ||
    !/^0x[0-9a-f]{72}$/.test(deps.binding.outpoint)
  )
    throw new FiberFault("channel_identity");

  const execution =
    job.action === "issue" || job.action === "send" ? job : null;
  if (execution && !deps.gateway) throw new FiberFault("permit_window");
  const principal = "amountShannons" in job ? BigInt(job.amountShannons) : 0n;
  const fee = job.action === "send" ? BigInt(job.feeCapShannons) : 0n;
  if (
    (execution &&
      (principal <= 0n || principal > 50_000_000n || fee > 1000n)) ||
    (job.action === "issue" && job.invoiceSeconds !== 600)
  )
    throw new FiberFault("issue_terms");
  const binding = { ...deps.binding, amounts: [principal] };
  let permit: MutationPermit | undefined;
  let expectedHash: string | undefined;
  let invoiceToSend: string | undefined;
  let consumed = false;
  function current(action: ExecutionJob["action"]) {
    if (
      !execution ||
      !permit ||
      !expectedHash ||
      !deps.gateway ||
      consumed ||
      execution.action !== action ||
      now() >=
        Math.min(Date.parse(permit.executeBy), Date.parse(execution.expiresAt))
    )
      throw new FiberFault("permit_window");
    return { job: execution, permit, hash: expectedHash };
  }

  const transport: FiberRpc = (role, method, params) => {
    if (method === "new_invoice") throw new FiberFault("permit_window");
    if (method !== "send_payment") return deps.read(role, method, params);
    const context = current("send");
    const ceiling = "0x" + fee.toString(16);
    if (
      role !== "payer" ||
      params.invoice !== invoiceToSend ||
      typeof params.invoice !== "string" ||
      params.max_fee_amount !== ceiling ||
      params.dry_run !== false
    )
      throw new FiberFault("permit_window");
    consumed = true;
    return deps.gateway!.send(
      { invoice: params.invoice, max_fee_amount: ceiling, dry_run: false },
      context,
    );
  };
  const writeAhead = pudgeWriteAhead(
    deps.read,
    (hash) => current("issue").hash === hash,
    async (request, hash) => {
      if (!(await deps.prepare(request, hash))) return false;
      expectedHash = hash;
      return true;
    },
    (payload) => {
      const context = current("issue");
      consumed = true;
      return deps.gateway!.issue(payload, context);
    },
    binding,
    marketMerchantIssueBody,
  );

  const fiber = verifiedPudge(transport, binding);
  await runLeasedJob(
    job,
    {
      async authorize(request) {
        if (!deps.gateway) return null;
        const channel = await inspectPudge(deps.read, true, binding);
        if (channel.payerLocal < 500_000_000n + principal + 1000n)
          throw new FiberFault("channel_liquidity");
        let liquidity: { local: string; fee: string } | undefined;
        if (request.action === "send") {
          const invoice = await fiber.invoice(request.paymentHash);
          if (
            !invoice ||
            invoice.status !== "Open" ||
            invoice.amount !== principal ||
            invoice.hash !== request.paymentHash ||
            invoice.hashAlgorithm !== "sha256"
          )
            return null;
          const quote = decodePayerResult(
            await deps.gateway.dryRun(
              invoice.encodedInvoice,
              "0x" + fee.toString(16),
            ),
          );
          if (quote.hash !== invoice.hash || quote.fee > fee) return null;
          expectedHash = invoice.hash;
          invoiceToSend = invoice.encodedInvoice;
          liquidity = {
            local: channel.payerLocal.toString(),
            fee: quote.fee.toString(),
          };
        }
        const grant = await deps.api.authorize(request, liquidity);
        if (!grant) return null;
        permit = mutationPermit.parse(grant);
        return permit;
      },
      async observe(request, observation) {
        permit = undefined;
        if (
          request.action === "observe" &&
          observation.kind === "payer" &&
          observation.state === "Success"
        ) {
          const channel = await inspectPudge(deps.read, false, binding).catch(
            () => null,
          );
          if (channel?.drained) observation = { ...observation, drained: true };
        }
        await deps.api.observe(request, observation);
      },
    },
    fiber,
    now,
    writeAhead,
  );
}
