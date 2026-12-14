import { createIssueIdentity } from "./pudge-private-rpc";
import {
  FiberFault,
  type FiberTransport,
  type Invoice,
} from "@lessonlatch/fiber";
import {
  fiberDiagnostic,
  paymentHash,
  mutationPermit,
  workerJob,
  type MutationPermit,
  type WorkerJob,
} from "@lessonlatch/validation";

type Receipt = Omit<Invoice, "encodedInvoice" | "amount"> & {
  amountShannons: string | null;
};
type Observation =
  | { kind: "invoice"; receipt: Receipt }
  | {
      kind: "payer";
      hash: string;
      state: string;
      feeShannons: string;
      drained?: boolean;
    }
  | {
      kind: "ambiguous";
      action: WorkerJob["action"];
      diagnostic?: (typeof fiberDiagnostic.options)[number];
      candidateHash?: string;
    };

type IssueJob = Extract<WorkerJob, { action: "issue" }>;
type RecoveryJob = Extract<WorkerJob, { action: "recover_issue" }>;
export interface WriteAheadIssue {
  prepare(job: IssueJob, expectedHash: string): Promise<boolean>;
  issue(
    job: IssueJob,
    preimage: Buffer,
    expectedHash: string,
  ): Promise<Invoice>;
  recover(job: RecoveryJob): Promise<Invoice>;
}

export interface WorkerApi {
  authorize(
    job: Extract<WorkerJob, { action: "issue" | "send" }>,
    liquidity?: { local: string; fee: string },
  ): Promise<MutationPermit | null>;
  observe(job: WorkerJob, observation: Observation): Promise<void>;
}

function receipt(invoice: Invoice): Receipt {
  return {
    hash: invoice.hash,
    merchantIdentity: invoice.merchantIdentity,
    genesis: invoice.genesis,
    status: invoice.status,
    currency: invoice.currency,
    nativeCkb: invoice.nativeCkb,
    expiresAt: invoice.expiresAt,
    ...(invoice.hashAlgorithm && { hashAlgorithm: invoice.hashAlgorithm }),
    amountShannons: invoice.amount?.toString() ?? null,
  };
}

export async function runLeasedJob(
  input: unknown,
  api: WorkerApi,
  fiber: FiberTransport,
  now = Date.now,
  writeAhead?: WriteAheadIssue,
) {
  const job = workerJob.parse(input);
  if (Date.parse(job.expiresAt) <= now()) return;
  if (job.action === "recover_issue") {
    if (!writeAhead) return;
    const recovered = await writeAhead.recover(job).catch(() => null);
    await api.observe(
      job,
      recovered?.status === "Open" &&
        recovered.hash === job.paymentHash &&
        recovered.amount === BigInt(job.amountShannons) &&
        recovered.hashAlgorithm === "sha256" &&
        recovered.expiresAt > now()
        ? { kind: "invoice", receipt: receipt(recovered) }
        : { kind: "ambiguous", action: "recover_issue" },
    );
    return;
  }
  if (job.action === "observe") {
    // Recovery only reads; it cannot enter the permit path.
    const [invoice, payer] = await Promise.allSettled([
      fiber.invoice(job.paymentHash),
      fiber.payment(job.paymentHash),
    ]);
    await api.observe(
      job,
      invoice.status === "fulfilled" && invoice.value
        ? { kind: "invoice", receipt: receipt(invoice.value) }
        : { kind: "ambiguous", action: "observe" },
    );
    await api.observe(
      job,
      payer.status === "fulfilled" && payer.value
        ? {
            kind: "payer",
            hash: payer.value.hash,
            state: payer.value.status,
            feeShannons: payer.value.fee.toString(),
          }
        : { kind: "ambiguous", action: "observe" },
    );
    return;
  }

  const invoice =
    job.action === "send" ? await fiber.invoice(job.paymentHash) : null;
  if (
    job.action === "send" &&
    (!invoice ||
      invoice.status !== "Open" ||
      invoice.hash !== job.paymentHash ||
      invoice.amount !== BigInt(job.amountShannons) ||
      !invoice.nativeCkb ||
      invoice.currency !== "Fibt" ||
      invoice.expiresAt <= now())
  ) {
    await api.observe(job, { kind: "ambiguous", action: job.action });
    return;
  }

  const identity =
    job.action === "issue" && writeAhead ? createIssueIdentity() : null;
  try {
    if (
      job.action === "issue" &&
      writeAhead &&
      identity &&
      !(await writeAhead.prepare(job, identity.hash))
    )
      return;
    if (Date.parse(job.expiresAt) <= now()) return;
    await executeMutation(job);
  } finally {
    identity?.preimage.fill(0);
  }

  async function executeMutation(
    job: Extract<WorkerJob, { action: "issue" | "send" }>,
  ) {
    const grant = await api.authorize(job);
    if (!grant) return;
    const permit = mutationPermit.parse(grant);
    if (
      permit.jobId !== job.jobId ||
      permit.attemptId !== job.attemptId ||
      permit.generation !== job.generation ||
      permit.action !== job.action ||
      Math.min(Date.parse(permit.executeBy), Date.parse(job.expiresAt)) <=
        now() ||
      (invoice && invoice.expiresAt <= now())
    )
      return;

    let observation: Observation;
    try {
      if (job.action === "issue") {
        const created =
          writeAhead && identity
            ? await writeAhead
                .issue(job, identity.preimage, identity.hash)
                .finally(() => identity.preimage.fill(0))
            : await fiber.issue(BigInt(job.amountShannons), job.invoiceSeconds);
        if (
          created.amount !== BigInt(job.amountShannons) ||
          !created.nativeCkb ||
          created.currency !== "Fibt" ||
          (identity &&
            (created.hash !== identity.hash ||
              created.hashAlgorithm !== "sha256"))
        ) {
          throw new Error("Unexpected invoice terms");
        }
        observation = { kind: "invoice", receipt: receipt(created) };
      } else {
        if (!invoice) throw new Error("Invoice unavailable");
        const payer = await fiber.send(invoice, BigInt(job.feeCapShannons));
        if (payer.hash !== invoice.hash)
          throw new Error("Unexpected payment hash");
        observation = {
          kind: "payer",
          hash: payer.hash,
          state: payer.status,
          feeShannons: payer.fee.toString(),
        };
      }
    } catch (error) {
      const diagnostic =
        error instanceof FiberFault
          ? fiberDiagnostic.safeParse(error.code).data
          : undefined;
      const candidateHash =
        job.action === "issue" && error instanceof FiberFault
          ? paymentHash.safeParse(error.candidateHash).data
          : undefined;
      observation = {
        kind: "ambiguous",
        action: job.action,
        ...(diagnostic && { diagnostic }),
        ...(candidateHash && { candidateHash }),
      };
    }
    // A reporting failure leaves the permit consumed. Never wrap this in a mutation retry.
    await api.observe(job, observation);
  }
}
