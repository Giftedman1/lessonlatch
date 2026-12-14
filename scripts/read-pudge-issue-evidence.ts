import {
  issueEvidenceDirectory,
  readPudgeIssueEvidence,
} from "../apps/worker/src/pudge-issue-evidence";

try {
  const attemptId = process.argv[2];
  if (!attemptId) throw new Error("Attempt ID required");
  const record = await readPudgeIssueEvidence(
    "apps/worker/" + issueEvidenceDirectory,
    attemptId,
  );
  console.log(JSON.stringify(record, null, 2));
} catch {
  console.error(
    "No valid local issue-evidence record was available for that attempt.",
  );
  process.exitCode = 1;
}
