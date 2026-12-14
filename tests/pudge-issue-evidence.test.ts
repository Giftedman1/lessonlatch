import assert from "node:assert/strict";
import { mkdtemp, readdir, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fiberV0101, type FiberTransport } from "@lessonlatch/fiber";
import { pudge } from "../apps/worker/src/pudge";
import {
  preparePudgeIssueEvidence,
  readPudgeIssueEvidence,
  retainPudgeIssueEvidence,
} from "../apps/worker/src/pudge-issue-evidence";
import { runLeasedJob, type WorkerApi } from "../apps/worker/src/worker";

const hash = "0x" + "24".repeat(32);
const now = Date.parse("2026-12-12T00:00:00.000Z");
const job = {
  jobId: "11000000-0000-4000-8000-000000000001",
  attemptId: "12000000-0000-4000-8000-000000000001",
  generation: "1",
  expiresAt: new Date(now + 20_000).toISOString(),
  action: "issue",
  amountShannons: "3000000",
  invoiceSeconds: 600,
} as const;
const permit = {
  jobId: job.jobId,
  attemptId: job.attemptId,
  generation: job.generation,
  action: job.action,
  executeBy: job.expiresAt,
};

async function withDirectory(run: (path: string) => Promise<void>) {
  const path = await mkdtemp(join(tmpdir(), "lessonlatch-issue-test-"));
  try {
    await preparePudgeIssueEvidence(path);
    await run(path);
  } finally {
    for (const name of await readdir(path)) await unlink(join(path, name));
    await rmdir(path);
  }
}

test("a rejected invoice preserves a hash candidate without binding the invoice", async () => {
  await withDirectory(async (directory) => {
    const reports: unknown[] = [];
    const api: WorkerApi = {
      async authorize() {
        return permit;
      },
      async observe(request, report) {
        await retainPudgeIssueEvidence(directory, request, report);
        reports.push(report);
      },
    };
    const fiber = fiberV0101(async (_role, method) => {
      assert.equal(method, "new_invoice");
      return {
        invoice_address: "unusable",
        invoice: {
          currency: "Fibb",
          data: { payment_hash: hash, payment_preimage: "fixture-sensitive" },
        },
      };
    }, pudge);
    await runLeasedJob(job, api, fiber, () => now);
    assert.deepEqual(reports, [
      {
        kind: "ambiguous",
        action: "issue",
        diagnostic: "invoice_currency",
        candidateHash: hash,
      },
    ]);
    const evidence = await readPudgeIssueEvidence(directory, job.attemptId);
    assert.equal(evidence.kind, "candidate");
    assert.equal(evidence.hash, hash);
    assert.doesNotMatch(
      JSON.stringify(evidence),
      /preimage|invoice_address|fixture-sensitive/,
    );
    await assert.rejects(
      retainPudgeIssueEvidence(directory, job, {
        kind: "ambiguous",
        action: "issue",
        candidateHash: "0x" + "35".repeat(32),
      }),
      /Conflicting/,
    );
    assert.deepEqual(
      await readPudgeIssueEvidence(directory, job.attemptId),
      evidence,
    );
  });
});

test("a validated receipt hash survives a lost report and can be read without another permit", async () => {
  await withDirectory(async (directory) => {
    const invoice = {
      ...pudge,
      hash,
      amount: 3000000n,
      currency: "Fibt",
      nativeCkb: true,
      status: "Open",
      expiresAt: now + 600000,
      encodedInvoice: "fixture-sensitive",
    };
    let issues = 0;
    let authorizations = 0;
    const fiber: FiberTransport = {
      async issue() {
        issues++;
        return { ...invoice, currency: "Fibt", status: "Open" };
      },
      async send() {
        throw new Error("Unexpected send");
      },
      async invoice() {
        return { ...invoice, currency: "Fibt", status: "Open" };
      },
      async payment() {
        return null;
      },
    };
    const api: WorkerApi = {
      async authorize() {
        authorizations++;
        return permit;
      },
      async observe(request, report) {
        await retainPudgeIssueEvidence(directory, request, report);
        throw new Error("Lost report");
      },
    };
    await assert.rejects(
      runLeasedJob(job, api, fiber, () => now),
      /Lost report/,
    );
    const evidence = await readPudgeIssueEvidence(directory, job.attemptId);
    assert.equal(evidence.kind, "validated");
    assert.doesNotMatch(
      JSON.stringify(evidence),
      /encodedInvoice|fixture-sensitive/,
    );
    await runLeasedJob(
      {
        jobId: job.jobId,
        attemptId: job.attemptId,
        expiresAt: job.expiresAt,
        action: "observe",
        generation: "2",
        paymentHash: evidence.hash,
      },
      {
        async authorize() {
          throw new Error("Unexpected permit");
        },
        async observe() {},
      },
      fiber,
      () => now,
    );
    assert.equal(issues, 1);
    assert.equal(authorizations, 1);
  });
});

test("interruption before a permit response yields no issue command or journal entry", async () => {
  await withDirectory(async (directory) => {
    const fiber = fiberV0101(async () => {
      throw new Error("Unexpected external command");
    }, pudge);
    await assert.rejects(
      runLeasedJob(
        job,
        {
          async authorize() {
            throw new Error("Lost permit response");
          },
          async observe(request, report) {
            await retainPudgeIssueEvidence(directory, request, report);
          },
        },
        fiber,
        () => now,
      ),
      /Lost permit response/,
    );
    assert.deepEqual(await readdir(directory), []);
  });
});
