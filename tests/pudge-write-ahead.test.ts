import assert from "node:assert/strict";
import test from "node:test";
import {
  FiberFault,
  type FiberTransport,
  type Invoice,
} from "@lessonlatch/fiber";
import {
  createIssueIdentity,
  hashPreimage,
  merchantIssueBody,
  merchantLoopbackScript,
  parsePrivateRpcResponse,
} from "../apps/worker/src/pudge-private-rpc";
import { pudge } from "../apps/worker/src/pudge";
import {
  runLeasedJob,
  type WorkerApi,
  type WriteAheadIssue,
} from "../apps/worker/src/worker";

const job = {
  action: "issue" as const,
  jobId: "a0000000-0000-4000-8000-000000000001",
  attemptId: "a0000000-0000-4000-8000-000000000001",
  generation: "1",
  expiresAt: "2026-12-12T12:00:30Z",
  amountShannons: "3000000",
  invoiceSeconds: 600,
};
const now = () => Date.parse("2026-12-12T12:00:00Z");

function never(): never {
  throw new Error("Unexpected Fiber operation");
}
const fiber: FiberTransport = {
  issue: never,
  send: never,
  invoice: never,
  payment: never,
};

test("invoice identity uses fresh random 32-byte preimages and exact standard SHA-256", () => {
  const expected =
    "0x66687aadf862bd776c8fc18b8e9f8e20089714856ee233b3902a591d0d5f2925";
  assert.equal(hashPreimage(Buffer.alloc(32)), expected);
  const samples = Array.from({ length: 32 }, createIssueIdentity);
  assert.equal(new Set(samples.map((sample) => sample.hash)).size, 32);
  for (const { preimage, hash } of samples) {
    assert.equal(preimage.length, 32);
    assert.equal(hashPreimage(preimage), hash);
    preimage.fill(0);
  }
});

test("fixed private RPC accepts the preimage by stdin and reduces errors to a diagnostic", () => {
  const preimage = Buffer.alloc(32, 0x2a);
  const body = merchantIssueBody(job.amountShannons, preimage);
  const parsed = JSON.parse(body.toString("ascii"));
  assert.equal(parsed.method, "new_invoice");
  assert.deepEqual(parsed.params[0], {
    currency: "Fibt",
    amount: "0x2dc6c0",
    expiry: "0x258",
    hash_algorithm: "sha256",
    payment_preimage: "0x" + "2a".repeat(32),
  });
  assert.match(merchantLoopbackScript, /read -r body/);
  assert.match(merchantLoopbackScript, /\/dev\/tcp\/127\.0\.0\.1\/8227/);
  assert.equal(
    merchantLoopbackScript.includes(parsed.params[0].payment_preimage),
    false,
  );
  body.fill(0);
  preimage.fill(0);
  const response = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    result: { status: "Open" },
  });
  assert.deepEqual(
    parsePrivateRpcResponse(
      "HTTP/1.0 200 OK\r\nContent-Length: " +
        response.length +
        "\r\n\r\n" +
        response,
    ),
    { status: "Open" },
  );
  assert.throws(
    () =>
      parsePrivateRpcResponse(
        'HTTP/1.0 200 OK\r\n\r\n{"jsonrpc":"2.0","id":1,"error":{"message":"fixture"}}',
      ),
    (error: unknown) =>
      error instanceof FiberFault && error.code === "private_rpc",
  );
});

function fixture() {
  let durableHash: string | undefined;
  let merchant: Invoice | undefined;
  let sentPreimage: Buffer | undefined;
  const steps: string[] = [];
  const reports: Parameters<WorkerApi["observe"]>[1][] = [];
  const api: WorkerApi = {
    async authorize(request) {
      assert.ok(durableHash);
      steps.push("permit");
      return {
        jobId: request.jobId,
        attemptId: request.attemptId,
        generation: request.generation,
        action: request.action,
        executeBy: request.expiresAt,
      };
    },
    async observe(_request, report) {
      reports.push(report);
    },
  };
  const writeAhead: WriteAheadIssue = {
    async prepare(_request, hash) {
      durableHash = hash;
      steps.push("persist");
      return true;
    },
    async issue(_request, preimage, hash) {
      assert.equal(hash, durableHash);
      assert.equal(hash, hashPreimage(preimage));
      sentPreimage = preimage;
      steps.push("issue");
      merchant = {
        ...pudge,
        hash,
        status: "Open",
        currency: "Fibt",
        nativeCkb: true,
        amount: 3000000n,
        expiresAt: now() + 600000,
        encodedInvoice: "fixture",
        hashAlgorithm: "sha256",
      };
      return merchant;
    },
    async recover(request) {
      assert.equal(request.paymentHash, durableHash);
      steps.push("lookup");
      if (!merchant) throw new FiberFault("cli_failed");
      return merchant;
    },
  };
  return {
    steps,
    reports,
    api,
    writeAhead,
    recovery: () => ({
      ...job,
      action: "recover_issue",
      generation: "2",
      paymentHash: durableHash,
    }),
    preimage: () => sentPreimage,
  };
}

test("interruption before persistence, before permit, or before execution never issues", async () => {
  const first = fixture();
  await assert.rejects(
    runLeasedJob(job, first.api, fiber, now, {
      ...first.writeAhead,
      async prepare() {
        throw new Error("Interrupted before persist");
      },
    }),
    /Interrupted/,
  );
  assert.deepEqual(first.steps, []);

  const second = fixture();
  await assert.rejects(
    runLeasedJob(
      job,
      {
        ...second.api,
        async authorize() {
          throw new Error("Interrupted after persist");
        },
      },
      fiber,
      now,
      second.writeAhead,
    ),
    /Interrupted/,
  );
  assert.deepEqual(second.steps, ["persist"]);

  const third = fixture();
  await runLeasedJob(
    job,
    {
      ...third.api,
      async authorize(request) {
        const permit = await third.api.authorize(request);
        return { ...permit!, executeBy: new Date(now()).toISOString() };
      },
    },
    fiber,
    now,
    third.writeAhead,
  );
  await runLeasedJob(third.recovery(), third.api, fiber, now, third.writeAhead);
  assert.deepEqual(third.steps, ["persist", "permit", "lookup"]);
  assert.deepEqual(third.reports, [
    { kind: "ambiguous", action: "recover_issue" },
  ]);
});

test("lost issuance response reconciles the persisted expected hash after restart", async () => {
  const { api, writeAhead, steps, reports, recovery, preimage } = fixture();
  await runLeasedJob(job, api, fiber, now, {
    ...writeAhead,
    async issue(...args) {
      await writeAhead.issue(...args);
      throw new FiberFault("private_rpc");
    },
  });
  assert.deepEqual(steps, ["persist", "permit", "issue"]);
  assert.deepEqual(preimage(), Buffer.alloc(32));
  await runLeasedJob(
    recovery(),
    { ...api, authorize: never },
    fiber,
    now,
    writeAhead,
  );
  assert.deepEqual(steps, ["persist", "permit", "issue", "lookup"]);
  assert.deepEqual(reports[0], {
    kind: "ambiguous",
    action: "issue",
    diagnostic: "private_rpc",
  });
  assert.equal(reports[1]?.kind, "invoice");
  if (reports[1]?.kind === "invoice") {
    assert.equal(reports[1].receipt.hash, recovery().paymentHash);
    assert.equal("encodedInvoice" in reports[1].receipt, false);
  }
});

test("validated invoice survives a lost observation and recovery rejects an unrelated hash", async () => {
  const { api, writeAhead, reports, recovery, preimage } = fixture();
  await assert.rejects(
    runLeasedJob(
      job,
      {
        ...api,
        async observe() {
          throw new Error("Report lost");
        },
      },
      fiber,
      now,
      writeAhead,
    ),
    /Report lost/,
  );
  assert.deepEqual(preimage(), Buffer.alloc(32));
  const afterRestart = { ...api, authorize: never };
  await runLeasedJob(recovery(), afterRestart, fiber, now, {
    ...writeAhead,
    async recover(request) {
      return {
        ...(await writeAhead.recover(request)),
        hash: "0x" + "f".repeat(64),
      };
    },
  });
  await runLeasedJob(recovery(), afterRestart, fiber, now, writeAhead);
  assert.deepEqual(reports[0], { kind: "ambiguous", action: "recover_issue" });
  assert.equal(reports[1]?.kind, "invoice");
});
