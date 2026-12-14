import { randomUUID } from "node:crypto";
import { link, mkdir, open, readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import {
  pudgeIssueEvidence,
  pudgeIssueEvidenceId,
  type WorkerJob,
} from "@lessonlatch/validation";
import type { WorkerApi } from "./worker";

export const issueEvidenceDirectory = ".env.pudge-issue-evidence.local";

function evidencePath(directory: string, attemptId: string) {
  return join(directory, pudgeIssueEvidenceId.parse(attemptId) + ".json");
}

export async function readPudgeIssueEvidence(
  directory: string,
  attemptId: string,
) {
  const record = pudgeIssueEvidence.parse(
    JSON.parse(await readFile(evidencePath(directory, attemptId), "utf8")),
  );
  if (record.attemptId !== attemptId)
    throw new Error("Issuance evidence attempt mismatch");
  return record;
}

export async function preparePudgeIssueEvidence(directory: string) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
}

export async function retainPudgeIssueEvidence(
  directory: string,
  request: WorkerJob,
  observation: Parameters<WorkerApi["observe"]>[1],
) {
  if (request.action !== "issue") return;
  const scope = {
    attemptId: request.attemptId,
    generation: request.generation,
    requestedShannons: request.amountShannons,
  };
  const evidence =
    observation.kind === "invoice" &&
    observation.receipt.status === "Open" &&
    observation.receipt.amountShannons === request.amountShannons
      ? {
          ...scope,
          kind: "validated",
          hash: observation.receipt.hash,
          expiresAt: observation.receipt.expiresAt,
        }
      : observation.kind === "ambiguous" &&
          observation.action === "issue" &&
          observation.candidateHash
        ? { ...scope, kind: "candidate", hash: observation.candidateHash }
        : null;
  if (!evidence) return;
  const record = pudgeIssueEvidence.parse(evidence);
  const serialized = JSON.stringify(record) + "\n";
  const target = evidencePath(directory, record.attemptId);
  const temporary = join(directory, randomUUID() + ".tmp");
  try {
    const file = await open(temporary, "wx", 0o600);
    try {
      await file.writeFile(serialized);
      await file.sync();
    } finally {
      await file.close();
    }
    try {
      // Publish atomically without replacing evidence from another process.
      await link(temporary, target);
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !("code" in error) ||
        error.code !== "EEXIST"
      )
        throw error;
      const prior = await readPudgeIssueEvidence(directory, record.attemptId);
      if (JSON.stringify(prior) !== JSON.stringify(record))
        throw new Error("Conflicting Pudge issuance evidence");
    }
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
}
