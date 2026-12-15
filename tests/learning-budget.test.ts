import assert from "node:assert/strict";
import { test } from "node:test";
import {
  budgetAccountHref,
  budgetPresetAmounts,
  budgetReturnCourse,
  learningBudgetShannons,
  submittedLearningBudget,
} from "../apps/web/lib/learning-budget";
import { ckbDecimal } from "../apps/web/lib/money";

test("decimal CKB uses exact shannons including fee increments and the bigint boundary", () => {
  for (const [input, expected] of [
    ["0.15", "15000000"],
    ["0.30", "30000000"],
    ["0.12001", "12001000"],
    [".00000001", "1"],
    [" 12.34567891 ", "1234567891"],
    ["0", "0"],
    ["92233720368.54775807", "9223372036854775807"],
  ] as const) {
    assert.equal(learningBudgetShannons(input), expected);
    assert.equal(learningBudgetShannons(ckbDecimal(expected)), expected);
  }
});

test("invalid budget inputs do not round, coerce, or overflow", () => {
  for (const invalid of [
    null,
    "",
    ".",
    "1.",
    "-1",
    "+1",
    "1e-3",
    "1,000",
    "0,15",
    "1 CKB",
    "0.000000001",
    "92233720368.54775808",
    new File(["0.15"], "amount.txt"),
  ])
    assert.equal(learningBudgetShannons(invalid), null);
});

test("presets honor the program maximum and settled plus reserved exposure", () => {
  assert.deepEqual(budgetPresetAmounts(0n, 14_999_999n), []);
  assert.deepEqual(budgetPresetAmounts(0n, 15_000_000n), ["0.15"]);
  assert.deepEqual(budgetPresetAmounts(15_000_001n, 30_000_000n), ["0.30"]);
  assert.deepEqual(budgetPresetAmounts(30_000_001n, 50_000_000n), []);
  assert.deepEqual(budgetPresetAmounts(0n, 50_000_000n), ["0.15", "0.30"]);
});

test("budget save errors retain a safe return course", () => {
  const course = budgetReturnCourse("/courses/fiber-micropayments");
  assert.equal(
    budgetAccountHref(course, "invalid"),
    "/account?budget=invalid&next=%2Fcourses%2Ffiber-micropayments#budget",
  );
  for (const unsafe of [
    "//example.com",
    "/courses/churn?next=//example.com",
    "https://example.com",
    "/courses/../account",
    "/courses/fiber-micropayments\r\n",
  ]) {
    assert.equal(budgetReturnCourse(unsafe), undefined);
  }
  assert.equal(budgetAccountHref(undefined), "/account#budget");
});

test("legacy budget callers retain shannons with validation and no fallback from invalid decimal input", () => {
  const form = new FormData();
  form.set("limit", "invalid");
  assert.equal(submittedLearningBudget(form), null);
  form.set("limit", "15000000");
  assert.equal(submittedLearningBudget(form), "15000000");
  form.set("limitCkb", "0.000000001");
  assert.equal(submittedLearningBudget(form), null);
  form.set("limitCkb", "0.30");
  assert.equal(submittedLearningBudget(form), "30000000");
});
